"""Bio des Hauptbots: Länge, einmalige Übernahme und Schutz fremder Anwendungen."""
import asyncio
import json
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from utils import app_bio

OLD = "Alte Bio\nhttps://cloudtix.vercel.app/"


PACK = json.loads(app_bio.PACK.read_text(encoding="utf-8"))["emojis"]


class Discord:
    def __init__(self, description=OLD, missing=()):
        self.description, self.writes = description, 0
        self.items = [{"name": e["name"], "id": str(1500000000000000000 + n)}
                      for n, e in enumerate(PACK) if e["key"] not in missing]

    async def __call__(self, method, path, payload=None):
        if path.endswith("/emojis"):
            assert method == "GET"
            return {"items": self.items}
        assert path == "/applications/@me"
        if method == "PATCH":
            assert set(payload) == {"description"}
            self.description = payload["description"]
            self.writes += 1
        return {"id": "42", "description": self.description}


class BioTests(unittest.TestCase):
    def setUp(self):
        folder = self.enterContext(tempfile.TemporaryDirectory())
        self.enterContext(patch.dict(os.environ, {"DATA_DIR": folder}))

    def run_update(self, discord):
        return asyncio.run(app_bio.update(discord))

    def test_sets_bio_within_limit_and_keeps_previous(self):
        discord = Discord()
        self.assertTrue(self.run_update(discord))
        self.assertEqual(discord.writes, 1)
        self.assertLessEqual(len(discord.description), 400)
        self.assertNotIn("{", discord.description)
        self.assertEqual(app_bio._applied()["previous"], OLD)

    def test_later_manual_change_survives_restart(self):
        discord = Discord()
        self.run_update(discord)
        discord.description = "Von Hand, cloudtix.vercel.app"
        self.assertFalse(self.run_update(discord))
        self.assertEqual(discord.description, "Von Hand, cloudtix.vercel.app")

    def test_foreign_application_is_untouched(self):
        for text in ("", "Mein eigener Bot"):
            discord = Discord(text)
            self.assertFalse(self.run_update(discord))
            self.assertEqual(discord.writes, 0)

    def test_waits_for_missing_emoji(self):
        discord = Discord(missing={"mono_love"})
        self.assertIsNone(self.run_update(discord))
        self.assertEqual((discord.writes, app_bio._applied()), (0, {}))

    def test_unconfirmed_write_is_retried(self):
        class Lossy(Discord):
            async def __call__(self, method, path, payload=None):
                return {} if method == "PATCH" else await super().__call__(method, path, payload)
        with self.assertRaises(RuntimeError):
            self.run_update(Lossy())
        self.assertEqual(app_bio._applied(), {})


if __name__ == "__main__":
    unittest.main()
