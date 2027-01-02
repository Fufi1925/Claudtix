"""Settings of Anti-Nuke and AutoMod: old data, rights, checks, API, commands and connected AIs."""
import asyncio
import sqlite3
import time
import unittest
from types import SimpleNamespace as NS

from discord_world import ADMIN, GENERAL, GUILD, HELPER, LOG, MEMBER, MEMBER_ROLE, OWNER, TEAM, World, isolated

import discord
from fastapi import HTTPException

from cogs.antinuke.guard import AntiNukeGuard
from cogs.automod.guard import AutoModGuard
from utils import antinuke_service, antinuke_store, automod_service, automod_store, guild_modules


def sql(path, *statements):
    db = sqlite3.connect(path)
    for statement in statements:
        db.execute(*statement) if isinstance(statement, tuple) else db.execute(statement)
    db.commit()
    db.close()


class OldData(unittest.TestCase):
    """Databases exactly as former versions wrote them."""

    def setUp(self):
        isolated(self)

    def test_antinuke_keeps_switch_limits_exceptions_and_the_one_trusted_person(self):
        columns = ", ".join(f"{name} BOOLEAN DEFAULT FALSE" for name in antinuke_store.COLUMNS)
        sql("db/anti.db", "CREATE TABLE antinuke (guild_id INTEGER PRIMARY KEY, status BOOLEAN)", "INSERT INTO antinuke VALUES (1,1)",
            "CREATE TABLE antinuke_modules (guild_id INTEGER, action TEXT, enabled BOOLEAN NOT NULL DEFAULT 1, PRIMARY KEY (guild_id, action))", "INSERT INTO antinuke_modules VALUES (1,'chcr',0)",
            "CREATE TABLE antinuke_thresholds (guild_id INTEGER NOT NULL, action TEXT NOT NULL, advanced INTEGER NOT NULL DEFAULT 0, action_limit INTEGER NOT NULL DEFAULT 2, window_seconds INTEGER NOT NULL DEFAULT 30, revision INTEGER NOT NULL DEFAULT 1, PRIMARY KEY(guild_id,action))",
            "INSERT INTO antinuke_thresholds VALUES (1,'ban',1,7,90,4)",
            f"CREATE TABLE whitelisted_users (guild_id INTEGER, user_id INTEGER, {columns}, PRIMARY KEY (guild_id, user_id))", "INSERT INTO whitelisted_users (guild_id,user_id,ban,mngstemo) VALUES (1,55,1,1)",
            "CREATE TABLE extraowners (guild_id INTEGER PRIMARY KEY, owner_id INTEGER)", "INSERT INTO extraowners VALUES (1,77)")
        settings = antinuke_store.load(1)
        self.assertTrue(settings["configured"] and settings["enabled"] and settings["restore"])
        self.assertEqual((settings["response"], settings["trusted"], settings["exceptions"]), ("ban", [77], {55: {"ban"}}))
        self.assertEqual((settings["areas"]["chcr"]["enabled"], settings["areas"]["ban"]["limit"], settings["areas"]["ban"]["window"], settings["areas"]["chdl"]["limit"]), (False, 7, 90, None))
        # Now more than one trusted person fits, and nothing else moves.
        _, after = antinuke_store.save(1, {"trusted": ["77", "78"]})
        self.assertEqual(after["trusted"], [77, 78])
        self.assertEqual((after["exceptions"], after["areas"]["ban"]["limit"]), ({55: {"ban"}}, 7))

    def test_a_server_without_any_choice_is_not_set_up(self):
        for store in (antinuke_store, automod_store):
            self.assertFalse(store.load(5)["configured"] or store.load(5)["enabled"])

    def test_automod_adopts_the_chat_setup_and_the_former_dashboard(self):
        sql("db/automod.db", "CREATE TABLE automod (guild_id INTEGER PRIMARY KEY, enabled INTEGER DEFAULT 0)", "INSERT INTO automod VALUES (1,1),(2,1)",
            "CREATE TABLE automod_punishments (guild_id INTEGER, event TEXT, punishment TEXT, PRIMARY KEY (guild_id, event))",
            "INSERT INTO automod_punishments VALUES (1,'Anti link','Kick'),(1,'anti_spam','mute'),(1,'Anti NSFW link','Mute')",
            "CREATE TABLE automod_ignored (guild_id INTEGER, type TEXT, id INTEGER, PRIMARY KEY (guild_id, type, id))", "INSERT INTO automod_ignored VALUES (1,'role',9),(1,'channel',8)",
            "CREATE TABLE automod_logging (guild_id INTEGER, log_channel INTEGER, PRIMARY KEY (guild_id))", "INSERT INTO automod_logging VALUES (1,7)",
            "CREATE TABLE automod_rules (guild_id INTEGER NOT NULL, rule TEXT NOT NULL, enabled INTEGER DEFAULT 0, punishment TEXT DEFAULT 'mute', threshold INTEGER, window INTEGER, duration INTEGER, PRIMARY KEY (guild_id, rule))",
            "INSERT INTO automod_rules VALUES (2,'caps',1,'delete',90,10,5),(2,'spam',0,'ban',6,20,30)")
        chat, site = automod_store.load(1), automod_store.load(2)
        self.assertEqual({key for key, rule in chat["rules"].items() if rule["enabled"]}, {"links", "spam"})
        self.assertEqual((chat["rules"]["links"]["punishment"], chat["explicit"], chat["ignored_roles"], chat["ignored_channels"], chat["log_channel"]), ("kick", True, [9], [8], 7))
        self.assertEqual(site["rules"]["caps"], {"enabled": True, "punishment": "delete", "threshold": 90, "window": 10, "duration": 5})
        self.assertFalse(site["rules"]["spam"]["enabled"] or site["rules"]["duplicates"]["enabled"])
        _, after = automod_store.save(1, {"notify": False})
        self.assertEqual({key: value for key, value in after.items() if key != "notify"}, {key: value for key, value in chat.items() if key != "notify"})


class Rules(unittest.TestCase):
    def setUp(self):
        isolated(self)

    def test_presets_are_recognised_and_recommended_limits_exist(self):
        for name in antinuke_store.PRESETS:
            _, after = antinuke_store.save(1, {"preset": name})
            self.assertEqual(antinuke_store.preset_of(after), name)
        _, after = antinuke_store.save(1, {"areas": {"ban": {"limit": 50}}})
        self.assertEqual(antinuke_store.preset_of(after), "custom")

    def test_invalid_values_save_nothing(self):
        for patch in ({"areas": {"ban": {"limit": 101}}}, {"areas": {"ban": {"limit": True}}}, {"areas": {"x": {}}}, {"response": "explode"}, {"enabled": 1}, {"exceptions": {"55": ["x"]}}, {"exceptions": {"abc": ["ban"]}}, {"other": 1}):
            with self.assertRaises(antinuke_store.AntinukeError, msg=patch):
                antinuke_store.save(1, {"restore": False, **patch})
        for patch in ({"rules": {"spam": {"threshold": 99}}}, {"rules": {"spam": {"punishment": "x"}}}, {"words": [{"name": "a", "words": ["x"]}]}, {"words": [{"name": "", "words": ["xx"]}]}, {"allowed_domains": ["kein punkt"]},
                      {"rules": {"links": {"duration": 0}}}, {"notify": "ja"}):
            with self.assertRaises(automod_store.AutomodError, msg=patch):
                automod_store.save(1, {"protect_staff": False, **patch})
        self.assertTrue(antinuke_store.load(1)["restore"] and automod_store.load(1)["protect_staff"])

    def test_what_counts_as_weaker(self):
        _, base = antinuke_store.save(1, {"enabled": True, "preset": "balanced"})
        weaker = lambda patch: antinuke_store.weakens(base, antinuke_store.merge(base, patch))
        for patch in ({"enabled": False}, {"preset": "relaxed"}, {"response": "kick"}, {"restore": False}, {"areas": {"ban": {"enabled": False}}}, {"areas": {"ban": {"limit": 9}}}, {"areas": {"ban": {"window": 5}}}, {"exceptions": {"9": ["ban"]}}, {"trusted": ["9"]}):
            self.assertTrue(weaker(patch), patch)
        for patch in ({"preset": "strict"}, {"areas": {"ban": {"limit": 1}}}, {"areas": {"ban": {"limit": None}}}, {"areas": {"ban": {"window": 600}}}, {"exceptions": {"9": None}}, {"enabled": True}):
            self.assertFalse(weaker(patch), patch)

    def test_events_are_limited_and_can_be_erased(self):
        automod_store.record(1, 5, "x", ["spam"], "mute", "done", 3, 1)
        automod_store.record(1, 6, "y", ["links", "spam"], "delete", "done", 1, 1)
        past = automod_store.history(1)
        self.assertEqual((past["total"], past["week"], past["messages"], past["per_rule"]), (2, 2, 4, {"spam": 2, "links": 1}))
        self.assertEqual(automod_store.erase_user(5), 1)
        sql("db/automod.db", ("UPDATE automod_events SET at=?", (time.time() - 31 * 86400,)))
        automod_store.record(1, 7, "z", ["spam"], "mute", "done", 1, 1)
        self.assertEqual([event["user_id"] for event in automod_store.history(1)["events"]], [7])


class OnServer(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        isolated(self)
        self.world = await World().start(AntiNukeGuard, AutoModGuard)
        self.guild, self.bot = self.world.guild, self.world.bot
        self.addAsyncCleanup(self.close)

    async def close(self):
        for name in ("AntiNukeGuard", "AutoModGuard"):
            self.bot.get_cog(name).engine.stop()
        await asyncio.sleep(0)

    # ── who may do what ─────────────────────────────────────────────

    async def test_an_administrator_can_strengthen_but_not_weaken(self):
        change = lambda actor, **patch: antinuke_service.update(self.bot, self.guild, actor, patch)
        await change(ADMIN, enabled=True, preset="balanced")
        await change(ADMIN, preset="strict")
        for patch in ({"enabled": False}, {"response": "observe"}, {"exceptions": {str(ADMIN): ["chdl"]}}, {"trusted": [str(ADMIN)]}):
            with self.assertRaises(antinuke_store.AntinukeError, msg=patch):
                await change(ADMIN, **patch)
        with self.assertRaises(antinuke_store.AntinukeError):
            await antinuke_service.update_alerts(self.guild, ADMIN, {"enabled": False})
        self.assertTrue(antinuke_store.load(GUILD)["enabled"])
        await change(OWNER, trusted=[str(HELPER)])
        await change(HELPER, exceptions={str(ADMIN): ["chdl"]})
        with self.assertRaises(antinuke_store.AntinukeError):
            await change(HELPER, trusted=[str(HELPER), str(ADMIN)])
        await change(f"dashboard-ai:{OWNER}", enabled=False)
        self.assertFalse(antinuke_store.load(GUILD)["enabled"])

    async def test_exceptions_cannot_be_prepared_while_it_is_off(self):
        with self.assertRaises(antinuke_store.AntinukeError):
            await antinuke_service.update(self.bot, self.guild, ADMIN, {"exceptions": {str(ADMIN): ["chdl"]}})

    async def test_the_plain_switch_starts_with_the_recommendation(self):
        await antinuke_service.update(self.bot, self.guild, ADMIN, {"enabled": True})
        self.assertEqual(antinuke_store.preset_of(antinuke_store.load(GUILD)), "balanced")
        await automod_service.update(self.bot, self.guild, ADMIN, {"enabled": True})
        self.assertEqual({key for key, rule in automod_store.load(GUILD)["rules"].items() if rule["enabled"]}, {"spam", "duplicates", "invites", "mentions"})

    async def test_a_former_module_switch_does_not_silently_win(self):
        for module, service in (("antinuke", antinuke_service), ("automod", automod_service)):
            await guild_modules.set_enabled(GUILD, module, False)
            await service.update(self.bot, self.guild, OWNER, {"enabled": True})
            self.assertTrue(await guild_modules.get_enabled(GUILD, module))
            states = await guild_modules.get_states(GUILD)
            self.assertTrue(states[module])
            await service.update(self.bot, self.guild, OWNER, {"enabled": False})
            self.assertFalse((await guild_modules.get_states(GUILD))[module])

    # ── checks ──────────────────────────────────────────────────────

    async def test_problems_are_named_in_both_languages(self):
        found = {item["code"]: item for item in antinuke_service.issues(self.bot, self.guild, antinuke_store.load(GUILD))}
        self.assertEqual(set(found), {"above"})
        self.assertIn("@Leitung", found["above"]["de"])
        weak = World(bot_permissions=discord.Permissions(view_channel=True).value)
        await weak.start(AntiNukeGuard, AutoModGuard)
        codes = {item["code"] for item in antinuke_service.issues(weak.bot, weak.guild, antinuke_store.load(GUILD))}
        self.assertLessEqual({"no_audit", "no_ban", "no_manage_roles", "no_manage_channels", "no_timeout"}, codes)
        automod_store.save(GUILD, {"enabled": True, "rules": {"spam": {"enabled": True}}})
        codes = {item["code"] for item in automod_service.issues(weak.bot, weak.guild, automod_store.load(GUILD))}
        self.assertEqual(codes, {"no_manage_messages", "no_moderate_members"})

    async def test_overviews_have_everything_and_ids_are_text(self):
        import json
        await antinuke_service.update(self.bot, self.guild, OWNER, {"enabled": True, "exceptions": {str(ADMIN): ["ban"]}})
        info = json.loads(json.dumps(await antinuke_service.overview(self.bot, self.guild, str(ADMIN))))
        self.assertEqual((info["version"], info["enabled"], info["may_weaken"], info["is_owner"], len(info["areas"]), info["exceptions"][0]["id"], info["powerful"]), (2, True, False, False, 14, str(ADMIN), 1))
        self.assertEqual(info["alerts"]["target"]["id"], str(TEAM))
        automod_store.record(GUILD, MEMBER, "m", ["spam", "w9"], "mute", "done", 2, GENERAL)
        mod = json.loads(json.dumps(await automod_service.overview(self.bot, self.guild)))
        self.assertEqual((mod["version"], mod["events"][0]["user_id"], mod["events"][0]["channel"], [rule["de"] for rule in mod["events"][0]["rules"]]), (2, str(MEMBER), "chat", ["Spam", "Wortregel"]))

    async def test_discords_own_filter_follows_the_switch(self):
        calls = []
        rule = NS(name=automod_service.NATIVE_NAMES[1], creator_id=self.guild.me.id, enabled=True)
        async def edit(**values): calls.append(values); rule.enabled = values["enabled"]
        rule.edit = edit
        async def fetch(): return [rule]
        guild = NS(me=self.guild.me, fetch_automod_rules=fetch, get_role=self.guild.get_role, get_channel=self.guild.get_channel)
        settings = {**automod_store.load(GUILD), "enabled": True, "explicit": True, "ignored_roles": [MEMBER_ROLE, 1]}
        await automod_service._native(guild, settings)
        self.assertEqual([item.id for item in calls[0]["exempt_roles"]], [MEMBER_ROLE])
        await automod_service._native(guild, {**settings, "enabled": False})
        self.assertFalse(rule.enabled)

    # ── API ─────────────────────────────────────────────────────────

    async def test_api_speaks_to_new_and_former_dashboards(self):
        from api.routes import antinuke, automod, nukealert
        answer = await antinuke.patch_antinuke(GUILD, {"enabled": True, "preset": "balanced", "actor": str(OWNER)}, self.bot)
        self.assertTrue(answer["config"]["enabled"])
        await antinuke.patch_antinuke(GUILD, {"status": False, "actor": str(OWNER)}, self.bot)
        await antinuke.patch_antinuke(GUILD, {"status": True, "actor": str(ADMIN)}, self.bot)
        with self.assertRaises(HTTPException) as refused:
            await antinuke.patch_antinuke(GUILD, {"status": False, "actor": str(ADMIN)}, self.bot)
        self.assertEqual(refused.exception.status_code, 403)
        with self.assertRaises(HTTPException):
            await antinuke.put_whitelist(GUILD, ADMIN, {"actions": {"chdl": True}, "actor": str(ADMIN)}, self.bot)
        await antinuke.put_whitelist(GUILD, ADMIN, {"actions": {"chdl": True, "ban": False}, "actor": str(OWNER)}, self.bot)
        await antinuke.patch_module(GUILD, {"action": "chcr", "enabled": False, "actor": str(OWNER)}, self.bot)
        await antinuke.patch_threshold(GUILD, {"action": "ban", "advanced": True, "limit": 1, "window_seconds": 60, "actor": str(ADMIN)}, self.bot)
        settings = antinuke_store.load(GUILD)
        self.assertEqual((settings["exceptions"], settings["areas"]["chcr"]["enabled"], settings["areas"]["ban"]["limit"]), ({ADMIN: {"chdl"}}, False, 1))
        await antinuke.delete_whitelist(GUILD, ADMIN, str(ADMIN), self.bot)
        with self.assertRaises(HTTPException):
            await antinuke.delete_whitelist(GUILD, ADMIN, str(ADMIN), self.bot)
        former = await nukealert.get_alerts(GUILD, str(OWNER), self.bot)
        self.assertEqual((former["enabled"], former["incidents"], former["channel_name"]), (True, [], "team"))
        sent = await antinuke.test_alert(GUILD, self.bot)
        self.assertEqual(sent["channel"], "team")
        self.assertIn("Testmeldung", self.world.texts())
        saved = await automod.patch_automod(GUILD, {"enabled": True, "rules": {"spam": {"enabled": True, "threshold": 7}}, "actor": "1"}, self.bot)
        self.assertEqual((saved["config"]["active_count"], saved["config"]["rules"][0]["threshold"]), (1, 7))
        for bad in ({"rules": {"x": {}}}, {"log_channel": "1"}, {"ignored_roles": ["123456789012345678"]}, {}):
            with self.assertRaises(HTTPException):
                await automod.patch_automod(GUILD, bad, self.bot)
        await automod.reset_automod(GUILD, {"keep_rules": False}, self.bot)
        rules = automod_store.load(GUILD)["rules"]
        self.assertEqual({key for key, rule in rules.items() if rule["enabled"]}, {key for key, spec in automod_store.RULES.items() if spec["recommended"]})

    # ── connected AIs ───────────────────────────────────────────────

    async def ai(self, module, member_id, **changes):
        """The way a proposal takes: validate, prepare, apply, read back."""
        from unittest.mock import AsyncMock, patch
        from utils import ai_dashboard
        person = self.guild.get_member(member_id)
        device = NS(owner=(str(member_id), GUILD), expires=time.monotonic() + 60)
        with patch.object(discord.Guild, "fetch_member", AsyncMock(return_value=person)):
            op = await ai_dashboard.prepare(self.bot, device, {"action": "update", "module": module, "changes": changes})
            return op, await ai_dashboard.checked_apply(self.bot, device, op)

    async def test_ai_reads_and_changes_antinuke_with_the_same_rights(self):
        op, result = await self.ai("antinuke", ADMIN, enabled=True, level="balanced", areas={"ban": {"limit": 2}}, report_channel="team")
        self.assertTrue(result["verified"])
        self.assertNotIn("critical", op)
        self.assertEqual((result["saved"]["areas"]["ban"]["limit"], result["saved"]["report_channel"]), (2, str(TEAM)))
        for changes, status in (({"enabled": False}, 403), ({"exceptions": {"admin": ["all"]}}, 403)):
            with self.assertRaises(HTTPException) as refused:
                await self.ai("antinuke", ADMIN, **changes, confirm_weaker=True)
            self.assertEqual(refused.exception.status_code, status)
        with self.assertRaises(HTTPException) as asked:
            await self.ai("antinuke", OWNER, enabled=False)
        self.assertEqual(asked.exception.status_code, 409)
        op, result = await self.ai("antinuke", OWNER, exceptions={"helper": ["chcr"]}, trusted_people=["admin"], confirm_weaker=True)
        self.assertTrue(op["critical"] and result["verified"])
        self.assertEqual((result["saved"]["exceptions"], result["saved"]["trusted_people"]), ({str(HELPER): ["chcr"]}, [str(ADMIN)]))

    async def test_ai_creates_changes_and_removes_automod_rules(self):
        _, result = await self.ai("automod", OWNER, enabled=True, rules={"spam": {"enabled": True, "punishment": "delete", "window": 8}}, log_channel="protokoll",
                                  word_rules=[{"name": "Werbung", "words": ["gratis nitro"], "punishment": "warn"}], allowed_domains=["https://example.com/x"])
        rule = result["saved"]["word_rules"][0]
        self.assertEqual((rule["id"], rule["punishment"], result["saved"]["log_channel"], result["saved"]["allowed_domains"]), ("w1", "warn", str(LOG), ["example.com"]))
        _, result = await self.ai("automod", OWNER, word_rules=[{"id": "w1", "enabled": False}, {"name": "Zwei", "words": ["xx"]}])
        self.assertEqual([(item["id"], item["enabled"]) for item in result["saved"]["word_rules"]], [("w1", False), ("w2", True)])
        _, result = await self.ai("automod", OWNER, word_rules=[{"id": "w1", "delete": True}])
        self.assertEqual([item["id"] for item in result["saved"]["word_rules"]], ["w2"])
        for bad in ({"rules": {"links": {"window": 5}}}, {"rules": {"spam": {"threshold": 999}}}, {"word_rules": [{"id": "w7", "enabled": True}]}, {"enabled": False}, {"unknown": 1}):
            with self.assertRaises(HTTPException, msg=bad):
                await self.ai("automod", OWNER, **bad)
        op, _ = await self.ai("automod", OWNER, enabled=False, confirm_off=True)
        self.assertTrue(op["critical"])

    async def test_ai_banner_follows_the_plan_of_the_server(self):
        from unittest.mock import patch
        from utils import banner_policy
        with patch.object(banner_policy, "own_allowed", return_value=False):
            _, result = await self.ai("banner", ADMIN, mode="none")
            self.assertEqual((result["verified"], result["saved"]["shown"]), (True, "none"))
            with self.assertRaises(HTTPException) as refused:
                await self.ai("banner", ADMIN, image_url="https://example.com/a.png")
            self.assertEqual(refused.exception.status_code, 403)
        with patch.object(banner_policy, "own_allowed", return_value=True):
            _, result = await self.ai("banner", ADMIN, mode="custom", image_url="https://example.com/a.png")
            self.assertEqual(result["saved"]["shown"], "custom")

    async def test_catalog_names_every_field(self):
        from utils import ai_dashboard
        catalog = ai_dashboard.catalog()
        for module in ("antinuke", "automod", "banner"):
            self.assertIn(module, catalog["fields"])
            self.assertIn("about", catalog[module])

    # ── commands ────────────────────────────────────────────────────

    async def test_commands_answer_in_the_server_language(self):
        from cogs.commands.antinuke import Antinuke
        from cogs.commands.automod import Automod
        from cogs.commands.anti_wl import Whitelist
        from cogs.commands.extraown import Extraowner
        from utils import guild_locale
        channel, sent = self.guild.get_channel(TEAM), self.world
        ctx = lambda author: NS(guild=self.guild, author=self.guild.get_member(author), prefix=">", send=channel.send, bot=self.bot)
        for language, words in (("de", ("Anti-Nuke ist aus", "Anti-Nuke ist an", "Nicht gespeichert", "AutoMod ist aus", "Es gibt keine Ausnahmen", "Vertrauenspersonen")),
                                ("en", ("Anti-Nuke is off", "Anti-Nuke is on", "Not saved", "AutoMod is off", "There are no exceptions", "Trusted people"))):
            guild_locale._languages[GUILD] = language
            sent.calls.clear()
            antinuke_store.save(GUILD, {"enabled": False})
            nuke = Antinuke(self.bot)
            await nuke.antinuke.callback(nuke, ctx(ADMIN))
            await nuke.antinuke.callback(nuke, ctx(ADMIN), "enable")
            extra, listed, mod = Extraowner(self.bot), Whitelist(self.bot), Automod(self.bot)
            await extra.extraowner.callback(extra, ctx(ADMIN), "set", self.guild.get_member(HELPER))
            await mod.show(ctx(ADMIN))
            await listed.whitelisted.callback(listed, ctx(ADMIN))
            await extra.extraowner.callback(extra, ctx(OWNER))
            text = sent.texts()
            for word in words:
                self.assertIn(word, text)
            self.assertTrue(all(call["json"]["flags"] & 1 << 15 for call in sent.did("POST", "/messages")))


if __name__ == "__main__":
    unittest.main()
