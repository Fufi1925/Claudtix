"""Exercise real shift transactions with a temporary DB and a fake Discord sink.

Run directly with Python. Do not import utils/__init__: it loads production
configuration and storage adapters, which these isolated tests must never touch.
"""

import asyncio
import copy
import importlib.util
import json
import os
from pathlib import Path
import shutil
import sys
import tempfile
import types
import unittest
from unittest.mock import AsyncMock, Mock, patch

import discord

BOT = Path(__file__).resolve().parents[1]
package = types.ModuleType("utils")
package.__path__ = [str(BOT / "utils")]
sys.modules["utils"] = package
for name in (
    "teamlist_store",
    "team_update_store",
    "ai_chat",
    "guild_modules",
    "feature_audit",
    "teamlist_media",
):
    sys.modules["utils." + name] = types.ModuleType("utils." + name)
sys.modules["utils.teamlist_media"].image_url = lambda value: value
deps = types.ModuleType("api.dependencies")
deps.get_bot = lambda: None
deps.run_on_bot_loop = lambda value: value
sys.modules["api.dependencies"] = deps
sys.path.insert(0, str(BOT))

from utils import team_operations as shifts, shift_logs as logs, guild_locale
from utils import operations_store as planning, shift_stats

spec = importlib.util.spec_from_file_location(
    "shift_log_settings_route", BOT / "api/routes/team_tools.py"
)
route = importlib.util.module_from_spec(spec)
spec.loader.exec_module(route)


class ShiftLogs(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        shifts.DB_PATH = str(Path(self.tmp.name) / "shifts.db")
        shifts._schema_lock = asyncio.Lock()
        shifts._locks = {}
        logs._delivery_lock = asyncio.Lock()
        self.guild = types.SimpleNamespace(id=100, me=object())
        self.member = types.SimpleNamespace(id=200, guild=self.guild)
        self.eligible = patch.object(shifts, "eligible", AsyncMock(return_value=True))
        self.eligible.start()
        self.config = copy.deepcopy(shifts.DEFAULTS["shifts"])
        self.config.update(channel_id="400", log_channel_id="500")
        await shifts.save_settings(100, "shifts", self.config, actor_id=300)
        await self.clear()

    async def asyncTearDown(self):
        self.eligible.stop()
        guild_locale._languages.clear()
        self.tmp.cleanup()

    async def clear(self):
        async with shifts.connection() as db:
            await db.execute("DELETE FROM shift_log_events")
            await db.commit()

    async def events(self):
        async with shifts.connection() as db:
            return [
                dict(row)
                for row in await (
                    await db.execute("SELECT * FROM shift_log_events ORDER BY id")
                ).fetchall()
            ]

    async def test_all_transitions_have_correct_times_without_duplicate_events(self):
        with patch.object(shifts.time, "time", return_value=1000):
            self.assertTrue((await shifts.set_shift(self.member, True))[0])
            self.assertFalse((await shifts.set_shift(self.member, True))[0])
        with patch.object(shifts.time, "time", return_value=1060):
            self.assertTrue(await shifts.set_pause(100, 200, True))
            self.assertFalse(await shifts.set_pause(100, 200, True))
        with patch.object(shifts.time, "time", return_value=1120):
            await shifts.set_pause(100, 200, False)
            self.assertFalse(await shifts.set_pause(100, 200, False))
        with patch.object(shifts.time, "time", return_value=1300):
            await shifts.set_shift(self.member, False)
            self.assertFalse((await shifts.set_shift(self.member, False))[0])
        events = await self.events()
        self.assertEqual(
            [e["action"] for e in events],
            ["shift_start", "break_start", "break_end", "shift_end"],
        )
        self.assertEqual([e["occurred_at"] for e in events], [1000, 1060, 1120, 1300])
        data = json.loads(events[-1]["data"])
        self.assertEqual((data["active_seconds"], data["pause_seconds"]), (240, 60))
        self.assertTrue(all(e["channel_id"] == 500 for e in events))

    async def test_automatic_end_closes_break_and_identifies_the_bot(self):
        with patch.object(shifts.time, "time", return_value=1000):
            await shifts.set_shift(self.member, True)
        with patch.object(shifts.time, "time", return_value=1010):
            await shifts.set_pause(100, 200, True)
        with patch.object(shifts.time, "time", return_value=1050):
            await shifts.end_shift(100, 200, reason="role_lost")
        events = await self.events()
        self.assertEqual([e["action"] for e in events][-2:], ["break_end", "shift_end"])
        self.assertEqual(json.loads(events[-2]["data"])["break_seconds"], 40)
        self.assertEqual(json.loads(events[-1]["data"])["actor_id"], "")
        self.assertEqual(
            logs.render(events[-1], "en").title, "Shift ended automatically"
        )
        self.assertEqual(
            logs.render(events[-1], "de").title, "Schicht automatisch beendet"
        )
        self.assertEqual(await shifts.active_shifts(100), [])

    async def test_disabled_by_default_and_legacy_settings_remain_usable(self):
        config = copy.deepcopy(shifts.DEFAULTS["shifts"])
        config.pop("log_channel_id")
        await shifts.save_settings(100, "shifts", config)
        self.assertIsNone((await shifts.settings(100, "shifts"))["log_channel_id"])
        await shifts.set_shift(self.member, True)
        await shifts.set_pause(100, 200, True)
        await shifts.set_shift(self.member, False)
        self.assertEqual(await self.events(), [])

    async def test_planning_is_atomic_and_support_appointments_are_excluded(self):
        with self.assertRaises(RuntimeError):
            async with planning.connection(write=True) as db:
                await planning.create(
                    db, 100, "shift_slot", "300", {"start": 1000, "end": 2000}
                )
                raise RuntimeError("rollback")
        self.assertEqual(await self.events(), [])
        async with planning.connection(write=True) as db:
            slot = await planning.create(
                db, 100, "shift_slot", "300", {"start": 1000, "end": 2000}
            )
            await planning.update(db, slot, "300", status="cancelled")
            await planning.create(
                db, 100, "appointment", "300", {"start": 1000, "end": 2000}
            )
            await planning.create(db, 100, "handover", "200", {"session_id": 9})
            await planning.create(
                db, 100, "absence", "200", {"reason": "private text"}, status="pending"
            )
            await planning.create(db, 100, "probation", "300", {"user_id": "222"})
        events = await self.events()
        self.assertEqual(
            [e["action"] for e in events],
            [
                "shift_slot_create",
                "shift_slot_update",
                "handover_create",
                "absence_create",
                "probation_create",
            ],
        )
        self.assertNotIn("private text", str(events))
        self.assertEqual(json.loads(events[-1]["data"])["member_id"], "222")
        async with shifts.connection() as db:
            self.assertEqual(
                (
                    await (
                        await db.execute("SELECT COUNT(*) FROM operation_items")
                    ).fetchone()
                )[0],
                5,
            )

    async def test_handover_end_uses_the_same_shift_transaction(self):
        await shifts.set_shift(self.member, True)
        async with planning.connection(write=True) as db:
            current = await (
                await db.execute("SELECT * FROM shift_sessions WHERE ended_at IS NULL")
            ).fetchone()
            await shifts._finish_shift(
                db, current, shifts.time.time(), reason="handover"
            )
            await planning.create(
                db, 100, "handover", "200", {"session_id": current["id"]}
            )
        self.assertEqual(
            [e["action"] for e in await self.events()],
            ["shift_start", "shift_end", "handover_create"],
        )

    async def test_booking_statuses_and_cancellations_are_logged(self):
        async with planning.connection(write=True) as db:
            slot = await planning.create(
                db, 100, "shift_slot", "300", {"start": 1000, "end": 2000}
            )
            await db.execute(
                "INSERT INTO operation_bookings(id,guild_id,slot_id,user_id,created_at) VALUES(?,?,?,?,?)",
                ("booking", 100, slot["id"], "200", 1000),
            )
            await planning.audit(db, 100, "200", "booking", "book")
            await db.execute(
                "UPDATE operation_bookings SET status='cancelled' WHERE id='booking'"
            )
            await planning.audit(db, 100, "200", "booking", "booking_cancel")
        events = await self.events()
        self.assertEqual(
            [e["action"] for e in events],
            ["shift_slot_create", "booking_create", "booking_cancel"],
        )
        self.assertEqual(json.loads(events[-2]["data"])["status"], "booked")
        self.assertEqual(json.loads(events[-1]["data"])["status"], "cancelled")
        for event in events:
            for language in ("de", "en"):
                self.assertLessEqual(len(logs.render(event, language).fields), 25)

    async def test_week_archive_logs_once(self):
        from datetime import datetime, timezone

        start = datetime(2026, 10, 12, 10, tzinfo=timezone.utc).timestamp()
        with patch.object(shifts.time, "time", return_value=start):
            await shifts.set_shift(self.member, True)
        with patch.object(shifts.time, "time", return_value=start + 3600):
            await shifts.set_shift(self.member, False)
        now = datetime(2026, 10, 21, 12, tzinfo=timezone.utc).timestamp()
        with patch.object(shifts.time, "time", return_value=now):
            await shift_stats.archive_due(100)
            await shift_stats.archive_due(100)
        self.assertEqual(
            [e["action"] for e in await self.events()].count("week_archive"), 1
        )

    async def test_discord_failures_retry_in_order_without_undoing_shifts(self):
        await shifts.set_shift(self.member, True)
        await shifts.set_pause(100, 200, True)
        channel = Mock(spec=discord.TextChannel)
        channel.permissions_for.return_value = types.SimpleNamespace(
            administrator=False, view_channel=True, send_messages=True, embed_links=True
        )
        channel.send = AsyncMock(side_effect=TimeoutError())
        self.guild.get_channel = lambda channel_id: (
            channel if channel_id == 500 else None
        )
        bot = types.SimpleNamespace(
            guilds=[self.guild],
            get_guild=lambda guild_id: self.guild if guild_id == 100 else None,
        )
        await logs.deliver(bot)
        self.assertEqual(channel.send.await_count, 1)
        self.assertEqual(len(await self.events()), 2)
        self.assertEqual(len(await shifts.active_shifts(100)), 1)
        channel.send.reset_mock()
        await logs.deliver(bot)
        self.assertEqual(channel.send.await_count, 0)
        # Simulate a subsequent delivery cycle after reconnect/backoff.
        async with shifts.connection() as db:
            await db.execute("UPDATE shift_log_events SET next_attempt=0")
            await db.commit()
        channel.send = AsyncMock()
        guild_locale._languages[100] = "de"
        await logs.deliver(bot)
        self.assertEqual(
            [call.kwargs["embed"].title for call in channel.send.await_args_list],
            ["Schicht begonnen", "Pause begonnen"],
        )
        mentions = channel.send.await_args.kwargs["allowed_mentions"]
        self.assertFalse(mentions.everyone or mentions.roles or mentions.users)
        self.assertEqual(await self.events(), [])

    async def test_channel_changes_do_not_send_old_logs_to_the_new_channel(self):
        await shifts.set_shift(self.member, True)
        self.config["log_channel_id"] = None
        await shifts.save_settings(100, "shifts", self.config)
        self.guild.get_channel = Mock(side_effect=AssertionError("old log sent"))
        await logs.deliver(
            types.SimpleNamespace(guilds=[self.guild], get_guild=lambda _: self.guild)
        )
        self.assertEqual(await self.events(), [])

    async def test_other_guilds_do_not_block_or_receive_this_guilds_logs(self):
        other = types.SimpleNamespace(id=999, me=object())
        config = {**self.config, "log_channel_id": "700"}
        await shifts.save_settings(999, "shifts", config)
        await shifts.set_shift(self.member, True)
        channel = Mock(spec=discord.TextChannel)
        channel.permissions_for.return_value = types.SimpleNamespace(administrator=True)
        channel.send = AsyncMock()
        self.guild.get_channel = lambda _: channel
        await logs.deliver(
            types.SimpleNamespace(guilds=[self.guild], get_guild=lambda _: self.guild),
            limit=1,
        )
        self.assertEqual(channel.send.await_count, 1)
        self.assertEqual({e["guild_id"] for e in await self.events()}, {999})

    async def test_pending_logs_follow_the_existing_erasure_workflow(self):
        from utils import privacy_erasure as privacy

        await shifts.set_shift(self.member, True)
        async with shifts.connection() as db:
            await logs.queue(
                db, 100, "shift_start", {"member_id": "201", "actor_id": "300"}
            )
            await db.commit()
        root = Path(self.tmp.name)
        (root / "db").mkdir()
        shutil.copyfile(shifts.DB_PATH, root / "db/team_operations.db")
        original_cwd = os.getcwd()
        original_path = privacy.DB_PATH
        try:
            os.chdir(root)
            privacy.DB_PATH = "db/privacy_erasure.db"
            privacy.ensure(force=True)
            account = types.ModuleType("utils.account_security")
            account.erase_subject = lambda uid: 0
            with patch.dict(sys.modules, {"utils.account_security": account}):
                result = privacy.erase_subject("200")
            self.assertEqual(result["shift_log_events"], 1)
            rows = privacy._export_rows(
                "db/team_operations.db", "shift_log_events", "1=1", ()
            )
            self.assertEqual(len(rows), 1)
            self.assertEqual(json.loads(rows[0]["data"])["member_id"], "201")
        finally:
            os.chdir(original_cwd)
            privacy.DB_PATH = original_path

    async def test_channels_and_permissions_are_validated(self):
        good = Mock(spec=discord.TextChannel)
        good.permissions_for.return_value = types.SimpleNamespace(
            administrator=False,
            view_channel=True,
            send_messages=True,
            embed_links=True,
            read_message_history=True,
        )
        self.guild.get_channel = lambda uid: good if uid in {400, 500} else None
        data = route.validate(self.guild, "shifts", {}, self.config)
        self.assertEqual(data["log_channel_id"], "500")
        self.assertIsNone(
            route.validate(self.guild, "shifts", {"log_channel_id": None}, self.config)[
                "log_channel_id"
            ]
        )
        for invalid in ["999", 500, True, "", "0", "x", "9" * 100]:
            with self.assertRaises(ValueError):
                route.validate(
                    self.guild, "shifts", {"log_channel_id": invalid}, self.config
                )
        good.permissions_for.return_value.embed_links = False
        with self.assertRaisesRegex(ValueError, "Schicht-Log-Kanal"):
            route.validate(self.guild, "shifts", {}, self.config)


if __name__ == "__main__":
    unittest.main()
