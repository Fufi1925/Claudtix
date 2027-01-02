#!/usr/bin/env python3
"""Auto roles: who receives what, when, and what happens when Discord says no.

Run:  python3 tests/test_autorole.py
"""
import os
import sqlite3
import sys
import tempfile
import types
import unittest
from contextlib import closing
from datetime import timedelta
from unittest.mock import patch

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import discord  # noqa: E402

from cogs.events.autorole import Autorole2  # noqa: E402
from utils import ai_autorole, autorole_service as service, autorole_store as store, bot_duties, guild_locale, guild_modules  # noqa: E402

GID, LOG, MEMBER, NEWS, BOTS, EXTRA = 100000000000000001, 200000000000000001, 500000000000000001, 500000000000000002, 500000000000000003, 500000000000000004


def refused(status):
    kind = {403: discord.Forbidden, 404: discord.NotFound}.get(status, discord.HTTPException)
    return kind(types.SimpleNamespace(status=status, reason="x"), "x")


class Role:
    def __init__(self, rid, position=1, **rights):
        self.id, self.position, self.managed, self.name, self.mention = rid, position, False, f"Rolle {rid}", f"<@&{rid}>"
        self.color, self.permissions = types.SimpleNamespace(value=0), discord.Permissions(**rights)

    def is_default(self): return False
    def __ge__(self, other): return self.position >= other.position
    def __lt__(self, other): return self.position < other.position


class Member:
    def __init__(self, guild, uid, *, bot=False, pending=False, age=100):
        self.guild, self.id, self.bot, self.pending, self.roles, self.errors = guild, uid, bot, pending, [], []
        self.created_at = discord.utils.utcnow() - timedelta(days=age)
        self.display_name, self.mention, self.display_avatar = f"M{uid}", f"<@{uid}>", types.SimpleNamespace(url="https://cdn.test/a.png")
        self.guild_permissions, self.top_role = discord.Permissions(manage_roles=True), Role(9, 40)
        guild.people[uid] = self

    async def add_roles(self, *roles, reason=None):
        if self.errors:
            raise self.errors.pop(0)
        self.roles += roles

    @property
    def ids(self): return [role.id for role in self.roles]


class Channel:
    id, name = LOG, "log"

    def __init__(self): self.sent, self.allowed = [], discord.Permissions.all()
    def permissions_for(self, _): return self.allowed
    async def send(self, **message): self.sent.append(str(message["view"].to_components()))


class Guild:
    def __init__(self):
        self.id, self.name, self.owner_id, self.unavailable, self.chunked, self.people, self.channel, self.features = GID, "Test", 1, False, True, {}, Channel(), ()
        self.roles_by_id = {rid: Role(rid) for rid in (MEMBER, NEWS, BOTS, EXTRA)}
        self.me = types.SimpleNamespace(guild_permissions=discord.Permissions.all(), top_role=Role(3, 50))

    def get_member(self, uid): return self.people.get(uid)
    def get_role(self, rid): return self.roles_by_id.get(rid)
    def get_channel(self, cid): return self.channel if cid == LOG else None


class Base(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        for target, name, value in ((store, "DB_PATH", f"{folder.name}/autorole.db"), (guild_modules, "_disabled", set()),
                                    (bot_duties, "responsible", lambda *_, **__: self.responsible)):
            patcher = patch.object(target, name, value)
            patcher.start()
            self.addCleanup(patcher.stop)
        guild_locale._languages[GID] = "de"
        self.addCleanup(guild_locale._languages.pop, GID, None)
        self.responsible, self.guild, self.time = True, Guild(), 1000.0
        self.bot = types.SimpleNamespace(get_guild=lambda gid: self.guild if gid == GID else None, guilds=[self.guild],
                                         user=types.SimpleNamespace(id=7), get_cog=lambda _: self.cog)
        self.owner = Member(self.guild, 1)
        await self.restart()

    async def restart(self):
        """A new process: only the database survives."""
        self.cog = Autorole2(self.bot)
        self.engine = self.cog.engine
        self.engine.clock = lambda: self.time
        await self.engine.load()

    async def save(self, **values): return await service.save(self.bot, self.guild, self.owner, values)

    async def join(self, uid=2, **kind):
        member = Member(self.guild, uid, **kind)
        await self.cog.on_member_join(member)
        return member

    async def later(self, seconds=5):
        self.time += seconds
        await self.engine.tick()


class Giving(Base):
    async def test_members_and_bots_have_their_own_lists_and_switches(self):
        await self.save(humans=[MEMBER, NEWS, EXTRA], bots=[BOTS])
        self.assertEqual((await self.join(2)).ids, [MEMBER, NEWS, EXTRA])
        self.assertEqual((await self.join(3, bot=True)).ids, [BOTS])
        await self.save(humans_enabled=False)
        self.assertEqual(((await self.join(4)).ids, (await self.join(5, bot=True)).ids), ([], [BOTS]))

    async def test_exceptions_and_young_accounts(self):
        await self.save(humans=[MEMBER], bots=[BOTS], exempt_users=["2"], min_account_days=7)
        self.assertEqual([(await self.join(uid, age=age)).ids for uid, age in ((2, 100), (3, 6), (4, 8))], [[], [], [MEMBER]])
        self.assertEqual((await self.join(5, bot=True, age=0)).ids, [BOTS], "the age never counts for bots")

    async def test_a_delay_survives_a_restart(self):
        await self.save(humans=[MEMBER], delay=600)
        member = await self.join()
        await self.later(300)
        self.assertEqual(member.ids, [])
        await self.restart()
        await self.later(301)
        self.assertEqual((member.ids, store.waiting()), ([MEMBER], {}))

    async def test_waiting_for_the_rules(self):
        await self.save(humans=[MEMBER], wait_for_rules=True)
        member, missed = await self.join(2, pending=True), await self.join(3, pending=True)
        await self.later(10_000)
        self.assertEqual(member.ids, [])
        before = types.SimpleNamespace(pending=True)
        member.pending = False
        await self.cog.on_member_update(before, member)
        await self.later(1)
        self.assertEqual(member.ids, [MEMBER])
        # Accepted while the bot was away.
        await self.restart()
        missed.pending = False
        await self.cog.on_ready()
        await self.later(1)
        self.assertEqual(missed.ids, [MEMBER])

    async def test_leaving_while_waiting_leaves_nothing_behind(self):
        await self.save(humans=[MEMBER], delay=60)
        await self.join()
        await self.cog.on_raw_member_remove(types.SimpleNamespace(guild_id=GID, user=types.SimpleNamespace(id=2)))
        self.assertEqual((store.waiting(), self.engine.queue), ({}, {}))

    async def test_another_bot_or_a_switched_off_module_stops_the_queue(self):
        await self.save(humans=[MEMBER], delay=60)
        member = await self.join()
        self.responsible = False
        await self.later(61)
        self.assertEqual((member.ids, len(store.waiting())), ([], 1))
        self.responsible = True
        await self.engine.load(GID)
        await self.later(1)
        self.assertEqual(member.ids, [MEMBER])

    async def test_an_outage_is_retried_only_for_the_missing_role(self):
        await self.save(humans=[MEMBER, NEWS])
        member = Member(self.guild, 2)
        member.errors = [refused(503)]
        await self.engine.joined(member)
        self.assertEqual(member.ids, [NEWS])
        await self.restart()
        await self.later(31)
        self.assertEqual(member.ids, [NEWS, MEMBER])
        self.assertEqual((store.history(GID)["given"], store.history(GID)["failed"]), (2, 0))

    async def test_retries_end_and_can_be_switched_off(self):
        await self.save(humans=[MEMBER], log_channel_id=str(LOG))
        member = Member(self.guild, 2)
        member.errors = [refused(503)] * 9
        await self.engine.joined(member)
        for _ in range(9):
            await self.later(600)
        self.assertEqual((len(member.errors), store.history(GID)["failed"], self.engine.queue), (9 - service.MAX_ATTEMPTS, 1, {}))
        self.assertEqual(len(self.guild.channel.sent), 1)
        await self.save(retry=False)
        member.errors = [refused(503)]
        await self.engine.joined(member)
        self.assertEqual((self.engine.queue, store.history(GID)["last_error"]), ({}, "discord"))

    async def test_missing_permission_deleted_role_and_order_are_named(self):
        await self.save(humans=[MEMBER, NEWS, EXTRA], log_channel_id=str(LOG))
        del self.guild.roles_by_id[NEWS]
        self.guild.roles_by_id[EXTRA].position = 99
        member = Member(self.guild, 2)
        member.errors = [refused(403)]
        await self.engine.joined(member)
        await self.later()
        text = self.guild.channel.sent[0]
        for code in ("forbidden", "role_missing", "role_high"):
            self.assertIn(service.PROBLEMS[code][0], text)
        self.assertEqual([role["problem"] for role in (await service.overview(self.bot, self.guild))["roles"]["humans"]], [None, "role_missing", "role_high"])

    async def test_somebody_who_left_again_is_no_error(self):
        await self.save(humans=[MEMBER])
        member = Member(self.guild, 2)
        member.errors = [refused(404)]
        await self.engine.joined(member)
        self.assertEqual(store.history(GID)["failed"], 0)

    async def test_log_groups_a_rush_and_respects_its_switches(self):
        await self.save(humans=[MEMBER], log_channel_id=str(LOG))
        for uid in range(2, 5):
            await self.join(uid)
        await self.later()
        self.assertEqual(len(self.guild.channel.sent), 1)
        self.assertIn("<@2>", self.guild.channel.sent[0])
        for uid in range(10, 30):
            await self.join(uid)
        await self.later()
        self.assertIn("20 neue Mitglieder", self.guild.channel.sent[1])
        await self.save(log_given=False)
        await self.join(40)
        await self.later()
        self.assertEqual(len(self.guild.channel.sent), 2)


class Saving(Base):
    async def refused(self, code, **values):
        with self.assertRaises(store.AutoroleError) as error:
            await self.save(**values)
        self.assertEqual(error.exception.code, code)

    async def test_limit_duplicates_and_impossible_roles(self):
        await self.refused("too_many", humans=[MEMBER, NEWS, BOTS, EXTRA])
        await self.refused("duplicate", bots=[BOTS, str(BOTS)])
        await self.refused("role_missing", humans=[5])
        await self.refused("channel", log_channel_id="5")
        self.guild.roles_by_id[NEWS].position = 50
        await self.refused("role_high", humans=[NEWS])
        self.guild.roles_by_id[NEWS].position, self.guild.roles_by_id[NEWS].managed = 1, True
        await self.refused("role_managed", humans=[NEWS])
        self.guild.me.guild_permissions = discord.Permissions.none()
        await self.refused("no_manage_roles", humans=[MEMBER])
        for values in ({"delay": -1}, {"delay": True}, {"delay": 86401}, {"min_account_days": 366}, {"retry": 1}, {"exempt_users": ["x"]}, {"humans": "1"}):
            await self.refused("invalid", **values)
        self.assertFalse(store.load(GID)["configured"])

    async def test_nobody_gives_away_more_than_they_hold(self):
        self.owner.id, self.guild.roles_by_id[NEWS] = 2, Role(NEWS, 1, ban_members=True)
        await self.refused("role_power", humans=[NEWS])
        self.guild.roles_by_id[MEMBER].position = 41
        await self.refused("role_actor", humans=[MEMBER])
        self.owner.id = self.guild.owner_id
        await self.save(humans=[NEWS, MEMBER])
        self.assertTrue((await service.overview(self.bot, self.guild))["roles"]["humans"][0]["powerful"])

    async def test_old_rows_keep_working_and_longer_lists_may_only_shrink(self):
        with closing(sqlite3.connect(store.DB_PATH)) as db, db:
            db.execute("DROP TABLE IF EXISTS autorole_queue")
            db.execute("DROP TABLE autorole")
            db.execute("CREATE TABLE autorole (guild_id INTEGER PRIMARY KEY, bots TEXT NOT NULL, humans TEXT NOT NULL)")
            db.execute("INSERT INTO autorole VALUES (?,?,?)", (GID, str([BOTS]), f"[{MEMBER}, {NEWS}, {BOTS}, {EXTRA}]"))
            db.execute("INSERT INTO autorole VALUES (2,'1,2','kaputt')")
        saved = store.load(GID)
        self.assertEqual((saved["configured"], saved["bots"], len(saved["humans"]), saved["delay"]), (True, [BOTS], 4, 0))
        self.assertEqual((await self.join()).ids, [MEMBER, NEWS, BOTS, EXTRA])
        self.assertEqual((store.load(2)["bots"], store.load(2)["humans"]), ([1, 2], []))
        await self.save(delay=5)
        self.assertEqual(len(store.load(GID)["humans"]), 4)
        await self.save(humans=[MEMBER, NEWS, BOTS])
        await self.refused("too_many", humans=[MEMBER, NEWS, BOTS, EXTRA])

    async def test_an_emptied_server_is_not_new_again(self):
        self.assertFalse((await service.overview(self.bot, self.guild))["configured"])
        await self.save(humans=[MEMBER])
        await self.save(humans=[])
        view = await service.overview(self.bot, self.guild)
        self.assertEqual((view["configured"], view["humans"], view["version"], len(view["history"]["days"])), (True, [], 2, 30))


class Assistant(Base):
    async def test_connected_ai_reads_and_changes_with_the_same_rules(self):
        from fastapi import HTTPException
        from utils import ai_dashboard
        ai_dashboard.validate("autorole", {"humans": [], "delay": 60, "log_channel": None})
        with self.assertRaises(HTTPException):
            ai_dashboard.validate("autorole", {"delay": 86401})
        self.guild.roles = list(self.guild.roles_by_id.values())
        found = ai_autorole.resolve(self.guild, self.owner, "auto_roles", [f"Rolle {MEMBER}", str(NEWS)])
        self.assertEqual(found, [str(MEMBER), str(NEWS)])
        await ai_autorole.apply(self.bot, self.guild, self.owner, {"humans": found, "delay": 60, "exempt_members": ["5"], "enabled": True})
        saved = await ai_autorole.snapshot(self.bot, self.guild)
        self.assertEqual((saved["humans"], saved["delay"], saved["exempt_members"], saved["enabled"]), (found, 60, ["5"], True))
        self.guild.roles_by_id[EXTRA] = Role(EXTRA, 1, administrator=True)
        for values in ({"bots": [str(EXTRA)]}, {"humans": [str(role) for role in (MEMBER, NEWS, BOTS, EXTRA)]}):
            with self.assertRaises(HTTPException):
                await ai_autorole.apply(self.bot, self.guild, self.owner, values)


if __name__ == "__main__":
    unittest.main()
