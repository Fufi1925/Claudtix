"""Absence/shift integration using isolated SQLite databases and fake Discord."""
import os
from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace as NS
import unittest
from unittest.mock import AsyncMock, patch

os.environ['PYTHON_DOTENV_DISABLED'] = '1'
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from utils import absence_store as absence, absence_shifts as bridge, team_operations as shifts, shift_stats


class AbsenceShifts(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.temp = tempfile.TemporaryDirectory(); self.addCleanup(self.temp.cleanup)
        self.enterContext(patch.object(absence, 'DB_PATH', self.temp.name+'/absences.db'))
        self.enterContext(patch.object(shifts, 'DB_PATH', self.temp.name+'/team.db'))
        self.enterContext(patch.object(shifts, 'eligible', AsyncMock(return_value=True)))
        self.clock = self.enterContext(patch('time.time', return_value=1000.0))
        self.guild = NS(id=101)
        self.member = NS(id=202, guild=self.guild)
        self.operations = NS(refresh_panel=AsyncMock())
        self.bot = NS(get_cog=lambda name:self.operations if name=='TeamOperations' else None,
                      get_guild=lambda gid:self.guild if gid==101 else None)
        self.config = absence.DEFAULTS | {'enabled':True,'sync_shifts':True}
        await absence.save_settings(101, self.config, 303)

    async def shift(self, at=1000):
        self.clock.return_value = at
        await shifts.set_shift(self.member, True)
        async with shifts.connection() as db:
            return dict(await (await db.execute('SELECT * FROM shift_sessions WHERE guild_id=101 AND ended_at IS NULL')).fetchone())

    async def leave(self, at=1100, duration='1h'):
        self.clock.return_value = at
        return await absence.start(101, 202, 'Fixture member', 'Away', duration)

    async def back(self, at=1300):
        self.clock.return_value = at
        return await absence.end(101, 202, user_id=202)

    async def current(self):
        return (await shifts.active_shifts(101))[0]

    async def test_check_out_marks_absent_and_return_resumes_the_same_session(self):
        original = await self.shift()
        row = await self.leave()
        await bridge.sync(self.bot, 101)
        current = await self.current()
        self.assertEqual(current['paused_at'], 1100)
        self.assertEqual(current['absence_id'], row['id'])
        self.operations.refresh_panel.assert_awaited_with(self.guild, force=True)
        await self.back(); await bridge.sync(self.bot, 101)
        self.assertIsNone((await self.current())['paused_at'])
        self.clock.return_value = 1500
        data = await shift_stats.statistics(101, 202)
        self.assertEqual(data['current']['id'], original['id'])
        self.assertEqual(data['total_pause_seconds'], 200)
        self.assertEqual(data['total_active_seconds'], 300)
        self.assertIsNone(data['current']['absence_id'])

    async def test_preexisting_manual_break_is_not_resumed(self):
        await self.shift(); self.clock.return_value = 1050
        await shifts.set_pause(101, 202, True)
        await self.leave(); await bridge.sync(self.bot, 101)
        self.assertIsNotNone((await self.current())['absence_id'])
        await self.back(); await bridge.sync(self.bot, 101)
        current = await self.current()
        self.assertEqual(current['paused_at'], 1050)
        self.assertIsNone(current['absence_id'])

    async def test_return_without_previous_shift_never_starts_one(self):
        await self.leave(); await bridge.sync(self.bot, 101)
        await self.back(); await bridge.sync(self.bot, 101)
        self.assertEqual(await shifts.active_shifts(101), [])

    async def test_ended_session_is_not_reopened_or_applied_to_a_new_shift(self):
        old = await self.shift(); await self.leave(); await bridge.sync(self.bot, 101)
        self.clock.return_value = 1200; await shifts.end_shift(101, 202)
        new = await self.shift(1250)
        await self.back(); await bridge.sync(self.bot, 101)
        self.assertNotEqual(old['id'], new['id'])
        self.assertIsNone((await self.current())['paused_at'])

    async def test_new_manual_pause_after_override_is_preserved(self):
        await self.shift(); await self.leave(); await bridge.sync(self.bot, 101)
        self.clock.return_value = 1150; await shifts.set_pause(101, 202, False)
        self.clock.return_value = 1175; await shifts.set_pause(101, 202, True)
        await self.back(); await bridge.sync(self.bot, 101)
        self.assertEqual((await self.current())['paused_at'], 1175)

    async def test_expiry_ends_owned_break_at_planned_return_time(self):
        await self.shift(); await self.leave(duration='1m'); await bridge.sync(self.bot, 101)
        self.clock.return_value = 1170
        self.assertEqual(await absence.expire(101), 1)
        await bridge.sync(self.bot, 101)
        self.assertIsNone((await self.current())['paused_at'])
        data = await shift_stats.statistics(101, 202)
        self.assertEqual(data['total_pause_seconds'], 60)

    async def test_opt_out_leaves_running_shift_untouched(self):
        await absence.save_settings(101, self.config | {'sync_shifts':False}, 303)
        await self.shift(); await self.leave()
        self.assertFalse(await bridge.sync(self.bot, 101))
        await self.back(); self.assertFalse(await bridge.sync(self.bot, 101))
        self.assertIsNone((await self.current())['paused_at'])

    async def test_later_opt_out_does_not_strand_a_previously_owned_break(self):
        await self.shift(); await self.leave(); await bridge.sync(self.bot, 101)
        await absence.save_settings(101, self.config | {'sync_shifts':False}, 303)
        await self.back(); await bridge.sync(self.bot, 101)
        self.assertIsNone((await self.current())['paused_at'])

    async def test_retry_after_failure_is_durable_and_idempotent(self):
        await self.shift(); await self.leave()
        with patch.object(bridge, 'mark_absent', AsyncMock(side_effect=RuntimeError('synthetic outage'))):
            with self.assertRaises(RuntimeError): await bridge.sync(self.bot, 101)
        await bridge.sync(self.bot, 101)
        self.assertFalse(await bridge.sync(self.bot, 101))
        async with shifts.connection() as db:
            self.assertEqual((await (await db.execute('SELECT COUNT(*) FROM shift_breaks')).fetchone())[0], 1)

    async def test_return_before_recovery_records_closed_break_without_repausing(self):
        await self.shift(); await self.leave(); await self.back()
        await bridge.sync(self.bot, 101)
        self.assertIsNone((await self.current())['paused_at'])
        self.clock.return_value = 1500
        data = await shift_stats.statistics(101, 202)
        self.assertEqual(data['total_pause_seconds'], 200)
        self.assertEqual(data['total_active_seconds'], 300)

    async def test_retry_after_shift_commit_does_not_create_a_second_break(self):
        await self.shift(); await self.leave()
        original = bridge.mark_absent
        async def committed_then_failed(row):
            await original(row)
            raise RuntimeError('synthetic lost job acknowledgement')
        with patch.object(bridge, 'mark_absent', committed_then_failed):
            with self.assertRaises(RuntimeError): await bridge.sync(self.bot, 101)
        await bridge.sync(self.bot, 101)
        async with shifts.connection() as db:
            self.assertEqual((await (await db.execute('SELECT COUNT(*) FROM shift_breaks')).fetchone())[0], 1)

    async def test_direct_action_is_not_delayed_by_an_unrelated_pending_backlog(self):
        await self.shift()
        async with absence.connection() as db:
            for i in range(110):
                entry = 'synthetic-' + str(i)
                await db.execute('INSERT INTO absence_entries VALUES(?,?,?,?,?,?,?,?,?)',
                    (entry, '101', str(10000+i), 'Fixture', '', 1050, 5000, None, 'active'))
                await db.execute('INSERT INTO absence_shift_jobs(guild_id,entry_id,event) VALUES(?,?,?)',
                    ('101', entry, 'started'))
            await db.commit()
        row = await self.leave()
        await bridge.sync(self.bot, 101, entry_id=row['id'])
        self.assertEqual((await self.current())['absence_id'], row['id'])
        async with absence.connection() as db:
            self.assertEqual((await (await db.execute('SELECT COUNT(*) FROM absence_shift_jobs WHERE done=0')).fetchone())[0], 110)

    async def test_other_guild_is_untouched(self):
        await self.shift()
        other = NS(id=202, guild=NS(id=999))
        await shifts.set_shift(other, True)
        await self.leave(); await bridge.sync(self.bot, 101)
        self.assertIsNotNone((await self.current())['paused_at'])
        self.assertIsNone((await shifts.active_shifts(999))[0]['paused_at'])

    async def test_stopped_absence_module_still_allows_return_and_resume(self):
        await self.shift(); await self.leave(); await bridge.sync(self.bot, 101)
        await absence.save_settings(101, self.config | {'enabled':False}, 303)
        await self.back(); await bridge.sync(self.bot, 101)
        self.assertIsNone((await self.current())['paused_at'])

    async def test_free_dashboard_setting_is_saved_without_premium(self):
        from api.routes import absences as routes
        payload = routes.Settings(sync_shifts=True)
        with patch.object(routes, 'authorize', AsyncMock(return_value=(self.guild, 303))), \
             patch.object(routes, 'banner_options', AsyncMock(return_value={'banner_customizable':False,'chat_log_customizable':False})), \
             patch.object(routes, 'channels', return_value=[]):
            answer = await routes.save(101, payload, NS(), self.bot)
        self.assertTrue(answer['settings']['sync_shifts'])

    async def test_discord_check_out_updates_shift_before_private_confirmation(self):
        from cogs.commands.absences import Absences
        await self.shift()
        self.guild.name = 'Fixture server'
        self.member.display_name = 'Fixture member'
        self.clock.return_value = 1100
        await absence.save_settings(101, self.config | {'channel_id':'404'}, 303)
        operation, _ = await absence.reserve_panel(101)
        await absence.finish_panel(101, operation, 303, channel_id=404, message_id=505)
        cog = Absences(self.bot); cog.owns = lambda gid:True
        self.addCleanup(cog.persistent.stop)
        cog.deliver = AsyncMock(return_value=[]); cog.deliver_chat = AsyncMock(return_value=[])
        async def confirm(**kwargs):
            self.assertIsNotNone((await self.current())['absence_id'])
        interaction = NS(guild_id=101, guild=self.guild, user=self.member,
                         followup=NS(send=AsyncMock(side_effect=confirm)))
        await cog.start(interaction, 'Fixture absence', '1h', 505, 404)
        interaction.followup.send.assert_awaited_once()
        self.operations.refresh_panel.assert_awaited_with(self.guild, force=True)

    async def test_dashboard_return_resumes_shift_before_response_or_background_dm(self):
        from cogs.commands.absences import Absences
        from api.routes import absences as routes
        from fastapi import BackgroundTasks
        await self.shift(); row = await self.leave(); await bridge.sync(self.bot, 101)
        cog = Absences(self.bot); cog.owns = lambda gid:True
        self.addCleanup(cog.persistent.stop)
        self.bot.get_cog = lambda name:cog if name=='Absences' else self.operations
        self.clock.return_value = 1300
        with patch.object(routes, 'authorize', AsyncMock(return_value=(self.guild, 303))):
            answer = await routes.end(101, row['id'], routes.Action(), NS(), BackgroundTasks(), self.bot)
        self.assertEqual(answer['state'], 'returned')
        self.assertIsNone((await self.current())['paused_at'])


if __name__ == '__main__':
    unittest.main()
