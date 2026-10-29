"""Real temporary transactions and private DM transport; no production storage."""
import asyncio
import os
from pathlib import Path
import sys
import tempfile
import types
import unittest
from unittest.mock import AsyncMock, patch

import discord

BOT = Path(__file__).resolve().parents[1]
os.environ["PYTHON_DOTENV_DISABLED"] = "1"
package = types.ModuleType("utils")
package.__path__ = [str(BOT / "utils")]
sys.modules["utils"] = package
for name in ("teamlist_store", "team_update_store"):
    sys.modules["utils." + name] = types.ModuleType("utils." + name)
sys.path.insert(0, str(BOT))
from utils import team_operations as shifts, operations_store as planning
from utils import private_shift_reset as command, shift_logs, dm_preferences

NS = types.SimpleNamespace
OWNER = 111111111111111111


class PrivateShiftResetTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        from utils import maintenance_security, owner_louckup
        self.patches = [
            patch.dict(os.environ, {'OWNER_IDS': str(OWNER), 'MAINTENANCE_OWNER_IDS': str(OWNER), 'MAINTENANCE_CONFIRM_SECRET': 'Synthetic-shift-key-B6v1aP8qL0nD4tM2xJ7rS9', 'OWNER_LOUCKUP_TOTP_SECRET': 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'}),
            patch.object(maintenance_security, 'DB_PATH', str(Path(self.tmp.name) / 'audit.db')),
            patch.object(owner_louckup, 'DB_PATH', str(Path(self.tmp.name) / 'owners.db')),
            patch.object(shifts, "DB_PATH", str(Path(self.tmp.name) / "shifts.db")),
            patch.object(shifts, "_schema_lock", asyncio.Lock()),
            patch.object(shifts, "_locks", {}),
            patch.object(shift_logs, "_delivery_lock", asyncio.Lock()),
            patch.object(dm_preferences, "language", return_value="en"),
        ]
        for p in self.patches:
            p.start()
        self.original_cwd = os.getcwd()
        os.chdir(self.tmp.name)
        self.guild = NS(id=100, name="Test server")
        self.panel = AsyncMock(return_value=True)
        self.bot = NS(get_guild=lambda gid: self.guild if gid == 100 else None,
                      get_cog=lambda name: NS(_refresh_shift_panel=self.panel))

    async def asyncTearDown(self):
        for p in reversed(self.patches):
            p.stop()
        os.chdir(self.original_cwd)
        self.tmp.cleanup()

    def message(self, content=">clear-shift 100", *, uid=OWNER, guild=None, bot=False):
        if content == ">clear-shift 100":
            from utils import maintenance_security, owner_louckup
            import time
            token = maintenance_security.challenge(uid, 100) if str(uid) in maintenance_security.owners() else 'unauthorized'
            code = owner_louckup.totp(owner_louckup.authenticator_key(), int(time.time())//30)
            content += " " + token + " " + code
        return NS(content=content, author=NS(id=uid, bot=bot), guild=guild,
                  channel=NS(send=AsyncMock()))

    async def seed(self):
        async with planning.connection(write=True) as db:
            for gid in (100, 101):
                await db.execute("INSERT INTO team_tool_settings VALUES (?,'shifts',?)", (gid, '{"log_channel_id":"500"}'))
                await db.execute("INSERT INTO shift_panels VALUES (?,400,600)", (gid,))
                await db.execute("INSERT INTO shift_roles VALUES (?,700)", (gid,))
                for uid, end in ((200, None), (201, None), (202, 500)):
                    cur = await db.execute("INSERT INTO shift_sessions(guild_id,user_id,started_at,ended_at) VALUES (?,?,100,?)", (gid, uid, end))
                    if uid != 201:
                        await db.execute("INSERT INTO shift_breaks(session_id,guild_id,user_id,started_at,ended_at) VALUES (?,?,?,150,?)", (cur.lastrowid, gid, uid, end))
                await db.execute("INSERT INTO shift_week_stats VALUES (?,'2026-10-12',200,600,120,1,1,'[]')", (gid,))
                await db.execute("INSERT INTO shift_week_closures VALUES (?,'2026-10-12','2026-10-19','Europe/Berlin',1000)", (gid,))
                await db.execute("INSERT INTO operation_goals VALUES (?,'700',120)", (gid,))
                for kind in ("shift_slot", "handover", "swap", "appointment", "absence", "moderation_case"):
                    item = f"{gid}-{kind}"
                    await db.execute("INSERT INTO operation_items VALUES (?,?,?,'200','open','{}',1,100,100)", (item,gid,kind))
                    await db.execute("INSERT INTO operation_audit(guild_id,actor_id,item_id,action,created_at) VALUES (?,'200',?,'create',100)", (gid,item))
                    if kind in {"shift_slot", "appointment"}:
                        booking = item + "-booking"
                        await db.execute("INSERT INTO operation_bookings VALUES (?,?,?,'200','booked','',100)", (booking,gid,item))
                        await db.execute("INSERT INTO operation_audit(guild_id,actor_id,item_id,action,created_at) VALUES (?,'200',?,'book',100)", (gid,booking))
                await shift_logs.queue(db, gid, "shift_start", {"user_id":"200"})

    async def snapshot(self, gid):
        tables = ("shift_sessions", "shift_breaks", "shift_week_stats", "shift_week_closures", "shift_log_events",
                  "operation_items", "operation_bookings", "operation_audit", "operation_goals",
                  "team_tool_settings", "shift_panels", "shift_roles")
        async with planning.connection() as db:
            return {name: [tuple(r) for r in await (await db.execute(f"SELECT * FROM {name} WHERE guild_id=?", (gid,))).fetchall()]
                    for name in tables}

    async def test_erases_all_shift_records_only_for_target_and_keeps_configuration(self):
        await self.seed()
        before, other = await self.snapshot(100), await self.snapshot(101)
        with patch.object(shift_logs, "queue", AsyncMock()) as queue:
            counts = await shifts.clear_shift_data(100)
            queue.assert_not_awaited()
        self.assertEqual(counts, dict(active=2, paused=1, planning_audit=4, bookings=1, planning=3,
                                     breaks=2, sessions=3, weekly_stats=1, weekly_archives=1, pending_logs=1))
        after = await self.snapshot(100)
        for name in ("shift_sessions", "shift_breaks", "shift_week_stats", "shift_week_closures", "shift_log_events"):
            self.assertEqual(after[name], [], name)
        for name in ("operation_goals", "team_tool_settings", "shift_panels", "shift_roles"):
            self.assertEqual(after[name], before[name], name)
        self.assertEqual({r[2] for r in after["operation_items"]}, {"appointment", "absence", "moderation_case"})
        self.assertEqual(len(after["operation_bookings"]), 1)
        self.assertEqual(len(after["operation_audit"]), 4)
        self.assertEqual(await self.snapshot(101), other)
        await shifts.clear_shift_data(100)  # Repeated execution is harmless.
        self.assertEqual(await self.snapshot(100), after)
        # The reset must not disable future normal shifts or recreate old data.
        member = NS(id=200, guild=self.guild)
        with patch.object(shifts, "eligible", AsyncMock(return_value=True)):
            self.assertTrue((await shifts.set_shift(member, True))[0])
            self.assertTrue(await shifts.set_pause(100, 200, True))
        current = await shifts.active_shifts(100)
        self.assertEqual(len(current), 1)
        self.assertIsNotNone(current[0]["paused_at"])
        self.assertEqual(await self.snapshot(101), other)

    async def test_failure_rolls_back_entire_reset(self):
        await self.seed()
        before = await self.snapshot(100)
        async with shifts.connection() as db:
            await db.execute("CREATE TRIGGER reset_fail BEFORE DELETE ON shift_sessions BEGIN SELECT RAISE(ABORT,'test rollback'); END")
            await db.commit()
        with self.assertRaises(Exception):
            await shifts.clear_shift_data(100)
        self.assertEqual(await self.snapshot(100), before)

    async def test_waits_for_log_delivery_and_guild_mutations(self):
        await self.seed()
        async with shift_logs._delivery_lock:
            task = asyncio.create_task(shifts.clear_shift_data(100))
            await asyncio.sleep(.03)
            self.assertFalse(task.done())
        await task
        async with shifts.lock(100):
            task = asyncio.create_task(shifts.clear_shift_data(100))
            await asyncio.sleep(.03)
            self.assertFalse(task.done())
        await task
        self.assertEqual(await shifts.active_shifts(100), [])

    async def test_access_is_exact_id_and_dm_only_with_no_unauthorized_reply(self):
        with patch.object(shifts, "clear_shift_data", AsyncMock()) as reset:
            for msg in (self.message(uid=1), self.message(uid=1033826242270609449),
                        self.message(guild=self.guild), self.message(bot=True)):
                self.assertTrue(await command.handle_message(msg, self.bot))
                msg.channel.send.assert_not_awaited()
            reset.assert_not_awaited()
        self.panel.assert_not_awaited()

    async def test_rejects_invalid_missing_extra_or_unknown_server_without_mutation(self):
        with patch.object(shifts, "clear_shift_data", AsyncMock()) as reset:
            for content in (">clear-shift", ">clear-shift nope", ">clear-shift 0", ">clear-shift -100",
                            ">clear-shift 100 extra", ">clear-shift 9223372036854775808", ">clear-shift 999"):
                msg = self.message(content)
                self.assertTrue(await command.handle_message(msg, self.bot))
                msg.channel.send.assert_awaited_once()
            reset.assert_not_awaited()

    async def test_real_reset_confirms_in_dm_as_v2_in_both_languages(self):
        for lang in ("en", "de"):
            msg = self.message("  >CLEAR-SHIFT 100  ")
            with patch.object(dm_preferences, "language", return_value=lang):
                self.assertTrue(await command.handle_message(msg, self.bot))
            kwargs = msg.channel.send.await_args.kwargs
            self.assertIsInstance(kwargs["view"], discord.ui.LayoutView)
            payload = str(kwargs["view"].to_components())
            self.assertIn("Schicht-Reset" if lang == "de" else "Shift reset", payload)
            self.assertIn("100", payload)
            self.assertEqual(kwargs["allowed_mentions"].to_dict(), {"parse": []})

    async def test_refresh_failure_after_commit_still_reports_success_privately(self):
        await self.seed()
        self.panel.side_effect = RuntimeError("not public")
        msg = self.message()
        await command.handle_message(msg, self.bot)
        self.assertEqual(await shifts.active_shifts(100), [])
        payload = str(msg.channel.send.await_args.kwargs["view"].to_components())
        self.assertIn("has been deleted", payload)
        self.assertNotIn("not public", payload)

    async def test_failed_reset_never_refreshes_or_claims_success(self):
        msg = self.message()
        with patch.object(shifts, "clear_shift_data", AsyncMock(side_effect=RuntimeError("secret details"))):
            await command.handle_message(msg, self.bot)
        self.panel.assert_not_awaited()
        payload = str(msg.channel.send.await_args.kwargs["view"].to_components())
        self.assertIn("could not be completed", payload)
        self.assertNotIn("secret details", payload)

    async def test_unrelated_messages_and_similar_command_names_are_not_intercepted(self):
        for content in ("hello", "clear-shift 100", ">clear-shifts 100", ">clear-shifted 100"):
            self.assertFalse(await command.handle_message(self.message(content), self.bot))


if __name__ == "__main__":
    unittest.main()
