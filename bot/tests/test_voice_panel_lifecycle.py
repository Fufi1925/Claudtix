"""Actual Discord callback lifetimes, closed UDP cleanup and verified panels."""
import ast
import asyncio
from contextvars import Context
import copy
from collections import OrderedDict
from contextlib import asynccontextmanager
import errno
import gc
import io
import json
import os
from pathlib import Path
import sqlite3
import sys
import tempfile
from types import SimpleNamespace as NS
import unittest
from unittest.mock import AsyncMock, Mock, patch
import warnings
import weakref

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import discord


class LifecycleTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.folder = tempfile.TemporaryDirectory()
        self.cwd = Path.cwd()
        self.env = patch.dict(os.environ, {'PATH': os.defpath, 'PYTHON_DOTENV_DISABLED': '1', 'DATA_DIR': self.folder.name}, clear=True)
        self.env.start(); os.chdir(self.folder.name); Path('db').mkdir()

    async def asyncTearDown(self):
        os.chdir(self.cwd); self.env.stop(); self.folder.cleanup()

    async def test_real_command_tree_task_survives_gc_and_is_released_on_cancel(self):
        from utils import guild_delivery as delivery, guild_locale as locale, task_lifecycle as tasks
        from discord.app_commands import CommandTree
        loop = asyncio.get_running_loop(); entered = asyncio.Event(); weak = []
        async def call(tree, interaction):
            self.assertEqual(locale.current_guild(), 7)
            weak.append(weakref.ref(asyncio.current_task()))
            entered.set()
            await loop.create_future()  # No outside owner except the callback.
        bot = NS(_run_event=AsyncMock(), http=NS(request=AsyncMock()))
        errors = []; old_handler = loop.get_exception_handler()
        loop.set_exception_handler(lambda _, context: errors.append(context))
        try:
            with patch.object(CommandTree, '_call', call), patch.object(delivery, '_installed', False):
                delivery.install(bot)
                tree = object.__new__(CommandTree); tree.client = NS(loop=loop)
                tree._from_interaction(NS(guild_id=7, channel_id=70, token='synthetic-interaction'))
                await entered.wait(); await asyncio.sleep(0)
                with locale.scope(99):
                    gc.collect(); await asyncio.sleep(0)
                    self.assertEqual(locale.current_guild(), 99)
                    self.assertIsNotNone(weak[0]())
                    weak[0]().cancel()
                    await asyncio.gather(weak[0](), return_exceptions=True)
                    self.assertEqual(locale.current_guild(), 99)
                self.assertFalse(tasks._running)
                self.assertFalse(errors)
        finally:
            loop.set_exception_handler(old_handler)

    def test_foreign_context_generator_close_does_not_overwrite_another_guild(self):
        from utils import guild_locale as locale
        first, second = Context(), Context()
        manager = first.run(lambda: locale.scope(7)); first.run(manager.__enter__)
        second.run(locale._context.set, 99)
        second.run(manager.gen.close)
        self.assertEqual(second.run(locale.current_guild), 99)
        self.assertEqual(first.run(locale.current_guild), 7)
        ordinary = first.run(lambda: locale.scope(8)); first.run(ordinary.__enter__)
        with self.assertRaises(ValueError):
            second.run(ordinary.__exit__, None, None, None)

    async def test_real_voice_poller_cleans_up_closed_socket_and_does_not_retry_it(self):
        from utils.voice_traffic import MeteredVoiceState
        from discord.voice_state import VoiceConnectionState, ConnectionFlowState
        state = object.__new__(MeteredVoiceState)
        state._state = ConnectionFlowState.got_voice_server_update
        state._disconnected = asyncio.Event()
        state.voice_client = NS(reconnect_failed=False)
        state.ws = NS(poll_event=AsyncMock(side_effect=discord.ConnectionClosed(NS(close_code=4014), shard_id=None, code=4014)))
        state.disconnect = AsyncMock()
        with patch.object(VoiceConnectionState, '_potential_reconnect', AsyncMock(side_effect=OSError(errno.EBADF, 'closed UDP socket'))) as reconnect:
            await state._poll_voice_ws(True)
            reconnect.assert_awaited_once()
        state.disconnect.assert_awaited_once()
        self.assertTrue(state.voice_client.reconnect_failed)

    async def test_voice_cancel_and_unrelated_errors_are_not_hidden(self):
        from utils.voice_traffic import MeteredVoiceState
        from discord.voice_state import VoiceConnectionState, ConnectionFlowState
        state = object.__new__(MeteredVoiceState);state._state=ConnectionFlowState.disconnected
        state.voice_client=NS(reconnect_failed=False)
        with patch.object(VoiceConnectionState, '_potential_reconnect', AsyncMock(side_effect=OSError(errno.EBADF, 'already closed'))):
            self.assertFalse(await state._potential_reconnect())
            self.assertFalse(state.voice_client.reconnect_failed)
        for error in (OSError(errno.EINVAL, 'actual bug'), asyncio.CancelledError()):
            with patch.object(VoiceConnectionState, '_potential_reconnect', AsyncMock(side_effect=error)):
                with self.assertRaises(type(error)):
                    await state._potential_reconnect()

    async def test_voice_limit_disconnect_requests_a_delayed_rejoin(self):
        from utils.voice_traffic import MeteredVoiceState
        from discord.voice_state import ConnectionFlowState
        for intentional in (False,True):
            state=object.__new__(MeteredVoiceState);state._state=ConnectionFlowState.connected
            state.voice_client=NS(reconnect_failed=False,disconnect_requested=intentional)
            state.ws=NS(poll_event=AsyncMock(side_effect=discord.ConnectionClosed(NS(close_code=4021),shard_id=None,code=4021)))
            async def disconnect():state._state=ConnectionFlowState.disconnected
            state.disconnect=AsyncMock(side_effect=disconnect)
            await state._poll_voice_ws(True)
            state.disconnect.assert_awaited_once()
            self.assertEqual(state.voice_client.reconnect_failed,not intentional)

    async def test_modal_labels_translate_without_deprecated_property_access(self):
        from utils import dm_delivery as dm
        modal=discord.ui.Modal(title='Enter Verification Code')
        legacy=discord.ui.TextInput(label='Verification Code', placeholder='Enter the 6-character code from the image')
        modern=discord.ui.Label(text='Verification Code',component=discord.ui.TextInput())
        custom=discord.ui.Label(text='Your question',component=discord.ui.TextInput(placeholder='Reason'))
        custom._university_dm_custom_copy=True
        modal.add_item(legacy);modal.add_item(modern);modal.add_item(custom)
        with warnings.catch_warnings():
            warnings.simplefilter('error', DeprecationWarning)
            dm.localize_modal(modal, 'de')
        self.assertEqual(legacy._underlying.label, 'Verifizierungscode')
        self.assertEqual(modern.text, 'Verifizierungscode')
        self.assertEqual(custom.text, 'Your question');self.assertEqual(custom.component.placeholder, 'Reason')

    async def test_verified_unchanged_team_pages_are_not_patched_after_fifteen_minutes(self):
        import aiosqlite
        from test_teamlist import Guild, Bot, GROUPS, Message
        from utils import teamlist_render as render, teamlist_store as store
        from utils import discord_updates
        guild=Guild();config={**store.DEFAULTS,'channel_id':'500','enabled':True,'footer':'Updated {updated}','sections':store.default_sections(),'show_image':False}
        original=Message.edit
        class Component:
            def __init__(self, data):self.data=copy.deepcopy(data)
            def to_dict(self):return self.data
        async def edit(message, **kwargs):
            result=await original(message, **kwargs)
            message.components=[Component(item) for item in kwargs['view'].to_components()]
            message.embeds=[]
            return result
        @asynccontextmanager
        async def admission(_):yield
        render._page_state.clear();now=[100.0]
        with patch.object(Message,'edit',edit),patch.object(discord_updates,'message_update',admission):
            async with aiosqlite.connect('db/teamlist.db') as db:
                db.row_factory=aiosqlite.Row;await store.ensure_schema(db)
                with patch.object(render,'_clock',side_effect=lambda:now[0]):
                    self.assertTrue((await render.publish(Bot(guild),guild,config,GROUPS,db))['ok'])
                    # First fetch of this synthetic transport establishes its
                    # actual wire representation; subsequent checks must skip.
                    now[0]+=901
                    self.assertTrue((await render.publish(Bot(guild),guild,config,GROUPS,db))['ok'])
                    baseline=sum(message.edits for message in guild.channel.messages.values())
                    now[0]+=901
                    self.assertTrue((await render.publish(Bot(guild),guild,config,GROUPS,db))['ok'])
                    self.assertEqual(sum(message.edits for message in guild.channel.messages.values()),baseline)
                    first=next(iter(guild.channel.messages.values()));first.components[0].data={'type':10,'content':'Tampered'}
                    now[0]+=901
                    self.assertTrue((await render.publish(Bot(guild),guild,config,GROUPS,db))['ok'])
                    self.assertEqual(sum(message.edits for message in guild.channel.messages.values()),baseline+1)

    async def test_overlapping_background_writers_stay_below_fixture_channel_bucket(self):
        from utils import discord_updates as updates
        original_sleep=asyncio.sleep;now=[0.0];sent=[]
        async def sleep(delay):
            now[0]+=delay
            await original_sleep(0)
        async def writer():
            async with updates.message_update(42):
                # Synthetic five-edits-per-five-seconds server. No Discord
                # request or claim about all externally chosen limits.
                recent=[stamp for stamp in sent if now[0]-stamp<5]
                self.assertLess(len(recent),5)
                sent.append(now[0])
                await original_sleep(0)
        with patch.object(updates,'_after',OrderedDict()),patch.object(updates,'_clock',side_effect=lambda:now[0]),patch.object(updates.asyncio,'sleep',sleep):
            await asyncio.gather(*(writer() for _ in range(30)))
        self.assertEqual(len(sent),30)

    async def test_nested_update_context_is_reentrant_but_child_tasks_wait(self):
        from utils import discord_updates as updates
        entered=asyncio.Event()
        async def child():
            async with updates.message_update(42):entered.set()
        with patch.object(updates,'_after',OrderedDict()):
            async with updates.message_update(42):
                async with updates.message_update(42):pass
                task=asyncio.create_task(child())
                await asyncio.sleep(0)
                self.assertFalse(entered.is_set())
            await asyncio.wait_for(task,timeout=5)
        self.assertTrue(entered.is_set())

    async def test_actual_http_hook_coordinates_raw_and_prethrottled_edits_but_not_new_messages(self):
        from utils import guild_delivery as delivery, discord_updates as updates, guild_locale
        from discord.http import Route
        clock=[0.0];calls=[];original_sleep=asyncio.sleep
        async def sleep(delay):clock[0]+=delay;await original_sleep(0)
        async def wire(route,**kwargs):calls.append((route.method,clock[0]));return {'id':'700'}
        bot=NS(_run_event=AsyncMock(),http=NS(request=wire),_connection=NS(get_channel=lambda _:NS(guild=NS(id=7))))
        route=Route('PATCH','/channels/{channel_id}/messages/{message_id}',channel_id=42,message_id=700)
        with patch.object(delivery,'_installed',True),patch.object(delivery,'_adapter_installed',True),patch.object(guild_locale,'language',return_value='en'),patch.object(updates,'_after',OrderedDict()),patch.object(updates,'_clock',side_effect=lambda:clock[0]),patch.object(updates.asyncio,'sleep',sleep):
            delivery.install(bot)
            async with updates.message_update(42):
                await bot.http.request(route,json={'content':'First'})
            await bot.http.request(route,json={'content':'Second'})
            await bot.http.request(Route('POST','/channels/{channel_id}/messages',channel_id=42),json={'content':'New support case'})
        calls=[call for call in calls if call[0]!='GET']  # partial edits may read the message once
        self.assertGreaterEqual(calls[1][1]-calls[0][1],2.1)
        self.assertEqual(calls[2][1],calls[1][1])

    async def test_slow_http_attempt_still_leaves_a_gap_before_next_edit(self):
        from utils import discord_updates as updates
        clock=[0.0];original_sleep=asyncio.sleep
        async def sleep(delay):clock[0]+=delay;await original_sleep(0)
        with patch.object(updates,'_after',OrderedDict()),patch.object(updates,'_clock',side_effect=lambda:clock[0]),patch.object(updates.asyncio,'sleep',sleep):
            async with updates.message_update(42):clock[0]=20.0
            async with updates.message_update(42):self.assertGreaterEqual(clock[0],22.1)

    async def test_deleted_shift_reference_is_retired_across_restart_without_erasing_configuration(self):
        from cogs.commands import team_operations as commands
        from utils import team_operations as store
        cog=commands.TeamOperations(NS(user=NS(id=99)));self.addCleanup(cog.cog_unload)
        async with store.connection() as db:
            await db.execute('INSERT INTO shift_panels VALUES(7,70,700)');await db.commit()
        channel=NS(id=70,fetch_message=AsyncMock(side_effect=discord.NotFound(NS(status=404,reason='Not Found'),{'code':10008,'message':'Unknown Message'})))
        guild=NS(id=7,get_channel_or_thread=lambda _:channel)
        async def view(*args,**kwargs):
            result=discord.ui.LayoutView();result.add_item(discord.ui.TextDisplay('Existing shift panel'));return result
        with patch.object(store,'settings',AsyncMock(return_value={})),patch.object(commands.shift_panel,'build_public',side_effect=view):
            self.assertFalse(await cog._refresh_shift_panel(guild))
            restarted=commands.TeamOperations(NS(user=NS(id=99)));self.addCleanup(restarted.cog_unload)
            self.assertFalse(await restarted._refresh_shift_panel(guild,force=True))
        channel.fetch_message.assert_awaited_once()
        async with store.connection() as db:
            row=await (await db.execute('SELECT channel_id,message_id FROM shift_panels WHERE guild_id=7')).fetchone()
            self.assertEqual(tuple(row),(70,0))

    async def test_old_delete_event_does_not_clear_a_newly_published_panel(self):
        from cogs.commands.team_operations import TeamOperations
        from utils import team_operations as store
        cog=TeamOperations(NS(user=NS(id=99)));self.addCleanup(cog.cog_unload)
        async with store.connection() as db:
            await db.execute('INSERT INTO shift_panels VALUES(7,70,701)');await db.commit()
        cog._shift_panel_state[7]=(70,701,'new')
        await cog.on_raw_message_delete(NS(guild_id=7,channel_id=70,message_id=700))
        async with store.connection() as db:
            row=await (await db.execute('SELECT message_id FROM shift_panels WHERE guild_id=7')).fetchone()
            self.assertEqual(row[0],701)
        self.assertEqual(cog._shift_panel_state[7],(70,701,'new'))

    def test_storage_message_only_claims_authority_when_runtime_is_enabled(self):
        from database import runtime
        source=Path(__file__).resolve().parents[1]/'university_bot.py'
        function=next(node for node in ast.parse(source.read_text()).body if isinstance(node,ast.FunctionDef) and node.name=='_prepare_storage')
        storage=NS(is_persistent=lambda:True,prepare=lambda:[],data_dir=lambda:'/fixture/data',looks_mounted=lambda:False)
        namespace={'_load_standalone':lambda _:storage}
        exec(compile(ast.Module(body=[function],type_ignores=[]),'actual-storage-warning','exec'),namespace)
        for enabled in (True,False):
            with patch.object(runtime,'enabled',return_value=enabled),patch('builtins.print') as printed:
                namespace['_prepare_storage']()
                text=' '.join(str(call.args[0]) for call in printed.call_args_list)
                self.assertEqual('WARNING' in text,not enabled)
                self.assertNotIn('Railway',text)


if __name__=='__main__':unittest.main()
