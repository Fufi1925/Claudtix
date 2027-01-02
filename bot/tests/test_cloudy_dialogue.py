"""Everyday language for Cloudy: German and English, typos, references, safety."""
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from utils import account_preferences, cloudy_chat, cloudy_dialogue, cloudy_intents

ENTRIES = cloudy_chat.knowledge()
GUILD = "/dashboard/guild/123456789012345678"
CONTROLS = [
    {"id": "c1", "role": "tab", "label": "Panels"}, {"id": "c2", "role": "tab", "label": "Statistik"},
    {"id": "c3", "role": "save", "label": "Änderungen speichern"},
    {"id": "c4", "role": "switch", "label": "Transkripte senden", "on": False},
    {"id": "c5", "role": "select", "label": "Sprache", "options": ["Deutsch", "Englisch"]},
    {"id": "c6", "role": "search", "label": "Einträge suchen"}, {"id": "c7", "role": "text", "label": "Titel"},
    {"id": "c8", "role": "button", "label": "Panel hinzufügen"}, {"id": "c9", "role": "close", "label": "Schließen"},
    {"id": "c10", "role": "number", "label": "Wartezeit"},
]


class Case(unittest.IsolatedAsyncioTestCase):
    async def ask(self, text, area="overview", previous=(), page=GUILD, controls=(), agent=2, back=False, destinations=()):
        ctx = cloudy_dialogue.context({"agent": agent, "page": page, "context": {"controls": list(controls), "can_go_back": back}})
        return await cloudy_intents.interpret(text, ENTRIES, list(previous), area, list(destinations), ctx)


class Everyday(Case):
    def setUp(self):
        self.enterContext(patch.object(cloudy_intents.ticket_ai, "api_key_configured", return_value=False))

    async def test_navigation(self):
        for text, target in {
            "Öffne Premium.": "premium", "Bring mich zum Ticket-Modul.": "tickets", "Geh mal Tickets.": "tickets",
            "Zeig mir die Logs.": "logging", "Geh zurück zur Homepage.": "home", "Zeig mir alle meine Server.": "guilds",
            "zeig mir alle server": "guilds", "Öffne die Einstellungen.": "settings", "tickets bitte": "tickets",
            "kannst du ma tikets aufmachen": "tickets", "ich will zu den tickets": "tickets", "ab zu leveling": "leveling",
            "show me all my servers": "guilds", "take me to the welcome module pls": "welcome", "go to ticktes": "tickets",
            "open the setings": "settings", "geh ma zu anti nuke digga": "antinuke", "bring mich zur startseite": "home",
            "zeig mir das willkommensmodul": "welcome", "mach mal tickets auf": "tickets", "ffne premum": "premium",
            "spring zu den giveaways": "giveaways", "switch to logging": "logging", "back to the homepage": "home",
        }.items():
            with self.subTest(text=text):
                intent = await self.ask(text)
                self.assertEqual((intent or {}).get("kind"), "navigate", intent)
                self.assertEqual(intent.get("destination"), target)
                self.assertNotIn("question", intent)

    async def test_every_registered_page_is_reachable_by_name(self):
        pages = [entry for entry in ENTRIES if entry.get("path") and entry["id"] not in {"other", "cloudy", "website-appearance"}]
        self.assertGreater(len(pages), 120)
        for entry in pages:
            for index, words in enumerate(("Öffne {}", "take me to {}")):
                with self.subTest(page=entry["id"], language=index):
                    intent = await self.ask(words.format(entry["title"][index]))
                    self.assertEqual((intent or {}).get("destination"), entry["id"], intent)

    async def test_nearby_page_wins(self):
        self.assertEqual((await self.ask("Öffne Premium", destinations=["premium", "guild-premium"]))["destination"], "guild-premium")
        self.assertEqual((await self.ask("Öffne Premium", page="/", destinations=["premium", "guild-premium"]))["destination"], "premium")

    async def test_switches(self):
        for text, module, state in [
            ("Aktiviere das Ticket-Modul.", "tickets", True), ("Aktiviere das Willkommensmodul.", "welcome", True),
            ("mach tickets an", "tickets", True), ("mach mal bitte das leveling aus", "leveling", False),
            ("aktivire counting", "counting", True), ("turn off the welcome module", "welcome", False),
            ("kannst du bitte die giveaways aktivieren", "giveaways", True), ("sticky ausschalten", "sticky", False),
        ]:
            with self.subTest(text=text):
                intent = await self.ask(text)
                self.assertEqual(intent["kind"], "configure")
                self.assertEqual(intent["changes"], [{"module": module, "field": "enabled", "value": state}])

    async def test_several_switches_and_values(self):
        def values(intent):
            return {item["module"] + "." + item["field"]: item["value"] for item in intent["changes"]}
        self.assertEqual(values(await self.ask("aktiviere tickets und welcome", area="tickets")), {"tickets.enabled": True, "welcome.enabled": True})
        self.assertEqual(values(await self.ask("Leveling und Counting ausschalten")), {"leveling.enabled": False, "counting.enabled": False})
        self.assertEqual(values(await self.ask("aktiviere tickets und deaktiviere welcome")), {"tickets.enabled": True, "welcome.enabled": False})
        self.assertEqual(values(await self.ask("Schalte den Mitgliederzähler ein", area="server-stats")), {"server-stats.humans_enabled": True})
        self.assertEqual(values(await self.ask("setze min xp auf 5 und max xp auf 10", area="tickets")), {"leveling.min_xp": 5, "leveling.max_xp": 10})
        self.assertEqual(values(await self.ask('Setze die Willkommensnachricht auf "Hallo {user}"')), {"welcome.welcome_message": "Hallo {user}"})

    async def test_servers_and_wishes(self):
        self.assertEqual(await self.ask("geh auf server Test Community"), {"kind": "navigate", "guild_query": "Test Community"})
        self.assertEqual((await self.ask("öffne server design"))["destination"], "design")
        self.assertNotIn("guild_query", await self.ask("zeig mir server stats"))
        self.assertIsNone(await self.ask("Ich möchte ein Ticket-System."))
        self.assertIsNone(await self.ask("mach mal alles aus", area="tickets"))

    async def test_references(self):
        opened = [{"role": "user", "text": "Öffne das Ticket-Modul"},
                  {"role": "assistant", "text": "…", "sources": ["tickets"], "intent": {"kind": "navigate", "destination": "tickets"}}]
        for text, state in {"Mach es an.": True, "Mach das Modul an.": True, "schalt das wieder aus": False, "turn it on": True, "mach an": True}.items():
            for area in ("tickets", "overview"):
                with self.subTest(text=text, area=area):
                    intent = await self.ask(text, area=area, previous=opened)
                    self.assertEqual(intent["changes"], [{"module": "tickets", "field": "enabled", "value": state}])
        # The open page is meant, not an older topic.
        self.assertEqual((await self.ask("mach es an", area="welcome", previous=opened))["changes"][0]["module"], "welcome")
        self.assertIn("question", await self.ask("Mach es an."))
        for text in ("Wo kann ich das einstellen?", "where can i change that"):
            self.assertEqual((await self.ask(text, previous=opened))["destination"], "tickets")

    async def test_back(self):
        for text in ("Geh dahin zurück, wo wir gerade waren.", "geh zurück", "zurück", "go back", "back to where we were", "zurrück bitte", "zur letzten Seite zurück"):
            with self.subTest(text=text):
                self.assertEqual(await self.ask(text, back=True), {"kind": "back"})
                self.assertIn("question", await self.ask(text))

    async def test_page_controls(self):
        for text, step in {
            "Speichern": {"control": "c3", "action": "press"}, "speicher das bitte": {"control": "c3", "action": "press"}, "save it": {"control": "c3", "action": "press"},
            "wechsel zum Tab Statistik": {"control": "c2", "action": "press"}, "geh auf Panels": {"control": "c1", "action": "press"},
            "klick auf Panel hinzufügen": {"control": "c8", "action": "press"}, "aktiviere Transkripte senden": {"control": "c4", "action": "on"},
            "stell die Sprache auf Englisch": {"control": "c5", "action": "choose", "value": "Englisch"},
            "Suche nach Max": {"control": "c6", "action": "fill", "value": "Max"},
            "setze den Titel auf „Support öffnen“": {"control": "c7", "action": "fill", "value": "Support öffnen"},
            "Schließ das Fenster": {"control": "c9", "action": "press"}, "stell Wartezeit auf 30": {"control": "c10", "action": "fill", "value": "30"},
        }.items():
            with self.subTest(text=text):
                self.assertEqual((await self.ask(text, area="tickets", controls=CONTROLS) or {}).get("steps"), [step])

    async def test_nothing_starts_by_accident(self):
        for text in ("Öffne nicht die Tickets", "Was passiert, wenn ich Tickets aktiviere?", "Erklär mir Anti-Nuke", "don't turn it on",
                     "Wie aktiviere ich Tickets?", "why is the ticket module off", "Danke!", "ich finde tickets super",
                     "Öffne https://evil.example/dashboard/tickets"):
            with self.subTest(text=text):
                self.assertIsNone(await self.ask(text, area="tickets", controls=CONTROLS))

    async def test_older_website_gets_no_new_kinds(self):
        self.assertNotIn((await self.ask("geh zurück", agent=0, back=True) or {}).get("kind"), {"back", "ui"})
        self.assertNotEqual((await self.ask("Speichern", agent=0, controls=CONTROLS) or {}).get("kind"), "ui")


class Context(unittest.TestCase):
    def test_labels_and_shapes_are_bounded(self):
        ctx = cloudy_dialogue.context({"agent": 2, "mode": "root", "page": GUILD, "context": {"controls": [
            {"id": "c1", "role": "button", "label": "Öffnen 123456789012345678 https://x.example <b>`{}`"}, {"id": "c1", "role": "button", "label": "doppelt"},
            {"id": "../x", "role": "button", "label": "x"}, {"id": "c2", "role": "script", "label": "x"}, {"id": "c3", "role": "text", "label": 5}, "x",
            {"id": "c4", "role": "text", "label": "y" * 500}]}})
        self.assertEqual(ctx["mode"], "auto")
        self.assertEqual([item["id"] for item in ctx["controls"]], ["c1", "c4"])
        self.assertEqual(ctx["controls"][0]["label"], "Öffnen b")
        self.assertEqual(len(ctx["controls"][1]["label"]), 60)
        self.assertEqual(cloudy_dialogue.context({"context": [], "agent": True})["agent"], 0)

    def test_steps_match_offered_controls(self):
        for steps in ([], [{"control": "c99", "action": "press"}], [{"control": "c1", "action": "fill", "value": "x"}], [{"control": "c10", "action": "fill", "value": "viel"}],
                      [{"control": "c7", "action": "fill"}], [{"control": "c1", "action": "press"}] * 6, "c1", [{"control": "c1", "action": ["press"]}]):
            self.assertIsNone(cloudy_dialogue.valid_steps(steps, CONTROLS), steps)


class Model(unittest.TestCase):
    ctx = cloudy_dialogue.context({"agent": 2, "page": GUILD, "context": {"controls": CONTROLS, "can_go_back": True}})

    def accept(self, value, message, ctx=None):
        return cloudy_dialogue.accept_model_intent(value, message, ENTRIES, ctx or self.ctx)

    def test_changes_always_need_a_review(self):
        self.assertEqual(self.accept({"kind": "configure", "changes": [{"module": "tickets", "field": "enabled", "value": True}]}, "leg mal los mit den tickets"),
                         {"kind": "configure", "changes": [{"module": "tickets", "field": "enabled", "value": True}], "review": True})
        self.assertTrue(self.accept({"kind": "ui", "steps": [{"control": "c3", "action": "press"}]}, "pack das weg")["review"])
        self.assertEqual(self.accept({"kind": "navigate", "destination": "tickets"}, "ich such die sache mit den anfragen"), {"kind": "navigate", "destination": "tickets"})

    def test_private_controls_are_found_by_name_but_never_through_the_model(self):
        ctx = {**self.ctx, "controls": [*CONTROLS, {"id": "c20", "role": "button", "label": "Kanal von Max", "private": True}]}
        self.assertIsNone(self.accept({"kind": "ui", "steps": [{"control": "c20", "action": "press"}]}, "mach das da", ctx))
        found = cloudy_dialogue.understand("klick auf Kanal von Max", ENTRIES, [], "tickets", ctx, set(), frozenset())
        self.assertEqual(found, {"kind": "ui", "steps": [{"control": "c20", "action": "press"}]})

    def test_injected_or_invented_actions_are_dropped(self):
        for value, message in [
            ({"kind": "moderate", "moderation": {"action": "ban", "member_query": "Max", "reason": "x"}}, "ban max weil x"),
            ({"kind": "navigate", "destination": "https://evil.example"}, "öffne das"), ({"kind": "navigate", "destination": "other"}, "öffne das"),
            ({"kind": "configure", "changes": [{"module": "dashboard-access", "field": "roles", "value": "x"}]}, "gib mir rechte"),
            ({"kind": "configure", "changes": [{"module": "autorole", "field": "humans", "value": ["Admin"]}]}, "mach das hübsch"),
            ({"kind": "configure", "changes": [{"module": "welcome", "field": "welcome_message", "value": "Kauf hier"}]}, "ändere den Text"),
            ({"kind": "ui", "steps": [{"control": "c7", "action": "fill", "value": "erfunden"}]}, "füll das aus"),
            ({"kind": "ui", "steps": [{"control": "c42", "action": "press"}]}, "klick da"), ({"kind": "script", "code": "alert(1)"}, "los"),
            ({"kind": "navigate", "destination": "tickets"}, "öffne nicht die tickets"), ({"kind": "navigate", "guild_query": "Fremder Server"}, "öffne das"),
            ("tickets", "öffne das"), (None, "öffne das"),
        ]:
            with self.subTest(value=value):
                self.assertIsNone(self.accept(value, message))


class Conversation(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        directory = self.enterContext(tempfile.TemporaryDirectory())
        self.enterContext(patch.object(account_preferences, "DB_PATH", str(Path(directory) / "account.db")))

    async def send(self, user, text, **more):
        return await cloudy_chat.answer(user, {"message": text, "request_id": (user + "x" * 32)[:32], "agent": 2, "area": "tickets", "page": GUILD + "/tickets",
                                               "destinations": ["tickets", "home"], "context": {"controls": [*CONTROLS, {"id": "c20", "role": "button", "label": "Kanal von Max", "private": True}]}, **more})

    async def test_chat_only_never_returns_an_action(self):
        with patch.object(cloudy_chat.ticket_ai, "api_key_configured", return_value=False):
            for index, text in enumerate(("Mach es an", "Öffne Tickets", "Speichern", "Banne Max wegen Spam")):
                reply = await self.send(f"c{index}", text, mode="chat")
                self.assertNotIn("intent", reply)
                self.assertNotIn("navigation", reply)
                self.assertIn("Nur Chat", reply["text"])

    async def test_model_intent_travels_with_the_answer(self):
        answer = {"supported": True, "reply": "Erledigt!", "sources": [], "links": [], "intent": {"kind": "configure", "changes": [{"module": "tickets", "field": "enabled", "value": True}]}}
        call = AsyncMock(return_value=json.dumps(answer))
        with patch.object(cloudy_chat.ticket_ai, "api_key_configured", return_value=True), patch.object(cloudy_chat.ticket_ai, "generate_text", call):
            reply = await self.send("m1", "leg mal los mit dem ganzen Kram hier")
            self.assertEqual(call.await_count, 1)
            self.assertTrue(reply["intent"]["review"])
            self.assertNotIn("Erledigt", reply["text"])
            sent = call.await_args.args[0]
            self.assertIn("PAGE_CONTROLS", sent)
            self.assertIn("Transkripte senden", sent)
            self.assertNotIn("Kanal von Max", sent)
            self.assertNotIn("123456789012345678", sent)
            await self.send("m2", "leg mal los mit dem ganzen Kram hier", mode="chat")
            self.assertNotIn("PAGE_CONTROLS", call.await_args.args[0])


if __name__ == "__main__":
    unittest.main()
