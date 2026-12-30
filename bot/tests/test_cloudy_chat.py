"""Cloudy chat with the real account database and no external AI calls."""
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from utils import account_preferences, cloudy_chat


class CloudyChatTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        directory = self.enterContext(tempfile.TemporaryDirectory())
        self.enterContext(patch.object(account_preferences, "DB_PATH", str(Path(directory) / "account.db")))
        self.enterContext(patch.object(cloudy_chat.ticket_ai, "api_key_configured", return_value=False))

    async def test_send_retry_reopen_and_clear(self):
        data = {"message": "Hallo", "request_id": "a" * 32}
        self.assertEqual(cloudy_chat.history("1")["messages"], [])
        reply = await cloudy_chat.answer("1", data)
        self.assertTrue(reply["text"])
        retry = await cloudy_chat.answer("1", data)
        self.assertEqual(reply["text"], retry["text"])
        self.assertEqual([m["text"] for m in cloudy_chat.history("1")["messages"]], ["Hallo", reply["text"]])
        self.assertEqual(cloudy_chat.history("2")["messages"], [])
        cloudy_chat.clear("1")
        self.assertEqual(cloudy_chat.history("1")["messages"], [])

    async def test_guides_and_navigation(self):
        for index, (question, target) in enumerate([
            ("Was kann ich hier machen?", "absences"),
            ("Öffne KI-Chat", "ai-chat"),
            ("Wie verbinde ich MCP?", "connector"),
            ("Was ist neu im Dashboard?", "whats-new"),
            ("Wie funktioniert die Beta Ticket-KI?", "beta-ticket-ki"),
            ("How do I set up Server Stats?", "server-stats"),
        ]):
            with self.subTest(question=question):
                reply = await cloudy_chat.answer(str(index), {
                    "message": question, "request_id": "b" * 32, "area": "absences",
                    "language": "en" if question.startswith("How") else "de",
                    "destinations": [target, "account", "dashboard"],
                })
                self.assertIn(target, reply["sources"])
                if target == "ai-chat":
                    self.assertEqual(reply["intent"]["destination"], target)
                if target == "server-stats":
                    self.assertIn("existing Discord category", reply["text"])
