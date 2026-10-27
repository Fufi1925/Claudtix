"""Offline concurrency, invalidation, integrity and transport regressions."""
import asyncio
from collections import OrderedDict
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager, contextmanager, nullcontext
import hashlib
import json
import os
from pathlib import Path
import sys
import tempfile
import threading
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ['PYTHON_DOTENV_DISABLED'] = '1'

from database import store, runtime

_module_directory = _module_environment = _module_cwd = None


def setUpModule():
    # Safe even when invoked directly or by the bot's isolated test-all worker:
    # never inherit Aiven credentials or use the live working directory.
    global _module_directory, _module_environment, _module_cwd
    _module_cwd = Path.cwd()
    _module_directory = tempfile.TemporaryDirectory(prefix='cloudtix-unit-fixture-')
    _module_environment = patch.dict(os.environ, {'PATH':os.defpath, 'PYTHON_DOTENV_DISABLED':'1', 'DATA_DIR':_module_directory.name}, clear=True)
    _module_environment.start()
    os.chdir(_module_directory.name)


def tearDownModule():
    os.chdir(_module_cwd)
    _module_environment.stop()
    _module_directory.cleanup()


class Result:
    def __init__(self, row=None, rows=()): self.row, self.rows = row, rows
    def fetchone(self): return self.row
    def fetchall(self): return self.rows


class RoutingPool:
    def __init__(self):
        self.payload = b'fresh committed image'
        self.version = 1
        self.pages = self.metadata = 0
        self.fail = False

    @contextmanager
    def connection(self):
        if self.fail: raise RuntimeError('offline')
        payload, version = self.payload, self.version
        owner = self
        class Reader:
            def pipeline(self): return nullcontext()
            def execute(self, sql, args=()):
                if sql.startswith('SET '): return Result()
                if 'SELECT version' in sql: return Result((version,))
                if 'SELECT sha256,size' in sql:
                    owner.metadata += 1
                    return Result((hashlib.sha256(payload).hexdigest(), len(payload)))
                if 'SELECT page,payload' in sql:
                    owner.pages += 1
                    return Result(rows=[(0, payload)])
                raise AssertionError(sql)
        yield Reader()


class StorageTests(unittest.TestCase):
    def setUp(self):
        store.clear_routing_cache(); runtime.release_image_cache()
        self.addCleanup(store.clear_routing_cache); self.addCleanup(runtime.release_image_cache)

    def test_routing_always_checks_metadata_but_reuses_verified_immutable_bytes(self):
        pool=RoutingPool()
        with patch.object(store,'routing_pool',return_value=pool):
            self.assertEqual(store.routing_image('routing.db'),pool.payload)
            self.assertEqual(store.routing_image('routing.db'),pool.payload)
            self.assertEqual((pool.metadata,pool.pages),(2,1))
            pool.payload=b'changed committed image'
            self.assertEqual(store.routing_image('routing.db'),pool.payload)
            self.assertEqual(pool.pages,2)
            pool.version=2
            with self.assertRaises(RuntimeError): store.routing_image('routing.db')
            pool.version=1; pool.fail=True
            with self.assertRaises(RuntimeError): store.routing_image('routing.db')

    def test_routing_cache_is_scoped_bounded_and_detects_corruption(self):
        pool=RoutingPool()
        with patch.object(store,'routing_pool',return_value=pool), patch.object(store,'scope',return_value='a'*64):
            store.routing_image('routing.db')
            with store._routing_image_lock:
                key=('a'*64,'routing.db'); digest,size,_=store._routing_images[key]
                store._routing_images[key]=(digest,size,b'x'*size)
            with self.assertRaises(RuntimeError): store.routing_image('routing.db')
        store.clear_routing_cache()
        with patch.object(store,'routing_pool',return_value=pool),patch.object(store,'_ROUTING_CACHE_BYTES',30):
            for scope in ('a'*64,'b'*64):
                with patch.object(store,'scope',return_value=scope):store.routing_image('routing.db')
            self.assertEqual(len(store._routing_images),1)
            self.assertLessEqual(store._routing_image_bytes,30)
        store.clear_routing_cache()
        with patch.object(store,'routing_pool',return_value=pool),patch.object(store,'_ROUTING_CACHE_BYTES',1024),patch.object(store,'_ROUTING_CACHE_ENTRIES',1):
            for scope in ('c'*64,'d'*64):
                with patch.object(store,'scope',return_value=scope):store.routing_image('routing.db')
            self.assertEqual(len(store._routing_images),1)

    def test_image_cache_keeps_only_current_revision_without_mutating_active_bytes(self):
        held=b'old snapshot'
        runtime._cached('a.db',1,held); runtime._cached('b.db',1,b'other')
        runtime._cached('a.db',2,b'new snapshot')
        self.assertIsNone(runtime._cached('a.db',1))
        self.assertEqual(held,b'old snapshot')
        self.assertEqual(runtime._cached('b.db',1),b'other')
        self.assertEqual(runtime._cache_size,len(b'new snapshotother'))

    def test_identical_files_are_checked_under_authoritative_lock_and_corruption_is_repaired(self):
        rows={}; guard=threading.Lock(); uploads=[]; order=[]
        class DB:
            def execute(self,sql,args=()):
                if sql.startswith('SELECT sha256,authoritative'):
                    order.append('metadata'); value=rows.get(args[2])
                    return Result((value[0],value[2],hashlib.sha256(value[1]).hexdigest()) if value else None)
                if 'INSERT INTO public.cloudtix_state_files' in sql:
                    order.append('write'); rows[args[1]]=(args[2],args[3],True); uploads.append(len(args[3])); return Result()
                raise AssertionError(sql)
        @contextmanager
        def transaction():
            with guard: yield DB()
        with patch.object(store,'transaction',transaction),patch.object(store,'ready',return_value=True), \
             patch.object(store,'live_access_gate',side_effect=lambda db:order.append('gate')), \
             patch.object(store,'database_lock',side_effect=lambda db,path:order.append('lock')):
            with ThreadPoolExecutor(max_workers=8) as pool:
                list(pool.map(lambda _:store.save_file('state.json',b'{"fixture":true}'),range(100)))
            self.assertEqual(len(uploads),1)
            self.assertEqual(order[:4],['gate','lock','metadata','write'])
            digest,body,_=rows['state.json']; rows['state.json']=(digest,b'broken',True)
            store.save_file('state.json',body)
            self.assertEqual(len(uploads),2)
            rows['state.json']=(digest,body,False)
            store.save_file('state.json',body)
            self.assertEqual(len(uploads),3)
            with patch.object(store,'ready',return_value=False):
                with self.assertRaises(RuntimeError):store.save_file('state.json',body)


class AsyncTests(unittest.IsolatedAsyncioTestCase):
    async def test_real_bot_and_changed_cogs_start_and_close_without_gateway_login(self):
        from core.universitybot import universitybot
        from cogs.commands.supportqueue import SupportQueue
        from cogs.commands.team_operations import TeamOperations
        bot=universitybot()
        await bot._async_setup_hook()
        try:
            await bot.add_cog(SupportQueue(bot));await bot.add_cog(TeamOperations(bot))
            self.assertIsNotNone(bot.get_cog('SupportQueue'))
            self.assertIsNotNone(bot.get_cog('TeamOperations'))
            await bot.remove_cog('SupportQueue');await bot.remove_cog('TeamOperations')
        finally:await bot.close()

    async def test_guild_write_guard_serializes_two_event_loops(self):
        from utils import team_operations as shifts
        guard=threading.Lock();active=peak=0
        async def work():
            nonlocal active,peak
            async with shifts.lock(555):
                with guard:active+=1;peak=max(peak,active)
                await asyncio.sleep(.005)
                with guard:active-=1
        with ThreadPoolExecutor(max_workers=2) as executor:
            await asyncio.gather(*(asyncio.wrap_future(executor.submit(asyncio.run,work())) for _ in range(8)))
        self.assertEqual(peak,1)

    async def test_bulk_support_settings_equal_individual_reads_and_remain_fresh(self):
        import aiosqlite
        from utils import support_queue as support
        with tempfile.TemporaryDirectory() as directory:
            async with aiosqlite.connect(str(Path(directory)/'support.db')) as db:
                await support.ensure_schema(db)
                await support.save(db,7,enabled=True,volume=51,opening_hours={'0':[]})
                traces=[];await db.set_trace_callback(traces.append)
                values={gid:await support.get(db,gid) for gid in range(1,131)}
                individual=sum(sql.startswith('SELECT * FROM support_queue') for sql in traces)
                traces.clear();bulk=await support.get_many(db,range(1,131))
                self.assertEqual(bulk,values)
                self.assertEqual(individual,130)
                self.assertEqual(sum(sql.startswith('SELECT * FROM support_queue') for sql in traces),1)
                previous=support.settings_epoch()
                await support.save(db,7,enabled=False,volume=19)
                self.assertGreater(support.settings_epoch(),previous)
                self.assertEqual((await support.get_many(db,[7]))[7]['volume'],19)

    async def test_schema_is_initialized_once_and_empty_replacement_is_migrated(self):
        from utils import team_operations as shifts
        with tempfile.TemporaryDirectory() as directory,patch.object(shifts,'DB_PATH',str(Path(directory)/'shifts.db')),patch.object(shifts,'_schema_key',None):
            with patch.object(shifts,'_initialize_schema',wraps=shifts._initialize_schema) as initialize:
                for _ in range(3):
                    async with shifts.connection() as db:
                        self.assertEqual((await (await db.execute('PRAGMA foreign_keys')).fetchone())[0],1)
                        await db.execute('SELECT * FROM shift_sessions')
                self.assertEqual(initialize.call_count,1)
                Path(shifts.DB_PATH).unlink()
                async with shifts.connection() as db:await db.execute('SELECT * FROM shift_sessions')
                self.assertEqual(initialize.call_count,2)

    async def test_support_snapshot_is_discarded_after_settings_save(self):
        from cogs.commands.supportqueue import SupportQueue
        from utils import support_queue as support
        cog=SupportQueue.__new__(SupportQueue)
        cog._locks={};cog._loops={};cog._status={};cog._retry_at={}
        record={'enabled':False,'channel_id':None}
        cog.settings=AsyncMock(return_value=record)
        cog._retire_panel=AsyncMock();cog.cases=SimpleNamespace(reconcile=AsyncMock())
        guild=SimpleNamespace(id=7,get_channel=lambda value:None)
        old=support.settings_epoch()
        with patch.object(support,'waiting',return_value={}),patch.object(support,'opening_state',return_value={'is_open':False}):
            await cog.reconcile(guild,snapshot=(old,record));cog.settings.assert_not_awaited()
            support.invalidate_settings()
            await cog.reconcile(guild,snapshot=(old,record));cog.settings.assert_awaited_once()
            from utils import guild_locale
            with patch.object(guild_locale,'language',return_value='de'):
                await cog.reconcile(guild,snapshot=(support.settings_epoch(),{**record,'language':'en'}))
            self.assertEqual(cog.cases.reconcile.call_args.args[1]['language'],'de')

    async def test_bulk_failure_does_not_kill_support_maintenance(self):
        from cogs.commands.supportqueue import SupportQueue
        from utils import support_queue as support
        from utils import support_cases
        cog=SupportQueue.__new__(SupportQueue)
        cog._connection=object();cog.client=SimpleNamespace(guilds=[SimpleNamespace(id=7)])
        cog.reconcile=AsyncMock()
        with patch.object(support,'get_many',AsyncMock(side_effect=[RuntimeError('offline'),{7:{'enabled':False}}])),patch.object(support_cases,'maintenance_guilds',AsyncMock(return_value=set())):
            await SupportQueue.maintain.coro(cog)
            cog.reconcile.assert_not_awaited()
            await SupportQueue.maintain.coro(cog)
            cog.reconcile.assert_awaited_once()

    async def test_shift_panel_deduplicates_and_rechecks_author_after_failed_partial_edit(self):
        import discord
        from cogs.commands.team_operations import TeamOperations
        from utils import team_operations as shifts,shift_panel
        cog=TeamOperations(SimpleNamespace(user=SimpleNamespace(id=1)))
        self.addCleanup(cog.cog_unload)
        message=SimpleNamespace(author=SimpleNamespace(id=1),edit=AsyncMock())
        partial=SimpleNamespace(edit=AsyncMock())
        channel=SimpleNamespace(id=44,fetch_message=AsyncMock(return_value=message),get_partial_message=Mock(return_value=partial))
        guild=SimpleNamespace(id=7,get_channel_or_thread=lambda value:channel)
        class Cursor:
            async def __aenter__(self):return self
            async def __aexit__(self,*args):pass
            async def fetchone(self):return {'channel_id':44,'message_id':88}
        @asynccontextmanager
        async def connection():yield SimpleNamespace(execute=lambda *args:Cursor())
        value=['initial']
        async def build(*args,**kwargs):return SimpleNamespace(to_components=lambda:list(value),stop=Mock())
        with patch.object(shifts,'connection',connection),patch.object(shifts,'settings',AsyncMock(return_value={})),patch.object(shift_panel,'build_public',build):
            await cog._refresh_shift_panel(guild);await cog._refresh_shift_panel(guild)
            channel.fetch_message.assert_awaited_once();message.edit.assert_awaited_once();partial.edit.assert_not_awaited()
            value[:]=['changed'];await cog._refresh_shift_panel(guild);partial.edit.assert_awaited_once()
            value[:]=['newer'];partial.edit.side_effect=discord.NotFound(SimpleNamespace(status=404,reason='fixture'),'gone')
            await cog._refresh_shift_panel(guild);self.assertNotIn(7,cog._shift_panel_state)
            await cog._refresh_shift_panel(guild);self.assertEqual(channel.fetch_message.await_count,1)
            # The next automatic tick respects backoff. Manual refresh bypasses
            # it and must fetch/recheck ownership before editing again.
            await cog._refresh_shift_panel(guild,force=True);self.assertEqual(channel.fetch_message.await_count,2)

    async def test_presence_burst_shares_one_fresh_read_and_respects_show_status(self):
        from cogs.events.teamlist import TeamList
        from utils import teamlist_store,teamlist_render
        from utils.runtime_faults import Faults
        cog=TeamList.__new__(TeamList);cog._reading={};cog._faults=Faults()
        cog.client=object();guild=SimpleNamespace(id=77)
        before=SimpleNamespace(status='offline');after=SimpleNamespace(status='online',guild=guild)
        release=asyncio.Event()
        @asynccontextmanager
        async def connection():yield object()
        async def get_config(*args):
            await release.wait()
            return {'enabled':True,'channel_id':'99','show_status':False}
        with patch.object(teamlist_store,'connection',connection),patch.object(teamlist_store,'get_config',AsyncMock(side_effect=get_config)) as read,patch.object(teamlist_render,'schedule') as render:
            tasks=[asyncio.create_task(cog.on_presence_update(before,after)) for _ in range(256)]
            await asyncio.sleep(.01);self.assertEqual(read.await_count,1)
            release.set();await asyncio.gather(*tasks);render.assert_not_called()
            read.side_effect=None;read.return_value={'enabled':True,'channel_id':'99','show_status':True}
            await cog.on_presence_update(before,after)
            self.assertEqual(read.await_count,2);render.assert_called_once_with(cog.client,77)

    async def test_shift_http_fault_is_logged_once_then_resets_after_success(self):
        import discord
        from cogs.commands.team_operations import TeamOperations
        from utils import team_operations as shifts,shift_panel
        cog=TeamOperations(SimpleNamespace(user=SimpleNamespace(id=1)))
        self.addCleanup(cog.cog_unload)
        error=discord.Forbidden(SimpleNamespace(status=403,reason='fixture'),{'code':50013,'message':'permissions'})
        message=SimpleNamespace(author=SimpleNamespace(id=1),edit=AsyncMock(side_effect=error))
        channel=SimpleNamespace(id=44,fetch_message=AsyncMock(return_value=message))
        guild=SimpleNamespace(id=7,get_channel_or_thread=lambda value:channel)
        class Cursor:
            async def __aenter__(self):return self
            async def __aexit__(self,*args):pass
            async def fetchone(self):return {'channel_id':44,'message_id':88}
        @asynccontextmanager
        async def connection():yield SimpleNamespace(execute=lambda *args:Cursor())
        async def build(*args,**kwargs):return SimpleNamespace(to_components=lambda:[],stop=Mock())
        with patch.object(shifts,'connection',connection),patch.object(shifts,'settings',AsyncMock(return_value={})),patch.object(shift_panel,'build_public',build),patch('cogs.commands.team_operations.log.warning') as warning:
            for _ in range(3):await cog._refresh_shift_panel(guild,force=True)
            warning.assert_called_once()
            await cog._refresh_shift_panel(guild);self.assertEqual(message.edit.await_count,3)
            message.edit.side_effect=None;await cog._refresh_shift_panel(guild,force=True)
            message.edit.side_effect=error;cog._shift_panel_state.clear()
            await cog._refresh_shift_panel(guild,force=True)
            self.assertEqual(warning.call_count,2)

    async def test_real_shift_components_have_stable_fingerprints(self):
        from utils.shift_panel import PublicShiftPanel
        cog=SimpleNamespace()
        views=[PublicShiftPanel(cog,{'language':'en'},(),guild_id=7) for _ in range(2)]
        try:self.assertEqual(views[0].to_components(),views[1].to_components())
        finally:
            for view in views:view.stop()

    async def test_provider_connections_reuse_but_authorization_and_timeouts_do_not_leak(self):
        import httpx
        from utils import http_clients as clients
        requests=[];created=[];original=httpx.AsyncClient
        def handle(request):requests.append(request);return httpx.Response(200,json={'fixture':True})
        def factory(**kwargs):
            client=original(transport=httpx.MockTransport(handle),**kwargs);created.append(client);return client
        try:
            with patch.object(clients.httpx,'AsyncClient',side_effect=factory):
                async with clients.provider_client('groq',timeout=1) as first,clients.provider_client('groq',timeout=4) as second:
                    await asyncio.gather(first.post('https://provider.invalid/a',headers={'Authorization':'fixture-A'}),second.post('https://provider.invalid/a',headers={'Authorization':'fixture-B'}))
                self.assertEqual(len(created),1)
                self.assertEqual([r.headers['authorization'] for r in requests],['fixture-A','fixture-B'])
                self.assertEqual([r.extensions['timeout']['read'] for r in requests],[1,4])
        finally:await clients.close_provider_clients()
        self.assertTrue(created[0].is_closed)


class VoiceTests(unittest.TestCase):
    def test_guild_diagnostics_do_not_expose_other_servers_voice_totals(self):
        from cogs.commands.supportqueue import SupportQueue
        from utils.voice_traffic import VoiceTraffic
        cog=SupportQueue(SimpleNamespace())
        for gid,size in ((1,100),(2,200)):
            cog._audio_traffic[gid]=VoiceTraffic();cog._audio_traffic[gid].record(size)
        self.assertEqual(cog.diagnostics(1)['voice_traffic']['sent_udp_payload_bytes'],100)
        self.assertEqual(cog.diagnostics(2)['voice_traffic']['sent_udp_payload_bytes'],200)

    def test_only_successful_socket_payloads_are_counted_and_failures_still_propagate(self):
        from utils.voice_traffic import MeteredVoiceState,VoiceTraffic
        traffic=VoiceTraffic();state=MeteredVoiceState.__new__(MeteredVoiceState)
        state.voice_client=SimpleNamespace(traffic=traffic);state.socket=Mock()
        state.send_packet(b'0123456789')
        state.socket.sendall.side_effect=OSError('fixture drop')
        with self.assertRaises(OSError):state.send_packet(b'xxxxx')
        result=traffic.snapshot()
        self.assertEqual((result['sent_packets'],result['sent_udp_payload_bytes'],result['dropped_packets']),(1,10,1))


if __name__=='__main__':unittest.main()
