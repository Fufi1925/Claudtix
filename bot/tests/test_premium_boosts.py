"""Isolated boost reward transitions; never load production configuration."""

import asyncio
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import importlib.util
import os
from pathlib import Path
import sys
import tempfile
import types
import unittest
from unittest.mock import AsyncMock, Mock, patch

os.environ["PYTHON_DOTENV_DISABLED"] = "1"
BOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BOT))
utils = types.ModuleType("utils")
utils.__path__ = [str(BOT / "utils")]
sys.modules["utils"] = utils
roles = types.ModuleType("utils.dashboard_roles")
roles.is_tester = lambda uid: False
sys.modules[roles.__name__] = roles
from utils import premium_boosts as boosts, premium_membership as membership


class BoostRewards(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.path = patch.object(membership, "DB_PATH", self.temp.name + "/premium.db")
        self.path.start()
        self.now = int(datetime(2026, 1, 31, 12, tzinfo=timezone.utc).timestamp())
        self.clock = patch.object(boosts.time, "time", side_effect=lambda: self.now)
        self.clock.start()
        boosts.set_launch(True, "999", monetization=True, terms_reviewed=True)
        self.consent = dict(
            version=boosts.VERSION, terms=True, costs=True, immediate=True, holding=True
        )

    def tearDown(self):
        self.clock.stop()
        self.path.stop()
        self.temp.cleanup()

    def order(self, plan="one", user="100"):
        return boosts.create_order(user, plan, self.consent, "de")

    def test_one_boost_activates_account_and_three_server_slots(self):
        order = self.order()
        self.assertFalse(membership.account_status(100)["premium"])
        boosts.observe(100, self.now)
        account = membership.account_status(100)
        self.assertTrue(account["premium"])
        self.assertEqual(account["source"], "boost")
        self.assertEqual(
            datetime.fromtimestamp(account["expires_at"], timezone.utc)
            .date()
            .isoformat(),
            "2026-03-31",
        )
        for guild in (200, 201, 202):
            membership.assign_slot(100, guild)
        self.assertTrue(membership.guild_status(200)["configurable"])
        self.assertIn(200, membership.runtime_guilds()[0])
        with self.assertRaises(ValueError):
            membership.assign_slot(100, 203)
        self.assertIn("100", membership.active_user_ids())
        self.assertEqual(membership.list_accounts()[0]["user_id"], "100")

    def test_early_loss_immediately_removes_runtime_even_with_keep(self):
        self.order()
        since = self.now
        boosts.observe(100, since)
        membership.assign_slot(100, 200)
        self.now += 28 * 86400 - 1
        boosts.observe(100, None, definitive_loss=True)
        self.assertFalse(membership.account_status(100)["premium"])
        self.assertFalse(membership.guild_status(200)["runtime"])
        self.assertNotIn(200, membership.runtime_guilds()[0])
        self.assertIn("revoked", [item["kind"] for item in boosts.pending_notices()])

    def test_loss_at_28_day_boundary_keeps_earned_reward(self):
        self.order()
        boosts.observe(100, self.now)
        self.now += 28 * 86400
        boosts.observe(100, None, definitive_loss=True)
        self.assertEqual(boosts.orders(100)[0]["status"], "qualified")
        self.assertTrue(membership.account_status(100)["premium"])

    def test_expiration_is_hard_even_for_keep_slots(self):
        self.order()
        boosts.observe(100, self.now)
        membership.assign_slot(100, 200)
        self.now = membership.account_status(100)["expires_at"]
        self.assertFalse(membership.guild_status(200)["runtime"])
        self.assertFalse(membership.account_status(100)["premium"])

    def test_existing_admin_access_is_not_removed_by_boost_loss(self):
        self.order()
        boosts.observe(100, self.now)
        membership.grant_custom(100, 90, "admin", "Independent grant")
        self.now += 86400
        boosts.observe(100, None, definitive_loss=True)
        self.assertTrue(membership.account_status(100)["premium"])
        self.assertEqual(membership.account_status(100)["source"], "admin")

    def test_two_boosts_require_initial_and_final_staff_attestation(self):
        order = self.order("two")
        since = self.now
        boosts.observe(100, since)
        self.assertEqual(boosts.orders(100)[0]["status"], "awaiting_manual")
        self.assertFalse(membership.account_status(100)["premium"])
        boosts.manual_decision(order["id"], "999", "approve", both_since=since)
        self.assertTrue(membership.account_status(100)["premium"])
        with self.assertRaises(ValueError):
            boosts.manual_decision(order["id"], "999", "qualify")
        self.now += 28 * 86400
        boosts.observe(100, since)
        self.assertEqual(boosts.orders(100)[0]["status"], "manual_review")
        self.assertFalse(membership.account_status(100)["premium"])
        boosts.manual_decision(order["id"], "999", "qualify")
        self.assertEqual(boosts.orders(100)[0]["status"], "qualified")
        boosts.observe(100, None, definitive_loss=True)
        self.assertTrue(membership.account_status(100)["premium"])

    def test_manual_rejection_cancels_only_boost_access(self):
        order = self.order("two")
        boosts.observe(100, self.now)
        boosts.manual_decision(order["id"], "999", "approve", both_since=self.now)
        boosts.manual_decision(
            order["id"], "999", "reject", note="Second boost removed"
        )
        self.assertFalse(membership.account_status(100)["premium"])

    def test_one_booster_period_cannot_be_redeemed_twice(self):
        first = self.order()
        since = self.now
        boosts.observe(100, since)
        boosts.withdraw(100, first["id"])
        second = self.order()
        boosts.observe(100, since)
        self.assertEqual(boosts.orders(100)[0]["status"], "cancelled")
        self.assertFalse(membership.account_status(100)["premium"])
        self.assertNotEqual(first["id"], second["id"])

    def test_consent_snapshot_and_account_boundary(self):
        with self.assertRaises(ValueError):
            boosts.create_order(100, "one", {}, "de")
        order = self.order()
        receipt = boosts.confirmation(100, order["id"])
        self.assertEqual(receipt["terms"]["version"], boosts.VERSION)
        self.assertTrue(receipt["acceptance"]["checks"]["costs"])
        with self.assertRaises(ValueError):
            boosts.confirmation(200, order["id"])
        with self.assertRaises(ValueError):
            boosts.withdraw(200, order["id"])

    def test_withdrawal_receipt_is_complete_and_unchanged_on_repeat(self):
        order = self.order()
        boosts.observe(100, self.now)
        self.now += 3600
        received = self.now
        result = boosts.withdraw(100, order["id"], " Alex\n@everyone  Beispiel ", "de")
        self.assertEqual(result["status"], "withdrawn")
        self.assertFalse(result["withdrawable"])
        self.assertNotIn("withdrawal_json", result)
        self.assertFalse(membership.account_status(100)["premium"])
        self.now += 60
        boosts.withdraw(100, order["id"], "Someone else", "en")
        receipt = boosts.confirmation(100, order["id"])
        self.assertEqual(receipt["withdrawal"]["received_at"], received)
        text = receipt["withdrawal_receipt"]
        for part in ("Hiermit widerrufe ich", "Alex @everyone Beispiel", order["id"], "100",
                     boosts._local_time(received, True), "Uhr (", "2 Kalendermonate"):
            self.assertIn(part, text)
        self.assertNotIn("Someone else", text)
        self.assertEqual([row["kind"] for row in boosts.pending_notices()].count("withdrawn"), 1)

    def test_withdrawal_stays_available_while_the_contract_runs(self):
        order = self.order()
        since = self.now
        boosts.observe(100, since)
        self.now += 40 * 86400
        boosts.observe(100, since)
        self.assertTrue(boosts.orders(100)[0]["withdrawable"])
        self.assertEqual(boosts.withdraw(100, order["id"])["status"], "withdrawn")

    def test_ended_contract_closes_after_the_period(self):
        order = self.order()
        self.now += 22 * 86400
        boosts.observe(100, None)
        self.assertEqual(boosts.orders(100)[0]["status"], "cancelled")
        self.assertFalse(boosts.orders(100)[0]["withdrawable"])
        with self.assertRaises(ValueError):
            boosts.withdraw(100, order["id"])

    def test_existing_database_gets_the_withdrawal_column(self):
        import sqlite3
        db = sqlite3.connect(":memory:")
        db.create_function("premium_now", 0, lambda: 0)
        db.execute("CREATE TABLE premium_accounts(user_id,granted_at,expires_at,duration_days,source,note,notice_pending,revoked,lifetime)")
        boosts.ensure_schema(db)
        db.execute("ALTER TABLE premium_boost_orders DROP COLUMN withdrawal_json")
        db.execute("INSERT INTO premium_boost_orders(id,user_id,guild_id,plan,boosts,months,status,created_at,language,terms_version,consent_json) VALUES('a','1',1,'one',1,2,'active',1,'de','v','{}')")
        boosts.ensure_schema(db)
        boosts.ensure_schema(db)
        self.assertEqual(db.execute("SELECT id,withdrawal_json FROM premium_boost_orders").fetchall(), [("a", None)])

    def test_immediate_start_is_optional(self):
        self.consent["immediate"] = False
        self.order()
        since = self.now
        boosts.observe(100, since)
        self.assertFalse(membership.account_status(100)["premium"])
        self.now += 14 * 86400
        boosts.observe(100, since)
        self.assertTrue(membership.account_status(100)["premium"])

    def test_concurrent_registration_is_single_and_durable(self):
        membership.ensure()
        with ThreadPoolExecutor(max_workers=4) as pool:
            results = list(pool.map(lambda _: self.order(), range(8)))
        self.assertEqual(len({row["id"] for row in results}), 1)
        self.assertEqual(len(boosts.orders(100)), 1)
        self.assertEqual(len(boosts.pending_notices()), 1)

    def test_reused_boost_and_monitoring_gap_never_invent_continuity(self):
        self.order()
        boosts.observe(100, self.now)
        self.now += 29 * 86400
        boosts.observe(100, None)
        self.assertEqual(boosts.orders(100)[0]["status"], "verification_gap")
        self.assertFalse(membership.account_status(100)["premium"])

    def test_dm_outbox_retries_and_does_not_duplicate_state_change(self):
        self.order()
        since = self.now
        boosts.observe(100, since)
        boosts.observe(100, since)
        rows = boosts.pending_notices()
        self.assertEqual(len(rows), 2)
        boosts.mark_notice(rows[0]["id"], "Forbidden")
        self.assertEqual(len(boosts.pending_notices()), 1)
        self.now += 1800
        self.assertEqual(len(boosts.pending_notices()), 2)
        boosts.mark_notice(rows[0]["id"], "")
        self.assertEqual(len(boosts.pending_notices()), 1)

    def test_export_and_erasure_include_boost_consent_and_outbox(self):
        import os, shutil

        security = types.ModuleType("utils.account_security")
        security.HISTORY_LIMIT = 10
        security.sessions_for = lambda *args, **kwargs: []
        security.erase_subject = lambda uid: 0
        self.enterContext(patch.dict(sys.modules, {"utils.account_security": security}))
        self.enterContext(
            patch.object(utils, "account_security", security, create=True)
        )
        from utils import privacy_erasure as privacy

        self.order()
        boosts.observe(100, self.now)
        self.order(user="200")
        root = Path(self.temp.name) / "private"
        root.mkdir()
        (root / "db").mkdir()
        shutil.copyfile(membership.DB_PATH, root / "db/premium_membership.db")
        old = os.getcwd()
        try:
            os.chdir(root)
            exported = privacy.subject_export("100")
            self.assertIn("premium_boost_orders", str(exported))
            self.assertIn(boosts.VERSION, str(exported))
            privacy.erase_subject("100")
            import sqlite3

            with sqlite3.connect("db/premium_membership.db") as db:
                for table in (
                    "premium_boost_orders",
                    "premium_boost_episodes",
                    "premium_boost_notices",
                ):
                    self.assertEqual(
                        db.execute(
                            f"SELECT COUNT(*) FROM {table} WHERE user_id='100'"
                        ).fetchone()[0],
                        0,
                    )
                self.assertEqual(
                    db.execute(
                        "SELECT COUNT(*) FROM premium_boost_orders WHERE user_id='200'"
                    ).fetchone()[0],
                    1,
                )
        finally:
            os.chdir(old)

    def test_database_backup_preserves_projection_and_receipts(self):
        import sqlite3

        self.order()
        boosts.observe(100, self.now)
        with membership._connect() as source:
            with sqlite3.connect(":memory:") as target:
                source.backup(target)
                self.assertEqual(
                    target.execute("PRAGMA quick_check").fetchone()[0], "ok"
                )
                target.create_function("premium_now", 0, lambda: self.now)
                self.assertEqual(
                    target.execute(
                        "SELECT source FROM premium_effective_accounts WHERE user_id='100'"
                    ).fetchone()[0],
                    "boost",
                )

    def test_completed_rewards_expire_with_a_durable_notice(self):
        self.order()
        boosts.observe(100, self.now)
        self.now += 28 * 86400
        boosts.observe(100, None, definitive_loss=True)
        self.now = membership.account_status(100)["expires_at"]
        self.assertEqual(boosts.expire_due(), ["100"])
        self.assertEqual(boosts.orders(100)[0]["status"], "expired")
        self.assertIn("expired", [row["kind"] for row in boosts.pending_notices()])
        self.assertEqual(boosts.expire_due(), [])

    def test_launch_gate_requires_owner_setup_confirmation(self):
        boosts.set_launch(False, "999")
        with self.assertRaises(ValueError):
            self.order()
        with self.assertRaises(ValueError):
            boosts.set_launch(True, "999", monetization=True)
        boosts.set_launch(True, "999", monetization=True, terms_reviewed=True)
        self.assertTrue(boosts.launch_settings()["enabled"])
        self.order()

    def test_two_boost_attestation_rejects_impossible_start_and_duplicate_approval(
        self,
    ):
        order = self.order("two")
        boosts.observe(100, self.now)
        with self.assertRaises(ValueError):
            boosts.manual_decision(
                order["id"], "999", "approve", both_since=self.now - 1
            )
        boosts.manual_decision(order["id"], "999", "approve", both_since=self.now)
        with self.assertRaises(ValueError):
            boosts.manual_decision(order["id"], "999", "approve", both_since=self.now)


class BoostGatewayAndAPI(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        BoostRewards.setUp(self)
        self.env = patch.dict(
            os.environ,
            {
                "SUPPORT_INVITE_URL": "https://discord.gg/example",
                "DASHBOARD_URL": "https://example.test",
            },
        )
        self.env.start()
        import discord
        from discord.ext import commands

        core = types.ModuleType("core")
        core.Cog = commands.Cog
        sys.modules["core"] = core
        for name in (
            "bot_settings",
            "premium_store",
            "premium_codes_store",
            "feature_audit",
            "feature_gates",
        ):
            module = types.ModuleType("utils." + name)
            sys.modules[module.__name__] = module
        sys.modules["utils.feature_audit"].log_action = AsyncMock()
        sys.modules["utils.feature_gates"].refresh_premium_guilds = AsyncMock()
        roles.is_owner = lambda uid: uid == "999"
        roles.has_permission = lambda uid, key: uid == "888" and key == "premium.manage"
        deps = types.ModuleType("api.dependencies")
        deps.get_bot = lambda: None

        async def run_on_bot_loop(coro):
            return await coro

        deps.run_on_bot_loop = run_on_bot_loop
        sys.modules[deps.__name__] = deps
        # cv2/Panel are real. Stub only public cosmetic emojis, never configuration.
        emojis = types.ModuleType("utils.emoji")
        for name in (
            "NEXT_ALT1",
            "PREMIUM",
            "STAR",
            "UPTIME",
            "ZBOT",
            "ZSAFE",
            "ZWARNING",
        ):
            setattr(emojis, name, "⭐")
        sys.modules[emojis.__name__] = emojis

        def load(name, path):
            spec = importlib.util.spec_from_file_location(name, BOT / path)
            module = importlib.util.module_from_spec(spec)
            sys.modules[name] = module
            spec.loader.exec_module(module)
            return module

        self.route = load("boost_api_test_route", "api/routes/premium.py")
        self.cog_module = load("boost_cog_test", "cogs/events/premium_boosts.py")
        self.cog = self.cog_module.PremiumBoosts.__new__(self.cog_module.PremiumBoosts)
        self.cog._observations = {}
        self.cog._last_checked = {}
        self.cog._delivery_lock = asyncio.Lock()
        self.user = types.SimpleNamespace(id=100, send=AsyncMock())
        self.guild = types.SimpleNamespace(
            id=boosts.HOME_GUILD_ID, fetch_member=AsyncMock()
        )
        self.bot = types.SimpleNamespace(
            get_guild=lambda gid: self.guild,
            is_ready=lambda: True,
            get_user=lambda uid: self.user,
            fetch_user=AsyncMock(return_value=self.user),
            get_cog=lambda name: self.cog,
        )
        self.cog.client = self.bot

    async def asyncTearDown(self):
        self.env.stop()
        BoostRewards.tearDown(self)

    order = BoostRewards.order

    async def test_http_registration_receipt_and_withdrawal_work_end_to_end(self):
        import httpx
        from fastapi import FastAPI

        app = FastAPI()
        app.include_router(self.route.router, prefix="/premium")
        app.dependency_overrides[sys.modules["api.dependencies"].get_bot] = (
            lambda: self.bot
        )
        self.guild.fetch_member.return_value = types.SimpleNamespace(
            premium_since=datetime.fromtimestamp(self.now, timezone.utc)
        )
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://test"
        ) as client:
            response = await client.post(
                "/premium/boosts/orders",
                json=dict(actor="100", plan="one", language="de", consent=self.consent),
            )
            self.assertEqual(response.status_code, 200, response.text)
            order = response.json()["order"]
            self.assertEqual(order["status"], "active")
            self.assertTrue(membership.account_status(100)["premium"])
            response = await client.get(
                f"/premium/boosts/orders/{order['id']}/confirmation?actor=200"
            )
            self.assertEqual(response.status_code, 404)
            response = await client.get(
                f"/premium/boosts/orders/{order['id']}/confirmation?actor=100"
            )
            self.assertEqual(response.json()["acceptance"]["checks"]["immediate"], True)
            response = await client.post(
                f"/premium/boosts/orders/{order['id']}/withdraw",
                json=dict(actor="100", name="Alex", language="en"),
            )
            self.assertEqual(response.status_code, 200, response.text)
            self.assertIn("I hereby withdraw", response.json()["receipt"])
            self.assertEqual(response.json()["withdrawal"]["name"], "Alex")
            self.assertFalse(membership.account_status(100)["premium"])

    async def test_withdrawal_message_carries_the_readable_acknowledgement(self):
        order = self.order()
        await self.cog.send_pending()
        self.user.send.reset_mock()
        boosts.withdraw(100, order["id"], "Alex", "de")
        await self.cog.after_withdrawal()
        await self.cog._receipt_task
        self.user.send.assert_awaited_once()
        attachment = self.user.send.await_args.kwargs["file"]
        self.assertEqual(attachment.filename, f"widerruf-{order['id']}.txt")
        attachment.fp.seek(0)
        text = attachment.fp.read().decode("utf-8-sig")
        self.assertEqual(text, boosts.confirmation(100, order["id"])["withdrawal_receipt"])
        self.assertNotIn("withdrawn", [row["kind"] for row in boosts.pending_notices()])

    async def test_http_two_boost_approval_and_final_verification(self):
        import httpx
        from fastapi import FastAPI

        app = FastAPI()
        app.include_router(self.route.router, prefix="/premium")
        app.dependency_overrides[sys.modules["api.dependencies"].get_bot] = (
            lambda: self.bot
        )
        since = self.now
        self.guild.fetch_member.return_value = types.SimpleNamespace(
            premium_since=datetime.fromtimestamp(since, timezone.utc)
        )
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://test"
        ) as client:
            response = await client.post(
                "/premium/boosts/orders",
                json=dict(actor="100", plan="two", consent=self.consent),
            )
            self.assertEqual(response.status_code, 200, response.text)
            order = response.json()["order"]
            self.assertEqual(order["status"], "awaiting_manual")
            response = await client.post(
                f"/premium/admin/boosts/{order['id']}/decide",
                json=dict(
                    actor="888", action="approve", verified=True, both_since=since
                ),
            )
            self.assertEqual(response.status_code, 200, response.text)
            self.assertTrue(membership.account_status(100)["premium"])
            self.now += 28 * 86400
            boosts.observe(100, since)
            self.assertFalse(membership.account_status(100)["premium"])
            response = await client.post(
                f"/premium/admin/boosts/{order['id']}/decide",
                json=dict(actor="888", action="qualify", verified=True),
            )
            self.assertEqual(response.status_code, 200, response.text)
            self.assertTrue(membership.account_status(100)["premium"])

    async def test_other_guild_boosts_do_not_grant_or_revoke_support_rewards(self):
        self.order()
        before = types.SimpleNamespace(premium_since=None)
        after = types.SimpleNamespace(
            id=100,
            guild=types.SimpleNamespace(id=123),
            premium_since=datetime.fromtimestamp(self.now, timezone.utc),
        )
        await self.cog.on_member_update(before, after)
        self.assertFalse(membership.account_status(100)["premium"])

    async def test_dm_worker_recovers_from_a_temporary_queue_failure(self):
        self.cog.send_pending = AsyncMock(
            side_effect=[RuntimeError("temporary database failure"), None]
        )
        with patch.object(self.cog_module.logger, "exception"):
            await self.cog.deliver()
            await self.cog.deliver()
        self.assertEqual(self.cog.send_pending.await_count, 2)

    async def test_http_failure_never_revokes_or_invents_boost_loss(self):
        import discord

        self.order()
        boosts.observe(100, self.now)
        self.guild.fetch_member.side_effect = discord.HTTPException(
            types.SimpleNamespace(status=503, reason="Unavailable"), "Outage"
        )
        self.assertFalse(await self.cog.check_user(100))
        self.assertTrue(membership.account_status(100)["premium"])

    async def test_live_loss_revokes_and_refreshes_runtime_before_dm(self):
        self.order()
        boosts.observe(100, self.now)
        self.cog.send_pending = AsyncMock()
        before = types.SimpleNamespace(
            id=100,
            guild=self.guild,
            premium_since=datetime.fromtimestamp(self.now, timezone.utc),
        )
        after = types.SimpleNamespace(id=100, guild=self.guild, premium_since=None)
        self.now += 86400
        await self.cog.on_member_update(before, after)
        self.assertFalse(membership.account_status(100)["premium"])
        sys.modules["utils.feature_gates"].refresh_premium_guilds.assert_awaited_once()
        self.cog.send_pending.assert_awaited_once()

    async def test_grant_and_revoke_notifications_are_v2_with_receipt_and_no_pings(
        self,
    ):
        import discord

        self.order()
        boosts.observe(100, self.now)
        self.now += 86400
        boosts.observe(100, None, definitive_loss=True)
        await self.cog.send_pending()
        self.assertEqual(self.user.send.await_count, 3)
        for call in self.user.send.await_args_list:
            self.assertIsInstance(call.kwargs["view"], discord.ui.LayoutView)
            self.assertEqual(call.kwargs["allowed_mentions"].to_dict()["parse"], [])
            self.assertTrue(call.kwargs["file"].filename.endswith(".json"))
        self.assertIn(
            "Boost-Premium beendet",
            str(self.user.send.await_args.kwargs["view"].to_components()),
        )
        self.assertEqual(boosts.pending_notices(), [])
        await self.cog.send_pending()
        self.assertEqual(self.user.send.await_count, 3)

    async def test_closed_dm_keeps_revocation_and_pending_receipt(self):
        import discord

        self.order()
        boosts.observe(100, self.now)
        self.now += 86400
        boosts.observe(100, None, definitive_loss=True)
        self.user.send.side_effect = discord.Forbidden(
            types.SimpleNamespace(status=403, reason="Forbidden"), "Closed DMs"
        )
        await self.cog.send_pending()
        self.assertFalse(membership.account_status(100)["premium"])
        self.assertTrue(boosts.confirmation(100, boosts.orders(100)[0]["id"]))
        self.now += 1800
        self.assertEqual(len(boosts.pending_notices()), 3)

    async def test_actual_api_actor_boundary_and_premium_management_permission(self):
        from fastapi import HTTPException

        with self.assertRaises(HTTPException) as denied:
            await self.route.boost_status("")
        self.assertEqual(denied.exception.status_code, 401)
        order = self.order("two")
        with self.assertRaises(HTTPException) as denied:
            await self.route.admin_boosts("100")
        self.assertEqual(denied.exception.status_code, 403)
        self.assertTrue((await self.route.admin_boosts("888"))["orders"])
        with self.assertRaises(HTTPException):
            await self.route.boost_confirmation(order["id"], "200")
        with self.assertRaises(HTTPException):
            await self.route.boost_launch_settings(
                dict(actor="888", enabled=True, monetization=True, terms_reviewed=True)
            )

    async def test_retired_purchase_urls_never_grant_or_notify(self):
        from fastapi import HTTPException

        for coro in (
            self.route.create_purchase_request(dict(actor="100", duration_days=30)),
            self.route.decide_purchase_request(
                1, dict(actor="999", approve=True), self.bot
            ),
        ):
            with self.assertRaises(HTTPException) as denied:
                await coro
            self.assertEqual(denied.exception.status_code, 410)
        self.assertFalse(membership.account_status(100)["premium"])
        self.user.send.assert_not_awaited()


if __name__ == "__main__":
    unittest.main()
