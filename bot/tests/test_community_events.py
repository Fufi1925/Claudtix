#!/usr/bin/env python3
"""Boosts and invites: one event, one message, honest counters, untouched settings.

Run:  python3 tests/test_community_events.py
"""
import asyncio
import base64
from datetime import datetime, timedelta, timezone
import io
import json
import os
import sqlite3
import sys
import tempfile
import types
import unittest
from unittest.mock import AsyncMock, patch

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import discord  # noqa: E402
from PIL import Image  # noqa: E402

from utils import advertising_banner, boost_service as boosts, community_cards as cards, guild_locale, invite_service as invites  # noqa: E402

GID, CHANNEL = 100000000000000001, 200000000000000001
NOW = datetime(2027, 1, 1, tzinfo=timezone.utc)


def picture(size=(600, 200), kind="PNG"):
    data = io.BytesIO()
    Image.new("RGB", size, "#335577").save(data, kind)
    return {"data_url": f"data:image/{kind.lower()};base64," + base64.b64encode(data.getvalue()).decode(), "name": "banner.png"}


class Role:
    def __init__(self, rid, position=1, permissions=0, managed=False):
        self.id, self.position, self.managed, self.name = rid, position, managed, f"Rolle {rid}"
        self.permissions, self.mentionable = discord.Permissions(permissions), False

    def is_default(self): return False
    def __ge__(self, other): return self.position >= other.position


class Channel:
    def __init__(self, guild, cid=CHANNEL):
        self.guild, self.id, self.name, self.sent = guild, cid, "allgemein", []
        self.permissions, self.error = discord.Permissions.all(), None

    def permissions_for(self, _): return self.permissions

    async def send(self, **message):
        if self.error:
            raise self.error
        file = message.get("file")
        self.sent.append({**message, "bytes": file.fp.read() if file else None,
                          "wire": json.dumps(message["view"].to_components(), ensure_ascii=False)})
        return types.SimpleNamespace(jump_url="https://discord.test/1")


class Member:
    def __init__(self, guild, uid=300000000000000001, name="Alex", bot=False, joined=NOW, age=400):
        self.guild, self.id, self.name, self.display_name, self.bot = guild, uid, name, name, bot
        self.mention, self.joined_at, self.created_at = f"<@{uid}>", joined, discord.utils.utcnow() - timedelta(days=age)
        self.display_avatar, self.premium_since, self.roles = types.SimpleNamespace(url="https://cdn.test/a.png"), None, []
        self.top_role, self.guild_permissions = Role(1, 10), discord.Permissions.all()
        self.add_roles, self.remove_roles = AsyncMock(), AsyncMock()
        guild.members[uid] = self

    def __str__(self): return self.name


class Guild:
    def __init__(self):
        self.id, self.name, self.icon, self.owner, self.owner_id = GID, "Testserver", None, None, 9
        self.member_count, self.premium_subscription_count, self.premium_tier, self.features = 50, 3, 1, []
        self.members, self.roles, self.channel, self.premium_subscribers = {}, {}, Channel(self), []
        self.me = types.SimpleNamespace(guild_permissions=discord.Permissions.all(), top_role=Role(2, 50))
        self.links, self.vanity = [], None

    def get_member(self, uid): return self.members.get(uid)
    def get_role(self, rid): return self.roles.get(rid)
    def get_channel(self, cid): return self.channel if cid == self.channel.id else None
    async def invites(self): return list(self.links)
    async def vanity_invite(self): return types.SimpleNamespace(uses=self.vanity)


def invite(code, uses, inviter=None, max_uses=0):
    return types.SimpleNamespace(code=code, uses=uses, max_uses=max_uses, inviter=inviter, channel=types.SimpleNamespace(id=CHANNEL))


class Base(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.folder = tempfile.TemporaryDirectory()
        self.addCleanup(self.folder.cleanup)
        for target, name, value in ((boosts, "DB_PATH", f"{self.folder.name}/boost.db"), (invites, "DB_PATH", f"{self.folder.name}/invite.db"),
                                    (boosts, "COUNT_DELAY", 0)):
            patcher = patch.object(target, name, value)
            patcher.start()
            self.addCleanup(patcher.stop)
        guild_locale._languages[GID] = "de"
        self.addCleanup(guild_locale._languages.pop, GID, None)
        self.guild = Guild()
        self.member = Member(self.guild)

    @property
    def sent(self): return self.guild.channel.sent


class Boosts(Base):
    def choose(self, **extra):
        return boosts.save(GID, {"channels": [str(CHANNEL)], **extra})

    async def test_both_reports_of_one_boost_send_one_message(self):
        self.choose()
        await asyncio.gather(boosts.boosted(self.member, since=10), boosts.boosted(self.member, message_id=77),
                             boosts.boosted(self.member, since=10), boosts.boosted(self.member, message_id=77))
        self.assertEqual(len(self.sent), 1)
        # A second boost by the same person only has a system message.
        await boosts.boosted(self.member, message_id=78, amount=2)
        self.assertEqual(len(self.sent), 2)
        past = boosts.history(GID)
        self.assertEqual([(e["status"], e["amount"]) for e in past["events"]], [("sent", 2), ("sent", 1)])
        self.assertEqual((past["month"], past["days"][-1]), (3, 3))

    async def test_new_server_gets_the_banner_and_an_old_one_stays_as_it_was(self):
        self.assertEqual(boosts.load(GID)["banner"]["mode"], "cloudtix")
        old = {"boost": {"channel": [CHANNEL], "message": "Danke {user.name}!", "embed": True, "ping": True, "image": "http://alt.test/a.png",
                         "thumbnail": "", "autodel": 30}, "boost_roles": {"roles": [5]}}
        with boosts.connect() as db:
            db.execute("INSERT INTO boost_config VALUES (?,?)", (GID, json.dumps(old)))
            db.execute("INSERT INTO boost_config VALUES (?,?)", (GID + 1, json.dumps({"boost": {"channel": [], "message": boosts.OLD_DEFAULT}})))
        config = boosts.load(GID)
        self.assertEqual(config["banner"]["mode"], "none")
        self.assertEqual((config["card"]["message"], config["card"]["image"], config["card"]["ping"], config["card"]["autodel"], config["roles"]),
                         ("Danke {user.name}!", "http://alt.test/a.png", True, 30, ["5"]))
        self.assertEqual(boosts.load(GID + 1)["banner"]["mode"], "cloudtix")
        boosts.save(GID, {"title": "Hey"})
        self.assertEqual(boosts.load(GID)["banner"]["mode"], "none", "an unrelated change adds no advertising")
        self.assertEqual(boosts.load(GID)["card"]["message"], "Danke {user.name}!")

    async def test_first_channel_of_a_new_server_keeps_the_default_banner(self):
        self.choose()
        self.assertEqual(boosts.load(GID)["banner"]["mode"], "cloudtix")
        await boosts.boosted(self.member, since=1)
        self.assertIn(advertising_banner.FILENAME, self.sent[0]["wire"])
        self.assertEqual(self.sent[0]["bytes"], advertising_banner.FOOTER.read_bytes())

    async def test_a_new_own_banner_needs_premium_and_a_saved_one_stays(self):
        from utils import banner_policy
        for module in (boosts, invites):
            with self.assertRaises(cards.CardError), patch.object(banner_policy, "own_allowed", return_value=False):
                module.save(GID, {"banner": {"mode": "custom", "upload": picture()}})
            with patch.object(banner_policy, "own_allowed", return_value=True):
                module.save(GID, {"banner": {"mode": "custom", "upload": picture()}})
            with patch.object(banner_policy, "own_allowed", return_value=False):
                module.save(GID, {"title": "Hallo", "banner": {"mode": "custom", "url": ""}})
                self.assertEqual(module.load(GID)["banner"]["mode"], "custom")
                with self.assertRaises(cards.CardError):
                    module.save(GID, {"banner": {"mode": "custom", "upload": picture((400, 100))}})

    async def test_own_banner_is_sent_and_survives_switching(self):
        from utils import banner_policy
        self.enterContext(patch.object(banner_policy, "own_allowed", return_value=True))
        self.choose(banner={"mode": "custom", "upload": picture()})
        await boosts.boosted(self.member, since=1)
        self.assertEqual(self.sent[0]["bytes"], boosts.banner_file(GID)["data"])
        boosts.save(GID, {"banner": {"mode": "none"}})
        await boosts.boosted(self.member, since=2)
        self.assertEqual((len(self.sent), self.sent[-1]["bytes"]), (2, None))
        boosts.save(GID, {"banner": {"mode": "custom"}})
        self.assertIsNotNone(boosts.load(GID)["banner_image"])
        boosts.save(GID, {"banner": {"mode": "cloudtix", "remove": True}})
        self.assertIsNone(boosts.load(GID)["banner_image"])
        with self.assertRaises(cards.CardError):
            boosts.save(GID, {"banner": {"mode": "custom"}})
        self.assertEqual(boosts.load(GID)["banner"]["mode"], "cloudtix", "a refused change saves nothing")

    async def test_no_banner_means_no_picture_at_all(self):
        self.choose(banner={"mode": "none"})
        await boosts.boosted(self.member, since=1)
        self.assertNotIn('"type": 12', self.sent[0]["wire"])
        self.assertNotIn("cloudtix", self.sent[0]["wire"].lower())

    async def test_unsafe_uploads_are_refused(self):
        svg = {"data_url": "data:image/svg+xml;base64," + base64.b64encode(b"<svg/>").decode()}
        fake = {"data_url": "data:image/png;base64," + base64.b64encode(b"<script>").decode()}
        wrong = {"data_url": picture()["data_url"].replace("image/png", "image/gif")}
        huge = {"data_url": "data:image/png;base64," + "A" * (cards.MAX_BANNER_BYTES * 4 // 3 + 400)}
        for upload in (svg, fake, wrong, huge, picture((50, 20)), "x"):
            with self.assertRaises(cards.CardError):
                boosts.save(GID, {"banner": {"mode": "custom", "upload": upload}})
        for value in ({"image": "javascript:alert(1)"}, {"image": "http://x.test/a.png"}, {"color": "red"}, {"autodel": -1}, {"message": "x" * 2001}, {"ping": "ja"}):
            with self.assertRaises(cards.CardError):
                boosts.save(GID, value)

    async def test_names_cannot_inject_placeholders_or_mentions(self):
        self.member.display_name = "{server.id} @everyone"
        self.choose(message="Danke {user.name} {unbekannt.wort}", ping=True)
        await boosts.boosted(self.member, since=1)
        self.assertNotIn(str(GID), self.sent[0]["wire"])
        self.assertIn("{unbekannt.wort}", self.sent[0]["wire"])
        allowed = self.sent[0]["allowed_mentions"].to_dict()
        self.assertEqual((allowed["parse"], allowed["users"]), ([], [self.member.id]))
        self.assertIn(self.member.mention, self.sent[0]["wire"], "a wanted notification is added to the text")

    async def test_reward_roles_follow_the_boost(self):
        good, high, power = Role(11), Role(12, 99), Role(13, 2, discord.Permissions(ban_members=True).value)
        self.guild.roles = {role.id: role for role in (good, high, power)}
        self.choose(roles=["11", "12"])
        await boosts.boosted(self.member, since=1)
        self.member.add_roles.assert_awaited_once()
        self.assertEqual(self.member.add_roles.await_args.args, (good,))
        self.assertEqual(boosts.history(GID)["events"][0]["error"], "role_high")
        self.member.roles = [good]
        await boosts.ended(self.member, 1)
        await boosts.ended(self.member, 1)
        self.member.remove_roles.assert_awaited_once()
        weak = Member(self.guild, 77)
        weak.guild_permissions = discord.Permissions.none()
        self.assertEqual(boosts.grant_problem(self.guild, weak, power), "role_power")
        self.assertEqual(boosts.grant_problem(self.guild, None, power), "role_power")
        self.assertIsNone(boosts.grant_problem(self.guild, weak, good))

    async def test_failure_is_reported_and_a_boost_without_channel_is_still_counted(self):
        self.choose()
        self.guild.channel.permissions = discord.Permissions(view_channel=True)
        await boosts.boosted(self.member, since=1)
        self.assertEqual(boosts.history(GID)["last_error"]["code"], "channel_silent")
        boosts.save(GID, {"channels": []})
        await boosts.boosted(self.member, since=2)
        self.assertEqual(boosts.history(GID)["events"][0]["status"], "quiet")

    async def test_missing_upload_permission_still_sends(self):
        permissions = discord.Permissions.all()
        permissions.administrator = permissions.attach_files = False
        self.guild.channel.permissions = permissions
        self.choose()
        await boosts.boosted(self.member, since=1)
        self.assertIn(advertising_banner.PUBLIC_URL, self.sent[0]["wire"])
        self.assertIsNone(self.sent[0]["bytes"])

    async def test_old_entries_disappear(self):
        boosts.record(GID, 1, since=1, now=1000)
        self.assertEqual(boosts.purge(1000 + 181 * 86400), 1)


class Invites(Base):
    def setUp(self):
        super().setUp()
        self.anna, self.ben = Member(self.guild, 501, "Anna"), Member(self.guild, 502, "Ben")
        self.tracker = invites.Tracker()
        invites.save(GID, {"channel_id": str(CHANNEL)})

    async def known(self, *links, vanity=None):
        self.guild.links, self.guild.vanity = list(links), vanity
        self.tracker.links, self.tracker.vanity = await invites.fetch(self.guild)

    async def join(self, uid, *links, **member):
        self.guild.links = list(links)
        person = Member(self.guild, uid, f"Neu {uid}", **member)
        await invites.joined(person, self.tracker)
        return person

    async def test_inviter_is_found_logged_and_counted_once(self):
        await self.known(invite("a", 4, self.anna), invite("b", 1, self.ben))
        person = await self.join(601, invite("a", 5, self.anna), invite("b", 1, self.ben))
        await invites.joined(person, self.tracker)  # The same event again after a reconnect.
        self.assertEqual(len(self.sent), 1)
        self.assertIn(self.anna.mention, self.sent[0]["wire"])
        self.assertEqual(invites.counts(GID, 501), {"total": 1, "fake": 0, "left": 0, "rejoin": 0, "net": 1})
        self.assertEqual(self.sent[0]["allowed_mentions"].to_dict()["parse"], [])

    async def test_leaving_and_returning_never_counts_twice(self):
        await self.known(invite("a", 0, self.anna))
        person = await self.join(601, invite("a", 1, self.anna))
        await invites.left(person)
        await invites.left(person)
        self.assertEqual(invites.counts(GID, 501)["net"], 0)
        again = await self.join(601, invite("a", 2, self.anna), joined=NOW + timedelta(days=1))
        self.assertEqual(invites.counts(GID, 501), {"total": 2, "fake": 0, "left": 1, "rejoin": 1, "net": 0})
        await invites.left(again)
        self.assertEqual(invites.counts(GID, 501)["net"], 0)

    async def test_single_use_invite_that_vanished_first(self):
        await self.known(invite("einmal", 0, self.anna, 1), invite("b", 1, self.ben))
        self.tracker.deleted("einmal")
        await self.join(601, invite("b", 1, self.ben))
        self.assertEqual(invites.history(GID)["events"][0]["inviter_id"], 501)

    async def test_two_people_at_once(self):
        await self.known(invite("a", 0, self.anna), invite("b", 0, self.ben))
        await self.join(601, invite("a", 2, self.anna), invite("b", 0, self.ben))
        await self.join(602, invite("a", 2, self.anna), invite("b", 0, self.ben))
        self.assertEqual(invites.counts(GID, 501)["total"], 2)
        # Two different invites moved together: nobody is credited by guessing.
        await self.join(603, invite("a", 3, self.anna), invite("b", 1, self.ben))
        self.assertEqual(invites.history(GID)["events"][0]["source"], "unknown")
        self.assertEqual(invites.counts(GID, 502)["total"], 0)

    async def test_server_url_bots_and_missing_permission(self):
        self.guild.features = ["VANITY_URL"]
        await self.known(invite("a", 0, self.anna), vanity=7)
        self.guild.vanity = 8
        await self.join(601, invite("a", 0, self.anna))
        await self.join(602, invite("a", 0, self.anna), bot=True)
        before = dict(self.tracker.links)
        self.guild.invites = AsyncMock(side_effect=discord.Forbidden(types.SimpleNamespace(status=403, reason="x"), "no"))
        await self.join(603)
        self.assertEqual([e["source"] for e in invites.history(GID)["events"]], ["unknown", "bot", "vanity"])
        self.assertEqual(self.tracker.links, before, "a failed read keeps the known counts")
        self.assertEqual(invites.history(GID)["sources"], {"invite": 0, "vanity": 1, "bot": 1, "unknown": 1})

    async def test_first_join_after_start_is_not_guessed(self):
        await self.join(601, invite("a", 40, self.anna))
        self.assertEqual(invites.history(GID)["events"][0]["source"], "unknown")

    async def test_young_accounts_and_own_invites_do_not_count(self):
        invites.save(GID, {"min_account_days": 7})
        await self.known(invite("a", 0, self.anna))
        await self.join(601, invite("a", 1, self.anna), age=1)
        self.assertEqual(invites.counts(GID, 501), {"total": 1, "fake": 1, "left": 0, "rejoin": 0, "net": 0})

    async def test_settings_decide_what_is_logged(self):
        invites.save(GID, {"log_unknown": False, "log_bots": False, "leave_enabled": True, "leave_message": "Tschüss {user.name}", "ping": True})
        await self.join(601)
        await self.join(602, bot=True)
        self.assertEqual(self.sent, [])
        await self.known(invite("a", 0, self.anna))
        person = await self.join(603, invite("a", 1, self.anna))
        await invites.left(person)
        self.assertIn("Tschüss", self.sent[-1]["wire"])
        self.assertEqual(self.sent[-1]["allowed_mentions"].to_dict()["parse"], [])

    async def test_existing_log_and_counters_survive(self):
        with invites.connect() as db:
            db.execute("INSERT INTO logging VALUES (?,?)", (GID + 1, CHANNEL))
            db.execute(f"CREATE TABLE invites_{GID + 1} (user_id INTEGER PRIMARY KEY, total INTEGER DEFAULT 0, fake INTEGER DEFAULT 0,"
                       " left INTEGER DEFAULT 0, rejoin INTEGER DEFAULT 0)")
            db.execute(f"INSERT INTO invites_{GID + 1} VALUES (501, 9, 1, 2, 1)")
        config = invites.load(GID + 1)
        self.assertEqual((config["channel_id"], config["banner"]["mode"]), (str(CHANNEL), "none"))
        self.assertEqual(invites.leaderboard(GID + 1)[0]["net"], 5)
        invites.adjust(GID + 1, 501, total=20)
        self.assertEqual(invites.counts(GID + 1, 501), {"total": 20, "fake": 1, "left": 2, "rejoin": 1, "net": 16})
        self.assertEqual(invites.load(GID)["banner"]["mode"], "cloudtix", "a new log starts with the banner")

    async def test_history_of_people_who_left_ends(self):
        invites.record_join(GID, 1, 1000, "unknown")
        invites.record_join(GID, 2, 1000, "unknown")
        invites.record_leave(GID, 1, 2000)
        self.assertEqual(invites.purge(2000 + 91 * 86400), 1)
        self.assertEqual(len(invites.history(GID)["events"]), 1)

    async def test_switching_the_module_reads_the_counts_again(self):
        from cogs.commands.tracking import Tracking
        from utils import guild_modules
        cog = Tracking(types.SimpleNamespace(get_guild=lambda _: self.guild, loop=asyncio.get_running_loop()))
        cog.tracker(GID).links = {}
        guild_modules.on_change("tracking", cog._switched)
        self.addCleanup(guild_modules.off_change, "tracking", cog._switched)
        self.guild.links = [invite("a", 3, self.anna)]
        with patch.object(guild_modules, "DB_PATH", f"{self.folder.name}/settings.db"):
            await guild_modules.set_enabled(GID, "tracking", False)
            self.assertNotIn(GID, cog.trackers)
            await guild_modules.set_enabled(GID, "tracking", True)
        await asyncio.sleep(0.05)
        self.assertEqual(cog.trackers[GID].links["a"].uses, 3)


class Gate(unittest.TestCase):
    def test_every_listener_and_command_obeys_the_switch(self):
        from cogs.commands.booster import Booster
        from cogs.commands.tracking import Tracking
        from utils import guild_modules
        self.assertEqual(guild_modules.module_for_callable(Booster), "booster")
        self.assertEqual(guild_modules.module_for_callable(Tracking), "tracking")


if __name__ == "__main__":
    unittest.main()
