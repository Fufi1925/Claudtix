"""Jail against a simulated Discord: every role must come back, whatever goes wrong."""
import asyncio
from datetime import datetime, timedelta, timezone
import os
from pathlib import Path
import sqlite3
import sys
import time
from types import SimpleNamespace as NS

import discord
import pytest
import pytest_asyncio

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ["PYTHON_DOTENV_DISABLED"] = "1"

from cogs.commands.jail import Jail  # noqa: E402
from utils import guild_locale, guild_modules, jail_service as jail, jail_store as store  # noqa: E402

GUILD = 100000000000000001
MOD, USER, OWNER = 200000000000000001, 200000000000000002, 200000000000000003
pytestmark = pytest.mark.asyncio


def http_error(kind=discord.HTTPException, status=500):
    return kind(NS(status=status, reason="test"), "test")


class Role:
    def __init__(self, rid, position, *, managed=False, permissions=0, default=False):
        self.id, self.position, self.managed, self.default = rid, position, managed, default
        self.name, self.permissions, self.color = f"r{rid}", discord.Permissions(permissions), discord.Colour(0)

    def is_default(self): return self.default
    def __lt__(self, other): return self.position < other.position
    def __ge__(self, other): return self.position >= other.position


class Channel:
    def __init__(self, guild, cid, *, category=False):
        self.guild, self.id, self.name, self.category = guild, cid, f"c{cid}", category
        self.overwrites, self.sent, self.refuse = {}, [], False
        self._state = NS(http=NS(delete_channel_permissions=self._delete))

    @property
    def __class__(self): return discord.CategoryChannel if self.category else discord.TextChannel
    async def _delete(self, channel_id, target, *, reason=None): self.overwrites.pop(target, None)
    def overwrites_for(self, target):
        allow, deny = self.overwrites.get(target.id, discord.PermissionOverwrite()).pair()
        return discord.PermissionOverwrite.from_pair(allow, deny)
    async def set_permissions(self, target, *, overwrite, reason=None):
        if self.refuse: raise http_error(discord.Forbidden, 403)
        if overwrite is None: self.overwrites.pop(target.id, None)
        else: self.overwrites[target.id] = overwrite
    def permissions_for(self, target):
        """Discord's order: everyone, all role denies, all role allows, then the member."""
        roles = [self.guild.default_role, *(getattr(target, "roles", None) or [target])]
        seen = True
        everyone = self.overwrites_for(self.guild.default_role).view_channel
        seen = seen if everyone is None else everyone
        own = [self.overwrites_for(role).view_channel for role in roles if not role.default]
        if False in own: seen = False
        if True in own: seen = True
        personal = self.overwrites_for(target).view_channel if hasattr(target, "roles") else None
        return NS(view_channel=seen if personal is None else personal)
    async def send(self, **kwargs): self.sent.append(kwargs)


class Member:
    bot, voice = False, None

    def __init__(self, guild, uid, roles=()):
        self.guild, self.id, self.roles = guild, uid, [guild.default_role, *roles]
        self.name = self.display_name = f"m{uid}"
        self.joined_at = datetime.now(timezone.utc) - timedelta(days=30)
        self.display_avatar = NS(url="https://cdn.discordapp.com/a.png")
        self.sent, self.error, self.silent_error, self.edits = [], None, None, 0

    @property
    def top_role(self): return max(self.roles, key=lambda role: role.position)
    @property
    def guild_permissions(self):
        value = 0
        for role in self.roles: value |= role.permissions.value
        return discord.Permissions.all() if value & 8 else discord.Permissions(value)
    async def edit(self, *, roles, reason=None):
        self.edits += 1
        if self.error: raise self.error
        managed = {role.id for role in self.roles if role.managed}
        if managed != {role.id for role in roles if role.managed} or any(
                role >= self.guild.me.top_role for role in {*roles} ^ {*self.roles} if not role.default):
            raise http_error(discord.Forbidden, 403)
        self.roles = [self.guild.default_role, *roles]
        if self.silent_error: raise self.silent_error
        return self
    async def send(self, **kwargs): self.sent.append(kwargs)
    def ids(self): return {role.id for role in self.roles if not role.default}


class Guild:
    def __init__(self):
        self.id, self.name, self.owner_id = GUILD, "Testserver", OWNER
        self.default_role = Role(GUILD, 0, default=True)
        self.all = {GUILD: self.default_role}
        for role in (Role(11, 1), Role(12, 2), Role(13, 3), Role(14, 4, managed=True), Role(20, 10, permissions=8),
                     Role(30, 40), Role(31, 60)):
            self.all[role.id] = role
        self.me = None
        self.me = Member(self, 1, [Role(99, 50, managed=True, permissions=8)])
        self.channels = [Channel(self, 501, category=True), Channel(self, 502), Channel(self, 503), Channel(self, 504)]
        self.members = {}
        self.add(MOD, 30), self.add(USER, 11, 12, 13)

    def add(self, uid, *roles):
        self.members[uid] = Member(self, uid, [self.all[role] for role in roles])
        return self.members[uid]
    def get_role(self, rid): return self.all.get(rid)
    def get_channel(self, cid): return next((channel for channel in self.channels if channel.id == cid), None)
    def get_member(self, uid): return self.members.get(uid)
    async def fetch_member(self, uid):
        raise http_error(discord.NotFound, 404)
    async def create_role(self, **kwargs):
        self.all[600] = Role(600, 1)
        return self.all[600]
    async def create_text_channel(self, name, *, overwrites, reason=None):
        channel = Channel(self, 700)
        channel.overwrites = {target.id: value for target, value in overwrites.items()}
        self.channels.append(channel)
        return channel


class World:
    def __init__(self):
        self.guild = Guild()
        self.cog = Jail(NS(get_guild=lambda gid: self.guild if gid == GUILD else None))
        self.mod, self.user = self.guild.members[MOD], self.guild.members[USER]
    def settle(self): jail._touched.clear()
    def text(self, sent):
        return "\n".join(item.content for item in sent["view"].walk_children() if isinstance(item, discord.ui.TextDisplay))
    async def put(self, **kwargs):
        return await jail.imprison(self.guild, USER, actor=self.mod, **{"reason": "Spam", **kwargs})
    async def check(self):
        self.settle()
        self.cog._loaded_at = None
        await self.cog.check()


@pytest_asyncio.fixture
async def world(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    monkeypatch.setattr(jail, "SYNC_PAUSE", 0)
    monkeypatch.setattr(guild_modules, "_disabled", set())
    monkeypatch.setattr(guild_locale, "_languages", {GUILD: "de"})
    for memory in (jail.active, jail.settings_cache, jail.jobs, jail._busy, jail._touched, jail._taken, jail._locks):
        memory.clear()
    world = World()
    await jail.setup(world.guild)
    return world


async def test_setup_hides_every_channel_and_can_be_repeated(world):
    role = world.guild.get_role(600)
    assert jail.jobs[GUILD]["done"] == 4 and not jail.jobs[GUILD]["failed"] and not jail.jobs[GUILD]["running"]
    assert all(channel.overwrites_for(role).view_channel is False for channel in world.guild.channels[:4])
    assert world.guild.get_channel(700).overwrites_for(role).view_channel is True
    extra = Channel(world.guild, 505)
    world.guild.channels.append(extra)
    assert [channel.id for channel in jail.open_channels(world.guild, store.settings(GUILD))] == [505]
    job = await jail.setup(world.guild)
    assert not job["created_role"] and not job["created_channel"]
    assert jail.open_channels(world.guild, store.settings(GUILD)) == []


async def test_jail_takes_roles_and_release_returns_every_one(world):
    result = await world.put(seconds=3600)
    assert world.user.ids() == {600} and not result["changed"] and result["open_channels"] == []
    assert not world.guild.get_channel(502).permissions_for(world.user).view_channel
    assert world.guild.get_channel(700).permissions_for(world.user).view_channel
    assert store.get(GUILD, USER)["roles"] == [11, 12, 13]
    result = await jail.release(world.guild, USER, actor=world.mod)
    assert world.user.ids() == {11, 12, 13} and sorted(result["restored"]) == [11, 12, 13]
    assert store.get(GUILD, USER) is None
    past = store.history(GUILD, USER)[0]
    assert past["outcome"] == "released" and past["released_by"] == MOD and past["reason"] == "Spam"


async def test_second_jail_changes_time_but_never_the_saved_roles(world):
    await world.put(seconds=60)
    result = await world.put(seconds=None, reason="")
    assert result["changed"] and result["entry"]["ends_at"] is None and result["entry"]["reason"] == "Spam"
    assert store.get(GUILD, USER)["ends_at"] is None and store.get(GUILD, USER)["roles"] == [11, 12, 13]
    await jail.release(world.guild, USER, actor=world.mod)
    assert world.user.ids() == {11, 12, 13}


async def test_booster_keeps_role_and_loses_booster_channel(world):
    world.guild.add(USER, 11, 14)
    user = world.guild.members[USER]
    lounge, ticket = world.guild.get_channel(503), world.guild.get_channel(504)
    lounge.overwrites[14] = discord.PermissionOverwrite(view_channel=True)
    ticket.overwrites[USER] = discord.PermissionOverwrite(view_channel=True)
    result = await world.put()
    assert user.ids() == {14, 600} and result["open_channels"] == []
    assert not lounge.permissions_for(user).view_channel
    assert ticket.permissions_for(user).view_channel, "the member's own ticket stays open"
    await jail.release(world.guild, USER, actor=world.mod)
    assert user.ids() == {11, 14} and lounge.permissions_for(user).view_channel
    assert USER not in lounge.overwrites and USER in ticket.overwrites


async def test_refused_jail_leaves_nothing_behind(world):
    world.user.error = http_error(discord.Forbidden, 403)
    with pytest.raises(jail.JailError) as error:
        await world.put()
    assert error.value.code == "refused" and store.get(GUILD, USER) is None and world.user.ids() == {11, 12, 13}


async def test_lost_answer_after_jail_keeps_the_roles(world):
    world.user.silent_error = http_error()
    with pytest.raises(jail.JailError):
        await world.put()
    assert world.user.ids() == {600} and store.get(GUILD, USER)["roles"] == [11, 12, 13]
    world.user.silent_error = None
    await world.check()
    assert jail.active[(GUILD, USER)]["state"] == "active"
    await jail.release(world.guild, USER, actor=world.mod)
    assert world.user.ids() == {11, 12, 13}


async def test_failed_release_keeps_the_copy_for_the_next_try(world):
    await world.put()
    for error in (http_error(discord.Forbidden, 403), http_error()):
        world.user.error = error
        with pytest.raises(jail.JailError):
            await jail.release(world.guild, USER, actor=world.mod)
        assert store.get(GUILD, USER)["roles"] == [11, 12, 13]
    world.user.error = None
    await jail.release(world.guild, USER, actor=world.mod)
    assert world.user.ids() == {11, 12, 13}


async def test_deleted_and_too_high_roles_do_not_stop_the_others(world):
    await world.put()
    del world.guild.all[12]
    world.guild.all[13].position = 70
    result = await jail.release(world.guild, USER, actor=world.mod)
    assert world.user.ids() == {11} and result["gone"] == [12] and result["blocked"] == [13]


async def test_time_runs_out_by_itself_even_after_a_restart(world):
    await world.put(seconds=3600)
    await world.check()
    assert world.user.ids() == {600}
    store.change(GUILD, USER, ends_at=int(time.time()) - 1)
    jail.active.clear()
    world.cog = Jail(world.cog.bot)
    await world.check()
    assert world.user.ids() == {11, 12, 13} and store.history(GUILD)[0]["outcome"] == "expired"


async def test_removing_the_jail_role_by_hand_gives_everything_back(world):
    await world.put()
    world.user.roles = [world.guild.default_role]
    await world.cog.on_member_update(NS(roles=[world.guild.all[600]]), world.user)
    assert world.user.ids() == {11, 12, 13} and store.history(GUILD)[0]["outcome"] == "manual"


async def test_new_roles_wait_until_release(world):
    await world.put()
    world.user.roles.append(world.guild.all[20])
    await world.cog.on_member_update(NS(roles=[]), world.user)
    assert world.user.ids() == {600}
    await jail.release(world.guild, USER, actor=world.mod)
    assert world.user.ids() == {11, 12, 13, 20}


async def test_an_insisting_bot_does_not_cause_an_endless_loop(world):
    await world.put()
    before = world.user.edits
    for _ in range(20):
        if world.guild.all[20] not in world.user.roles:
            world.user.roles.append(world.guild.all[20])
        await jail.enforce(world.guild, world.user)
    assert world.user.edits - before == 6


async def test_leaving_and_returning_stays_in_jail(world):
    await world.put()
    world.guild.members.pop(USER)
    await world.check()
    user = world.guild.add(USER, 11)
    user.joined_at = datetime.now(timezone.utc) + timedelta(seconds=5)
    await world.cog.on_member_join(user)
    assert user.ids() == {600}
    await jail.release(world.guild, USER, actor=world.mod)
    assert user.ids() == {11, 12, 13}


async def test_release_while_away_and_ban_give_no_roles_back_later(world):
    await world.put()
    world.guild.members.pop(USER)
    assert not (await jail.release(world.guild, USER, actor=world.mod))["present"]
    user = world.guild.add(USER)
    await world.cog.on_member_join(user)
    assert user.ids() == set() and store.history(GUILD)[0]["outcome"] == "left"
    await world.put()
    await world.cog.on_member_ban(world.guild, NS(id=USER))
    assert store.get(GUILD, USER) is None and store.history(GUILD)[0]["outcome"] == "banned"


@pytest.mark.parametrize("prepare, code", [
    (lambda w: w.guild.add(USER, 31), "member_high"),
    (lambda w: w.guild.add(USER, 30), "rank"),
    (lambda w: setattr(w.guild, "owner_id", USER), "owner"),
    (lambda w: setattr(w.user, "bot", True), "bot"),
    (lambda w: w.guild.members.pop(USER), "not_member"),
    (lambda w: w.guild.all.pop(600), "role_missing"),
    (lambda w: w.guild.channels.pop(), "channel_missing"),
    (lambda w: setattr(w.guild.all[600], "position", 90), "role_high"),
    (lambda w: guild_modules._disabled.add((GUILD, "jail")), "module_off"),
])
async def test_clear_reason_when_jail_is_impossible(world, prepare, code):
    if code == "member_high":
        world.guild.owner_id = MOD
    if code == "rank":
        world.guild.add(MOD, 20), setattr(world, "mod", world.guild.members[MOD])
    prepare(world)
    with pytest.raises(jail.JailError) as error:
        await world.put()
    assert error.value.code == code and error.value.de and error.value.en and store.get(GUILD, USER) is None


async def test_nobody_jails_or_frees_themselves(world):
    with pytest.raises(jail.JailError) as error:
        await jail.imprison(world.guild, MOD, actor=world.mod)
    assert error.value.code == "self_jail"
    await world.put()
    with pytest.raises(jail.JailError) as error:
        await jail.release(world.guild, USER, actor=world.user)
    assert error.value.code == "self_release"


async def test_old_entries_are_taken_over_or_cleared(world, tmp_path):
    with sqlite3.connect(store.DB_PATH) as db:
        started = (datetime.now(timezone.utc) - timedelta(hours=1)).replace(tzinfo=None).isoformat()
        for uid, roles in ((USER, "11,12"), (MOD, "20")):
            db.execute("INSERT INTO jailed(guild_id,user_id,mod_id,reason,jailed_at,duration,roles) VALUES(?,?,?,?,?,?,?)",
                       (str(GUILD), str(uid), "5", "No reason provided", started, 1800 if uid == USER else None, roles))
    world.user.roles = [world.guild.default_role, world.guild.all[600]]
    assert store.get(GUILD, USER)["reason"] == ""
    await world.check()
    assert store.get(GUILD, MOD) is None and world.mod.ids() == {30}, "someone who never lost a role gets none"
    await world.check()
    assert world.user.ids() == {11, 12} and store.get(GUILD, USER) is None


async def test_old_database_gains_columns_without_losing_rows(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    os.mkdir("db")
    with sqlite3.connect(store.DB_PATH) as db:
        db.execute("CREATE TABLE jail_settings(guild_id TEXT PRIMARY KEY,jail_role TEXT,jail_channel TEXT,mod_role TEXT,log_channel TEXT)")
        db.execute("INSERT INTO jail_settings VALUES('1','2','3',NULL,'None')")
        db.execute("CREATE TABLE jailed(guild_id TEXT,user_id TEXT,mod_id TEXT,reason TEXT,jailed_at TEXT,duration INTEGER,PRIMARY KEY(guild_id,user_id))")
    assert store.settings(1) == {"jail_role": 2, "jail_channel": 3, "mod_role": None, "log_channel": None,
                                 "notify_member": True, "notify_channel": True}
    assert store.save_settings(1, {"notify_member": False, "jail_role": None})["jail_channel"] == 3
    assert store.settings(1)["jail_role"] is None and not store.settings(1)["notify_member"]


async def test_messages_are_components_with_custom_emojis(world, monkeypatch):
    collection = {key: f"<:ct_{key}:123456789012345678>" for key in jail.load_collection()}
    monkeypatch.setattr(jail, "load_collection", lambda: collection)
    store.save_settings(GUILD, {"log_channel": 502})
    await world.put(seconds=7200, reason="Spam @everyone")
    log, inside, private = world.guild.get_channel(502).sent[0], world.guild.get_channel(700).sent[0], world.user.sent[0]
    for sent in (log, inside, private):
        payload = sent["view"].to_components()
        assert payload[0]["type"] == 17 and "<:ct_mono_jail:" in world.text(sent) and "@everyone" not in world.text(sent).replace("@\u200beveryone", "")
        assert "embed" not in sent and sent["view"]._university_dm_custom_copy
    assert private["view"].to_components()[0].get("accent_color") is None
    assert log["view"].to_components()[0]["accent_color"] == jail.GREY
    assert "Gesicherte Rollen" in world.text(log) and "<@&11>" in world.text(log)
    button = log["view"].to_components()[0]["components"][-1]["components"][0]
    assert button["custom_id"] == f"cloudtix:jail:release:{USER}" and button["label"] == "Freilassen"
    guild_locale._languages[GUILD] = "en"
    await jail.release(world.guild, USER, actor=world.mod)
    assert "You have your previous roles back." in world.text(world.user.sent[-1])
    assert "Roles given back" in world.text(world.guild.get_channel(502).sent[-1])


async def test_switched_off_notices_stay_silent(world):
    store.save_settings(GUILD, {"notify_member": False, "notify_channel": False})
    await world.put()
    await jail.release(world.guild, USER, actor=world.mod)
    assert world.user.sent == [] and world.guild.get_channel(700).sent == []


async def test_release_button_checks_permission_again(world):
    await world.put()
    answers = []
    async def defer(**_): pass
    async def reply(**kwargs): answers.append(world.text(kwargs))
    stranger = world.guild.add(200000000000000009)
    for who in (stranger, world.mod):
        world.guild.all[30].permissions = discord.Permissions(manage_roles=True)
        item = await jail.ReleaseButton.from_custom_id(None, None, {"user": str(USER)})
        await item.callback(NS(guild=world.guild, user=who, response=NS(defer=defer), followup=NS(send=reply)))
    assert "Keine Berechtigung" in answers[0] and "aus dem Jail entlassen" in answers[1]
    assert world.user.ids() == {11, 12, 13}


async def test_moderator_role_is_enough(world):
    member = world.guild.add(200000000000000008, 11)
    assert not jail.may_use(member, store.settings(GUILD))
    assert jail.may_use(member, store.save_settings(GUILD, {"mod_role": 11}))


async def test_new_channels_are_hidden(world):
    channel = Channel(world.guild, 800)
    world.guild.channels.append(channel)
    await world.cog.on_guild_channel_create(channel)
    assert channel.overwrites_for(world.guild.all[600]).view_channel is False


async def test_durations():
    assert [jail.parse_duration(text) for text in ("30m", "2h", "1d12h", "1w", "2t")] == [1800, 7200, 129600, 604800, 172800]
    assert jail.parse_duration("Spam") is None and jail.parse_duration("5") is None and jail.parse_duration(None) is None
    for text in ("0m", "366d"):
        with pytest.raises(jail.JailError):
            jail.parse_duration(text)
    assert jail.duration_text(90000, "de") == "1 Tag, 1 Stunde" and jail.duration_text(None, "en") == "Until released"


async def test_command_keeps_the_first_word_of_the_reason(world):
    sent = []
    async def send(**kwargs): sent.append(kwargs)
    ctx = NS(guild=world.guild, author=world.mod, send=send)
    await Jail.jail.callback(world.cog, ctx, world.user, "Spam", reason="im Chat")
    assert store.get(GUILD, USER)["reason"] == "Spam im Chat" and store.get(GUILD, USER)["ends_at"] is None
    await Jail.unjail.callback(world.cog, ctx, world.user)
    await Jail.jailhistory.callback(world.cog, ctx, world.user)
    assert "Spam im Chat" in world.text(sent[-1]) and world.user.ids() == {11, 12, 13}


async def test_history_is_removed_after_the_promised_time(world):
    await world.put()
    await jail.release(world.guild, USER, actor=world.mod)
    assert store.purge_history() == 0
    assert store.purge_history(time.time() + (store.HISTORY_DAYS + 1) * 86400) == 1
