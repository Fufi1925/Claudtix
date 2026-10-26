"""Real logging listeners: no audit/render work for filtered events; recovery stays live."""
import asyncio
import json
import os
from pathlib import Path
import sys
import tempfile
from types import ModuleType, SimpleNamespace
import unittest
from unittest.mock import AsyncMock, Mock, patch

os.environ['PYTHON_DOTENV_DISABLED'] = '1'
BOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BOT))
for name in ('cogs', 'cogs.commands'):
    if name not in sys.modules:
        package = ModuleType(name); package.__path__ = [str(BOT / name.replace('.', '/'))]
        sys.modules[name] = package
import discord
from cogs.commands import logging as logs
from utils.problem_tracker import ProblemTracker


class LoggingEfficiencyTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.enterContext(patch.object(logs, 'CONFIG_FILE', self.directory.name + '/config.json'))
        self.enterContext(patch.object(logs, 'LOGS_DIR', self.directory.name))
        self.cog = logs.Logging(SimpleNamespace(get_cog=lambda name: None))
        self.addAsyncCleanup(self.cog.cog_unload)
        await self.cog._config_task
        self.perms = SimpleNamespace(send_messages=True)
        self.channel = SimpleNamespace(id=20, permissions_for=lambda _: self.perms,
                                       send=AsyncMock(return_value=SimpleNamespace(id=30)))
        self.channels = {}
        self.guild = SimpleNamespace(id=10, me=object(), get_channel=self.channels.get, get_member=lambda _: None)
        self.config = {'log_enabled': {'role_events': True}, 'log_channels': {'role_events': 20}}
        self.cog.config_cache[10] = self.config
        self.cog._get_audit_log = AsyncMock(return_value=None)

    async def test_missing_channel_storm_warns_once_and_does_no_audit_or_render_work(self):
        self.cog._create_modern_embed = Mock(side_effect=AssertionError('unnecessary render'))
        with patch.object(logs.logger, 'warning') as warning:
            # No role attributes beyond guild should even be read on this path.
            for _ in range(1000):
                await self.cog.on_guild_role_create(SimpleNamespace(guild=self.guild))
            warning.assert_called_once()
        self.cog._get_audit_log.assert_not_awaited()
        self.cog._create_modern_embed.assert_not_called()

    async def test_fault_changes_and_recovery_are_immediate(self):
        with patch.object(logs.logger, 'warning') as warning:
            for _ in range(3): self.assertIsNone(await self.cog._log_destination(self.guild, 'role_events'))
            self.channels[20] = self.channel; self.perms.send_messages = False
            for _ in range(3): self.assertIsNone(await self.cog._log_destination(self.guild, 'role_events'))
            self.assertEqual(warning.call_count, 2)
            self.perms.send_messages = True
            self.assertIs((await self.cog._log_destination(self.guild, 'role_events'))[0], self.channel)
            self.channels.clear()
            await self.cog._log_destination(self.guild, 'role_events')
            self.assertEqual(warning.call_count, 3)
            self.config['log_channels']['role_events'] = 21
            await self.cog._log_destination(self.guild, 'role_events')
            self.assertEqual(warning.call_count, 4)

    async def test_disabled_and_ignored_events_never_fetch_audit(self):
        self.channels[20] = self.channel
        self.config['log_enabled']['role_events'] = False
        await self.cog.on_guild_role_create(SimpleNamespace(guild=self.guild))
        self.config['log_enabled']['role_events'] = True
        self.config['ignore_users'] = [40]
        self.assertIsNone(await self.cog._log_destination(self.guild, 'role_events', author_id=40))
        self.config['ignore_channels'] = [50]
        self.assertIsNone(await self.cog._log_destination(self.guild, 'role_events', channel_id=50))
        self.guild.get_member = lambda _: SimpleNamespace(roles=[SimpleNamespace(id=60)])
        self.config['ignore_roles'] = [60]
        self.assertIsNone(await self.cog._log_destination(self.guild, 'role_events', author_id=41))
        self.cog._get_audit_log.assert_not_awaited()

    async def test_moderation_events_are_preserved_when_other_logs_are_disabled(self):
        self.cog.moderation_logs.changed = AsyncMock()
        self.cog.moderation_logs.voice = AsyncMock()
        member = SimpleNamespace(id=40, guild=self.guild, roles=[], nick='same')
        await self.cog.on_member_update(member, member)
        state = SimpleNamespace(channel=None)
        await self.cog.on_voice_state_update(member, state, state)
        self.cog.moderation_logs.changed.assert_awaited_once()
        self.cog.moderation_logs.voice.assert_awaited_once()

    async def test_valid_role_event_still_reads_audit_and_delivers_an_archived_log(self):
        self.channels[20] = self.channel
        self.cog._save_log_entry = AsyncMock()
        role = SimpleNamespace(guild=self.guild, id=50, mention='<@&50>', color=discord.Color.default(), mentionable=False)
        await self.cog.on_guild_role_create(role)
        self.cog._get_audit_log.assert_awaited_once_with(self.guild, discord.AuditLogAction.role_create, 50)
        self.channel.send.assert_awaited_once()
        self.cog._save_log_entry.assert_awaited_once()
        saved = self.cog._save_log_entry.call_args.args
        self.assertEqual(saved[:2], (10, 'role_events'))
        self.assertEqual(saved[2]['message_id'], 30)

    async def test_missing_moderation_channel_skips_removal_audit_but_recovers(self):
        self.config['log_enabled']['member_moderation'] = True
        self.config['log_channels']['member_moderation'] = 20
        self.cog.moderation_logs._classify_removal = AsyncMock(return_value='kick')
        self.assertIsNone(await self.cog.moderation_logs.removed(self.guild, 40))
        self.cog.moderation_logs._classify_removal.assert_not_awaited()
        self.channels[20] = self.channel
        self.assertEqual(await self.cog.moderation_logs.removed(self.guild, 40), 'kick')
        self.cog.moderation_logs._classify_removal.assert_awaited_once()

    async def test_working_departure_channel_still_classifies_kicks_when_moderation_channel_broke(self):
        self.config['log_enabled'].update(member_moderation=True, join_leave_events=True)
        self.config['log_channels'].update(member_moderation=21, join_leave_events=20)
        self.channels[20] = self.channel
        self.cog.moderation_logs._classify_removal = AsyncMock(return_value='kick')
        self.assertEqual(await self.cog.moderation_logs.removed(self.guild, 40), 'kick')
        self.cog.moderation_logs._classify_removal.assert_awaited_once()

    async def test_http_fault_is_deduplicated_without_stopping_delivery_retries(self):
        self.channels[20] = self.channel
        embed = SimpleNamespace(color=0, to_dict=lambda: {})
        self.cog._save_log_entry = AsyncMock()
        self.channel.send.side_effect = discord.Forbidden(SimpleNamespace(status=403, reason='Forbidden'), {'code':50013, 'message':'fixture'})
        with patch.object(logs.logger, 'error') as error:
            for _ in range(4): await self.cog._send_log(self.guild, 'role_events', embed)
            error.assert_called_once()
            self.assertEqual(self.channel.send.await_count, 4)
            self.channel.send.side_effect = None
            self.assertTrue(await self.cog._send_log(self.guild, 'role_events', embed))
            self.cog._save_log_entry.assert_awaited_once()
            self.channel.send.side_effect = discord.NotFound(SimpleNamespace(status=404, reason='Not Found'), {'code':10003, 'message':'fixture'})
            await self.cog._send_log(self.guild, 'role_events', embed)
            self.assertEqual(error.call_count, 2)

    async def test_compact_archive_keeps_every_concurrent_entry(self):
        await asyncio.gather(*(self.cog._save_log_entry(10, 'role_events', {'id': i, 'text': 'ü'}) for i in range(100)))
        archive = next(Path(self.directory.name).glob('10_role_events_*.json'))
        data = json.loads(archive.read_text())
        self.assertEqual(sorted(row['id'] for row in data), list(range(100)))
        self.assertTrue(all(row['text'] == 'ü' for row in data))

    async def test_audit_http_faults_warn_once_then_reset_after_a_success(self):
        self.guild.me = SimpleNamespace(guild_permissions=SimpleNamespace(view_audit_log=True))
        async def failed(**kwargs):
            raise discord.Forbidden(SimpleNamespace(status=403, reason='Forbidden'), {'code':50013, 'message':'fixture'})
            yield  # async iterator, as returned by discord.Guild.audit_logs
        async def succeeded(**kwargs):
            if False: yield
        self.guild.audit_logs = failed
        with patch.object(logs.logger, 'warning') as warning:
            for _ in range(3):
                await logs.Logging._get_audit_log(self.cog, self.guild, discord.AuditLogAction.role_create)
            warning.assert_called_once()
            self.guild.audit_logs = succeeded
            await logs.Logging._get_audit_log(self.cog, self.guild, discord.AuditLogAction.role_create)
            self.guild.audit_logs = failed
            await logs.Logging._get_audit_log(self.cog, self.guild, discord.AuditLogAction.role_create)
            self.assertEqual(warning.call_count, 2)

    def test_problem_tracker_memory_is_bounded_and_tracks_changed_faults(self):
        tracker = ProblemTracker(capacity=2)
        self.assertTrue(tracker.changed(1, 'missing'))
        self.assertFalse(tracker.changed(1, 'missing'))
        self.assertTrue(tracker.changed(1, 'forbidden'))
        tracker.changed(2, 'missing'); tracker.changed(3, 'missing')
        self.assertEqual(len(tracker._states), 2)
        tracker.recover(3)
        self.assertTrue(tracker.changed(3, 'missing'))


if __name__ == '__main__': unittest.main()
