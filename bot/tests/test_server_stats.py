#!/usr/bin/env python3
"""Statistic channels: limits, Premium ending, old data, deleted channels and the load on Discord.

Real temporary SQLite and the real cog. Only Discord itself is replaced.
"""
from __future__ import annotations

import asyncio
import copy
from datetime import datetime, timedelta, timezone
import os
from pathlib import Path
import sqlite3
import sys
import tempfile
from types import SimpleNamespace as NS
import unittest
from unittest.mock import AsyncMock, Mock, patch

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "bot"))

import discord  # noqa: E402

from cogs.events import server_stats as worker  # noqa: E402
from utils import feature_gates, guild_locale, guild_modules, server_stats_service as service, server_stats_store as store  # noqa: E402
from utils.schema_once import SchemaOnce  # noqa: E402

GUILD, TEAM, VIP, CATEGORY = 42, 500, 501, 300


class Role:
    def __init__(self, rid, name):
        self.id, self.name, self.position, self.colour = rid, name, 1, NS(value=0)

    def is_default(self):
        return self.id == GUILD


class Voice(discord.VoiceChannel):
    __slots__ = ("rules", "people", "edits")

    def __init__(self, guild, cid, name, category_id=None):
        self.guild, self.id, self.name, self.category_id, self.position = guild, cid, name, category_id, cid
        self.rules, self.people, self.edits = {}, [], []

    members = property(lambda self: self.people)
    overwrites = property(lambda self: {key: copy.copy(value) for key, value in self.rules.items()})
    category = property(lambda self: self.guild.get_channel(self.category_id) if self.category_id else None)
    type = property(lambda self: discord.ChannelType.voice)

    def overwrites_for(self, target):
        return copy.copy(self.rules.get(target, discord.PermissionOverwrite()))

    def permissions_for(self, member):
        return discord.Permissions.none() if self.id in self.guild.hidden else discord.Permissions.all()

    async def set_permissions(self, target, *, overwrite, **kwargs):
        self.rules[target] = overwrite

    async def edit(self, **kwargs):
        if self.id in self.guild.refused:
            raise forbidden()
        self.edits.append(kwargs)
        self.name = kwargs.get("name", self.name)
        if "category" in kwargs:
            self.category_id = getattr(kwargs["category"], "id", None)

    async def delete(self, **kwargs):
        self.guild.voices.pop(self.id)


def forbidden():
    return discord.Forbidden(NS(status=403, reason="Forbidden"), "no")


class Member:
    def __init__(self, mid, roles=(), *, bot=False, status="offline", joined=None):
        self.id, self.roles, self.bot, self.status, self.joined_at, self.voice = mid, list(roles), bot, status, joined, None

    def get_role(self, rid):
        return next((role for role in self.roles if role.id == rid), None)


class Guild:
    unavailable, premium_subscription_count, emojis, stickers, stage_channels, afk_channel = False, 6, (1, 2), (), (), None

    def __init__(self):
        self.id, self.name, self.hidden, self.refused, self.created = GUILD, "Testserver", set(), set(), 0
        self.team, self.vip, self.default_role = Role(TEAM, "Team"), Role(VIP, "VIP"), Role(GUILD, "@everyone")
        self.roles = [self.default_role, self.team, self.vip]
        now = datetime.now(timezone.utc)
        self.members = [Member(1, [self.team], status="online", joined=now - timedelta(hours=2)), Member(2, [self.team, self.vip], joined=now - timedelta(days=5)),
                        Member(3, [], status="idle", joined=now - timedelta(days=90)), Member(4, [self.team], bot=True, status="online", joined=now - timedelta(days=9))]
        self.member_count = 4
        self.voices: dict[int, Voice] = {}
        self.me = Role(9, "Bot")
        self.me.guild_permissions = discord.Permissions.all()
        self.home = NS(id=CATEGORY, name="Zahlen", type=discord.ChannelType.category, category=None, category_id=None, position=0, overwrites={}, permissions_for=lambda m: discord.Permissions.all(), channels=[])
        self._state = NS(http=NS(bulk_channel_update=AsyncMock()))

    voice_channels = property(lambda self: list(self.voices.values()))
    categories = property(lambda self: [self.home])
    channels = property(lambda self: [self.home, *self.voices.values()])

    def get_role(self, rid):
        return next((role for role in self.roles if role.id == rid), None)

    def get_channel(self, cid):
        return self.home if cid == CATEGORY else self.voices.get(cid)

    async def fetch_channel(self, cid):
        if cid in self.hidden:
            raise forbidden()
        raise discord.NotFound(NS(status=404, reason="Not Found"), "gone")

    async def create_category(self, name, **kwargs):
        self.home.name = name
        return self.home

    async def create_voice_channel(self, name, *, category=None, overwrites=None, reason=None):
        self.created += 1
        channel = self.voices[900 + self.created] = Voice(self, 900 + self.created, name, getattr(category, "id", None))
        channel.rules = dict(overwrites)
        return channel


class Statistics(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.directory, self.cwd = tempfile.TemporaryDirectory(), os.getcwd()
        os.chdir(self.directory.name)
        Path("db").mkdir()
        self.premium, self.testers, self.on, self.clock = False, set(), True, 1_000_000.0
        service._asked.clear()
        guild_locale._languages[GUILD] = "de"
        patches = [
            patch.object(store, "_schema", SchemaOnce()),
            patch.object(feature_gates, "has_premium_access", lambda gid, actor, **k: self.premium or str(actor) in self.testers),
            patch.object(guild_modules, "is_enabled", lambda *a: self.on),
            patch.object(service.feature_audit, "log_action", AsyncMock()),
            patch.object(store.time, "time", lambda: self.clock),
        ]
        for item in patches:
            item.start()
            self.addCleanup(item.stop)
        self.guild = Guild()
        self.cog = self.new_cog()
        self.bot = NS(get_guild=lambda i: self.guild, get_cog=lambda name: self.cog, intents=NS(presences=True))

    async def asyncTearDown(self):
        for task in self.cog._pending.values():
            task.cancel()
        os.chdir(self.cwd)
        guild_locale._languages.clear()
        self.directory.cleanup()

    def new_cog(self):
        cog = worker.ServerStats.__new__(worker.ServerStats)
        cog._prepare()
        cog.client = NS(get_guild=lambda i: self.guild, intents=NS(presences=True))
        cog.schedule = Mock()
        return cog

    async def change(self, actor="1", **body):
        return await service.change(self.bot, self.guild, body, actor)

    async def add(self, name, actor="1", **fields):
        return (await self.change(actor, counter={"name": name, **fields}))["created_id"]

    def names(self):
        return [channel.name for channel in self.guild.voices.values()]

    async def states(self):
        return {row["name"]: row["state"] for row in (await service.overview(self.bot, self.guild))["stats"] if row["id"]}

    # ── limits and Premium ──────────────────────────────────────────

    async def test_three_places_without_premium_thirteen_with(self):
        for index in range(3):
            await self.add(f"Zähler {index}")
        with self.assertRaises(service.StatsError) as refused:
            await self.add("Nummer 4")
        self.assertEqual(refused.exception.status, 403)
        # The former way of sending the complete list has the same limit.
        rows = [{"id": f"x{i}", "name": "X", "emoji": "", "role_id": str(TEAM), "enabled": False} for i in range(4)]
        with self.assertRaises(service.StatsError):
            await self.change(custom_counters=rows)
        self.assertEqual(len(await store.custom_entries(GUILD)), 3)
        self.premium = True
        for index in range(10):
            await self.add(f"Mehr {index}")
        with self.assertRaises(service.StatsError):
            await self.add("Nummer 14")
        slots = (await service.overview(self.bot, self.guild))["slots"]
        self.assertEqual(slots, {"limit": 13, "free": 3, "premium": 13, "stored": 13, "active": 13, "paused": 0})

    async def test_ended_premium_pauses_and_keeps_everything(self):
        self.premium = True
        ids = [await self.add(f"Zähler {index}", roles=[str(TEAM)]) for index in range(5)]
        await self.change(order=[f"custom:{ids[4]}"])
        channels = set(self.guild.voices)
        self.premium = False
        await self.cog.sync_guild(self.guild)
        self.assertEqual(await self.states(), {"Zähler 4": "active", "Zähler 0": "active", "Zähler 1": "active", "Zähler 2": "limit", "Zähler 3": "limit"})
        self.assertEqual(set(self.guild.voices), channels)  # No channel is lost.
        self.assertEqual(self.names().count("Zähler 2: –"), 1)
        self.assertEqual(len(await store.custom_entries(GUILD)), 5)
        # Still possible: rename, pause and remove. Not possible: more.
        await self.change(counter={"id": ids[3], "name": "Anders"})
        with self.assertRaises(service.StatsError):
            await self.add("Noch eine")
        # A free place goes to the next one.
        await self.change(counter={"id": ids[0], "enabled": False})
        self.assertEqual((await self.states())["Zähler 2"], "active")
        with self.assertRaises(service.StatsError):
            await self.change(counter={"id": ids[0], "enabled": True})
        self.premium, self.clock = True, self.clock + 700
        await self.cog.sync_guild(self.guild)
        self.assertEqual((await self.states())["Anders"], "active")
        self.assertIn("Anders: 2", self.names())

    async def test_online_needs_premium_also_as_custom_statistic(self):
        for body in ({"online_enabled": True}, {"counter": {"name": "Wach", "source": "online"}}):
            with self.assertRaises(service.StatsError) as refused:
                await self.change(**body)
            self.assertEqual(refused.exception.status, 403)
        normal = await self.add("Normal")
        with self.assertRaises(service.StatsError):
            await self.change(counter={"id": normal, "source": "online"})
        self.premium = True
        await self.add("Wach", source="online")
        await self.change(online_enabled=True)
        self.assertIn("🟢 Online: 2", self.names())
        self.premium = False
        overview = await service.overview(self.bot, self.guild)
        self.assertEqual({row["key"]: row["state"] for row in overview["stats"]}["online"], "premium")
        self.assertEqual((await self.states())["Wach"], "premium")

    async def test_a_testers_statistics_stay_when_somebody_else_saves(self):
        self.testers = {"7"}
        ids = [await self.add(f"Test {index}", actor="7") for index in range(5)]
        await self.change("1", counter={"id": ids[0], "name": "Umbenannt"})
        owners = {row["id"]: row["configured_by"] for row in await store.custom_entries(GUILD)}
        self.assertEqual([owners[i] for i in ids], ["1", "7", "7", "7", "7"])
        self.assertEqual(list((await self.states()).values()), ["active"] * 5)

    # ── old data ────────────────────────────────────────────────────

    async def test_data_of_the_first_version_keeps_working(self):
        with sqlite3.connect("db/server_stats.db") as db:
            db.execute("""CREATE TABLE server_stats(guild_id INTEGER PRIMARY KEY, humans_enabled INTEGER NOT NULL DEFAULT 0, bots_enabled INTEGER NOT NULL DEFAULT 0,
                online_enabled INTEGER NOT NULL DEFAULT 0, humans_channel_id INTEGER, bots_channel_id INTEGER, online_channel_id INTEGER)""")
            db.execute("""CREATE TABLE server_stats_custom(guild_id INTEGER NOT NULL, id TEXT NOT NULL, name TEXT NOT NULL, emoji TEXT NOT NULL DEFAULT '', role_id INTEGER NOT NULL,
                enabled INTEGER NOT NULL DEFAULT 1, channel_id INTEGER, deleted INTEGER NOT NULL DEFAULT 0, configured_by TEXT NOT NULL DEFAULT '', PRIMARY KEY(guild_id,id))""")
            db.execute("INSERT INTO server_stats VALUES(42,1,0,1,800,NULL,801)")
            db.execute("INSERT INTO server_stats_custom VALUES(42,'alt','Team','🛡️',500,1,802,0,'1')")
        for cid, name in ((800, "👤 Nutzer: 1"), (801, "🟢 Online: 0"), (802, "🛡️ Team: 0")):
            self.guild.voices[cid] = Voice(self.guild, cid, name)
        await self.cog.sync_guild(self.guild)
        # Same channels, same look, nothing new. Online was already running and stays on.
        self.assertEqual(self.names(), ["👤 Nutzer: 3", "🟢 Online: 2", "🛡️ Team: 2"])
        overview = await service.overview(self.bot, self.guild)
        self.assertTrue(overview["configured"])
        row = next(row for row in overview["stats"] if row["id"] == "alt")
        self.assertEqual((row["source"], row["roles"], row["people"], row["state"]), ("members", ["500"], "humans", "active"))

    async def test_new_server_sees_the_setup_once(self):
        self.assertFalse((await service.overview(self.bot, self.guild))["configured"])
        await self.change(options={"setup_done": True})
        self.assertTrue((await service.overview(self.bot, self.guild))["configured"])
        self.assertFalse(self.guild.voices)

    # ── numbers and names ───────────────────────────────────────────

    async def test_filters_count_the_right_people(self):
        count = lambda **fields: service.custom_count(self.guild, store.clean_custom({"id": "a", "name": "A", **fields}))  # noqa: E731
        self.assertEqual(count(), 3)
        self.assertEqual(count(people="all"), 4)
        self.assertEqual(count(people="bots"), 1)
        self.assertEqual(count(roles=[TEAM, VIP]), 2)
        self.assertEqual(count(roles=[TEAM, VIP], match="all"), 1)
        self.assertEqual(count(roles=[TEAM], exclude=[VIP]), 1)
        self.assertEqual(count(source="online", people="all"), 3)
        self.assertEqual(count(source="emojis"), 2)
        with patch.object(service.time, "time", lambda: datetime.now(timezone.utc).timestamp()):
            self.assertEqual(count(source="joined"), 1)
        room = self.guild.voices[700] = Voice(self.guild, 700, "Lounge")
        room.people = self.guild.members[:2]
        self.assertEqual(count(source="voice"), 2)
        for wrong in ({"source": "nix"}, {"people": "x"}, {"roles": ["abc"]}, {"roles": [TEAM], "exclude": [TEAM]}, {"roles": list(range(1, 12))}, {"emoji": "<:a:1>"}, {"name": ""}):
            with self.subTest(wrong=wrong), self.assertRaises(ValueError):
                count(**wrong)

    def test_names_and_number_formats(self):
        name = service.channel_name
        self.assertEqual(name("👤", "Nutzer", 12345), "👤 Nutzer: 12345")
        self.assertEqual(name("", "{count} von {total} ({percent})", 25, total=200, language="de"), "25 von 200 (13 %)")
        self.assertEqual(name("👤", "Nutzer", None), "👤 Nutzer: –")
        self.assertEqual(len(name("👤", "x" * 60 + "{count}", 10**60)), 100)
        for value, style, language, expected in ((12345, "grouped", "de", "12.345"), (12345, "grouped", "en", "12,345"), (999, "short", "en", "999"), (1250, "short", "de", "1,2 Tsd."),
                                                 (1999, "short", "en", "1.9K"), (2000, "short", "en", "2K"), (1_500_000, "short", "de", "1,5 Mio."), (999_999, "short", "en", "999.9K")):
            self.assertEqual(service.number(value, style, language), expected)

    async def test_incomplete_member_list_never_writes_wrong_numbers(self):
        await self.change(humans_enabled=True, boosts_enabled=True)
        self.guild.member_count, self.guild.premium_subscription_count = 500, 7
        self.guild.chunk = AsyncMock(side_effect=asyncio.TimeoutError)
        for _ in range(3):
            await self.cog.sync_guild(self.guild)
        self.assertEqual(self.names(), ["👤 Nutzer: 3", "🚀 Boosts: 7"])
        self.guild.chunk.assert_awaited_once()  # Discord is not asked again on every look.
        self.assertIn("members", {issue["code"] for issue in (await service.overview(self.bot, self.guild))["issues"]})

    # ── channels ────────────────────────────────────────────────────

    async def test_outage_and_hidden_channels_create_no_second_channel(self):
        await self.change(humans_enabled=True)
        channel = self.guild.voices.pop(901)
        self.guild.unavailable = True
        await self.cog.sync_guild(self.guild)
        self.guild.unavailable = False
        self.guild.hidden.add(901)
        await self.cog.sync_guild(self.guild)
        self.assertEqual(self.guild.created, 1)
        self.assertEqual((await store.get(GUILD))["humans_channel_id"], channel.id)

    async def test_deleted_channel_comes_back_or_stays_away(self):
        own = await self.add("Team", roles=[TEAM])
        await self.change(humans_enabled=True)
        self.guild.voices.clear()
        await self.cog.sync_guild(self.guild)
        self.assertEqual(sorted(self.names()), ["Team: 2", "👤 Nutzer: 3"])
        await self.change(options={"on_deleted": "disable"})
        self.guild.voices.clear()
        await self.cog.sync_guild(self.guild)
        self.assertEqual(self.names(), [])
        self.assertFalse((await store.get(GUILD))["humans_enabled"])
        self.assertEqual([(row["id"], row["enabled"]) for row in await store.custom_entries(GUILD)], [(own, False)])

    async def test_existing_channel_is_handed_back_not_deleted(self):
        lounge = self.guild.voices[700] = Voice(self.guild, 700, "Lounge")
        lounge.rules = {self.guild.vip: discord.PermissionOverwrite(connect=True)}
        lounge.people = [self.guild.members[0]]
        with self.assertRaises(service.StatsError) as busy:
            await self.add("Team", roles=[TEAM], channel_id="700")
        self.assertEqual(busy.exception.status, 409)
        self.assertEqual(await store.custom_entries(GUILD), [])  # Refused completely.
        lounge.people = []
        own = await self.add("Team", roles=[TEAM], channel_id="700")
        self.assertEqual((lounge.name, self.guild.created), ("Team: 2", 0))
        self.assertIs(lounge.rules[self.guild.vip].connect, False)
        with self.assertRaises(service.StatsError):
            await self.change(humans_enabled=True, channels={"humans": "700"})
        await self.change(remove=own)
        self.assertEqual(lounge.name, "Lounge")
        self.assertIs(lounge.rules[self.guild.vip].connect, True)
        self.assertIsNone(lounge.rules[self.guild.default_role].connect)
        self.assertEqual((await store.load(GUILD))["adopted"], {})

    async def test_order_moves_channels_with_one_request(self):
        await self.change(humans_enabled=True, bots_enabled=True, boosts_enabled=True)
        other = self.guild.voices[950] = Voice(self.guild, 950, "Lounge")
        await self.change(order=["boosts", "humans", "bots"])
        sent = self.guild._state.http.bulk_channel_update
        sent.assert_awaited_once()
        places = {row["id"]: row["position"] for row in sent.await_args.args[1]}
        self.assertEqual([places[i] for i in (903, 901, 902, other.id)], [0, 1, 2, 3])
        await self.change(options={"sync_order": False})
        await self.change(order=["bots"])
        sent.assert_awaited_once()

    async def test_refused_channel_is_reported_and_asked_less_often(self):
        await self.change(humans_enabled=True, bots_enabled=True)
        self.guild.refused.add(901)
        self.guild.members.append(Member(5))
        self.guild.members.append(Member(6, bot=True))
        for _ in range(4):
            await self.cog.sync_guild(self.guild)
        self.assertEqual(self.names(), ["👤 Nutzer: 3", "🤖 Bots: 2"])
        self.assertEqual(self.cog._failures[901][0], 1)  # One try, then a pause that grows.
        rows = {row["key"]: row["problem"] for row in (await service.overview(self.bot, self.guild))["stats"]}
        self.assertEqual((rows["humans"], rows["bots"]), ("blocked", None))
        self.guild.refused.clear()
        await self.cog.refresh_now(self.guild)
        self.assertEqual(self.names()[0], "👤 Nutzer: 4")

    # ── load on Discord and the database ────────────────────────────

    async def test_renames_respect_limit_interval_and_restart(self):
        await self.change(humans_enabled=True)
        channel = self.guild.voices[901]
        waits = []
        for index in range(6):
            self.guild.members.append(Member(100 + index))
            waits.append((await self.cog.sync_guild(self.guild))["retry_in"])
        self.assertEqual(len(channel.edits), 2)
        self.assertEqual(waits[:2], [0, 0])
        self.assertEqual(waits[-1], 610)  # The worker knows the next free moment.
        self.cog = self.new_cog()
        await self.cog.sync_guild(self.guild)
        self.assertEqual(len(channel.edits), 2)
        self.clock += 611
        await self.cog.sync_guild(self.guild)
        self.assertEqual(channel.name, "👤 Nutzer: 9")
        await self.change(options={"interval": 60})
        self.guild.members.append(Member(200))
        self.clock += 1200
        self.assertEqual((await self.cog.sync_guild(self.guild))["retry_in"], 2400)
        self.clock += 2401
        await self.cog.sync_guild(self.guild)
        self.assertEqual(channel.name, "👤 Nutzer: 10")

    async def test_events_only_wake_servers_that_count_them(self):
        member = NS(guild=self.guild, bot=False)
        await self.cog._read_watch()
        await self.cog.on_member_join(member)
        await self.cog.on_guild_channel_create(NS(guild=self.guild))
        self.cog.schedule.assert_not_called()
        await self.change(boosts_enabled=True)
        online, offline = NS(status="online", bot=False, guild=self.guild), NS(status="offline", bot=False, guild=self.guild)
        await self.cog.on_presence_update(offline, online)
        await self.cog.on_member_join(member)
        self.cog.schedule.assert_not_called()
        await self.cog.on_guild_update(NS(premium_subscription_count=1), self.guild)
        self.cog.schedule.assert_called_once()
        await self.change(humans_enabled=True)
        await self.cog.on_member_join(member)
        self.assertEqual(self.cog.schedule.call_count, 2)

    async def test_burst_becomes_one_task_and_one_look(self):
        del self.cog.schedule
        self.cog.sync_guild = AsyncMock(return_value={"retry_in": 0})
        with patch.object(worker.asyncio, "sleep", AsyncMock()):
            for _ in range(50):
                self.cog.schedule(self.guild)
            self.assertEqual(len(self.cog._pending), 1)
            await self.cog._pending[GUILD]
        self.cog.sync_guild.assert_awaited_once()
        # A server that moved to another bot is left alone.
        self.cog.client.get_guild = lambda i: None
        with patch.object(worker.asyncio, "sleep", AsyncMock()):
            self.cog.schedule(self.guild)
            await self.cog._pending[GUILD]
        self.cog.sync_guild.assert_awaited_once()

    async def test_waiting_name_is_written_as_soon_as_discord_allows(self):
        del self.cog.schedule
        results = iter([{"retry_in": 90, "waiting": True}, {"retry_in": 0}])
        self.cog.sync_guild = AsyncMock(side_effect=lambda guild: next(results))
        with patch.object(worker.asyncio, "sleep", AsyncMock()) as slept:
            self.cog.schedule(self.guild)
            await self.cog._pending[GUILD]
        self.assertEqual(self.cog.sync_guild.await_count, 2)
        self.assertEqual(slept.await_count * worker.COLLECT, worker.COLLECT + 90)

    async def test_parallel_changes_do_not_overwrite_each_other(self):
        await asyncio.gather(*(self.add(f"Zähler {index}") for index in range(3)), self.change(humans_enabled=True), self.change(bots_enabled=True))
        self.assertEqual(len(self.guild.voices), 5)
        self.assertEqual(len(await store.custom_entries(GUILD)), 3)

    async def test_switched_off_module_keeps_channels(self):
        await self.change(humans_enabled=True)
        self.on = False
        self.guild.members.append(Member(5))
        await self.cog.sync_guild(self.guild)
        self.assertEqual(self.names(), ["👤 Nutzer: 3"])

    async def test_setup_in_a_new_category_and_preview(self):
        await self.change(humans_enabled=True, category_id="new", options={"setup_done": True})
        self.assertEqual((self.guild.home.name, self.guild.voices[901].category_id), ("📊 Statistiken", CATEGORY))
        self.assertEqual((await store.get(GUILD))["category_id"], CATEGORY)
        self.assertEqual(service.preview(self.guild, {"roles": [str(TEAM)], "people": "all"}), 3)
        with self.assertRaises(service.StatsError):
            service.preview(self.guild, {"source": "nix"})

    async def test_former_dashboard_keeps_filters_it_does_not_know(self):
        own = await self.add("Team", roles=[TEAM, VIP], match="all", people="all")
        row = {"id": own, "name": "Team neu", "emoji": "", "role_id": str(TEAM), "enabled": True}
        await self.change(custom_counters=[row])
        saved = (await store.custom_entries(GUILD))[0]
        self.assertEqual((saved["name"], saved["roles"], saved["match"], saved["people"]), ("Team neu", [TEAM, VIP], "all", "all"))
        await self.change(custom_counters=[{**row, "role_id": str(VIP)}])
        self.assertEqual((await store.custom_entries(GUILD))[0]["roles"], [VIP])

    async def test_wrong_values_save_nothing(self):
        before = await store.load(GUILD)
        for body in ({}, {"humans_enabled": "ja"}, {"quatsch": 1}, {"options": {"interval": 3}}, {"options": {"order": []}}, {"order": "humans"}, {"counter": []}, {"remove": "fehlt"},
                     {"counter": {"id": "fehlt", "name": "A"}}, {"counter": {"name": "A", "roles": ["999"]}}, {"counter": {"name": "A", "roles": [str(GUILD)]}},
                     {"global_servers_enabled": True}, {"humans_enabled": True, "channels": {"humans": "12"}}, {"channels": {"custom:x": None}}):
            with self.subTest(body=body), self.assertRaises(service.StatsError) as refused:
                await self.change(**body)
            self.assertNotEqual(refused.exception.de, refused.exception.en)
        self.assertEqual(await store.load(GUILD), before)

    async def test_purge_keeps_what_does_not_need_premium(self):
        from utils import premium_membership
        self.premium = True
        for index in range(5):
            await self.add(f"Zähler {index}")
        await self.change(humans_enabled=True, online_enabled=True, counter_styles={"humans": {"name": "Crew", "emoji": ""}})
        premium_membership.purge_premium_settings(GUILD)
        self.premium = False
        await self.cog.sync_guild(self.guild)
        self.assertEqual(sorted(self.names()), ["Zähler 0: 3", "Zähler 1: 3", "Zähler 2: 3", "👤 Nutzer: 3"])


if __name__ == "__main__":
    unittest.main()
