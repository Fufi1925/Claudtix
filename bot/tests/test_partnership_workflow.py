"""Partnership consent, isolation, restart recovery and real V2 serialization.

All data lives in temporary SQLite databases; Discord is fully mocked.
"""
import asyncio
import json
import os
from pathlib import Path
import sys
import tempfile
import types
import unittest
from unittest.mock import AsyncMock, patch

os.environ["PYTHON_DOTENV_DISABLED"] = "1"
BOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BOT))
for name, directory in (("utils", "utils"), ("api", "api"), ("api.routes", "api/routes")):
    if name not in sys.modules:
        package = types.ModuleType(name)
        package.__path__ = [str(BOT / directory)]
        sys.modules[name] = package

import discord
import httpx
from fastapi import FastAPI
from api.dependencies import get_bot
from api.routes import partnerships as routes
from utils import application_emojis, guild_locale, partnership_delivery as delivery, partnership_store as store

A, B, C = 1558791919444697191, 1562053460227137537, 1562841979165876295
USER_A, USER_B = 1303627964734246944, 1033826242270609449


def fake_guild(gid, owner, name):
    return types.SimpleNamespace(id=gid, owner_id=owner, name=name, text_channels=[],
                                 get_member=lambda _: None, fetch_member=AsyncMock(),
                                 get_channel=lambda _: None)


class PartnershipWorkflowTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.enterContext(patch.object(store, "DB_PATH", self.temp.name + "/partnerships.db"))
        self.enterContext(patch.object(application_emojis, "_cache", return_value={}))
        self.enterContext(patch.dict(os.environ, {"DASHBOARD_URL": "https://dashboard.example.test"}))
        self.a = fake_guild(A, USER_A, "Leipzig RP")
        self.b = fake_guild(B, USER_B, "Hannover RP")
        self.c = fake_guild(C, USER_A, "Other server")
        self.guilds = {A: self.a, B: self.b, C: self.c}
        self.users = {USER_A: types.SimpleNamespace(send=AsyncMock()), USER_B: types.SimpleNamespace(send=AsyncMock())}
        self.bot = types.SimpleNamespace(
            get_guild=self.guilds.get, get_user=self.users.get, fetch_user=AsyncMock(),
            fetch_invite=AsyncMock(return_value=types.SimpleNamespace(guild=self.a)),
        )
        self.enterContext(patch.dict(guild_locale._languages, {A: "de", B: "en"}))
        app = FastAPI()
        app.include_router(routes.router, prefix="/partnerships")
        app.dependency_overrides[get_bot] = lambda: self.bot
        self.client = httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
        self.addAsyncCleanup(self.client.aclose)

    async def enable(self, guild, **changes):
        await store.save_settings(guild.id, store.DEFAULTS | {"enabled": True, "receive_requests": True,
                                  "invite_url": "https://discord.gg/" + str(guild.id)} | changes, guild.owner_id)

    async def prepare(self):
        await self.enable(self.a)
        await self.enable(self.b)
        return await store.create(self.a, self.b, USER_A, "Hello <:partner:123456789012345678>")

    async def test_default_opt_out_and_no_notification_until_valid(self):
        self.assertFalse((await store.settings(B))["receive_requests"])
        await self.enable(self.a)
        with self.assertRaisesRegex(store.Conflict, "target_unavailable"):
            await store.create(self.a, self.b, USER_A, "Hi")
        await self.enable(self.b, receive_requests=False)
        with self.assertRaisesRegex(store.Conflict, "target_unavailable"):
            await store.create(self.a, self.b, USER_A, "Hi")
        self.assertEqual(await store.pending_deliveries(), [])

    async def test_full_consent_and_side_restrictions(self):
        row = await self.prepare()
        rid = row["id"]
        self.assertEqual((await store.overview(B))["attention"], 1)
        for gid, action in ((A, "accept"), (B, "confirm"), (A, "end"), (C, "reject")):
            with self.assertRaises(store.Conflict):
                await store.transition(gid, rid, action, USER_A)
        await store.transition(B, rid, "accept", USER_B)
        self.assertEqual((await store.overview(A))["partners_total"], 0)
        self.assertEqual((await store.overview(A))["attention"], 1)
        await store.transition(A, rid, "confirm", USER_A)
        self.assertEqual((await store.overview(A))["partners_total"], 1)
        self.assertEqual((await store.overview(B))["partners_total"], 1)
        await store.transition(B, rid, "end", USER_B)
        self.assertEqual((await store.overview(A))["partners_total"], 0)
        self.assertEqual([item["action"] for item in (await store.overview(B))["audit"]][:4], ["ended", "active", "accepted", "requested"])

    async def test_concurrent_reverse_requests_and_double_accept(self):
        await self.enable(self.a)
        await self.enable(self.b)
        results = await asyncio.gather(store.create(self.a, self.b, USER_A, "One"), store.create(self.b, self.a, USER_B, "Two"), return_exceptions=True)
        self.assertEqual(sum(isinstance(item, store.Conflict) for item in results), 1)
        row = next(item for item in results if isinstance(item, dict))
        results = await asyncio.gather(*(store.transition(row["target_id"], row["id"], "accept", USER_B) for _ in range(2)), return_exceptions=True)
        self.assertEqual(sum(isinstance(item, store.Conflict) for item in results), 1)

    async def test_closed_pair_cooldown_and_hourly_quota(self):
        row = await self.prepare()
        await store.transition(B, row["id"], "reject", USER_B)
        with self.assertRaisesRegex(store.Conflict, "pair_cooldown"):
            await store.create(self.a, self.b, USER_A, "Again")
        with patch.object(store.time, "time", return_value=row["created_at"] + 86401):
            await store.create(self.a, self.b, USER_A, "After cooldown")
        for i in range(8):
            target = fake_guild(C + i, USER_B, "Target")
            await self.enable(target)
            await store.create(self.a, target, USER_A, "Request")
        await self.enable(fake_guild(C + 99, USER_B, "Last"))
        with self.assertRaisesRegex(store.Conflict, "rate_limit"):
            await store.create(self.a, fake_guild(C + 99, USER_B, "Last"), USER_A, "Over quota")

    async def test_private_data_is_scoped_and_paginated(self):
        await self.prepare()
        outsider = await store.overview(C)
        for key in ("incoming", "outgoing", "partners", "audit", "delivery"):
            self.assertEqual(outsider[key], [])
        own = await store.overview(A, offset=1, limit=1)
        self.assertEqual(len(own["audit"]), 1)
        self.assertEqual(own["outgoing"], [])
        self.assertEqual(own["outgoing_total"], 1)

    async def test_pending_outbox_survives_restart_and_claims_once(self):
        row = await self.prepare()
        store._initialized.discard(store.DB_PATH)
        self.assertEqual(await store.pending_deliveries(), [row["id"]])
        claimed = await asyncio.gather(store.claim_notifications(row["id"]), store.claim_notifications(row["id"]))
        self.assertEqual(sum(map(len, claimed)), 1)
        with patch.object(store.time, "time", return_value=row["created_at"] + 121):
            self.assertEqual(await store.pending_deliveries(), [])
        result = (await store.overview(B))["delivery"][0]
        self.assertEqual(result["status"], "unknown")
        self.assertEqual(result["detail"], "delivery_uncertain")

    async def test_owner_dms_v2_locales_and_channel_notifications(self):
        channel = types.SimpleNamespace(send=AsyncMock())
        self.a.get_channel = lambda _: channel
        await self.enable(self.a, channel_id=str(C))
        await self.enable(self.b)
        row = await store.create(self.a, self.b, USER_A, "hi @everyone <:custom:123456789012345678>")
        await delivery.deliver(self.bot, row["id"])
        english = self.users[USER_B].send.call_args.kwargs["view"]
        payload = json.dumps(english.to_components())
        self.assertIn("New partnership request", payload)
        self.assertNotIn("Neue Partnerschaftsanfrage", payload)
        self.assertNotIn("@everyone", payload)
        self.assertEqual(english.to_components()[0]["type"], 17)
        self.assertTrue(english._university_dm_custom_copy)
        await store.transition(B, row["id"], "accept", USER_B)
        await delivery.deliver(self.bot, row["id"])
        german = json.dumps(self.users[USER_A].send.call_args.kwargs["view"].to_components())
        self.assertIn("Partnerschaft angenommen", german)
        self.assertIn("<:custom:123456789012345678>", german)
        self.assertEqual(channel.send.await_count, 1)
        await delivery.deliver(self.bot, row["id"])
        self.assertEqual(self.users[USER_A].send.await_count, 1)

    async def test_blocked_and_uncertain_dms_do_not_rollback_consent(self):
        row = await self.prepare()
        response = types.SimpleNamespace(status=403, reason="Forbidden")
        self.users[USER_B].send.side_effect = discord.Forbidden(response, "Blocked")
        await delivery.deliver(self.bot, row["id"])
        status = (await store.overview(B))["delivery"][0]
        self.assertEqual((status["status"], status["detail"]), ("failed", "dm_blocked"))
        await store.transition(B, row["id"], "accept", USER_B)
        self.users[USER_B].send.side_effect = TimeoutError()
        await delivery.deliver(self.bot, row["id"])
        state = await store.overview(B)
        self.assertEqual(state["incoming"][0]["state"], "accepted")
        self.assertEqual(state["delivery"][0]["status"], "unknown")

    async def test_api_identity_cannot_be_spoofed_in_body(self):
        row = await self.prepare()
        path = f"/partnerships/{B}/requests/{row['id']}/accept"
        unauthorized = await self.client.post(path, json={"actor": str(USER_B)})
        self.assertEqual(unauthorized.status_code, 401)
        member = types.SimpleNamespace(bot=False, guild_permissions=types.SimpleNamespace(manage_guild=False))
        self.b.get_member = lambda _: member
        denied = await self.client.post(path, json={"actor": str(USER_B)}, headers={"X-Firewall-Actor": str(USER_A)})
        self.assertEqual(denied.status_code, 403)
        self.bot.fetch_invite.return_value = types.SimpleNamespace(guild=self.b)
        allowed = await self.client.post(path, json={"actor": str(USER_A)}, headers={"X-Firewall-Actor": str(USER_B)})
        self.assertEqual(allowed.status_code, 200)
        audit = (await store.overview(B))["audit"][0]
        self.assertEqual(audit["actor_id"], str(USER_B))

    async def test_api_invites_permissions_and_validation(self):
        headers = {"X-Firewall-Actor": str(USER_A)}
        base = f"/partnerships/{A}"
        for value in ("http://127.0.0.1/private", "https://discord.gg/example"):
            self.bot.fetch_invite.return_value = types.SimpleNamespace(guild=self.b)
            result = await self.client.put(base, json=store.DEFAULTS | {"invite_url": value}, headers=headers)
            self.assertEqual(result.status_code, 400)
        self.bot.fetch_invite.return_value = types.SimpleNamespace(guild=self.a)
        result = await self.client.put(base, json=store.DEFAULTS | {"enabled": True, "receive_requests": True, "invite_url": "https://discord.gg/example"}, headers=headers)
        self.assertEqual(result.status_code, 200)
        result = await self.client.post(base + "/requests", json={"target_id": str(A)}, headers=headers)
        self.assertEqual(result.status_code, 409)
        self.assertIn("eigenen Server", result.json()["detail"])
        self.assertEqual((await self.client.post(base + "/requests", json={"target_id": str(B), "message": "x" * 1001}, headers=headers)).status_code, 422)
        self.assertEqual((await self.client.put(base, json=store.DEFAULTS | {"channel_id": str(C)}, headers=headers)).status_code, 400)


if __name__ == "__main__":
    unittest.main()
