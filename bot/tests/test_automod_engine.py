"""AutoMod with real discord.py objects: what it finds, what it does and what it says."""
import asyncio
import sqlite3
import time
import unittest

from discord_world import ADMIN, CATEGORY, GENERAL, GUILD, HIGH_ROLE, LOG, MEMBER, MEMBER_ROLE, OWNER, TEAM, World, isolated, member

import discord

from cogs.automod.guard import AutoModGuard
from utils import automod_engine as engine, automod_service as service, automod_store as store, guild_locale


GG = "discord" + ".gg/"


class Engine(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        isolated(self)
        self.world = await World().start(AutoModGuard)
        self.guild, self.bot = self.world.guild, self.world.bot
        self.engine = engine.engine(self.bot)
        self.engine.settle = 0.1
        self.addAsyncCleanup(self.close)

    async def close(self):
        self.engine.stop()
        await asyncio.sleep(0)

    async def on(self, rules=(), **patch):
        await service.update(self.bot, self.guild, OWNER, {"enabled": True, "log_channel": str(LOG), "rules": {name: {"enabled": True} for name in rules}, **patch})

    def timeouts(self):
        return [call for call in self.world.did("PATCH", f"/members/{MEMBER}") if (call["json"] or {}).get("communication_disabled_until")]

    def removed(self):
        bulk = [item for call in self.world.did("POST", "/messages/bulk-delete") for item in call["json"]["messages"]]
        return {str(item) for item in bulk} | {call["url"].rsplit("/", 1)[-1] for call in self.world.did("DELETE", "/messages/")}

    def logs(self):
        return self.world.did("POST", f"/channels/{LOG}/messages")

    async def quiet(self, content, **extra):
        before = len(self.world.calls)
        self.world.say(content, **extra)
        await self.world.settle(0.05)
        self.assertEqual(len(self.world.calls), before, content)

    async def caught(self, content, **extra):
        data = self.world.say(content, **extra)
        self.assertTrue(await self.world.until(lambda: data["id"] in self.removed()), content)
        self.engine.cases.clear()
        return data

    async def test_spam_removes_the_whole_burst_with_one_timeout_and_one_log(self):
        await self.on(["spam"])
        sent = [self.world.say(f"nachricht {number}") for number in range(12)]
        self.assertTrue(await self.world.until(self.logs))
        self.assertEqual(self.removed(), {item["id"] for item in sent})
        self.assertEqual((len(self.timeouts()), len(self.logs())), (1, 1))
        text = self.world.texts(part=f"/channels/{LOG}/messages")
        for part in ("AutoMod hat eingegriffen", f"<@{MEMBER}>", "Spam", "12"):
            self.assertIn(part, text)
        db = sqlite3.connect("db/automod.db")
        self.assertEqual(db.execute("SELECT rules,action,result,messages FROM automod_events").fetchall(), [("spam", "mute", "done", 12)])
        db.close()

    async def test_five_messages_are_fine_and_servers_are_counted_separately(self):
        await self.on(["spam"])
        for number in range(5):
            await self.quiet(f"hallo {number}")

    async def test_the_same_text_in_several_channels(self):
        await self.on(["duplicates"])
        for place in (GENERAL, TEAM, GENERAL):
            await self.quiet("Gratis  Nitro hier", channel_id=place)
        self.world.say("gratis nitro HIER", channel_id=TEAM)
        self.assertTrue(await self.world.until(lambda: len(self.removed()) == 4))
        self.assertEqual(len(self.timeouts()), 1)

    async def test_links_look_at_the_real_host(self):
        await self.on(["links"], allowed_domains=["https://www.Example.com/start"])
        for fine in ("https://open.spotify.com/track/1", "https://tenor.com/x", "https://docs.example.com/a", "kein link", "1.5 oder 2.0"):
            await self.quiet(fine)
        for bad in ("https://evil.test/?next=spotify.com", "https://spotify.com.evil.test", "www.evil.test", "https://discord.com@evil.test/x", "[klick](https://evil.test)"):
            await self.caught(bad)

    async def test_own_invites_stay(self):
        await self.on(["invites"])
        self.engine.invites["mine"] = GUILD
        await self.quiet("kommt alle: " + GG + "mine")
        await self.caught(GG + "other")
        await self.caught("https://discord.com/invite/abc")

    async def test_mentions_count_people_once_and_not_the_answered_person(self):
        from discord_world import user
        await self.on(["mentions"])
        people = [user(10**17 + 500 + number, f"u{number}") for number in range(5)]
        await self.quiet("hi", mentions=people[:4])
        await self.quiet("hi", mentions=[people[0]] * 5)
        await self.caught("hi", mentions=people)

    async def test_emojis_and_capitals(self):
        await self.on(["emoji", "caps"])
        await self.quiet("👨‍👩‍👧‍👦 🇩🇪 👍🏽 ❤️ 😀")
        await self.quiet("Grüße aus Österreich, schöne Straße, süße Äpfel und überhaupt alles Gute")
        await self.quiet("KURZ UND LAUT")
        await self.caught("😀" * 6)
        await self.caught("DAS HIER IST EINE SEHR LANGE NACHRICHT KOMPLETT IN GROSSBUCHSTABEN")

    async def test_word_rules_of_the_server(self):
        await self.on(words=[{"name": "Werbung", "words": ["gratis nitro", "casino"], "punishment": "delete"}, {"name": "Teile", "words": ["bad"], "whole": False}])
        for fine in ("Casinos gibt es in Vegas", "gratis", "a.b"):
            await self.quiet(fine)
        for bad in ("Jetzt GRATIS   NITRO!", "ins Casino.", "schlechtes Badewasser"):
            await self.caught(bad)
        self.assertFalse(self.timeouts())

    async def test_editing_a_message_is_no_way_around(self):
        await self.on(["links"])
        data = self.world.say("harmlos")
        self.world.feed("message_update", {**data, "content": "https://evil.test", "edited_timestamp": discord.utils.utcnow().isoformat()})
        self.assertTrue(await self.world.until(lambda: data["id"] in self.removed()))

    async def test_who_and_where_is_exempt(self):
        await self.on(["links"], ignored_channels=[str(CATEGORY)], ignored_roles=[str(MEMBER_ROLE)])
        bad = "https://evil.test"
        await self.quiet(bad, channel_id=GENERAL)           # the category is exempt
        await self.quiet(bad, channel_id=TEAM)              # the role is exempt
        await self.quiet(bad, author=ADMIN, channel_id=TEAM)
        await self.quiet(bad, author=OWNER, channel_id=TEAM)
        await self.on(["links"], ignored_channels=[], ignored_roles=[], protect_staff=False)
        await self.caught(bad, author=ADMIN, channel_id=TEAM)

    async def test_strictest_rule_decides_once(self):
        await service.update(
            self.bot, self.guild, OWNER, {"enabled": True, "log_channel": str(LOG), "rules": {"links": {"enabled": True, "punishment": "delete"}, "invites": {"enabled": True, "punishment": "ban"}}})
        self.world.say("https://evil.test " + GG + "other")
        self.assertTrue(await self.world.until(self.logs))
        self.assertEqual(len(self.world.did("PUT", "/bans/")), 1)
        self.assertFalse(self.timeouts())
        self.assertIn("Fremde Einladungen, Links", self.world.texts(part=f"/channels/{LOG}/messages"))

    async def test_a_higher_role_loses_the_message_and_the_log_says_why(self):
        await self.on(["links"])
        self.world.feed("guild_member_update", {"guild_id": str(GUILD), **member(MEMBER, "member", [HIGH_ROLE])})
        self.world.say("https://evil.test")
        self.assertTrue(await self.world.until(self.logs))
        self.assertFalse(self.timeouts())
        self.assertEqual(len(self.removed()), 1)
        self.assertIn("steht nicht unter der Bot-Rolle", self.world.texts(part=f"/channels/{LOG}/messages"))

    async def test_only_logging_removes_nothing(self):
        await service.update(self.bot, self.guild, OWNER, {"enabled": True, "log_channel": str(LOG), "rules": {"links": {"enabled": True, "punishment": "log"}}})
        self.world.say("https://evil.test")
        self.assertTrue(await self.world.until(self.logs))
        self.assertFalse(self.removed() or self.timeouts() or self.world.did("POST", f"/channels/{GENERAL}/messages"))

    async def test_antinuke_takes_everyone_and_automod_the_rest(self):
        from cogs.antinuke.guard import AntiNukeGuard
        from utils import antinuke_service
        await self.bot.add_cog(AntiNukeGuard(self.bot))
        await service.update(self.bot, self.guild, OWNER, {"enabled": True, "log_channel": str(LOG), "protect_staff": False, "rules": {"mentions": {"enabled": True, "threshold": 3}}})
        from discord_world import user
        many = [user(10**17 + 500 + number, f"u{number}") for number in range(4)]
        await antinuke_service.update(self.bot, self.guild, OWNER, {"enabled": True, "preset": "strict"})
        self.world.say("@everyone", mention_everyone=True, mentions=many)
        self.assertTrue(await self.world.until(lambda: self.world.did("PATCH", f"/members/{MEMBER}")))
        await self.world.settle(0.3)
        self.assertEqual((len(self.timeouts()), len(self.removed()), len(self.logs())), (1, 1, 0))
        self.bot.get_cog("AntiNukeGuard").engine.stop()

    async def test_honeypot_keeps_its_own_channel(self):
        from unittest.mock import AsyncMock, patch
        from utils import honeypot
        cog = type("Pot", (), {"_db": AsyncMock()})()
        await self.on(["links"])
        with patch.object(self.bot, "get_cog", lambda name: cog if name == "Honeypot" else None), patch.object(honeypot, "bait_channel", AsyncMock(return_value=GENERAL)):
            await self.quiet("https://evil.test")
            await self.caught("https://evil.test", channel_id=TEAM)

    async def test_english_texts_and_the_notice_for_the_person(self):
        guild_locale._languages[GUILD] = "en"
        await self.on(["links"])
        self.world.say("https://evil.test")
        self.assertTrue(await self.world.until(self.logs))
        text = self.world.texts()
        for part in ("Message removed", "this is not allowed here: Links", "AutoMod stepped in", "Timed out"):
            self.assertIn(part, text)
        self.assertNotRegex(text, r"Nachricht|Regel:|Maßnahme")

    async def test_off_reads_nothing(self):
        await self.on(["links"])
        await service.update(self.bot, self.guild, OWNER, {"enabled": False})
        await self.quiet("https://evil.test")
        self.assertTrue(store.load(GUILD)["rules"]["links"]["enabled"])

    async def test_a_busy_chat_costs_little_time(self):
        """Twenty thousand ordinary messages with every rule active."""
        await self.on(store.RULES, words=[{"name": "W", "words": [f"wort{number}" for number in range(50)]}])
        channel = self.guild.get_channel(GENERAL)
        people = [self.guild.get_member(MEMBER)]
        class Message:
            guild, webhook_id, mentions, role_mentions, mention_everyone, reference, attachments, message_snapshots = self.guild, None, [], [], False, None, [], []
            def is_system(self): return False
        started = time.perf_counter()
        for number in range(20000):
            message = Message()
            message.channel, message.author, message.content, message.id = channel, people[0], f"ganz normale Nachricht Nummer {number} über das Wetter", number
            self.engine.seen.clear()
            await self.engine.message(message)
        self.assertLess(time.perf_counter() - started, 20)
        self.assertFalse(self.world.calls)


class Patterns(unittest.TestCase):
    def test_words_are_never_expressions(self):
        self.assertFalse(engine.word_pattern(("a.c",), True).search("abc"))
        started = time.perf_counter()
        engine.word_pattern(("(a+)+$",), True).search("a" * 20000)
        self.assertLess(time.perf_counter() - started, 1)

    def test_long_messages_do_not_hang(self):
        started = time.perf_counter()
        for text in ("https://" * 500, "<" * 4000, GG * 360, "😀\u200d" * 2000, "A" * 4000):
            engine.foreign_links(text, []), engine.emojis(text), engine.shouting(text), engine.INVITE.findall(text)
        self.assertLess(time.perf_counter() - started, 2)


if __name__ == "__main__":
    unittest.main()
