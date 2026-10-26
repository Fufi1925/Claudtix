"""Current native voice queue: reconnects, cleanup, persistence and audio safety."""
import asyncio
from datetime import datetime, timezone
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch

import aiosqlite
import discord
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from cogs.commands import supportqueue as queue
from utils import support_queue as store, support_audio as audio
from dashboard_contracts import assert_contracts


class VoiceChannel:
    @property
    def __class__(self):
        return discord.VoiceChannel

    def __init__(self, guild):
        self.id, self.guild = 500, guild
        self.voice_states = {}

    def permissions_for(self, member):
        return SimpleNamespace(view_channel=False, connect=False, speak=False)


def guild_fixture():
    guild = SimpleNamespace(id=100, me=SimpleNamespace(id=999), voice_client=None)
    channel = VoiceChannel(guild)
    guild.get_channel = lambda ident: channel if ident == channel.id else None
    guild.get_member = lambda ident: SimpleNamespace(bot=True) if ident in (999, 222) else None
    return guild, channel


class QueueTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        store.reset()
        self.guild, self.channel = guild_fixture()
        self.cog = queue.SupportQueue(SimpleNamespace(get_guild=lambda gid: self.guild))
        self.record = {'guild_id':100, 'enabled':True, 'channel_id':500, 'schedule_enabled':False}
        self.cog.settings = AsyncMock(return_value=self.record)
        self.cog.cases.reconcile = AsyncMock()
        self.cog._retire_panel = AsyncMock()
        self.module = patch.object(queue.guild_modules, 'is_enabled', return_value=True)
        self.module.start()

    async def asyncTearDown(self):
        tasks = [task for task in [*self.cog._loops.values(), *self.cog._refresh_tasks.values()]
                 if isinstance(task, asyncio.Task) and task is not asyncio.current_task()]
        for task in tasks: task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        self.module.stop()
        store.reset()

    async def test_voice_states_keep_uncached_humans_and_exclude_bots(self):
        self.channel.voice_states = {999:object(), 222:object(), 111:object(), 333:object()}
        self.assertEqual(queue.humans(self.channel), {111,333})
        self.assertEqual(queue.humans(None), set())

    async def test_empty_maintenance_skips_case_scans_but_voice_and_changes_do_not(self):
        epoch = store.settings_epoch()
        await self.cog.reconcile(self.guild, snapshot=(epoch, self.record, True))
        self.cog.cases.reconcile.assert_not_awaited()
        self.assertEqual(self.cog._status[100]['state'], 'idle')
        # Stored history/owned rooms still receive cleanup and banner upgrades.
        await self.cog.reconcile(self.guild, snapshot=(epoch, self.record, False))
        self.cog.cases.reconcile.assert_awaited_once()
        self.cog.cases.reconcile.reset_mock()
        # Direct voice/event reconciliation never uses the empty poll snapshot.
        await self.cog.reconcile(self.guild)
        self.cog.cases.reconcile.assert_awaited_once()
        self.cog.cases.reconcile.reset_mock()
        store.invalidate_settings()
        await self.cog.reconcile(self.guild, snapshot=(epoch, self.record, True))
        self.cog.cases.reconcile.assert_awaited_once()

    async def test_waiting_member_overrides_empty_case_snapshot(self):
        self.channel.voice_states[111] = object()
        self.cog._play = AsyncMock()
        await self.cog.reconcile(self.guild, snapshot=(store.settings_epoch(), self.record, True))
        self.cog.cases.reconcile.assert_awaited_once()
        self.assertIn(111, store.waiting(100))

    async def test_case_discovery_keeps_closed_history_and_orphaned_rooms(self):
        from utils import support_cases
        with tempfile.TemporaryDirectory() as directory, patch.object(support_cases, 'DB_PATH', str(Path(directory)/'cases.db')):
            await support_cases.setup()
            async with aiosqlite.connect(support_cases.DB_PATH) as db:
                await db.execute("INSERT INTO support_cases(id,guild_id,user_id,created_at,updated_at,status,channel_id) VALUES('closed',100,1,0,0,'closed',500)")
                await db.execute("INSERT INTO support_owned_rooms(channel_id,guild_id,case_id) VALUES(501,200,'old')")
                await db.commit()
            self.assertEqual(await support_cases.maintenance_guilds(), {100, 200})

    async def test_arrivals_share_one_player_and_last_departure_allows_rejoin(self):
        starts = []
        async def play(guild, channel):
            own = asyncio.current_task()
            starts.append(channel.id)
            try: await asyncio.Event().wait()
            finally:
                if self.cog._loops.get(guild.id) is own:
                    self.cog._loops.pop(guild.id, None)
        self.cog._play = play
        for _ in range(3):
            self.channel.voice_states[111] = object()
            await self.cog.reconcile(self.guild)
            await asyncio.sleep(0)
            self.channel.voice_states[333] = object()
            await self.cog.reconcile(self.guild)
            await asyncio.sleep(0)
            self.assertEqual(store.waiting(100).keys(), {111,333})
            self.channel.voice_states.pop(111)
            await self.cog.reconcile(self.guild)
            self.assertIn(100, self.cog._loops)
            self.channel.voice_states.clear()
            await self.cog.reconcile(self.guild)
            self.assertNotIn(100, self.cog._loops)
            self.assertFalse(store.waiting(100))
        self.assertEqual(starts, [500,500,500])
        self.cog.cases.reconcile.assert_awaited()

    async def test_voice_permission_failure_is_reported_and_preserves_newer_task(self):
        self.cog._loops[100] = asyncio.current_task()
        await self.cog._play(self.guild, self.channel)
        self.assertNotIn(100, self.cog._loops)
        self.assertEqual(self.cog._status[100]['state'], 'error')
        self.assertIn('Kanal ansehen', self.cog._status[100]['detail'])
        self.assertIn(100, self.cog._retry_at)
        newer = object()
        self.cog._loops[100] = newer
        await self.cog._play(self.guild, self.channel)
        self.assertIs(self.cog._loops[100], newer)

    async def test_settings_refreshes_are_coalesced_and_can_run_again(self):
        release = asyncio.Event()
        async def refresh(gid): await release.wait()
        self.cog.refresh = AsyncMock(side_effect=refresh)
        for _ in range(5): self.cog.schedule_refresh(100)
        await asyncio.sleep(0)
        self.assertEqual(self.cog.refresh.await_count, 1)
        pending = self.cog._refresh_tasks[100]
        release.set(); await pending
        self.assertNotIn(100, self.cog._refresh_tasks)
        self.cog.schedule_refresh(100)
        await self.cog._refresh_tasks[100]
        self.assertEqual(self.cog.refresh.await_count, 2)

    async def test_real_settings_roundtrip_keeps_fields_on_partial_update(self):
        with tempfile.TemporaryDirectory() as directory:
            async with aiosqlite.connect(Path(directory)/'queue.db') as db:
                await store.ensure_schema(db)
                self.assertFalse((await store.get(db, 100))['enabled'])
                await store.save(db,100,enabled=True,channel_id=500,notify_channel_id=700,
                                 staff_role_id=800,volume=65,language='de')
                changed = await store.save(db,100,staff_role_id=None,greeting='retired')
                self.assertTrue(changed['enabled'])
                self.assertEqual(changed['channel_id'],500)
                self.assertEqual(changed['notify_channel_id'],700)
                self.assertEqual(changed['volume'],65)
                # An old per-module value cannot override the central server language.
                self.assertEqual(changed['language'],'en')
                from utils import guild_locale
                with patch.dict(guild_locale._languages, {100: 'de'}):
                    self.assertEqual((await store.get(db,100))['language'],'de')
                self.assertIsNone(changed['staff_role_id'])
                self.assertNotIn('greeting',changed)


class QueuePolicyTests(unittest.TestCase):
    def test_opening_hours_handle_overnight_and_reject_invalid_times(self):
        hours = store.validate_hours({'0':[{'start':'22:00','end':'02:00'}]})
        record = {'schedule_enabled':True,'timezone':'UTC','opening_hours':hours}
        self.assertTrue(store.opening_state(record,datetime(2026,10,20,1,tzinfo=timezone.utc))['is_open'])
        self.assertFalse(store.opening_state(record,datetime(2026,10,20,3,tzinfo=timezone.utc))['is_open'])
        with self.assertRaises(ValueError): store.validate_hours({'0':[{'start':'29:00','end':'30:00'}]})

    def test_custom_audio_is_guild_scoped_and_requires_current_entitlement(self):
        with tempfile.TemporaryDirectory() as directory, patch.object(audio,'ROOT',Path(directory)):
            metadata = {'id':'a'*32,'actor':'42'}
            path = audio.custom_path(100,metadata)
            path.parent.mkdir();path.write_bytes(b'fixture')
            with patch.object(audio,'premium',return_value=True):
                self.assertEqual(audio.selected(100,{'audio_open':metadata},'open'),path)
                self.assertEqual(audio.selected(101,{'audio_open':metadata},'open'),audio.builtin('open'))
            with patch.object(audio,'premium',return_value=False):
                self.assertEqual(audio.selected(100,{'audio_open':metadata},'open'),audio.builtin('open'))
            self.assertIsNone(audio.custom_path(100,{'id':'../../outside'}))
        for address in ('127.0.0.1','10.0.0.1','169.254.169.254','::1'):
            self.assertFalse(audio.public_address(address))

    def test_current_dashboard_has_saved_settings_hours_and_audio_controls(self):
        assert_contracts([('dashboard/components/dashboard/support-queue-panel.tsx',
            ('api.supportQueue(guildId)','api.supportQueueSave(guildId, draft)',
             'api.supportQueueAudioImport','opening_hours','schedule_enabled','DashboardSaveAction'),())])


if __name__ == '__main__': unittest.main()
