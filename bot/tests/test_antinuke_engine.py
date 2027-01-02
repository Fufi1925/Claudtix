"""Anti-Nuke with real discord.py objects: what it detects, stops, restores and says."""
import asyncio
import json
import sqlite3
import time
import unittest

from discord_world import ADMIN, ADMIN_ROLE, CATEGORY, GENERAL, GUILD, HELPER, HIGH_ROLE, LOG, ME, MEMBER, MEMBER_ROLE, OWNER, P, TEAM, World, isolated, member, role

import discord
from discord import AuditLogAction as Action

from cogs.antinuke.guard import AntiNukeGuard
from utils import antinuke_engine, antinuke_service as service, guild_locale, nuke_alert, nuke_thresholds


class Engine(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        isolated(self)
        self.world = await World().start(AntiNukeGuard)
        self.guild, self.bot = self.world.guild, self.world.bot
        self.engine = antinuke_engine.engine(self.bot)
        self.engine.quiet = 0.1
        self.addAsyncCleanup(self.close)

    async def close(self):
        self.engine.stop()
        await asyncio.sleep(0)

    async def on(self, **patch):
        patch = {"enabled": True, "preset": "balanced", **patch}
        await service.update(self.bot, self.guild, OWNER, patch)

    def rows(self):
        db = sqlite3.connect("db/anti.db")
        try:
            return db.execute("SELECT action,outcome,counts,undone,failed,result,executor_id FROM nuke_incidents ORDER BY id").fetchall()
        finally:
            db.close()

    async def reported(self):
        self.assertTrue(await self.world.until(lambda: self.world.did("POST", f"/channels/{TEAM}/messages")), self.world.calls)

    # ── detection ───────────────────────────────────────────────────

    async def test_work_below_the_limit_is_left_alone(self):
        await self.on()
        for name in ("a", "b"):
            self.world.delete_channel(self.world.add_channel(name))
        await self.world.settle()
        self.assertFalse(self.world.did("PUT", "/bans/"))
        self.assertFalse(self.world.did("POST", "/messages"))

    async def test_mass_deletion_stops_the_person_first_and_restores_everything(self):
        await self.on()
        await self.world.settle()
        for channel_id in (GENERAL, LOG, CATEGORY):
            self.world.delete_channel(channel_id)
        await self.reported()
        order = [(call["method"], call["url"]) for call in self.world.calls if "/messages" not in call["url"]]
        self.assertEqual(order[0], ("PUT", f"/guilds/{GUILD}/bans/{ADMIN}"))
        created = {call["json"]["name"] for call in self.world.did("POST", f"/guilds/{GUILD}/channels")}
        self.assertEqual(created, {"chat", "protokoll", "Allgemein"})
        # The private channel stays private.
        log_channel = next(call for call in self.world.did("POST", "/channels") if (call["json"] or {}).get("name") == "protokoll")
        self.assertIn({"id": GUILD, "type": 0, "allow": "0", "deny": str(P.view_channel.flag)}, [{**item, "allow": str(item["allow"]), "deny": str(item["deny"])} for item in log_channel["json"]["permission_overwrites"]])
        (action, outcome, counts, undone, failed, result, person), = self.rows()
        self.assertEqual((action, outcome, json.loads(counts), undone, failed, result, person), ("channel_delete", "stopped", {"channel_delete": 3}, 3, 0, "banned", ADMIN))

    async def test_a_long_attack_bans_once_and_is_one_message(self):
        await self.on()
        ids = [self.world.add_channel(f"raid-{number}", OWNER) for number in range(40)]
        await self.world.settle()
        self.world.calls.clear()
        for channel_id in ids:
            self.world.delete_channel(channel_id)
        await self.reported()
        self.assertEqual(len(self.world.did("PUT", "/bans/")), 1)
        self.assertEqual(len(self.world.did("POST", f"/guilds/{GUILD}/channels")), 40)
        self.assertEqual(len(self.world.did("POST", f"/channels/{TEAM}/messages")), 1)
        self.assertEqual(len(self.rows()), 1)
        # More of it after the first report edits that message.
        self.world.delete_channel(GENERAL)
        self.assertTrue(await self.world.until(lambda: self.world.did("PATCH", f"/channels/{TEAM}/messages/")))
        self.assertEqual((len(self.world.did("PUT", "/bans/")), len(self.rows()), self.rows()[0][3]), (1, 1, 41))

    async def test_spreading_an_attack_over_several_areas_does_not_help(self):
        await self.on()
        roles = []
        for number in range(2):
            self.world.next += 1
            roles.append(self.world.next)
            self.world.feed("guild_role_create", {"guild_id": str(GUILD), "role": role(roles[-1], f"r{number}", 1)})
        for channel_id in (GENERAL, LOG):
            self.world.delete_channel(channel_id)
        for role_id in roles:
            self.world.feed("guild_role_delete", {"guild_id": str(GUILD), "role_id": str(role_id)})
            self.world.audit(Action.role_delete, ADMIN, role_id)
        for target in (MEMBER, HELPER):
            self.world.audit(Action.ban, ADMIN, target)
        self.assertTrue(await self.world.until(lambda: self.world.did("PUT", f"/bans/{ADMIN}")))

    async def test_without_a_limit_the_first_change_counts(self):
        """Servers from before this version, which never chose a limit."""
        await self.on(preset="strict")
        self.world.delete_channel(GENERAL)
        self.assertTrue(await self.world.until(lambda: self.world.did("PUT", f"/bans/{ADMIN}")))

    async def test_who_is_never_stopped(self):
        await self.on(preset="strict", exceptions={str(ADMIN): ["chdl"]}, trusted=[str(HELPER)])
        for actor in (OWNER, ADMIN, HELPER, ME):
            self.world.delete_channel(self.world.add_channel("x", OWNER), actor)
        await self.world.settle()
        self.assertFalse(self.world.did("PUT", "/bans/"))
        # An exception covers its area, nothing else.
        self.world.add_channel("y", ADMIN)
        self.assertTrue(await self.world.until(lambda: self.world.did("PUT", f"/bans/{ADMIN}")))

    async def test_nobody_above_the_bot_is_touched_or_reported(self):
        await self.on(preset="strict")
        self.world.feed("guild_member_update", {"guild_id": str(GUILD), **member(MEMBER, "member", [HIGH_ROLE])})
        self.world.delete_channel(GENERAL, MEMBER)
        await self.world.settle()
        self.assertFalse([call for call in self.world.calls if call["method"] != "GET"])

    async def test_cosmetic_changes_and_old_entries_do_not_count(self):
        await self.on(preset="strict")
        self.world.audit(Action.channel_update, ADMIN, GENERAL, [("topic", "a", "b"), ("rate_limit_per_user", 0, 5)])
        self.world.audit(Action.role_update, ADMIN, MEMBER_ROLE, [("color", 1, 2)])
        self.world.audit(Action.guild_update, ADMIN, GUILD, [("afk_timeout", 60, 300)])
        self.world.audit(Action.integration_create, ADMIN, 77, [("type", None, "discord")])
        self.world.audit(Action.channel_delete, ADMIN, 1, seconds_ago=600)
        await self.world.settle()
        self.assertFalse([call for call in self.world.calls if call["method"] != "GET"])

    async def test_off_means_off_for_server_area_and_module(self):
        from utils import guild_modules
        await self.on(preset="strict", areas={"chdl": {"enabled": False}})
        self.world.delete_channel(GENERAL)
        await service.update(self.bot, self.guild, OWNER, {"enabled": False})
        self.assertFalse(await guild_modules.get_enabled(GUILD, "antinuke"))
        self.world.add_channel("x")
        await self.world.settle()
        self.assertFalse(self.world.did("PUT", "/bans/"))

    # ── undoing ─────────────────────────────────────────────────────

    async def test_roles_return_with_their_members_and_channels_know_the_new_role(self):
        await self.on(preset="strict")
        self.world.feed("channel_update", {**{"id": str(GENERAL), "type": 0, "name": "chat", "position": 0, "parent_id": None, "nsfw": False, "topic": None, "guild_id": str(GUILD),
                        "permission_overwrites": [{"id": str(MEMBER_ROLE), "type": 0, "allow": "1024", "deny": "0"}]}})
        self.world.feed("guild_role_delete", {"guild_id": str(GUILD), "role_id": str(MEMBER_ROLE)})
        self.world.audit(Action.role_delete, ADMIN, MEMBER_ROLE)
        self.assertTrue(await self.world.until(lambda: len(self.world.did("PUT", "/roles/")) == 2))
        new = self.world.did("PUT", "/roles/")[0]["url"].rsplit("/", 1)[-1]
        self.assertEqual({call["url"].split("/members/")[1].split("/")[0] for call in self.world.did("PUT", "/roles/")}, {str(MEMBER), str(HELPER)})
        self.world.delete_channel(GENERAL)
        self.assertTrue(await self.world.until(lambda: self.world.did("POST", f"/guilds/{GUILD}/channels")))
        self.assertEqual([str(item["id"]) for item in self.world.did("POST", f"/guilds/{GUILD}/channels")[0]["json"]["permission_overwrites"]], [new])

    async def test_names_permissions_and_access_go_back_to_the_original(self):
        await self.on(preset="strict")
        self.world.audit(Action.role_update, ADMIN, MEMBER_ROLE, [("name", "Mitglied", "raided"), ("permissions", "0", "8")])
        self.assertTrue(await self.world.until(lambda: self.world.did("PATCH", f"/roles/{MEMBER_ROLE}")))
        body = self.world.did("PATCH", f"/roles/{MEMBER_ROLE}")[0]["json"]
        self.assertEqual((body["name"], str(body["permissions"])), ("Mitglied", "0"))
        self.world.audit(Action.channel_update, ADMIN, GENERAL, [("name", "chat", "raided")])
        self.world.audit(Action.guild_update, ADMIN, GUILD, [("name", "Testserver", "raided")])
        self.assertTrue(await self.world.until(lambda: self.world.did("PATCH", f"/guilds/{GUILD}") and self.world.did("PATCH", f"/channels/{GENERAL}")))
        self.assertEqual(self.world.did("PATCH", f"/channels/{GENERAL}")[0]["json"]["name"], "chat")

    async def test_one_changed_access_right_is_no_attack_four_are(self):
        await self.on(preset="strict")
        for number in range(4):
            if number == 3:
                await self.world.settle()
                self.assertFalse(self.world.did("PUT", "/bans/"))
            self.world.audit(Action.overwrite_create, ADMIN, GENERAL, [("allow", None, "0"), ("deny", None, "1024")], {"id": str(MEMBER_ROLE), "type": "0", "role_name": "Mitglied"})
        self.assertTrue(await self.world.until(lambda: self.world.did("PUT", "/bans/")))
        self.assertTrue(await self.world.until(lambda: len(self.world.did("DELETE", f"/channels/{GENERAL}/permissions/{MEMBER_ROLE}")) == 4))

    async def test_team_permissions_for_everyone_are_undone_at_once(self):
        await self.on(preset="relaxed")
        self.world.audit(Action.role_update, ADMIN, GUILD, [("permissions", "0", "8")])
        self.assertTrue(await self.world.until(lambda: self.world.did("PATCH", f"/roles/{GUILD}")))
        self.assertTrue(self.world.did("PUT", f"/bans/{ADMIN}"))

    async def test_bans_bots_webhooks_and_team_roles_are_taken_back(self):
        await self.on(preset="strict")
        self.world.audit(Action.ban, ADMIN, MEMBER)
        rogue = 10**17 + 90
        self.world.feed("guild_member_add", {"guild_id": str(GUILD), **member(rogue, "rogue", bot=True)})
        self.world.audit(Action.bot_add, ADMIN, rogue)
        self.world.audit(Action.webhook_create, ADMIN, 555, [("name", None, "spam"), ("channel_id", None, str(GENERAL))])
        self.world.audit(Action.member_role_update, ADMIN, HELPER, [("$add", None, [{"id": str(ADMIN_ROLE), "name": "Admin"}])], {"integration_type": None})
        done = lambda: (self.world.did("DELETE", f"/bans/{MEMBER}") and self.world.did("DELETE", f"/members/{rogue}") and self.world.did("DELETE", "/webhooks/555") and self.world.did("DELETE", f"/members/{HELPER}/roles/{ADMIN_ROLE}"))
        self.assertTrue(await self.world.until(done), self.world.calls)
        self.assertEqual(len(self.world.did("PUT", "/bans/")), 1)

    async def test_harmless_roles_may_be_given(self):
        await self.on(preset="strict")
        self.world.audit(Action.member_role_update, ADMIN, HELPER, [("$add", None, [{"id": str(MEMBER_ROLE), "name": "Mitglied"}])], {"integration_type": None})
        await self.world.settle()
        self.assertFalse(self.world.calls)

    async def test_restoring_can_be_turned_off(self):
        await self.on(preset="strict", restore=False)
        self.world.delete_channel(GENERAL)
        await self.reported()
        self.assertFalse(self.world.did("POST", f"/guilds/{GUILD}/channels"))

    # ── consequences ────────────────────────────────────────────────

    async def test_team_roles_are_removed_and_others_stay(self):
        await self.on(preset="strict", response="strip")
        self.world.feed("guild_member_update", {"guild_id": str(GUILD), **member(ADMIN, "admin", [ADMIN_ROLE, MEMBER_ROLE])})
        self.world.delete_channel(GENERAL)
        self.assertTrue(await self.world.until(lambda: self.world.did("PATCH", f"/members/{ADMIN}")))
        self.assertEqual([str(item) for item in self.world.did("PATCH", f"/members/{ADMIN}")[0]["json"]["roles"]], [str(MEMBER_ROLE)])
        self.assertFalse(self.world.did("PUT", "/bans/"))

    async def test_observing_changes_nothing_but_reports(self):
        await self.on(preset="strict", response="observe")
        self.world.delete_channel(GENERAL)
        await self.reported()
        self.assertFalse([call for call in self.world.calls if call["method"] in ("PUT", "DELETE") or call["url"].endswith("/channels")])
        self.assertIn("Anti-Nuke beobachtet nur", self.world.texts())

    async def test_a_refused_ban_falls_back_and_says_so_if_nothing_works(self):
        await self.on(preset="strict")
        self.world.refuse[("PUT", "/bans/")] = 403
        self.world.delete_channel(GENERAL)
        self.assertTrue(await self.world.until(lambda: self.world.did("DELETE", f"/members/{ADMIN}")))
        await self.reported()
        self.assertEqual(self.rows()[0][5], "kicked")

    async def test_nothing_works_but_the_damage_is_undone(self):
        await self.on(preset="strict")
        self.world.refuse.update({("PUT", "/bans/"): 403, ("DELETE", "/members/"): 403, ("PATCH", "/members/"): 403})
        self.world.delete_channel(GENERAL)
        await self.reported()
        self.assertEqual(self.rows()[0][1:2] + self.rows()[0][5:6], ("partial", "failed"))
        self.assertIn("Person noch aktiv", self.world.texts())

    async def test_making_oneself_administrator_costs_the_role_and_ten_minutes(self):
        await self.on()
        self.world.audit(Action.member_role_update, MEMBER, MEMBER, [("$add", None, [{"id": str(ADMIN_ROLE), "name": "Admin"}])], {"integration_type": None})
        await self.reported()
        self.assertTrue(self.world.did("DELETE", f"/members/{MEMBER}/roles/{ADMIN_ROLE}"))
        self.assertTrue(self.world.did("PATCH", f"/members/{MEMBER}")[0]["json"]["communication_disabled_until"])
        self.assertFalse(self.world.did("PUT", "/bans/") or self.world.did("POST", "/users/@me/channels"))

    # ── @everyone ───────────────────────────────────────────────────

    async def test_everyone_is_allowed_once_and_only_the_person_loses_messages(self):
        await self.on()
        self.world.say("@everyone hallo", OWNER, mention_everyone=True)
        first = self.world.say("@everyone eins", ADMIN, mention_everyone=True)
        await self.world.settle()
        self.assertFalse(self.world.calls)
        second = self.world.say("@everyone zwei", ADMIN, mention_everyone=True)
        self.assertTrue(await self.world.until(lambda: len(self.world.did("DELETE", f"/channels/{GENERAL}/messages/")) == 2))
        self.assertEqual({call["url"].rsplit("/", 1)[-1] for call in self.world.did("DELETE", "/messages/")}, {first["id"], second["id"]})
        self.assertTrue(self.world.did("PATCH", f"/members/{ADMIN}"))
        self.assertFalse(self.world.did("PUT", "/bans/"))

    # ── reports ─────────────────────────────────────────────────────

    async def test_report_names_everything_and_pings_nobody(self):
        await self.on(preset="strict")
        self.world.delete_channel(GENERAL)
        await self.reported()
        call = self.world.did("POST", f"/channels/{TEAM}/messages")[0]["json"]
        text = self.world.texts(part=f"/channels/{TEAM}/messages")
        for part in ("Angriff gestoppt", f"<@{ADMIN}>", "1× Kanal gelöscht", "Gebannt", "1 rückgängig gemacht"):
            self.assertIn(part, text)
        self.assertEqual(call["allowed_mentions"]["parse"], [])
        self.assertTrue(await self.world.until(lambda: self.world.did("POST", "/users/@me/channels")))

    async def test_english_report(self):
        guild_locale._languages[GUILD] = "en"
        await self.on(preset="strict")
        self.world.delete_channel(GENERAL)
        await self.reported()
        text = self.world.texts(part=f"/channels/{TEAM}/messages")
        for part in ("Attack stopped", "1× Channel deleted", "Banned", "1 undone"):
            self.assertIn(part, text)
        self.assertNotRegex(text, r"Kanal|gestoppt|Maßnahme|Person noch")

    async def test_reports_never_go_to_a_public_channel(self):
        await self.on()
        settings = await nuke_alert.get_settings(GUILD)
        self.assertEqual((await nuke_alert.alert_channel(self.guild, settings)).id, TEAM)
        self.world.feed("channel_delete", {"id": str(TEAM), "type": 0, "name": "team", "position": 0, "guild_id": str(GUILD), "permission_overwrites": []})
        self.world.feed("channel_delete", {"id": str(LOG), "type": 0, "name": "protokoll", "position": 0, "guild_id": str(GUILD), "permission_overwrites": []})
        created = await nuke_alert.alert_channel(self.guild, settings)
        self.assertEqual(created.name, nuke_alert.ALERT_CHANNEL_NAME)
        self.assertFalse(created.permissions_for(self.guild.default_role).view_channel)

    async def test_a_deleted_report_channel_is_followed_to_its_copy(self):
        await self.on(preset="strict")
        await service.update_alerts(self.guild, OWNER, {"channel_id": str(LOG)})
        self.world.delete_channel(LOG)
        self.assertTrue(await self.world.until(lambda: self.world.did("POST", "/messages")))
        new = (await nuke_alert.get_settings(GUILD))["channel_id"]
        self.assertNotEqual(new, LOG)
        self.assertEqual(self.guild.get_channel(new).name, "protokoll")

    async def test_help_appears_once_and_only_if_something_is_missing(self):
        await self.on(preset="strict", restore=False)
        for channel_id in (GENERAL, LOG):
            self.world.delete_channel(channel_id)
        created = lambda: [call for call in self.world.did("POST", f"/guilds/{GUILD}/channels") if call["json"]["name"] == "backup"]
        self.assertTrue(await self.world.until(created))
        await self.world.settle(0.3)
        self.assertEqual(len(created()), 1)
        self.assertIn("Nicht alles kam von selbst zurück", self.world.texts())
        self.assertTrue(nuke_alert.recent_attack(GUILD))

    async def test_one_event_costs_little_time(self):
        """Ten thousand entries of somebody who is exempt, with warm settings."""
        await self.on(exceptions={str(ADMIN): ["chup"]})
        class Entry:
            action, guild, user_id, user, id = Action.channel_update, self.guild, ADMIN, None, 1
            before, after, target, extra, created_at = [("name", "a")], [("name", "b")], discord.Object(GENERAL), None, discord.utils.utcnow()
        await self.engine.entry(Entry)
        started = time.perf_counter()
        for _ in range(10000):
            await self.engine.entry(Entry)
        self.assertLess(time.perf_counter() - started, 15)


class Counting(unittest.TestCase):
    def setUp(self):
        nuke_thresholds._buckets.clear()

    def reached(self, event, person=1, guild=1, area="chdl", ago=0, **settings):
        from datetime import datetime, timedelta, timezone
        return nuke_thresholds.reached(guild, area, person, **{"limit": 2, "window": 30, **settings}, event_id=event, created_at=datetime.now(timezone.utc) - timedelta(seconds=ago))

    def test_the_next_one_after_the_limit_counts_and_people_are_separate(self):
        self.assertEqual([self.reached(number) for number in range(4)], [False, False, True, True])
        self.assertFalse(self.reached(9, person=2) or self.reached(9, guild=2) or self.reached(9, area="rldl"))

    def test_the_same_entry_never_counts_twice_and_old_ones_expire(self):
        self.assertFalse(any(self.reached(1) for _ in range(5)))
        self.assertFalse(self.reached(2, ago=40) or self.reached(3, ago=41))
        self.assertFalse(self.reached(4, ago=500, limit=0))

    def test_new_settings_start_from_zero(self):
        self.reached(1), self.reached(2)
        self.assertFalse(self.reached(3, revision=1))

    def test_memory_is_limited(self):
        for number in range(nuke_thresholds.MAX_BUCKETS + 50):
            self.reached(number, person=number)
        self.assertLessEqual(len(nuke_thresholds._buckets), nuke_thresholds.MAX_BUCKETS)


if __name__ == "__main__":
    unittest.main()
