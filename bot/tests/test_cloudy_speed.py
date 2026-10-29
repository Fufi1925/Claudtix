"""Account-bound movement preference, legacy schema migration and safe reset."""
from pathlib import Path
import sqlite3
import sys
import tempfile
import unittest
from unittest.mock import patch
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from utils import account_preferences as store

class CloudySpeedTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.enterContext(patch.object(store, 'DB_PATH', str(Path(temporary.name) / 'preferences.db')))

    def test_accounts_keep_separate_speed_and_existing_preferences(self):
        store.save('1', {'theme':'light'})
        store.save_companion('1', {'enabled':False, 'intro_step':'welcome'})
        self.assertEqual(store.save_companion('1', {'movement_ms':600})['movement_ms'],600)
        self.assertEqual(store.get_companion('2')['movement_ms'],225)
        reset=store.save_companion('1', {'movement_ms':225})
        self.assertFalse(reset['enabled'])
        self.assertEqual(reset['intro_step'],'welcome')
        self.assertEqual(store.get('1')['theme'],'light')

    def test_invalid_values_never_change_the_saved_speed(self):
        store.save_companion('1', {'movement_ms':500})
        for value in (True, False, None, '500', 225.5, 49, 1001, {}, []):
            with self.subTest(value=value), self.assertRaises(ValueError):
                store.save_companion('1', {'movement_ms':value})
        self.assertEqual(store.get_companion('1')['movement_ms'],500)

    def test_old_schema_migrates_without_losing_existing_accounts(self):
        with sqlite3.connect(store.DB_PATH) as db:
            db.execute("CREATE TABLE account_preferences(user_id TEXT PRIMARY KEY,language TEXT,theme TEXT,timezone TEXT,number_format TEXT,date_format TEXT,start_page TEXT,updated_at INTEGER)")
            db.execute("INSERT INTO account_preferences VALUES('1','en','light','UTC','en-GB','short','/konto',1)")
        self.assertEqual(store.get_companion('1')['movement_ms'],225)
        self.assertEqual(store.get('1')['language'],'en')
        self.assertEqual(store.get('1')['theme'],'light')

if __name__ == '__main__': unittest.main()
