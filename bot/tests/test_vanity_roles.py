#!/usr/bin/env python3
"""Vanity roles: an offline member changes nothing, every real change counts once.

Run:  python3 tests/test_vanity_roles.py
"""
import asyncio
import os
import sqlite3
import sys
import tempfile
import types
import unittest
from unittest.mock import patch

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import discord  # noqa: E402

from cogs.commands.vanityroles import VanityRoles  # noqa: E402
from utils import guild_locale, guild_modules, vanity_service as service, vanity_store as store  # noqa: E402

GID, LOG, ROLE, OTHER = 100000000000000001, 200000000000000001, 500000000000000001, 500000000000000002
TEXT = "komm auf .gg/meinserver"


def refused(status=403):
    kind = {403: discord.Forbidden, 404: discord.NotFound}.get(status, discord.HTTPException)
    return kind(types.SimpleNamespace(status=status, reason="x"), "x")


class Role:
    def __init__(self, rid, position=1):
        self.id, self.position, self.managed, self.name, self.mention = rid, position, False, f"Rolle {rid}", f"<@&{rid}>"
        self.color, self.permissions, self.mentionable = types.SimpleNamespace(value=0), discord.Permissions.none(), True

    def is_default(self): return False
    def __ge__(self, other): return self.position >= other.position


class Member:
    """Copies like discord.py: an update delivers a before and an after."""
    def __init__(self, guild, uid, text="", status="online"):
        self.guild, self.id, self.bot, self.status, self.roles = guild, uid, False, status, []
        self.activities = [types.SimpleNamespace(name=text)] if text and status != "offline" else []
        self.display_name, self.mention, self.edits, self.error = f"M{uid}", f"<@{uid}>", [], None
        self.display_avatar, self.top_role = types.SimpleNamespace(url="https://cdn.test/a.png"), Role(9, 9)
        self.created_at = self.joined_at = discord.utils.utcnow()
        guild.people[uid] = self

    def __str__(self): return self.display_name

    async def add_roles(self, *roles, reason=None):
        if self.error:
            raise self.error
        self.edits += [("+", role.id) for role in roles]
        self.roles += roles

    async def remove_roles(self, *roles, reason=None):
        if self.error:
            raise self.error
        self.edits += [("-", role.id) for role in roles]
        self.roles = [role for role in self.roles if role not in roles]


class Channel:
    id, name = LOG, "log"

    def __init__(self): self.sent, self.allowed = [], discord.Permissions.all()
    def permissions_for(self, _): return self.allowed

    async def send(self, **message):
        self.sent.append(str(message["view"].to_components()))
        return types.SimpleNamespace(jump_url="https://discord.test/1")


class Guild:
    def __init__(self):
        self.id, self.name, self.unavailable, self.chunked, self.icon, self.owner, self.member_count = GID, "Test", False, True, None, None, 5
        self.premium_subscription_count, self.premium_tier, self.vanity_url_code, self.people, self.channel = 0, 0, None, {}, Channel()
        self.roles = {ROLE: Role(ROLE), OTHER: Role(OTHER, 2)}
        self.me = types.SimpleNamespace(guild_permissions=discord.Permissions.all(), top_role=Role(3, 50))

    @property
    def members(self): return list(self.people.values())
    def get_member(self, uid): return self.people.get(uid)
    def get_role(self, rid): return self.roles.get(rid)
    def get_channel(self, cid): return self.channel if cid == LOG else None


class Base(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        for target, name, value in ((store, "DB_PATH", f"{folder.name}/vanity.db"), (guild_modules, "_disabled", set()), (service, "MIN_GONE", 30.0)):
            patcher = patch.object(target, name, value)
            patcher.start()
            self.addCleanup(patcher.stop)
        guild_locale._languages[GID] = "de"
        self.addCleanup(guild_locale._languages.pop, GID, None)
        self.guild, self.time = Guild(), 1000.0
        self.bot = types.SimpleNamespace(get_guild=lambda gid: self.guild if gid == GID else None, guilds=[self.guild],
                                         intents=discord.Intents.all(), get_cog=lambda _: self.cog)
        await asyncio.to_thread(store.save_rule, GID, ".gg/MeinServer", {"role_id": ROLE, "log_channel_id": LOG})
        await self.restart()

    async def restart(self):
        """A new process: only the database survives."""
        self.cog = VanityRoles(self.bot)
        self.engine = self.cog.engine
        self.engine.clock = lambda: self.time
        await self.engine.load()

    async def presence(self, uid, text="", status="online"):
        before = self.guild.people.get(uid)
        after = Member(self.guild, uid, text, status)
        if before:
            after.roles, after.edits, after.error = before.roles, before.edits, before.error
        self.engine.presence(before or Member(Guild(), uid, "", "offline"), after)
        await self.engine.tick()
        return after

    async def later(self, seconds):
        self.time += seconds
        await self.engine.tick()

    @property
    def logs(self): return self.guild.channel.sent

    def kinds(self): return [event["kind"] for event in reversed(store.history(GID)["events"])]


class Status(Base):
    async def test_going_offline_and_back_changes_nothing(self):
        member = await self.presence(1, TEXT)
        self.assertEqual((member.edits, len(self.logs)), ([("+", ROLE)], 1))
        for _ in range(5):
            await self.presence(1, status="offline")
            await self.later(86400)
            member = await self.presence(1, TEXT)
            await self.later(600)
        self.assertEqual((member.edits, len(self.logs), self.kinds()), ([("+", ROLE)], 1, ["granted"]))

    async def test_an_empty_first_presence_after_coming_online_is_waited_out(self):
        await self.presence(1, TEXT)
        await self.presence(1, status="offline")
        await self.presence(1, "")
        await self.later(10)
        member = await self.presence(1, TEXT)
        await self.later(600)
        self.assertEqual((member.edits, len(self.logs)), ([("+", ROLE)], 1))

    async def test_a_removed_text_takes_the_role_once_after_the_wait(self):
        member = await self.presence(1, TEXT)
        member = await self.presence(1, "nichts")
        await self.later(59)
        self.assertEqual(len(member.edits), 1)
        await self.later(2)
        await self.later(600)
        self.assertEqual((member.edits, self.kinds(), len(self.logs)), ([("+", ROLE), ("-", ROLE)], ["granted", "removed"], 2))

    async def test_offline_during_the_wait_stops_it(self):
        await self.presence(1, TEXT)
        await self.presence(1, "nichts")
        await self.later(30)
        member = await self.presence(1, status="offline")
        await self.later(3600)
        self.assertEqual(member.edits, [("+", ROLE)])
        member = await self.presence(1, "nichts")
        await self.later(61)
        self.assertEqual(member.edits, [("+", ROLE), ("-", ROLE)])

    async def test_unrelated_presence_updates_cost_nothing(self):
        await self.presence(1, TEXT)
        with patch.object(store, "connect", side_effect=AssertionError("no storage")):
            for status in ("idle", "dnd", "online"):
                await self.presence(1, TEXT, status)
                await self.presence(2, "etwas anderes", status)
        self.assertFalse(self.engine.queue)


class Restarts(Base):
    async def test_restarts_and_reconnects_are_silent(self):
        await self.presence(1, TEXT)
        await self.presence(2, TEXT)
        hidden = await self.presence(2, status="offline")
        for _ in range(3):
            await self.restart()
            self.assertEqual(await self.engine.reconcile(self.guild), {"granted": 0, "removed": 0, "failed": 0})
            await self.engine.reconcile(self.guild)
            await self.later(600)
        self.assertEqual((len(hidden.edits), len(self.logs)), (1, 2))

    async def test_changes_while_the_bot_was_down_are_found(self):
        await self.presence(1, TEXT)
        self.guild.people[1].activities = []
        new = Member(self.guild, 2, TEXT)
        await self.restart()
        result = await self.engine.reconcile(self.guild)
        self.assertEqual((result["granted"], result["removed"], len(new.edits)), (1, 0, 1))
        await self.later(61)
        self.assertEqual(self.kinds(), ["granted", "granted", "removed"])

    async def test_a_crash_between_discord_and_storage_is_resolved(self):
        store.commit(GID, states=[("meinserver", 1, "pending"), ("meinserver", 2, "pending")])
        done, open_ = Member(self.guild, 1, TEXT), Member(self.guild, 2, TEXT)
        done.roles.append(self.guild.roles[ROLE])
        await self.restart()
        await self.engine.reconcile(self.guild)
        self.assertEqual((done.edits, open_.edits), ([], [("+", ROLE)]))
        self.assertEqual({entry["state"] for entry in store.holders(GID, "meinserver")}, {"granted"})

    async def test_someone_who_left_is_forgotten_and_can_return(self):
        await self.presence(1, TEXT)
        del self.guild.people[1]
        await self.engine.left(GID, 1)
        self.assertEqual(store.holder_counts(GID), {})
        self.assertEqual((await self.presence(1, TEXT)).edits, [("+", ROLE)])

    async def test_many_changes_at_once_become_one_log_line(self):
        for uid in range(1, 46):
            Member(self.guild, uid, TEXT)
        self.assertEqual((await self.engine.reconcile(self.guild))["granted"], 45)
        self.assertEqual(len(self.logs), 1)
        self.assertIn("45 Mitglieder", self.logs[0])


class Roles(Base):
    async def test_a_role_given_by_hand_is_never_taken(self):
        member = Member(self.guild, 1)
        member.roles.append(self.guild.roles[ROLE])
        await self.presence(1, TEXT)
        member = await self.presence(1, "")
        await self.later(61)
        self.assertEqual((member.edits, self.logs, store.holder_counts(GID)), ([], [], {}))

    async def take_by_hand(self):
        member = await self.presence(1, TEXT)
        before = types.SimpleNamespace(guild=self.guild, id=1, roles=list(member.roles))
        self.engine.own_edits.clear()
        member.roles = []
        await self.engine.roles_changed(before, member)
        await self.engine.tick()
        return member

    async def test_a_role_taken_by_hand_stays_away_until_the_text_was_gone(self):
        member = await self.take_by_hand()
        await self.restart()
        await self.engine.reconcile(self.guild)
        self.assertEqual(member.edits, [("+", ROLE)])
        await self.presence(1, "")
        await self.later(61)
        member = await self.presence(1, TEXT)
        self.assertEqual(member.edits, [("+", ROLE), ("+", ROLE)])

    async def test_the_server_can_ask_for_it_back(self):
        store.save_settings(GID, {"restore": True})
        await self.engine.load()
        self.assertEqual((await self.take_by_hand()).edits, [("+", ROLE), ("+", ROLE)])

    async def test_two_rules_share_one_role(self):
        store.save_rule(GID, "zweiter", {"role_id": ROLE})
        await self.engine.load()
        member = await self.presence(1, TEXT + " .gg/zweiter")
        self.assertEqual(len(member.edits), 1)
        member = await self.presence(1, ".gg/zweiter")
        await self.later(61)
        self.assertEqual(len(member.edits), 1, "the other rule still wants it")
        member = await self.presence(1, "")
        await self.later(61)
        self.assertEqual(member.edits, [("+", ROLE), ("-", ROLE)])

    async def test_exceptions(self):
        store.save_settings(GID, {"exempt_roles": [str(OTHER)], "exempt_users": ["2"]})
        await self.engine.load()
        Member(self.guild, 1).roles.append(self.guild.roles[OTHER])
        self.assertEqual(((await self.presence(1, TEXT)).edits, (await self.presence(2, TEXT)).edits), ([], []))

    async def test_a_missing_permission_is_reported_once_and_not_hammered(self):
        for uid in range(1, 9):
            Member(self.guild, uid, TEXT).error = refused(403)
        await self.engine.reconcile(self.guild)
        await self.engine.reconcile(self.guild)
        view = await service.overview(self.bot, self.guild)
        self.assertEqual(view["setups"][0]["problem"], "forbidden")
        self.assertEqual((self.logs, store.holder_counts(GID)), ([], {}))
        self.guild.roles[ROLE].position = 99
        await self.restart()
        await self.engine.reconcile(self.guild)
        self.assertEqual((await service.overview(self.bot, self.guild))["setups"][0]["problem"], "role_high")

    async def test_an_outage_is_retried_with_growing_pauses(self):
        member = Member(self.guild, 1, TEXT)
        member.error = refused(503)
        await self.engine.reconcile(self.guild)
        self.assertEqual(self.logs, [])
        await self.later(30)
        member.error = None
        await self.later(40)
        self.assertEqual((member.edits, len(self.logs)), ([("+", ROLE)], 1))

    async def test_a_failed_removal_keeps_the_entry(self):
        member = await self.presence(1, TEXT)
        member = await self.presence(1, "")
        member.error = refused(503)
        await self.later(61)
        self.assertEqual(store.holder_counts(GID), {"meinserver": 1})
        member.error = None
        await self.later(61)
        self.assertEqual(member.edits[-1], ("-", ROLE))

    async def test_deleting_a_rule_can_collect_its_roles(self):
        member = await self.presence(1, TEXT)
        store.end_rule(GID, "meinserver", take_back=True)
        await self.restart()
        await self.engine.reconcile(self.guild)
        self.assertEqual((member.edits[-1], store.snapshot(GID), len(self.logs)), (("-", ROLE), {}, 1))


class Settings(Base):
    async def test_switch_and_rule_switch(self):
        guild_modules._disabled.add((GID, "vanityroles"))
        self.assertEqual((await self.presence(1, TEXT)).edits, [])
        guild_modules._disabled.clear()
        store.save_rule(GID, "meinserver", {"enabled": False})
        await self.engine.load()
        self.assertEqual((await self.presence(2, TEXT)).edits, [])

    async def test_own_log_text_and_silent_kinds(self):
        store.save_settings(GID, {"granted": {"message": "Danke {user.name}, {vanity.trigger}, {vanity.role_name}", "title": ""}, "log_removed": False})
        await self.engine.load()
        await self.presence(1, TEXT)
        self.assertIn(f"Danke M1, .gg/meinserver, Rolle {ROLE}", self.logs[0])
        await self.presence(1, "")
        await self.later(61)
        self.assertEqual(len(self.logs), 1)
        store.reset_settings(GID, "granted")
        self.assertIsNone(store.load_settings(GID)["granted"]["message"])
        self.assertFalse(store.load_settings(GID)["log_removed"])

    def test_invite_rules_need_an_invite(self):
        for text in (".gg/abc", "gg/abc", "/abc", "DISCORD.GG/abc!", "https://www.discord.gg/abc", "discord.com/invite/abc", "(discordapp.com/invite/abc)"):
            self.assertTrue(store.matches("abc", text, "invite"), text)
        for text in ("abc", "twitch.tv/abc", "foo/abc", ".gg/abcd", ".gg/abc-2", ""):
            self.assertFalse(store.matches("abc", text, "invite"), text)
        self.assertTrue(store.matches("abc", "wir sind ABC", "text"))

    def test_an_old_database_keeps_rules_people_and_numbers(self):
        os.unlink(store.DB_PATH)
        with sqlite3.connect(store.DB_PATH) as db:
            db.execute("CREATE TABLE vanity_roles (guild_id INTEGER, vanity TEXT NOT NULL, role_id INTEGER NOT NULL,"
                       " log_channel_id INTEGER NOT NULL, current_status TEXT, PRIMARY KEY (guild_id, vanity))")
            db.execute("ALTER TABLE vanity_roles ADD COLUMN granted_total INTEGER DEFAULT 0")
            db.execute("CREATE TABLE vanity_holders (guild_id INTEGER NOT NULL, vanity TEXT NOT NULL, user_id INTEGER NOT NULL, since REAL NOT NULL,"
                       " PRIMARY KEY (guild_id, vanity, user_id))")
            db.execute("INSERT INTO vanity_roles VALUES (?,?,?,?,NULL,7)", (GID, "alt", ROLE, LOG))
            db.execute("INSERT INTO vanity_holders VALUES (?,?,?,?)", (GID, "alt", 1, 5.0))
        store.cards._ready.clear()
        rule = store.list_rules(GID)[0]
        self.assertEqual((rule["vanity"], rule["match"], rule["granted_total"], rule["log_channel_id"], rule["enabled"]), ("alt", "text", 7, LOG, True))
        self.assertEqual(store.snapshot(GID)[GID]["holders"], {"alt": {1: "granted"}})
        store.save_rule(GID, "neu", {"role_id": ROLE, "log_channel_id": None})
        self.assertEqual(len(store.list_rules(GID)), 2)

    def test_renaming_keeps_people_and_a_new_role_starts_fresh(self):
        store.commit(GID, states=[("meinserver", 1, "granted")])
        store.save_rule(GID, "anders", {}, previous="meinserver")
        self.assertEqual(store.holder_counts(GID), {"anders": 1})
        store.save_rule(GID, "anders", {"role_id": OTHER})
        self.assertEqual(store.holder_counts(GID), {})
        with self.assertRaises(store.VanityError):
            store.save_rule(GID, "x", {}, previous="weg")

    def test_old_history_is_cleared(self):
        store.commit(GID, events=[("meinserver", 1, "granted", None)], now=1)
        self.assertEqual((store.purge(), store.purge()), (1, 0))


if __name__ == "__main__":
    unittest.main()
