"""Which bot does what: one place decides, and every API area is assigned."""
import asyncio
import importlib
import os
from pathlib import Path
import re
import sqlite3
import sys
import tempfile
from types import SimpleNamespace as NS
import unittest
from unittest.mock import AsyncMock, patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ.setdefault("PYTHON_DOTENV_DISABLED", "1")

from utils import bot_duties as duties, custom_bot_checks as checks, custom_bots as store  # noqa: E402

GUILD, MAIN, CUSTOM = 1300000000000000000, 1100000000000000001, 1100000000000000002


class Duties(unittest.TestCase):
    def setUp(self):
        import time
        self.patches = [patch.object(store, name, value) for name, value in {
            "_cached": {str(GUILD): (str(CUSTOM), time.time() + 60, "run")}, "_cache_valid": True,
            "_cached_at": time.monotonic() + 3600, "_cached_until": time.monotonic() + 3600}.items()]
        for item in self.patches:
            item.start()
            self.addCleanup(item.stop)

    def worker(self):
        return (patch.object(store, "WORKER", True), patch.object(store, "WORKER_GUILD", GUILD), patch.dict(os.environ, CUSTOM_BOT_RUNTIME_ID="run"))

    def test_an_active_custom_bot_leaves_exactly_two_duties_to_the_main_bot(self):
        for duty, main in ((duties.REGULAR, False), (duties.MUSIC, True), (duties.VERIFY_ROLE, True)):
            self.assertIs(duties.responsible(GUILD, MAIN, duty), main, duty)
            self.assertTrue(duties.responsible(GUILD + 1, MAIN, duty))
        a, b, c = self.worker()
        with a, b, c:
            for duty, custom in ((duties.REGULAR, True), (duties.MUSIC, False), (duties.VERIFY_ROLE, False)):
                self.assertIs(duties.responsible(GUILD, CUSTOM, duty), custom, duty)
                self.assertFalse(duties.responsible(GUILD + 1, CUSTOM, duty))

    def test_every_module_has_exactly_one_bot(self):
        from utils.guild_modules import MODULE_KEYS
        for module in MODULE_KEYS:
            duty = duties.for_module(module)
            main = duties.responsible(GUILD, MAIN, duty)
            a, b, c = self.worker()
            with a, b, c:
                custom = duties.responsible(GUILD, CUSTOM, duty)
            self.assertNotEqual(main, custom, module)
            self.assertIs(main, module == "music", module)

    def test_a_switch_closes_one_server_only(self):
        store._cached[str(GUILD + 1)] = ("", 0.0, None)
        reading = patch.object(store, "assignments", return_value={})
        reading.start()
        self.addCleanup(reading.stop)
        store.invalidate(GUILD)
        self.addCleanup(store._unverified.clear)
        self.assertFalse(duties.responsible(GUILD, MAIN, duties.REGULAR))
        self.assertTrue(duties.responsible(GUILD, MAIN, duties.MUSIC))
        self.assertTrue(duties.responsible(GUILD + 1, MAIN, duties.REGULAR))

    def test_duty_follows_into_tasks_and_ends_with_its_scope(self):
        async def run():
            with duties.scope(duties.MUSIC):
                task = asyncio.create_task(asyncio.sleep(0, duties.current()))
                inherited = asyncio.create_task(self.current())
            return await task, await inherited, duties.current()
        self.assertEqual(asyncio.run(run()), ("music", "music", "regular"))

    async def current(self):
        return duties.current()

    def test_central_pages_read_every_server_but_do_not_act_there(self):
        from utils.custom_bot_scope import InactiveGuild, install_http_guard, sees_every_server

        async def run():
            sent = AsyncMock(return_value="ok")
            bot = NS(http=NS(request=sent), user=NS(id=MAIN), _connection=NS(get_channel=lambda _: None))
            install_http_guard(bot)
            route = lambda method: NS(guild_id=GUILD, channel_id=None, method=method, path="/guilds/{guild_id}/roles")
            with duties.all_servers():
                self.assertTrue(sees_every_server())
                self.assertEqual(await bot.http.request(route("GET")), "ok")
                with self.assertRaises(InactiveGuild):
                    await bot.http.request(route("POST"))
            with duties.scope(duties.VERIFY_ROLE):
                self.assertEqual(await bot.http.request(route("PUT")), "ok")
            self.assertFalse(sees_every_server())
        asyncio.run(run())


class ApiAreas(unittest.TestCase):
    def test_every_area_with_a_server_id_is_assigned_once(self):
        source = (ROOT / "api/server.py").read_text()
        prefixes = {name: prefix or "" for name, prefix in re.findall(r'include_router\(\s*(\w+)\.router(?:,\s*prefix="([^"]*)")?', source)}
        self.assertGreater(len(prefixes), 50)
        groups = (duties.API_SERVER, set(duties.API_MAIN), duties.API_CENTRAL)
        unassigned = set()
        for name, prefix in prefixes.items():
            router = importlib.import_module("api.routes." + name.removesuffix("_route")).router
            for route in router.routes:
                path = (prefix + getattr(route, "path", "")).strip("/")
                if "{guild_id" in path or "{guild}" in path:
                    area = path.split("/")[0]
                    if sum(area in group for group in groups) != 1:
                        unassigned.add(area)
        self.assertEqual(unassigned, set(), "Assign these areas in utils/bot_duties.py")


class Phases(unittest.TestCase):
    def row(self, **changes):
        import time
        return {"revoked": 0, "enabled": 0, "active_bot_id": None, "lease_until": time.time() + 60, "status": "main", "token_encrypted": None,
                "application_id": str(CUSTOM), **changes}

    def test_a_grant_or_token_never_looks_active(self):
        self.assertEqual(store.phase(None), "none")
        self.assertEqual(store.phase(self.row()), "granted")
        self.assertEqual(store.phase(self.row(token_encrypted="x")), "ready")
        enabled = dict(enabled=1, token_encrypted="x")
        self.assertEqual(store.phase(self.row(**enabled, status="starting")), "starting")
        self.assertEqual(store.phase(self.row(**enabled, status="active", active_bot_id=str(CUSTOM))), "active")
        self.assertEqual(store.phase(self.row(**enabled, status="starting", active_bot_id=str(CUSTOM))), "starting")
        self.assertEqual(store.phase(self.row(**enabled, status="error")), "error")
        self.assertEqual(store.phase(self.row(token_encrypted="x", active_bot_id=str(CUSTOM))), "returning")
        self.assertEqual(store.phase(self.row(revoked=1, active_bot_id="switching")), "returning")
        self.assertEqual(store.public(self.row(revoked=1))["allowed"], False)


class Checks(unittest.TestCase):
    def test_verification_needs_the_main_bots_role_above_the_verified_role(self):
        class Role:
            def __init__(self, name, position): self.name, self.position = name, position
            def __ge__(self, other): return self.position >= other.position
        roles = {1: Role("Verifiziert", 5), 2: Role("Neu", 9)}
        me = NS(top_role=Role("CloudTIX", 7), guild_permissions=NS(manage_roles=True))
        guild = NS(me=me, get_role=roles.get)
        settings = {"enabled": True, "verified_role_ids": ["1"], "remove_unverified_role": True, "unverified_role_id": None}
        self.assertEqual(checks.check_main_bot(guild, settings)[1]["state"], "ok")
        blocked = checks.check_main_bot(guild, {**settings, "unverified_role_id": "2"})[1]
        self.assertEqual((blocked["state"], blocked["reason"], blocked["names"]), ("blocked", "position", ["Neu"]))
        me.guild_permissions.manage_roles = False
        self.assertEqual(checks.check_main_bot(guild, settings)[1]["reason"], "permission")
        self.assertEqual(checks.check_main_bot(guild, {"enabled": False})[1]["state"], "unused")
        self.assertEqual(checks.check_main_bot(None, settings), [{"key": "main_bot", "state": "blocked"}])

    def test_intents_accept_the_approved_and_the_limited_flag(self):
        self.assertEqual(checks.missing_intents(0), ["presence", "server_members", "message_content"])
        self.assertEqual(checks.missing_intents(1 << 12 | 1 << 14 | 1 << 18), [])
        self.assertEqual(checks.missing_intents(1 << 13 | 1 << 15), ["message_content"])


class Panels(unittest.TestCase):
    def test_only_working_controls_and_real_panels_move(self):
        from utils import custom_bot_panels as panels
        link = [{"type": 17, "components": [{"type": 1, "components": [{"type": 2, "style": 5, "url": "https://x"}]}]}]
        self.assertFalse(panels._usable_controls(link))
        self.assertTrue(panels._usable_controls([{"type": 1, "components": [{"type": 2, "custom_id": "t_close"}]}]))
        self.assertFalse(panels._usable_controls([{"type": 1, "components": [{"type": 2, "custom_id": "t_close", "disabled": True}]}]))
        self.assertFalse(panels._usable_controls([{"type": 1, "components": [{"type": 2, "custom_id": "a" * 32}]}]))

        before = os.getcwd()
        with tempfile.TemporaryDirectory() as folder:
            os.chdir(folder)
            try:
                os.mkdir("db")
                with sqlite3.connect("db/verification.db") as db:
                    db.execute("CREATE TABLE verification_config(guild_id INTEGER,panel_message_id INTEGER,panel_channel_id INTEGER)")
                    db.executemany("INSERT INTO verification_config VALUES(?,?,?)", [(GUILD, 11, 21), (GUILD + 1, 12, 22)])
                with sqlite3.connect("db/giveaways.db") as db:
                    db.execute("CREATE TABLE Giveaway(guild_id INTEGER,message_id INTEGER,channel_id INTEGER,ended INTEGER)")
                    db.executemany("INSERT INTO Giveaway VALUES(?,?,?,?)", [(GUILD, 31, 21, 0), (GUILD, 32, 21, 1)])
                    db.execute("CREATE TABLE giveaway_entries(message_id INTEGER,user_id INTEGER)")
                    db.executemany("INSERT INTO giveaway_entries VALUES(?,?)", [(31, 1), (32, 1)])
                found = panels._references(GUILD)
                self.assertEqual(set(found), {"11", "31"})
                self.assertTrue(found["11"]["display"])
                panels._replace_references("31", "99", found["31"]["places"])
                with sqlite3.connect("db/giveaways.db") as db:
                    self.assertEqual([row[0] for row in db.execute("SELECT message_id FROM giveaway_entries ORDER BY message_id")], [32, 99])
                    self.assertEqual([row[0] for row in db.execute("SELECT message_id FROM Giveaway ORDER BY message_id")], [32, 99])
            finally:
                os.chdir(before)


if __name__ == "__main__":
    unittest.main()
