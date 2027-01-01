"""Private outfit gallery against the actual SQLite account store."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import sqlite3
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from utils import account_preferences as store

LOOK = dict(skin="sky", hat="sprout", outfit="hoodie", bow=True, glasses=False, moustache=False, balloon=True)


class GalleryTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.enterContext(patch.object(store, "DB_PATH", str(Path(tmp.name) / "account.db")))

    def create(self, name="Wolke", look=LOOK):
        return store.update_outfits("1", dict(op="create", name=name, look=look))["outfits"][0]

    def test_create_edit_favorite_delete_does_not_equip(self):
        self.assertEqual(store.get_outfits("1")["outfits"], [])
        item = self.create("  Frühling 🌱  ")
        self.assertEqual(item["name"], "Frühling 🌱")
        self.assertFalse(store.get_companion("1")["look_chosen"])
        self.assertNotIn("cloudy_gallery", store.get_companion("1"))
        self.assertNotIn("cloudy_gallery", store.get("1"))
        star = dict(op="favorite", id=item["id"], revision=1, favorite=True)
        self.assertTrue(store.update_outfits("1", star)["outfits"][0]["favorite"])
        changed = dict(LOOK, hat="cap")
        edit = dict(op="edit", id=item["id"], revision=2, name="Sommer", look=changed)
        saved = store.update_outfits("1", edit)["outfits"][0]
        self.assertEqual(saved, dict(item, favorite=True, revision=3, name="Sommer", look=changed))
        store.save_companion("1", {"accessories": LOOK})
        store.save("1", {"theme": "light"})
        self.assertEqual(store.get_outfits("1")["outfits"], [saved])
        store.update_outfits("1", dict(op="delete", id=item["id"], revision=3))
        self.assertEqual(store.get_outfits("1")["outfits"], [])
        self.assertEqual(store.get_companion("1")["accessories"], LOOK)
        self.assertEqual(store.get("1")["theme"], "light")

    def test_cannot_read_or_change_another_users_entry(self):
        item = self.create()
        self.assertEqual(store.get_outfits("2")["outfits"], [])
        for uid, revision in (("2", 1), ("1", 2)):
            with self.assertRaises(store.OutfitConflict):
                store.update_outfits(uid, dict(op="delete", id=item["id"], revision=revision))
        self.assertEqual(store.get_outfits("1")["outfits"], [item])
        self.assertEqual(store.erase_subject("1"), 1)
        self.assertEqual(store.get_outfits("1")["outfits"], [])

    def test_rejects_bad_snapshots_and_commands(self):
        create = dict(op="create", name="Neu", look=LOOK)
        for data in (
            {}, {"op": []}, dict(create, user_id="2"), dict(create, id="a"*32),
            *(dict(create, name=n) for n in (" ", "x"*41, "a\nb", "a\u202eb", [], None)),
            *(dict(create, look=look) for look in ({}, None, [], dict(LOOK, skin="wrong"),
              dict(LOOK, hat="invented"), dict(LOOK, bow=1), dict(LOOK, price=4), dict(LOOK, outfit=[]))),
            dict(op="favorite", id="a"*32, revision=1, favorite=0),
            dict(op="delete", id="a"*32, revision=True)
        ):
            with self.subTest(data=data), self.assertRaises(ValueError):
                store.update_outfits("1", data)
        self.assertEqual(store.get_outfits("1")["outfits"], [])

    def test_duplicates_are_account_scoped_and_atomic(self):
        with ThreadPoolExecutor(4) as pool:
            writes = [pool.submit(self.create, str(i)) for i in range(4)]
        self.assertEqual(sum(isinstance(job.exception(), store.OutfitConflict) for job in writes), 3)
        first, = store.get_outfits("1")["outfits"]
        store.update_outfits("2", dict(op="create", name="Kopie", look=LOOK))
        edit = dict(op="edit", id=first["id"], revision=1, name="Neu", look=LOOK)
        store.update_outfits("1", edit)
        other = self.create(look=dict(LOOK, bow=False))
        with self.assertRaises(store.OutfitConflict):
            store.update_outfits("1", dict(edit, id=other["id"]))
        self.assertEqual(len(store.get_outfits("1")["outfits"]), 2)

    def test_parallel_saves_and_stale_edit(self):
        with ThreadPoolExecutor(4) as pool:
            list(pool.map(lambda i: self.create(str(i), dict(LOOK, **{
                key: bool(i & (1 << bit)) for bit, key in enumerate(("bow", "glasses", "moustache", "balloon"))
            })), range(10)))
        entries = store.get_outfits("1")["outfits"]
        self.assertEqual(len({item["name"] for item in entries}), 10)
        change = dict(op="favorite", id=entries[3]["id"], revision=1, favorite=True)
        store.update_outfits("1", change)
        with self.assertRaises(store.OutfitConflict):
            store.update_outfits("1", dict(op="edit", id=change["id"], revision=1, name="Old", look=LOOK))
        self.assertTrue(store.get_outfits("1")["outfits"][3]["favorite"])

    def test_migration_and_limits(self):
        with sqlite3.connect(store.DB_PATH) as db:
            db.execute("CREATE TABLE account_preferences(user_id TEXT PRIMARY KEY,language TEXT,theme TEXT,timezone TEXT,number_format TEXT,date_format TEXT,start_page TEXT,updated_at INTEGER)")
            db.execute("INSERT INTO account_preferences VALUES('1','en','light','UTC','en-GB','short','/konto',1)")
        with patch.object(store, "GALLERY_LIMIT", 1):
            item = self.create()
            with self.assertRaises(store.GalleryFull):
                self.create(look=dict(LOOK, bow=False))
            self.assertEqual(store.get_outfits("1")["outfits"], [item])
        self.assertEqual(store.get("1")["theme"], "light")
        with sqlite3.connect(store.DB_PATH) as db:
            db.execute("UPDATE account_preferences SET cloudy_gallery='invalid'")
        with self.assertRaises(RuntimeError):
            self.create()
        with sqlite3.connect(store.DB_PATH) as db:
            self.assertEqual(db.execute("SELECT cloudy_gallery FROM account_preferences").fetchone()[0], "invalid")


if __name__ == "__main__":
    unittest.main()
