"""Regression cases from live run b61539a801: empty tests and historic panels."""
import asyncio
from contextlib import nullcontext
import json
import os
from pathlib import Path
import re
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, Mock, patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from utils import self_test_process as process
from utils import system_self_test as checks
os.environ["OWNER_IDS"] = "111111111111111111"
os.environ["SELF_TEST_OWNER_IDS"] = "111111111111111111"


class MemoryTests(unittest.TestCase):
    def test_nested_container_uses_tightest_real_limit_and_preserves_tmpfs_charge(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            membership = root/'membership'
            membership.write_text('0::/service/worker\n')
            for folder,maximum,current in ((root,1024,400),(root/'service',512,480),(root/'service/worker','max',40)):
                folder.mkdir(parents=True,exist_ok=True)
                (folder/'memory.max').write_text(str(maximum))
                (folder/'memory.current').write_text(str(current))
                (folder/'memory.stat').write_text('file 100\nshmem 20\n')
            result = process.memory_snapshot(root,membership)
            self.assertEqual(result,{'limit_bytes':512,'current_bytes':480,'working_bytes':400,'headroom_bytes':112})

    def test_missing_unlimited_or_invalid_limit_is_not_reported_as_zero_free_ram(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            membership = root/'missing'
            for maximum in ('max','0','-1','invalid'):
                (root/'memory.max').write_text(maximum)
                (root/'memory.current').write_text('400')
                (root/'memory.stat').write_text('file 0\n')
                self.assertIsNone(process.memory_snapshot(root,membership)['headroom_bytes'])


class StorageTests(unittest.TestCase):
    def payload(self):
        from database import runtime
        db = runtime.native_connect(':memory:')
        db.executescript('''
            CREATE TABLE anon_log(guild_id INTEGER,channel_id INTEGER,message_id INTEGER);
            CREATE TABLE custom_command_legacy_refs(guild_id INTEGER,channel_id INTEGER,message_id INTEGER,done INTEGER);
            CREATE TABLE todo_send_jobs(guild_id INTEGER,channel_id INTEGER,message_id INTEGER);
            CREATE TABLE ticket_panels(guild_id INTEGER,channel_id INTEGER,message_id INTEGER);
            CREATE TABLE open_tickets(guild_id INTEGER,channel_id INTEGER,closed_at TEXT);
            CREATE TABLE panel_refs(guild_id TEXT,channel_id TEXT,message_id TEXT);
            CREATE TABLE verification_config(guild_id INTEGER,panel_channel_id INTEGER,panel_message_id INTEGER);
            INSERT INTO anon_log VALUES(42,10,100);
            INSERT INTO custom_command_legacy_refs VALUES(42,10,101,1);
            INSERT INTO todo_send_jobs VALUES(42,10,102);
            INSERT INTO ticket_panels VALUES(42,10,103),(99,10,104);
            INSERT INTO open_tickets VALUES(42,11,NULL);
            INSERT INTO panel_refs VALUES('42','10','105');
            INSERT INTO verification_config VALUES(42,10,106);
        ''')
        payload = db.serialize()
        db.close()
        return payload

    def test_panel_inventory_excludes_logs_migration_history_and_delivery_receipts(self):
        from database import runtime
        db = runtime.native_connect(':memory:')
        try:
            db.deserialize(self.payload())
            refs = checks.panel_references(db,'db/fixture.db',42)
        finally:
            db.close()
        self.assertEqual({row['table'] for row in refs},{'ticket_panels','open_tickets','panel_refs','verification_config'})
        self.assertEqual({row['message_id'] for row in refs},{'103',None,'105','106'})
        self.assertTrue(next(row for row in refs if row['table']=='panel_refs')['discovery_only'])

    def test_authoritative_images_are_checked_and_released_one_at_a_time_without_writes(self):
        from database import runtime,store
        payload = self.payload()
        metadata = [(f'db/test{index}.db','digest',len(payload)) for index in range(4)]
        remote = Mock()
        remote.execute.return_value.fetchall.return_value = metadata
        pool = SimpleNamespace(connection=lambda:nullcontext(remote))
        previous = []
        def read(db,rows):
            self.assertEqual(len(rows),1)
            self.assertTrue(all(not item for item in previous),'Previous payload is still retained')
            result = {rows[0][0]:payload}
            previous.append(result)
            return result
        with patch.object(runtime,'enabled',return_value=True),patch.object(store,'pool',return_value=pool), \
                patch.object(store,'ready',return_value=True),patch.object(store,'read_images',side_effect=read) as reader, \
                patch.object(checks,'memory_snapshot',return_value={'headroom_bytes':512*1024*1024}):
            report = checks.storage_audit(42)
        self.assertEqual(reader.call_count,4)
        self.assertEqual([row['status'] for row in report['databases']],['pass']*4)
        self.assertTrue(all(not image for image in previous))
        for call in remote.execute.call_args_list:
            self.assertTrue(call.args[0].startswith(('SET TRANSACTION','SELECT ')))

    def test_oversized_image_is_not_loaded_into_the_live_bot(self):
        from database import runtime,store
        remote = Mock()
        remote.execute.return_value.fetchall.return_value = [('db/large.db','digest',32*1024*1024)]
        with patch.object(runtime,'enabled',return_value=True), \
                patch.object(store,'pool',return_value=SimpleNamespace(connection=lambda:nullcontext(remote))), \
                patch.object(store,'ready',return_value=True),patch.object(store,'read_images') as read:
            report = checks.storage_audit(42)
        read.assert_not_called()
        self.assertEqual(report['databases'][0]['status'],'not_executed')


class AuditTests(unittest.IsolatedAsyncioTestCase):
    def bot(self):
        return SimpleNamespace(cogs={},walk_commands=lambda:[],tree=SimpleNamespace(walk_commands=lambda:[]),is_ready=lambda:True,latency=.1)

    async def test_tests_run_before_storage_and_memory_block_is_explained_once(self):
        order = []
        memory = {'headroom_bytes':12*1024*1024,'limit_bytes':512*1024*1024}
        async def test(path,**kwargs):
            order.append('test')
            return {'file':path.name,'status':'not_executed','resource_limit':'memory_reserve',
                'reason':'64 MiB Startreserve erforderlich','memory_at_start':memory}
        def storage(*args):
            order.append('storage')
            return {'databases':[],'stored_panels':[]}
        with patch.object(checks,'source_inventory',return_value=[]),patch.object(checks,'storage_audit',side_effect=storage), \
                patch.object(checks,'test_files',return_value=[Path('test_a.py'),Path('test_b.py')]), \
                patch.object(checks,'isolated_test',side_effect=test) as isolated:
            report = await checks.run(self.bot(),None,AsyncMock())
        self.assertEqual(order,['test','storage'])
        self.assertEqual(isolated.await_count,1)
        self.assertEqual([row['status'] for row in report['tests']],['not_executed']*2)
        self.assertEqual(report['errors'][0]['error'],'InsufficientMemory')
        self.assertEqual(report['errors'][0]['memory'],memory)

    async def test_low_memory_prevents_spawn_and_includes_numeric_evidence(self):
        memory = {'headroom_bytes':1,'limit_bytes':512*1024*1024}
        with tempfile.TemporaryDirectory() as directory,patch.object(process,'memory_snapshot',return_value=memory), \
                patch.object(process,'spawn') as spawn:
            root = Path(directory)
            result = await process.isolated_process(root,root/'test_fixture.py',checks.CHILD,timeout=1)
        spawn.assert_not_called()
        self.assertEqual(result['status'],'not_executed')
        self.assertEqual(result['memory_at_start'],memory)
        self.assertEqual(result['resource_limit'],'memory_reserve')

    async def test_active_panels_precede_historical_sample_and_dynamic_routes_are_recognized(self):
        import discord
        view = discord.ui.LayoutView(timeout=None)
        view.add_item(discord.ui.ActionRow(discord.ui.Button(label='Test',custom_id='cloudtix:test:123')))
        fetched = []
        async def fetch(mid):
            fetched.append(mid)
            return SimpleNamespace(id=mid,author=SimpleNamespace(id=1),flags=SimpleNamespace(components_v2=True))
        channel = SimpleNamespace(fetch_message=fetch,permissions_for=lambda member:SimpleNamespace(view_channel=True,read_message_history=True,send_messages=True))
        guild = SimpleNamespace(id=42,me=None,get_channel=lambda cid:channel)
        bot = SimpleNamespace(user=SimpleNamespace(id=1),get_cog=lambda name:None,
            _connection=SimpleNamespace(_view_store=SimpleNamespace(_views={},_dynamic_items={re.compile(r'cloudtix:test:\d+'):None})))
        panels = [{'channel_id':'10','message_id':str(100+index),'discovery_only':True} for index in range(200)]
        panels.append({'channel_id':'10','message_id':'5'})
        with patch.object(discord.ui.LayoutView,'from_message',return_value=view):
            results = await checks.panel_audit(bot,guild,panels)
        self.assertEqual(fetched[0],5)
        self.assertEqual(len(fetched),21)
        self.assertEqual(sum(row['status']=='pass' for row in results),21)
        self.assertEqual(sum(row['status']=='not_executed' for row in results),180)
        self.assertTrue(all(not component['action_executed'] for row in results for component in row.get('components',[])))

    async def test_channel_cache_miss_uses_discord_lookup_without_declaring_panel_broken(self):
        guild = SimpleNamespace(id=42,me=None,get_channel=lambda cid:None)
        channel = SimpleNamespace(guild=guild,fetch_message=AsyncMock(return_value=SimpleNamespace(author=SimpleNamespace(id=2))))
        bot = SimpleNamespace(user=SimpleNamespace(id=1),fetch_channel=AsyncMock(return_value=channel))
        results = await checks.panel_audit(bot,guild,[{'channel_id':'10','message_id':'5'}])
        bot.fetch_channel.assert_awaited_once_with(10)
        self.assertEqual(results[0]['reason'],'Nachricht gehört einem anderen Bot')

    async def test_skipped_tests_and_panels_are_not_presented_as_a_complete_success(self):
        from cogs.commands.system_self_test import SystemSelfTest
        report = {'errors':[],'tests':[{'file':'test_a.py','status':'not_executed'}],
            'panels':[{'status':'not_executed'},{'status':'pass'}],
            'storage':{'databases':[{'status':'pass'}]}}
        sent = []
        async def reply(**kwargs):
            if 'file' in kwargs:
                sent.append((str(kwargs['view'].to_components()),json.loads(kwargs['file'].fp.read())))
            return SimpleNamespace(edit=AsyncMock())
        message = SimpleNamespace(author=SimpleNamespace(id=111111111111111111,bot=False),guild=None,reply=reply)
        with patch.object(checks,'run',new=AsyncMock(return_value=report)):
            await SystemSelfTest(self.bot()).run_for(message)
        self.assertIn('Gesamtcheck unvollständig',sent[0][0])
        self.assertIn('geprüfte Panel-Nachrichten: **1**',sent[0][0])
        self.assertIn('**1 nicht ausgeführt**',sent[0][0])
        self.assertEqual(sent[0][1]['tests'][0]['status'],'not_executed')


if __name__=='__main__':
    unittest.main()
