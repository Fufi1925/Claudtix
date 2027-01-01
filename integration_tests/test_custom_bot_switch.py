"""Custom bots end to end: real bot processes against a local Discord.

    python integration_tests/test_custom_bot_switch.py

Starts the main bot in the hosting profile of production. It starts the custom
bot itself. Needs the bot's requirements, no internet and no credentials.
"""
from __future__ import annotations

import asyncio
import hashlib
import itertools
import json
import os
import re
from pathlib import Path
import secrets
import shutil
import socket
import sqlite3
import sys
import tempfile
import time
import unittest

import httpx

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / "integration_tests"), str(ROOT / "bot")]
from fake_discord import ADMIN, FakeDiscord, FakeLavalink, token_for  # noqa: E402

MAIN, CUSTOM, SECOND = 1100000000000000001, 1100000000000000002, 1100000000000000003
OWNER, ADMINISTRATOR, MEMBER, STRANGER = 1200000000000000001, 1200000000000000002, 1200000000000000003, 1200000000000000004
ONE, TWO = 1300000000000000000, 1310000000000000000
VERIFIED, MAIN_ROLE, CUSTOM_ROLE, ADMIN_ROLE = 41, 42, 43, 44
KEYS = {name: secrets.token_hex(32) for name in ("DASHBOARD_API_KEY", "INTERNAL_ACTOR_SECRET", "CUSTOM_BOT_ENCRYPTION_KEY")}


def rid(guild, kind):
    return guild + kind * 1000


def text_of(message):
    return json.dumps(message or {}, ensure_ascii=False)


class Installation:
    """One host directory. Survives restarts of the main process."""

    def __init__(self, discord):
        self.discord = discord
        self.folder = Path(tempfile.mkdtemp(prefix="cloudtix-e2e-"))
        shutil.copytree(ROOT / "bot", self.folder / "bot", ignore=shutil.ignore_patterns("__pycache__", "db", "tests", "*.db"))
        for name in ("locales", "knowledge"):
            if (ROOT / name).exists():
                shutil.copytree(ROOT / name, self.folder / name)
        with socket.socket() as probe:
            probe.bind(("127.0.0.1", 0))
            self.port = probe.getsockname()[1]
        self.process = None
        self.log = open(self.folder / "main.log", "ab")

    async def start(self):
        env = {"PATH": os.environ["PATH"], "HOME": str(self.folder), "FAKE_DISCORD": self.discord.base, "PYTHON_DOTENV_DISABLED": "1",
               "PYTHONPATH": str(ROOT / "integration_tests/redirect"), "TOKEN": token_for(MAIN), "OWNER_IDS": str(OWNER), "PORT": str(self.port),
               "CLOUDTIX_HOSTING_PROFILE": "wispbyte", "API_HOST": "127.0.0.1", "DATA_DIR": str(self.folder / "data"), "EMOJI_SYNC": "false",
               "NEXTAUTH_URL": "https://cloudtix.invalid", "CLOUDTIX_CPU_REPORT_SECONDS": "0", **KEYS, **getattr(self, "extra", {})}
        self.process = await asyncio.create_subprocess_exec(sys.executable, "university_bot.py", cwd=self.folder / "bot", env=env,
                                                            stdout=self.log, stderr=self.log)

    async def stop(self, kill=False):
        if self.process and self.process.returncode is None:
            self.process.kill() if kill else self.process.terminate()
            await asyncio.wait_for(self.process.wait(), 60)

    def database(self, name):
        for folder in (self.folder / "data/db", self.folder / "bot/db"):
            if (folder / name).exists():
                return sqlite3.connect(folder / name, timeout=10)
        raise AssertionError(name + " does not exist")

    async def api(self, method, path, body=None, actor=ADMINISTRATOR, service="bff", **extra):
        from unittest.mock import patch
        from utils.signed_claims import issue
        content = json.dumps(body).encode() if body is not None else b""
        with patch.dict(os.environ, KEYS):
            target, _, query = ("/api/v1" + path).partition("?")
            claim = issue("INTERNAL_ACTOR_SECRET", "cloudtix:actor:v1", {"actor": str(actor), "service": service, "method": method, "path": target,
                          "query": query, "body": hashlib.sha256(content).hexdigest(), "headers": extra.get("headers", {})})
        async with httpx.AsyncClient(timeout=60, trust_env=False) as client:
            return await client.request(method, f"http://127.0.0.1:{self.port}/api/v1{path}", content=content or None, headers={
                "authorization": "Bearer " + KEYS["DASHBOARD_API_KEY"], "x-cloudtix-actor": claim, "content-type": "application/json"})

    async def until(self, path, condition, timeout=150, **kwargs):
        deadline, last = time.monotonic() + timeout, None
        while time.monotonic() < deadline:
            try:
                response = await self.api("GET", path, **kwargs)
                last = response.json()
                if response.status_code == 200 and condition(last):
                    return last
            except (httpx.HTTPError, ValueError) as error:
                last = repr(error)
            if self.process.returncode is not None:
                break
            await asyncio.sleep(.5)
        raise AssertionError(f"{path} never reached the expected state, last: {str(last)[:700]}\n" + self.tail())

    def tail(self, count=40):
        self.log.flush()
        return "\n".join((self.folder / "main.log").read_text(errors="replace").splitlines()[-count:])


def world():
    discord = FakeDiscord()
    for user, name in ((OWNER, "owner"), (ADMINISTRATOR, "serveradmin"), (MEMBER, "member"), (STRANGER, "stranger")):
        discord.user(user, name)
    discord.bot(MAIN, "CloudTIX")
    discord.bot(CUSTOM, "Nordlicht")
    discord.bot(SECOND, "Polarstern")
    for guild, name in ((ONE, "Server Eins"), (TWO, "Server Zwei")):
        discord.guild(guild, name, OWNER, [
            discord.role(rid(guild, VERIFIED), "Verifiziert", 1), discord.role(rid(guild, MAIN_ROLE), "CloudTIX", 8, ADMIN),
            discord.role(rid(guild, CUSTOM_ROLE), "Eigener Bot", 7, ADMIN), discord.role(rid(guild, ADMIN_ROLE), "Admin", 5, ADMIN)],
            [(guild + 1, "allgemein", 0), (guild + 2, "panel", 0), (guild + 3, "log", 0), (guild + 4, "Musik", 2), (guild + 5, "Tickets", 4)],
            [(OWNER, []), (ADMINISTRATOR, [rid(guild, ADMIN_ROLE)]), (MEMBER, []), (STRANGER, []), (MAIN, [rid(guild, MAIN_ROLE)])])
    return discord


class CustomBotSwitch(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.discord = world()
        self.lavalink = None
        self.speakers = itertools.cycle((ADMINISTRATOR, OWNER))
        await self.discord.start()

    async def asyncTearDown(self):
        for token in (token_for(CUSTOM), token_for(SECOND)):
            self.assertNotIn(token, (self.host.folder / "main.log").read_text(errors="replace"))
        await self.host.stop()
        await self.discord.stop()
        if os.getenv("KEEP_E2E") != "1":
            shutil.rmtree(self.host.folder, ignore_errors=True)
        else:
            print(self.host.folder)

    # ── Helpers ───────────────────────────────────────────────────

    def phase(self, wanted, **kwargs):
        return self.host.until(f"/custom-bot/{ONE}", lambda data: data.get("phase") == wanted, **kwargs)

    async def who_answers(self, guild, content, seconds=4, channel=1):
        """Every bot that posted in the channel after a member's message."""
        since = len(self.discord.calls)
        self.speaker = next(self.speakers)  # Cooldowns count per person.
        await self.discord.say(self.speaker, guild + channel, content)
        await self.discord.until(lambda: self.discord.sent(guild + channel, since), what=f"an answer to {content}")
        await asyncio.sleep(seconds)
        return [int(call["bot"]) for call in self.discord.sent(guild + channel, since)]

    async def who_runs_slash(self, app, guild, name):
        since = len(self.discord.answers)
        iid = await self.discord.slash(app, ADMINISTRATOR, guild, guild + 1, name)
        await self.discord.until(lambda: [a for a in self.discord.answers[since:] if a["interaction"] == iid or a["path"].startswith(f"/interactions/{iid}")], what="an interaction answer")
        await asyncio.sleep(2)
        return [a for a in self.discord.answers[since:] if f"interaction-{iid}" in a["path"]]

    def panels(self, guild):
        return [m for m in self.discord.messages.values() if m["channel_id"] == str(guild + 2)]

    async def setup_verification(self, guild):
        response = await self.host.api("PATCH", f"/verify/{guild}", {"enabled": True, "verification_channel_id": str(guild + 2),
            "verified_role_ids": [str(rid(guild, VERIFIED))], "verified_role_id": str(rid(guild, VERIFIED)), "log_channel_id": str(guild + 3)})
        self.assertEqual(response.status_code, 200, response.text)
        response = await self.host.api("POST", f"/verify/{guild}/panel", {})
        self.assertEqual(response.status_code, 200, response.text)

    async def verify_member(self, guild):
        """What the website sends after Discord's OAuth page."""
        since = len(self.discord.calls)
        response = await self.host.api("POST", "/verify/oauth/complete", {"guild_id": str(guild), "guilds": [],
            "user": {"id": str(MEMBER), "username": "member"}, "oauth_scope": "identify guilds"}, service="oauth")
        self.assertEqual(response.json().get("status"), "success", response.text)
        await asyncio.sleep(3)
        roles = self.discord.made("PUT", f"/guilds/{guild}/members/{MEMBER}/roles/{rid(guild, VERIFIED)}", since)
        return [int(c["bot"]) for c in roles], [int(c["bot"]) for c in self.discord.sent(guild + 3, since)]

    async def started(self, *, activated=True, before=lambda: asyncio.sleep(0)):
        """Both servers verified and, if wanted, the first one on its custom bot."""
        self.host = Installation(self.discord)
        if self.lavalink:
            self.host.extra = {"LAVALINK_HOST": f"http://127.0.0.1:{self.lavalink.port}", "LAVALINK_PASSWORD": "only-for-this-test", "LAVALINK_SECURE": "false"}
        await self.host.start()
        await self.host.until(f"/verify/{TWO}", lambda data: data.get("guild_name") and data.get("text_defaults"), timeout=40)
        await self.settled()
        await self.setup_verification(ONE)
        await self.setup_verification(TWO)
        await before()
        if activated:
            await self.discord.join(ONE, CUSTOM, [rid(ONE, CUSTOM_ROLE)])
            for method, path, body, actor in (("POST", "/admin/custom-bots", {"guild_id": str(ONE)}, OWNER),
                                              ("POST", f"/custom-bot/{ONE}/token", {"token": token_for(CUSTOM)}, ADMINISTRATOR),
                                              ("POST", f"/custom-bot/{ONE}/activate", {}, ADMINISTRATOR)):
                response = await self.host.api(method, path, body, actor=actor)
                self.assertEqual(response.status_code, 200, response.text)
            await self.phase("active", timeout=60)

    async def settled(self):
        """The gateway session is complete and the supervisor runs."""
        await self.discord.until(lambda: self.discord.commands.get(str(MAIN), {}).get(None), what="the main bot's slash commands")

    async def regular_work(self, custom):
        """The same command and the same dashboard action on both servers."""
        self.assertEqual(await self.who_answers(ONE, ">ping"), [custom])
        self.assertEqual(await self.who_answers(TWO, ">ping"), [MAIN])
        for guild, bot in ((ONE, custom), (TWO, MAIN)):
            panel = self.panels(guild)
            self.assertEqual([int(m["author"]["id"]) for m in panel], [bot])
            self.assertIn(f"/api/verify/start?guild={guild}", text_of(panel[0]))
            with self.host.database("verification.db") as db:
                self.assertEqual(str(db.execute("SELECT panel_message_id FROM verification_config WHERE guild_id=?", (guild,)).fetchone()[0]), panel[0]["id"])
            since = len(self.discord.calls)
            response = await self.host.api("POST", f"/verify/{guild}/panel", {})
            self.assertEqual(response.status_code, 200, response.text)
            await asyncio.sleep(1)
            edits = [c for c in self.discord.calls[since:] if c["method"] in ("PATCH", "POST") and c["path"].startswith(f"/channels/{guild + 2}/messages")]
            self.assertEqual({int(c["bot"]) for c in edits}, {bot})
            self.assertEqual(len(self.panels(guild)), 1)

    async def test_grant_checks_and_switch(self):
        await self.started(activated=False)
        discord, host = self.discord, self.host
        self.assertEqual([int(m["author"]["id"]) for m in self.panels(ONE)], [MAIN])
        self.assertFalse((await host.api("GET", f"/custom-bot/{ONE}")).json()["allowed"])
        self.assertEqual((await host.api("POST", f"/custom-bot/{ONE}/token", {"token": token_for(CUSTOM)})).status_code, 403)
        self.assertEqual((await host.api("POST", "/admin/custom-bots", {"guild_id": str(ONE)})).status_code, 403)
        found = (await host.api("GET", "/admin/custom-bots/servers?query=eins", actor=OWNER)).json()
        self.assertEqual([item["id"] for item in found["servers"]], [str(ONE)])
        self.assertEqual((await host.api("POST", "/admin/custom-bots", {"guild_id": str(ONE)}, actor=OWNER)).json()["phase"], "granted")
        for member in (MEMBER, STRANGER):
            self.assertFalse((await host.api("GET", f"/custom-bot/{ONE}", actor=member)).json()["allowed"])
            for path in ("token", "check", "activate", "deactivate"):
                self.assertEqual((await host.api("POST", f"/custom-bot/{ONE}/{path}", {"token": "x"}, actor=member)).status_code, 403)
        # A grant alone changes nothing.
        self.assertEqual(await self.who_answers(ONE, ">ping"), [MAIN])

        for token, code in (("short", "token_format"), (token_for(999999999999999999), "invalid_token"), (token_for(MAIN), "main_bot_token")):
            response = await host.api("POST", f"/custom-bot/{ONE}/token", {"token": token})
            self.assertEqual((response.status_code, response.json()["detail"]["code"]), (400, code))
            self.assertNotIn(token, response.text)
        saved = await host.api("POST", f"/custom-bot/{ONE}/token", {"token": token_for(CUSTOM)})
        self.assertEqual((saved.json()["phase"], saved.json()["bot_name"]), ("ready", "Nordlicht"))
        self.assertNotIn(token_for(CUSTOM), saved.text)
        refused = await host.api("POST", f"/custom-bot/{ONE}/activate", {})
        self.assertEqual((refused.status_code, refused.json()["detail"]["code"]), (409, "not_ready"))
        states = {item["key"]: item["state"] for item in refused.json()["detail"]["checks"]}
        self.assertEqual((states["membership"], states["permissions"]), ("blocked", "waiting"))
        # On the server, but only with a few rights and without an intent.
        custom_role = next(r for r in discord.guilds[str(ONE)]["roles"] if r["name"] == "Eigener Bot")
        custom_role["permissions"] = str(1 << 10 | 1 << 11)
        discord.flags[str(CUSTOM)] = 1 << 12 | 1 << 14
        await discord.join(ONE, CUSTOM, [rid(ONE, CUSTOM_ROLE)])
        checks = {item["key"]: item for item in (await host.api("POST", f"/custom-bot/{ONE}/check", {})).json()["checks"]}
        self.assertEqual(checks["intents"]["names"], ["message_content"])
        self.assertIn("manage_roles", checks["permissions"]["names"])
        self.assertNotIn("send_messages", checks["permissions"]["names"])
        self.assertEqual(checks["verify_roles"]["state"], "ok")
        self.assertEqual((await host.api("POST", f"/custom-bot/{ONE}/activate", {})).status_code, 409)
        self.assertEqual(await self.who_answers(ONE, ">ping"), [MAIN])
        custom_role["permissions"] = str(ADMIN)
        discord.flags[str(CUSTOM)] = 1 << 12 | 1 << 14 | 1 << 18
        self.assertTrue((await host.api("POST", f"/custom-bot/{ONE}/check", {})).json()["passed"])

        self.assertEqual((await host.api("POST", f"/custom-bot/{ONE}/activate", {})).json()["phase"], "starting")
        self.assertEqual(await self.who_answers(ONE, ">ping", seconds=1), [MAIN])
        state = await self.phase("active", timeout=240)
        self.assertEqual(json.loads(state["panel_report"]), {"moved": 1, "failed": 0, "skipped": 0})


    async def test_two_servers_verification_and_music(self):
        await self.started()
        discord, host = self.discord, self.host
        await self.regular_work(CUSTOM)
        await discord.until(lambda: discord.commands.get(str(CUSTOM), {}).get(None), timeout=60, what="slash commands of the custom bot")
        names = {c["name"] for c in discord.commands[str(CUSTOM)][None]}
        self.assertEqual(names, {c["name"] for c in discord.commands[str(MAIN)][None]})
        self.assertFalse(names & {"play", "pause", "skip", "queue"}, "Music has no slash commands, otherwise only the main bot may register them")
        own = await self.who_runs_slash(CUSTOM, ONE, "ping") if "ping" in names else None
        if own is not None:
            self.assertEqual(len([a for a in own if a["path"].startswith("/interactions/")]), 1)
        name = "ping" if "ping" in names else sorted(names)[0]
        redirected = await self.who_runs_slash(MAIN, ONE, name)
        self.assertEqual(len(redirected), 1)
        self.assertIn(f"<@{CUSTOM}>", text_of(redirected[0]["body"]))
        self.assertNotIn(f"<@{CUSTOM}>", text_of((await self.who_runs_slash(MAIN, TWO, name))[0]["body"]))

        self.assertEqual(await self.verify_member(ONE), ([MAIN], [CUSTOM]))
        self.assertEqual(await self.verify_member(TWO), ([MAIN], [MAIN]))
        # By hand in the dashboard: requested through the custom bot, given by the main bot.
        since = len(discord.calls)
        self.assertEqual((await host.api("DELETE", f"/verify/{ONE}/verify/{MEMBER}")).status_code, 200)
        await asyncio.sleep(1)
        self.assertEqual((await host.api("POST", f"/verify/{ONE}/verify/{MEMBER}", {})).status_code, 200)
        changes = discord.made("PUT", f"/members/{MEMBER}/roles/", since) + discord.made("DELETE", f"/members/{MEMBER}/roles/", since)
        self.assertEqual({int(c["bot"]) for c in changes}, {MAIN})
        self.assertEqual(len(changes), 2)

        for command in (">join", f"<@{CUSTOM}> join"):
            self.assertEqual(await self.who_answers(ONE, command), [MAIN], command)
        self.assertEqual(await self.who_answers(TWO, ">join"), [MAIN])
        self.assertEqual((await host.api("GET", f"/music/{ONE}")).status_code, 200)


    async def test_playback_stays_with_the_main_bot(self):
        """Commands, voice connection, player panel, its buttons and the dashboard."""
        self.lavalink = FakeLavalink()
        await self.lavalink.start()
        self.addAsyncCleanup(self.lavalink.stop)
        discord, music = self.discord, self.lavalink
        await self.started()
        self.assertEqual(set(music.users), {MAIN}, "Only the main bot connects to the music server")
        for guild in (ONE, TWO):
            await discord.enter_voice(ADMINISTRATOR, guild, guild + 4)
            self.speakers = iter((ADMINISTRATOR,))
            since = len(discord.calls)
            self.assertEqual(set(await self.who_answers(guild, ">play Testlied", seconds=5)), {MAIN})
            joined = [c for c in discord.calls[since:] if c["method"] == "VOICE" and c["body"]["channel_id"]]
            self.assertEqual([(int(c["bot"]), int(c["body"]["channel_id"])) for c in joined], [(MAIN, guild + 4)])
            played = [p for p in music.players if p["guild"] == guild and (p["body"].get("track") or {}).get("encoded")]
            if os.getenv("E2E_TRACE"):
                print(len(music.players), [(c["method"], c["path"]) for c in discord.calls[since:] if "emojis" not in c["path"]])
            self.assertEqual([p["bot"] for p in played], [MAIN])
            live = (await self.host.api("GET", f"/music/{guild}")).json()["live"]
            self.assertEqual((live["connected"], live["track"]["title"]), (True, "Testlied"))
        # The player panel of the main bot keeps its buttons on the custom bot's server.
        panel = await discord.until(lambda: next((m for m in reversed(discord.messages.values()) if discord.channel_guild(m["channel_id"])["id"] == str(ONE)
                                    and "Testlied" in text_of(m["components"]) and "custom_id" in text_of(m["components"])), None), what="the player panel")
        self.assertEqual(int(panel["author"]["id"]), MAIN)
        buttons = [node for node in self.nodes(panel["components"]) if node.get("type") == 2 and node.get("custom_id")]
        since, before = len(discord.answers), len(music.players)
        for button in buttons[:3]:
            await discord.click(ADMINISTRATOR, panel, button["custom_id"])
            await asyncio.sleep(1)
        self.assertNotIn("Panel nicht mehr aktiv", text_of(discord.answers[since:]))
        self.assertTrue([p for p in music.players[before:] if p["guild"] == ONE], "A player button reached the music server")
        stopped = await self.host.api("POST", f"/music/{ONE}/control", {"action": "stop"})
        self.assertEqual(stopped.status_code, 200, stopped.text)
        self.assertEqual({p["bot"] for p in music.players}, {MAIN})

    def nodes(self, value):
        if isinstance(value, list):
            return [found for item in value for found in self.nodes(item)]
        if isinstance(value, dict):
            return [value, *self.nodes([item for item in value.values() if isinstance(item, (list, dict))])]
        return []

    async def test_tickets_move_with_their_buttons(self):
        """A panel and an open ticket from before the switch keep working."""
        discord = self.discord

        async def prepare():
            for guild in (ONE, TWO):
                panel = (await self.host.api("POST", f"/tickets/{guild}/panels", {"name": "Hilfe", "channel_id": str(guild + 2)})).json()["panel_id"]
                added = await self.host.api("PUT", f"/tickets/{guild}/panels/{panel}/categories", {"name": "Frage", "staff_roles": [str(rid(guild, ADMIN_ROLE))], "discord_category_id": str(guild + 5)})
                self.assertEqual(added.status_code, 200, added.text)
                sent = await self.host.api("POST", f"/tickets/{guild}/panels/{panel}/send", {})
                self.assertEqual(sent.status_code, 200, sent.text)
            await self.open_ticket(ONE, MEMBER)

        await self.started(before=prepare)
        ticket = next(c for c in discord.guilds[str(ONE)]["channels"] if c["name"].startswith("ticket-"))
        controls = [m for m in discord.messages.values() if m["channel_id"] == ticket["id"] and "t_close" in text_of(m["components"])]
        self.assertEqual([int(m["author"]["id"]) for m in controls], [CUSTOM])
        since = len(discord.answers)
        await discord.click(ADMINISTRATOR, controls[0], "t_claim")
        await discord.until(lambda: [a for a in discord.answers[since:]], what="an answer to the moved claim button")
        await asyncio.sleep(2)
        self.assertNotIn("Panel nicht mehr aktiv", text_of(discord.answers[since:]))
        with self.host.database("ticket.db") as db:
            self.assertEqual(db.execute("SELECT is_claimed,claimed_by_id FROM open_tickets WHERE channel_id=?", (ticket["id"],)).fetchone(), (1, ADMINISTRATOR))
        self.assertEqual(await self.open_ticket(ONE, STRANGER), CUSTOM)
        self.assertEqual(await self.open_ticket(TWO, STRANGER), MAIN)

    async def open_ticket(self, guild, member):
        panels = [m for m in self.panels(guild) if "create_ticket_" in text_of(m["components"])]
        self.assertEqual(len(panels), 1)
        button = re.search(r"create_ticket_\d+", text_of(panels[0]["components"]))[0]
        since = len(self.discord.calls)
        await self.discord.click(member, panels[0], button)
        await asyncio.sleep(1.5)
        if os.getenv("E2E_TRACE"):
            print([(a["app"], a["method"], a["path"][:60], text_of(a["body"])[:600]) for a in self.discord.answers[-3:]])
        made = await self.discord.until(lambda: [c for c in self.discord.calls[since:] if c["method"] == "POST" and c["path"] == f"/guilds/{guild}/channels"], what="a ticket channel")
        await asyncio.sleep(3)
        names = [c["body"]["name"] for c in self.discord.calls[since:] if c["method"] == "POST" and c["path"] == f"/guilds/{guild}/channels" and not c["body"]["name"].endswith("-logs")]
        self.assertEqual(len(names), 1, names)
        return int(made[0]["bot"])

    async def test_ai_connection_follows_the_server(self):
        """Paired while the main bot works there, used after the switch."""
        digest = hashlib.sha256(b"device").hexdigest()

        async def device(action, args=None):
            return await self.host.api("POST", "/dashboard-ai/device", {"digest": digest, "action": action, "args": args or {}}, service="public")

        async def pair():
            self.assertEqual((await device("initialize")).status_code, 200)
            code = re.search(r"\b[0-9A-F]{16}\b", (await device("status")).text)[0]
            paired = await self.host.api("POST", f"/dashboard-ai/{ONE}/connection", {"action": "pair", "code": code}, headers={"x-dashboard-guild-access": str(ONE)})
            self.assertEqual((paired.status_code, paired.json().get("connected")), (200, True), paired.text)

        await self.started(before=pair)
        for _ in range(2):  # The first call moves the connection, the second one finds it there.
            answer = await device("discord", {"action": "server"})
            self.assertEqual(answer.status_code, 200, answer.text)
            self.assertIn("Server Eins", answer.text)
        state = await self.host.api("POST", f"/dashboard-ai/{ONE}/connection", {"action": "status"}, headers={"x-dashboard-guild-access": str(ONE)})
        self.assertTrue(state.json()["connected"], state.text)

    async def test_connection_from_before_this_version(self):
        """Old databases have no column for the switch. A saved token meant a running bot."""
        self.host = Installation(self.discord)
        await self.discord.join(ONE, CUSTOM, [rid(ONE, CUSTOM_ROLE)])
        from unittest.mock import patch
        from utils import custom_bots
        with patch.dict(os.environ, KEYS):
            ciphertext = custom_bots.encrypt(token_for(CUSTOM))
        folder = self.host.folder / "data/db"
        folder.mkdir(parents=True)
        with sqlite3.connect(folder / "custom_bots.db") as db:
            db.execute("""CREATE TABLE custom_bots (guild_id TEXT PRIMARY KEY, user_id TEXT NOT NULL, token_encrypted TEXT, application_id TEXT UNIQUE,
                bot_name TEXT, revision INTEGER NOT NULL DEFAULT 0, active_bot_id TEXT, lease_until REAL NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'main',
                detail TEXT NOT NULL DEFAULT '', updated_at REAL NOT NULL DEFAULT 0, granted_by TEXT NOT NULL, panel_report TEXT NOT NULL DEFAULT '{}', runtime_id TEXT,
                installation_stage INTEGER NOT NULL DEFAULT 0, error_code TEXT NOT NULL DEFAULT '', retry_at REAL NOT NULL DEFAULT 0, error_origin TEXT NOT NULL DEFAULT '')""")
            db.execute("INSERT INTO custom_bots(guild_id,user_id,token_encrypted,application_id,bot_name,revision,active_bot_id,status,granted_by) VALUES (?,?,?,?,'Nordlicht',3,?,'active',?)",
                       (str(ONE), str(ADMINISTRATOR), ciphertext, str(CUSTOM), str(CUSTOM), str(OWNER)))
            db.execute("INSERT INTO custom_bots(guild_id,user_id,granted_by) VALUES (?,?,?)", (str(TWO), str(ADMINISTRATOR), str(OWNER)))
        await self.host.start()
        await self.phase("active", timeout=60)
        await self.settled()
        self.assertEqual((await self.host.api("GET", f"/custom-bot/{TWO}")).json()["phase"], "granted")
        self.assertEqual(await self.who_answers(ONE, ">ping"), [CUSTOM])
        self.assertEqual(await self.who_answers(TWO, ">ping"), [MAIN])

    async def test_restart_and_new_token(self):
        await self.started()
        discord, host = self.discord, self.host
        since = len(discord.calls)
        await host.stop()
        self.assertFalse(discord.sockets[str(CUSTOM)], "The custom bot has to stop with the main bot")
        await host.start()
        await self.phase("active", timeout=240)
        await asyncio.sleep(3)
        foreign = [c for c in discord.calls[since:] if int(c["bot"]) == MAIN and c["method"] in ("POST", "PATCH", "DELETE")
                   and any(c["path"].startswith(f"/channels/{ONE + n}/messages") for n in (1, 2, 3))]
        self.assertEqual(foreign, [])
        await self.regular_work(CUSTOM)

        bad = await host.api("POST", f"/custom-bot/{ONE}/token", {"token": token_for(CUSTOM, "z")})
        self.assertEqual(bad.json()["detail"]["code"], "invalid_token")
        waiting = await host.api("POST", f"/custom-bot/{ONE}/token", {"token": token_for(SECOND)})
        self.assertEqual(waiting.json()["detail"]["code"], "new_bot_not_ready")
        self.assertEqual((await self.phase("active"))["bot_name"], "Nordlicht")
        await discord.join(ONE, SECOND, [rid(ONE, CUSTOM_ROLE)])
        changed = await host.api("POST", f"/custom-bot/{ONE}/token", {"token": token_for(SECOND)})
        self.assertEqual(changed.status_code, 200, changed.text)
        await host.until(f"/custom-bot/{ONE}", lambda d: d["phase"] == "active" and d["bot_name"] == "Polarstern", timeout=240)
        await self.regular_work(SECOND)


    async def test_crash_deactivate_and_revoke(self):
        await self.started()
        host = self.host
        import psutil
        worker = next(p for p in psutil.Process(host.process.pid).children() if "custom_bot_worker.py" in " ".join(p.cmdline()))
        print("RSS main / custom MiB:", psutil.Process(host.process.pid).memory_info().rss >> 20, worker.memory_info().rss >> 20)
        self.assertNotIn(token_for(CUSTOM), " ".join(worker.cmdline()) + str(worker.environ()))
        worker.kill()
        state = await self.phase("error", timeout=60)
        self.assertEqual(state["error_code"], "disconnected")
        await self.regular_work(MAIN)
        self.assertEqual((await host.api("POST", f"/custom-bot/{ONE}/activate", {})).status_code, 200)
        await self.phase("active", timeout=240)
        await self.regular_work(CUSTOM)

        self.assertEqual((await host.api("POST", f"/custom-bot/{ONE}/deactivate", {})).status_code, 200)
        self.assertTrue((await self.phase("ready", timeout=120))["has_token"])
        await self.regular_work(MAIN)
        self.assertEqual(await self.verify_member(ONE), ([MAIN], [MAIN]))
        self.assertEqual((await host.api("POST", f"/custom-bot/{ONE}/activate", {})).status_code, 200)
        await self.phase("active", timeout=240)
        self.assertEqual((await host.api("DELETE", f"/admin/custom-bots/{ONE}", actor=OWNER)).status_code, 200)
        await host.until("/admin/custom-bots", lambda data: data["entries"] == [], actor=OWNER, timeout=120)
        await self.regular_work(MAIN)
        self.assertFalse((await host.api("GET", f"/custom-bot/{ONE}")).json()["allowed"])



def run_all():
    """Every test has its own Discord and bot, so they can run side by side."""
    import subprocess
    names = unittest.TestLoader().getTestCaseNames(CustomBotSwitch)
    jobs = {name: subprocess.Popen([sys.executable, "-W", "ignore", __file__, "CustomBotSwitch." + name], stdout=subprocess.PIPE,
                                   stderr=subprocess.STDOUT, text=True) for name in names}
    failed = 0
    for name, job in jobs.items():
        output = job.communicate()[0]
        failed += job.returncode != 0
        print(("ok      " if job.returncode == 0 else "FAILED  ") + name)
        if job.returncode:
            print("\n".join(line for line in output.splitlines() if not line.startswith("Executing")))
    return failed


if __name__ == "__main__":
    if len(sys.argv) == 1:
        raise SystemExit(run_all())
    unittest.main(verbosity=2)
