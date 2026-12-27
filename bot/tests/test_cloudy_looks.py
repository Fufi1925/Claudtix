"""Cloudy looks: the bot accepts exactly what the website offers and keeps old clients safe."""
import json
from pathlib import Path
import re
import sys
import tempfile
import unittest
from unittest.mock import patch
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from utils import account_preferences as store

SOURCE = (Path(__file__).resolve().parents[2] / 'dashboard/lib/cloudy-accessories.ts').read_text(encoding='utf-8')


def offered(name):
    return set(re.findall(r'\{ id: "(\w+)"', SOURCE.split(f'export const {name} = [')[1].split('] as const')[0]))


class CloudyLookTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.enterContext(patch.object(store, 'DB_PATH', str(Path(temporary.name) / 'preferences.db')))
        self.look = {'skin': 'night', 'hat': 'viking', 'outfit': 'dino', 'bow': True, 'glasses': False, 'moustache': True, 'balloon': False}

    def test_website_and_bot_offer_the_same_looks(self):
        self.assertEqual(offered('CLOUDY_SKINS'), store.CLOUDY_SKINS)
        self.assertEqual(offered('CLOUDY_HATS'), store.CLOUDY_HATS)
        self.assertEqual(offered('CLOUDY_OUTFITS'), store.CLOUDY_OUTFITS)

    def test_new_look_is_saved_and_older_clients_keep_its_colour(self):
        self.assertEqual(store.save_companion('1', {'accessories': self.look})['accessories'], self.look)
        older = store.save_companion('1', {'accessories': {'hat': 'cap', 'bow': False, 'glasses': True}})['accessories']
        self.assertEqual(older, {'skin': 'night', 'hat': 'cap', 'outfit': 'dino', 'bow': False, 'glasses': True, 'moustache': True, 'balloon': False})

    def test_untouched_accounts_are_told_apart_from_a_chosen_plain_cloud(self):
        self.assertFalse(store.get_companion('1')['look_chosen'])
        self.assertFalse(store.save_companion('1', {'enabled': True})['look_chosen'])
        plain = {'skin': 'classic', 'hat': 'none', 'outfit': 'none', 'bow': False, 'glasses': False}
        self.assertTrue(store.save_companion('1', {'accessories': plain})['look_chosen'])
        for value in ('yes', 1, None):
            with self.subTest(value=value), self.assertRaises(ValueError):
                store.save_companion('1', {'accessories': {**plain, 'balloon': value}})

    def test_unknown_colour_is_refused_and_old_rows_stay_classic(self):
        for skin in ('neon', '', None, 1, ['night']):
            with self.subTest(skin=skin), self.assertRaises(ValueError):
                store.save_companion('1', {'accessories': {**self.look, 'skin': skin}})
        self.assertEqual(store.get_companion('1')['accessories']['skin'], 'classic')
        self.assertEqual(store._cloudy_accessories(json.loads('{"hat":"cap","skin":5}'))['skin'], 'classic')


if __name__ == '__main__':
    unittest.main()
