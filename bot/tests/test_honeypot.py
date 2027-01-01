"""Honeypot: storage, rules, incidents, routes and the connected AI.

Discord is simulated. Nothing here talks to the network.

Run:  python3 -m pytest tests/test_honeypot.py
"""
import asyncio
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
import sys
import time
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import aiosqlite
import discord
import pytest
from fastapi import HTTPException

from api.routes import honeypot as routes
from cogs.commands import honeypot as module
from cogs.commands.honeypot import Honeypot
from utils import ai_dashboard, ai_honeypot, guild_locale, guild_modules, honeypot as store, honeypot_service as service

GUILD, BAIT, LOG, CHAT, ACTOR, TRUSTED, ALERTS = 111111111111111111, 222222222222222222, 333333333333333333, 444444444444444444, 555555555555555555, 666666666666666666, 777777777777777777


class NS(SimpleNamespace):
    """Discord objects can be dictionary keys."""
    __hash__ = object.__hash__


class Response:
    status, reason, headers = 403, "no", {}


FORBIDDEN = discord.Forbidden(Response(), "no")


class Role:
    def __init__(self, rid, position=1, name="role", default=False):
        self.id, self.position, self.name, self.managed, self.mention = rid, position, name, False, f"<@&{rid}>"
        self._default = default

    def is_default(self):
        return self._default

    def __le__(self, other):
        return self.position <= other.position


class Channel:
    def __init__(self, cid, name="trap", *, everyone=True, mine=True, history=()):
        self.id, self.name, self.category, self.position = cid, name, None, 0
        self.everyone, self.mine, self.messages = everyone, mine, list(history)
        self.send = AsyncMock(side_effect=lambda **_: NS(id=900 + self.send.await_count))
        self.edit = AsyncMock(return_value=self)
        self.partial = NS(id=900, edit=AsyncMock(), delete=AsyncMock())

    def permissions_for(self, who):
        allowed = self.everyone if getattr(who, "_default", False) else self.mine
        return NS(view_channel=allowed, send_messages=allowed, read_message_history=allowed)

    def get_partial_message(self, _):
        return self.partial

    async def history(self, **_):
        for message in self.messages:
            yield message


def permissions(**given):
    values = dict.fromkeys((*service.STAFF_PERMISSIONS, "moderate_members"), False)
    return NS(**{**values, **given})


def member(mid=777, *, roles=(), top=1, bot=False, guild=None, **rights):
    return NS(id=mid, bot=bot, roles=list(roles), top_role=Role(0, top), guild=guild, name=f"user{mid}", display_name=f"User {mid}",
              guild_permissions=permissions(**rights), timeout=AsyncMock(), display_avatar=NS(url="https://cdn.discordapp.com/a.png"))


def make_guild(*channels):
    everyone = Role(GUILD, 0, "@everyone", default=True)
    me = NS(id=1, top_role=Role(2, 50, "bot"), guild_permissions=permissions(ban_members=True, kick_members=True, moderate_members=True, manage_channels=True))
    guild = NS(id=GUILD, name="Test", owner_id=1000, me=me, default_role=everyone, unavailable=False, members=[],
               text_channels=list(channels), roles=[everyone, Role(TRUSTED, 3, "Trusted"), Role(ALERTS, 4, "Alerts")],
               system_channel=None, rules_channel=None, public_updates_channel=None, safety_alerts_channel=None,
               ban=AsyncMock(), unban=AsyncMock(), kick=AsyncMock())
    guild.get_channel = lambda cid: next((item for item in guild.text_channels if item.id == cid), None)
    guild.get_role = lambda rid: next((item for item in guild.roles if item.id == rid), None)
    guild.get_member = lambda uid: next((item for item in guild.members if item.id == uid), None)

    async def create(name, **options):
        channel = Channel(BAIT, name)
        guild.text_channels.insert(0, channel)
        guild.created = options
        return channel
    guild.create_text_channel = AsyncMock(side_effect=create)
    return guild


@pytest.fixture
def world(tmp_path, monkeypatch):
    """One server with a log channel, an ordinary channel and a working cog."""
    monkeypatch.setattr(store, "DB_PATH", str(tmp_path / "honeypot.db"))
    monkeypatch.setattr(guild_modules, "set_enabled", AsyncMock())
    monkeypatch.setattr(routes.feature_audit, "log_action", AsyncMock())
    monkeypatch.setattr(module, "COUNTER_SECONDS", 0)
    store._bait.clear()
    guild = make_guild(Channel(CHAT, "general"), Channel(LOG, "log"))
    bot = NS(guilds=[guild], add_view=Mock(), wait_until_ready=AsyncMock(), user=NS(id=1), get_guild=lambda gid: guild if gid == GUILD else None)
    cog = Honeypot(bot)
    bot.get_cog = lambda name: cog if name == "Honeypot" else None
    monkeypatch.setattr(routes, "_db", cog._db)
    monkeypatch.setattr(ai_honeypot, "_db", cog._db)

    def run(scenario):
        async def wrapped():
            try:
                return await scenario()
            finally:
                for task in list(cog._counters.values()):
                    await task
                if cog._connection is not None:
                    await cog._connection.close()
        return asyncio.run(wrapped())
    return NS(guild=guild, bot=bot, cog=cog, run=run)


def message(guild, author, channel_id=BAIT, system=False):
    return NS(guild=guild, author=author, channel=NS(id=channel_id), is_system=lambda: system, delete=AsyncMock())


def words(view):
    return "\n".join(item.content for item in view.walk_children() if isinstance(item, discord.ui.TextDisplay))


# ── storage ─────────────────────────────────────────────────────────


def test_settings_keep_their_limits_and_single_changes_leave_the_rest(world):
    async def scenario():
        db = await world.cog._db()
        fresh = await store.get(db, 5)
        assert not fresh["enabled"] and fresh["action"] == "softban" and fresh["protect_staff"] and fresh["notify_member"]
        await store.save(db, 5, channel_id=9, whitelist_roles=[3, "4", 3], whitelist_users=[8], delete_days=99, timeout_minutes=0)
        saved = await store.save(db, 5, action="nonsense", notice_title="  Own  ")
        assert saved["channel_id"] == 9 and saved["whitelist_roles"] == [3, 4] and saved["whitelist_users"] == [8]
        assert (saved["delete_days"], saved["timeout_minutes"], saved["action"], saved["notice_title"]) == (7, 1, "softban", "Own")
    world.run(scenario)


def test_an_old_database_keeps_settings_and_numbers(tmp_path, monkeypatch):
    """The table of the former version, with a text that was no longer shown."""
    path = tmp_path / "honeypot.db"
    monkeypatch.setattr(store, "DB_PATH", str(path))

    async def scenario():
        async with aiosqlite.connect(path) as db:
            await db.execute("""CREATE TABLE honeypot (guild_id INTEGER PRIMARY KEY, enabled INTEGER DEFAULT 0, channel_id INTEGER,
                message_id INTEGER, custom_channel_id INTEGER, log_channel_id INTEGER, title TEXT, text TEXT, kicks INTEGER DEFAULT 0,
                delete_days INTEGER DEFAULT 1, whitelist_roles TEXT, updated_at REAL DEFAULT 0)""")
            await db.execute("INSERT INTO honeypot VALUES (1, 1, 10, 11, NULL, 12, 'Old title', 'Old text', 42, 0, '5,6', 1)")
            await db.execute("CREATE TABLE honeypot_daily (day TEXT NOT NULL, guild_id INTEGER NOT NULL, moderations INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(day, guild_id))")
            await db.execute("INSERT INTO honeypot_daily VALUES (?, 1, 3)", (datetime.now(timezone.utc).date().isoformat(),))
            await db.execute("CREATE TABLE honeypot_tracking (id INTEGER PRIMARY KEY, started_at REAL NOT NULL)")
            await db.execute("INSERT INTO honeypot_tracking VALUES (1, 1000)")
            await db.commit()
            await store.ensure_schema(db)
            await store.ensure_schema(db)
            kept = await store.get(db, 1)
            assert kept["enabled"] and kept["kicks"] == 42 and kept["delete_days"] == 0 and kept["whitelist_roles"] == [5, 6]
            assert kept["action"] == "softban" and kept["log_channel_id"] == 12 and kept["notice_title"] is None
            stats = await store.guild_statistics(db, 1)
            assert stats["total"] == 42 and stats["moderations_7d"] == 3 and stats["detections"] == 0
            # Before the new counting began a day is unknown, not zero.
            assert stats["history"][0]["moderations"] == 0 and stats["history"][0]["detections"] is None
            async with db.execute("SELECT title, text FROM honeypot") as cursor:
                assert tuple(await cursor.fetchone()) == ("Old title", "Old text")
    asyncio.run(scenario())


def test_incidents_are_forgotten_and_failures_are_not_counted_as_punishment(world):
    async def scenario():
        db = await world.cog._db()
        first = await store.record_hit(db, GUILD, 1, "one", "softban", "done")
        await store.add_message(db, GUILD, first["event_id"])
        second = await store.record_hit(db, GUILD, 2, "two", "softban", "failed:rank")
        assert first["kicks"] == 1 and second["kicks"] == 1
        rows = await store.events(db, GUILD)
        assert [(row["user_id"], row["result"], row["messages"]) for row in rows] == [(2, "failed:rank", 1), (1, "done", 2)]
        stats = await store.guild_statistics(db, GUILD)
        assert (stats["detections"], stats["messages"], stats["moderations_7d"]) == (2, 3, 1)
        await db.execute("UPDATE honeypot_events SET at = ?", (int(time.time()) - 31 * 86400,))
        await store.purge_events(db)
        async with db.execute("SELECT COUNT(*) FROM honeypot_events") as cursor:
            assert (await cursor.fetchone())[0] == 0
        assert await store.events(db, 999) == []
    world.run(scenario)


# ── rules ───────────────────────────────────────────────────────────


@pytest.mark.parametrize("who, expected", [
    (dict(bot=True), "bot"), (dict(mid=1000), "owner"), (dict(mid=8), "member"), (dict(roles=[Role(TRUSTED)]), "role"),
    (dict(manage_messages=True), "staff"), (dict(administrator=True), "staff"), (dict(roles=[Role(99)]), None), ({}, None)])
def test_who_is_left_alone(who, expected):
    settings = {"whitelist_users": [8], "whitelist_roles": [TRUSTED], "protect_staff": True}
    assert service.exemption(member(guild=make_guild(), **who), settings) == expected


def test_staff_protection_can_be_turned_off():
    settings = {"whitelist_users": [], "whitelist_roles": [], "protect_staff": False}
    assert service.exemption(member(guild=make_guild(), administrator=True), settings) is None


def human(bot=False, system=False):
    return NS(author=NS(bot=bot), is_system=lambda: system)


def test_a_channel_in_use_needs_a_confirmation_and_system_channels_are_refused():
    async def scenario():
        busy, quiet, closed = Channel(1, history=[human()]), Channel(2, history=[human(bot=True), human(system=True)]), Channel(3, mine=False)
        rules = Channel(4)
        guild = make_guild(busy, quiet, closed, rules)
        guild.rules_channel = rules
        assert await service.check_channel(guild, 2) is quiet
        assert await service.check_channel(guild, 1, confirmed=True) is busy
        for channel_id, code, confirmed in [(1, "channel_active", False), (3, "channel_no_access", True), (4, "channel_reserved", True), (5, "channel_unknown", True)]:
            with pytest.raises(service.HoneypotError) as problem:
                await service.check_channel(guild, channel_id, confirmed=confirmed)
            assert problem.value.code == code
    asyncio.run(scenario())


def codes(guild, **settings):
    base = {**store._settings(GUILD, {}), **settings}
    return [item["code"] for item in service.issues(guild, base)]


def test_checks_name_every_reason_why_the_trap_does_not_work():
    bait = Channel(BAIT)
    guild = make_guild(bait, Channel(LOG, mine=False))
    on = dict(enabled=True, channel_id=BAIT, message_id=1)
    assert codes(guild) == [] and codes(guild, **on) == []
    assert codes(guild, **{**on, "message_id": None}) == ["message_missing"]
    assert codes(guild, **{**on, "channel_id": 5}) == ["channel_missing"]
    assert codes(guild, **on, log_channel_id=LOG) == ["log_no_access"]
    assert codes(guild, **on, log_channel_id=6) == ["log_missing"]
    assert codes(guild, **on, ping_role_id=ALERTS) == ["ping_without_log"]
    assert codes(guild, **on, action="observe") == ["observing"]
    bait.everyone = False
    assert codes(guild, **on) == ["channel_hidden"]
    bait.everyone = True
    guild.me.guild_permissions = permissions()
    assert codes(guild, **on) == ["no_ban"] and codes(guild, **on, action="timeout") == ["no_timeout"]
    assert codes(guild, **on, action="observe") == ["observing"]
    assert codes(guild) == ["no_ban", "no_manage_channels"]


@pytest.mark.parametrize("language", ["de", "en"])
@pytest.mark.parametrize("action", store.ACTIONS)
def test_default_warning_exists_for_every_action_and_own_texts_win(language, action, monkeypatch):
    settings = {**store._settings(GUILD, {}), "action": action}
    button = module.KicksButton(4, action=action, language=language).children[0]
    view = service.notice_view(settings, language, button)
    text = words(view)
    assert view.has_components_v2() and view._cloudtix_own_design
    assert ("Bitte nicht schreiben" in text) == (language == "de") and ("Please do not write here" in text) == (language == "en")
    assert service.CONSEQUENCE[action][language == "en"] in text
    assert button.custom_id == "honeypot:kicks" and button.label.endswith(": 4")
    own = service.notice_view({**settings, "notice_title": "Halt", "notice_text": "Nur für Bots"}, language, module.KicksButton().children[0])
    assert "Halt" in words(own) and "Nur für Bots" in words(own) and "Spam" not in words(own)


# ── incidents ───────────────────────────────────────────────────────


@contextmanager
def no_notice(**_):
    yield {}


async def armed(world, **settings):
    await service.switch(world.bot, world.guild, True)
    return await store.save(await world.cog._db(), GUILD, **settings)


def test_turning_on_creates_one_open_channel_at_the_top_with_a_warning(world):
    async def scenario():
        settings = await service.switch(world.bot, world.guild, True)
        options = world.guild.created
        everyone = options["overwrites"][world.guild.default_role]
        assert options["position"] == 0 and "category" not in options and everyone.view_channel and everyone.send_messages
        assert settings["enabled"] and settings["channel_id"] == BAIT and settings["message_id"] == 901
        # Off and on again uses the same channel and the same message.
        await service.switch(world.bot, world.guild, False)
        again = await service.switch(world.bot, world.guild, True)
        assert world.guild.create_text_channel.await_count == 1 and again["message_id"] == 901
        assert world.guild.get_channel(BAIT).send.await_count == 1
    world.run(scenario)


def test_without_a_warning_the_trap_stays_off(world):
    async def scenario():
        original = world.guild.create_text_channel.side_effect

        async def silent(name, **options):
            channel = await original(name, **options)
            channel.send = AsyncMock(side_effect=FORBIDDEN)
            return channel
        world.guild.create_text_channel.side_effect = silent
        with pytest.raises(service.HoneypotError) as problem:
            await service.switch(world.bot, world.guild, True)
        settings = await world.cog.settings(GUILD)
        assert problem.value.code == "message_failed" and not settings["enabled"] and settings["channel_id"] is None
    world.run(scenario)


def test_softban_bans_lifts_the_ban_counts_once_and_writes_the_log(world, monkeypatch):
    monkeypatch.setattr(module, "notice_context", no_notice)

    async def scenario():
        await armed(world, log_channel_id=LOG, ping_role_id=ALERTS, delete_days=2)
        author = member(guild=world.guild)
        # Three messages in the same moment are one incident.
        await asyncio.gather(*(world.cog.on_message(message(world.guild, author)) for _ in range(3)))
        world.guild.ban.assert_awaited_once()
        assert world.guild.ban.await_args.kwargs["delete_message_seconds"] == 2 * 86400
        world.guild.unban.assert_awaited_once()
        stats = await store.guild_statistics(await world.cog._db(), GUILD)
        assert (stats["total"], stats["detections"], stats["messages"]) == (1, 1, 3)
        sent = world.guild.get_channel(LOG).send.await_args.kwargs
        assert f"<@&{ALERTS}>" in words(sent["view"]) and [role.id for role in sent["allowed_mentions"].roles] == [ALERTS]
        assert sent["allowed_mentions"].users is False and sent["allowed_mentions"].everyone is False
        await asyncio.gather(*world.cog._counters.values())
        button = next(item for item in world.guild.get_channel(BAIT).partial.edit.await_args.kwargs["view"].walk_children() if isinstance(item, discord.ui.Button))
        assert button.label == "Bans: 1" and not world.cog._locks
    world.run(scenario)


@pytest.mark.parametrize("action", ["kick", "timeout", "ban", "observe"])
def test_every_other_action_does_exactly_its_part(world, monkeypatch, action):
    monkeypatch.setattr(module, "notice_context", no_notice)

    async def scenario():
        await armed(world, action=action, timeout_minutes=90)
        author, post = member(guild=world.guild), None
        post = message(world.guild, author)
        await world.cog.on_message(post)
        assert world.guild.kick.await_count == (action == "kick") and world.guild.ban.await_count == (action == "ban")
        assert author.timeout.await_count == (action == "timeout") and world.guild.unban.await_count == 0
        if action == "timeout":
            assert author.timeout.await_args.args[0] == timedelta(minutes=90)
        # Only kick and timeout leave the message behind, so the bot deletes it.
        assert post.delete.await_count == (action in ("kick", "timeout"))
        event = (await store.events(await world.cog._db(), GUILD))[0]
        assert event["result"] == ("observed" if action == "observe" else "done")
        assert (await world.cog.settings(GUILD))["kicks"] == (action != "observe")
    world.run(scenario)


def test_nobody_is_punished_by_mistake(world):
    async def scenario():
        await armed(world, whitelist_users=[8])
        guild = world.guild
        for post in (message(guild, member(guild=guild), CHAT), message(guild, member(guild=guild), system=True),
                     message(guild, member(bot=True, guild=guild)), message(guild, member(1000, guild=guild)),
                     message(guild, member(8, guild=guild)), message(guild, member(guild=guild, kick_members=True))):
            await world.cog.on_message(post)
        await service.switch(world.bot, guild, False)
        await world.cog.on_message(message(guild, member(guild=guild)))
        assert guild.ban.await_count == 0 and await store.events(await world.cog._db(), GUILD) == []
    world.run(scenario)


def test_a_refused_action_stays_silent_in_discord_and_visible_in_the_dashboard(world, monkeypatch):
    monkeypatch.setattr(module, "notice_context", no_notice)

    async def scenario():
        await armed(world, log_channel_id=LOG)
        bait = world.guild.get_channel(BAIT)
        before = bait.send.await_count
        await world.cog.on_message(message(world.guild, member(20, guild=world.guild, top=99)))
        world.guild.ban.side_effect = FORBIDDEN
        await world.cog.on_message(message(world.guild, member(21, guild=world.guild)))
        world.guild.me.guild_permissions = permissions()
        await world.cog.on_message(message(world.guild, member(22, guild=world.guild)))
        results = {row["user_id"]: row["result"] for row in await store.events(await world.cog._db(), GUILD)}
        assert results == {20: "failed:rank", 21: "failed:refused", 22: "failed:no_ban"}
        assert bait.send.await_count == before and world.guild.get_channel(LOG).send.await_count == 0
        assert (await world.cog.settings(GUILD))["kicks"] == 0
    world.run(scenario)


def test_a_deleted_warning_is_noticed_and_can_be_sent_again(world):
    async def scenario():
        settings = await armed(world)
        bait = world.guild.get_channel(BAIT)
        await world.cog.on_raw_message_delete(NS(guild_id=GUILD, channel_id=BAIT, message_id=settings["message_id"]))
        answer = await routes.get_settings(GUILD, world.bot)
        assert [item["code"] for item in answer["issues"]] == ["message_missing"]
        assert (await routes.resend(GUILD, {}, world.bot))["issues"] == [] and bait.send.await_count == 2
        bait.partial.edit.side_effect = discord.NotFound(Response(), "gone")
        await world.cog.publish(world.guild)
        assert bait.send.await_count == 3
    world.run(scenario)


# ── dashboard routes ────────────────────────────────────────────────


def test_routes_check_input_ask_before_busy_channels_and_undo_a_failed_move(world):
    async def scenario():
        await routes.toggle(GUILD, {"enabled": True}, world.bot)
        busy = Channel(600000000000000000, "talk", history=[human()])
        world.guild.text_channels.append(busy)
        for data, status in [({"action": "nuke"}, 400), ({"delete_days": 8}, 400), ({"delete_days": "1"}, 400), ({"protect_staff": 1}, 400),
                             ({"notice_text": "hi @everyone"}, 400), ({"notice_title": "x" * 201}, 400), ({"whitelist_roles": ["123"]}, 400),
                             ({"whitelist_users": ["abc"]}, 400), ({"log_channel_id": str(BAIT)}, 400), ({"ping_role_id": str(GUILD)}, 400),
                             ({"custom_channel_id": str(busy.id)}, 409)]:
            with pytest.raises(HTTPException) as problem:
                await routes.patch_settings(GUILD, data, world.bot)
            assert problem.value.status_code == status, data
        unchanged = await routes.get_settings(GUILD, world.bot)
        assert unchanged["channel_id"] == str(BAIT) and unchanged["action"] == "softban"

        moved = await routes.patch_settings(GUILD, {"custom_channel_id": str(busy.id), "confirm": True}, world.bot)
        assert moved["channel_id"] == str(busy.id) and isinstance(moved["message_id"], str)
        world.guild.get_channel(BAIT).partial.delete.assert_awaited_once()

        broken = Channel(600000000000000001, "broken")
        broken.send.side_effect = FORBIDDEN
        world.guild.text_channels.append(broken)
        with pytest.raises(HTTPException):
            await routes.patch_settings(GUILD, {"custom_channel_id": str(broken.id)}, world.bot)
        kept = await routes.get_settings(GUILD, world.bot)
        assert kept["enabled"] and kept["channel_id"] == str(busy.id) and kept["custom_channel_id"] == str(busy.id)
    world.run(scenario)


def test_reset_restores_defaults_but_never_channel_switch_or_numbers(world):
    async def scenario():
        await armed(world, kicks=9, action="ban", notice_title="Own", notice_text="Own text", whitelist_users=[8], log_channel_id=LOG)
        only_message = await routes.reset(GUILD, {"scope": "message"}, world.bot)
        assert only_message["notice_title"] is None and only_message["action"] == "ban"
        everything = await routes.reset(GUILD, {"scope": "all"}, world.bot)
        assert everything["action"] == "softban" and everything["whitelist_users"] == [] and everything["log_channel_id"] is None
        assert everything["enabled"] and everything["channel_id"] == str(BAIT) and everything["kicks"] == 9
        with pytest.raises(HTTPException):
            await routes.reset(GUILD, {"scope": "server"}, world.bot)
    world.run(scenario)


def test_public_numbers_contain_no_server_and_no_person(world):
    async def scenario():
        db = await world.cog._db()
        await store.save(db, GUILD, enabled=True)
        await store.record_hit(db, GUILD, 987654321987654321, "Secret Name", "softban", "done")
        stats = await routes.live_stats(world.bot)
        assert stats["total_detections"] == stats["total_messages"] == stats["total_moderations"] == stats["active_honeypots"] == 1
        assert len(stats["history"]) == store.HISTORY_DAYS
        assert str(GUILD) not in str(stats) and "987654321987654321" not in str(stats) and "Secret" not in str(stats)
    world.run(scenario)


# ── connected AI ────────────────────────────────────────────────────


@pytest.fixture
def device(world, monkeypatch):
    boss = member(ACTOR, guild=world.guild, manage_guild=True)
    world.guild.members.append(boss)
    world.guild.fetch_member = AsyncMock(return_value=boss)
    monkeypatch.setattr(ai_dashboard.feature_audit, "log_action", AsyncMock())
    world.device = NS(owner=(str(ACTOR), GUILD), expires=time.monotonic() + 60)
    world.boss = boss
    return world.device


def ask(world, **args):
    return ai_dashboard.prepare(world.bot, world.device, {"module": "honeypot", **args})


def test_ai_sets_everything_up_by_name_and_reads_it_back(world, device):
    async def scenario():
        op = await ask(world, action="update", changes={
            "enabled": True, "action": "timeout", "timeout_minutes": 30, "exempt_roles": ["Trusted"], "exempt_members": ["User " + str(ACTOR)],
            "log_channel_id": "log", "notify_role_id": "Alerts", "message_title": "Stop"})
        assert op["changes"]["exempt_roles"] == [str(TRUSTED)] and op["changes"]["log_channel_id"] == str(LOG)
        answer = await ai_dashboard.checked_apply(world.bot, device, op)
        saved = answer["saved"]
        assert answer["verified"] and saved["enabled"] and saved["active_channel"]["id"] == str(BAIT) and saved["issues"] == []
        assert saved["shown_message"]["title"] == "Stop" and saved["exempt_members"] == [str(ACTOR)]
        # A change without the switch can be undone from the history.
        change = await ask(world, action="update", changes={"message_title": "Halt"})
        await ai_dashboard.checked_apply(world.bot, device, change)
        assert change["restore"]["changes"] == {"message_title": "Stop"}
        cleared = await ask(world, action="update", changes={"exempt_roles": [], "message_title": None})
        assert (await ai_dashboard.checked_apply(world.bot, device, cleared))["saved"]["exempt_roles"] == []
        sent = await ai_dashboard.checked_apply(world.bot, device, await ask(world, action="send_panel"))
        assert sent["result"]["url"].startswith(f"https://discord.com/channels/{GUILD}/{BAIT}/")
        await ai_dashboard.checked_apply(world.bot, device, await ask(world, action="reset", changes={"scope": "all"}))
        assert (await ask(world, action="read"))["action"] == "softban"
        report = await ai_dashboard.inspect_server(world.bot, device, {"action": "diagnose", "module": "honeypot"})
        assert report["issues"] == []
    world.run(scenario)


def test_ai_cannot_skip_confirmation_validation_or_permissions(world, device):
    async def scenario():
        world.guild.get_channel(CHAT).messages = [human()]
        op = await ask(world, action="update", changes={"channel_id": "general", "enabled": True})
        with pytest.raises(HTTPException) as problem:
            await ai_dashboard.checked_apply(world.bot, device, op)
        assert problem.value.status_code == 409 and "confirm_active_channel" in problem.value.detail
        assert not (await world.cog.settings(GUILD))["enabled"]
        accepted = await ask(world, action="update", changes={"channel_id": "general", "enabled": True, "confirm_active_channel": True})
        assert "confirm_active_channel" not in accepted["changes"]
        assert (await ai_dashboard.checked_apply(world.bot, device, accepted))["verified"]
        for args in (dict(action="update", changes={"kicks": 5}), dict(action="update", changes={"action": "nuke"}),
                     dict(action="update", changes={"message_text": "@everyone"}), dict(action="update", changes={"confirm_active_channel": True}),
                     dict(action="reset", changes={"scope": "server"}), dict(action="send_panel", changes={"enabled": False}),
                     dict(action="reset", changes={"scope": "all"}, guild_id="999")):
            with pytest.raises(HTTPException):
                await ai_dashboard.checked_apply(world.bot, device, await ask(world, **args))
        world.boss.guild_permissions = permissions()
        with pytest.raises(HTTPException) as problem:
            await ask(world, action="read")
        assert problem.value.status_code == 403
        device.owner = (str(ACTOR), 999)
        with pytest.raises(HTTPException) as problem:
            await ask(world, action="read")
        assert problem.value.status_code == 404
    world.run(scenario)
