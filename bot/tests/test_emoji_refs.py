"""Only verified application/name/hash records become Discord emoji codes."""
from copy import deepcopy
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from utils import application_emojis as emojis


class EmojiTrustTests(unittest.TestCase):
    def entry(self):
        return next(entry for entry in emojis.MANIFEST['emojis'] if not emojis._retired(entry))

    def test_missing_cache_uses_safe_fallbacks(self):
        entry = self.entry()
        with patch.object(emojis, '_cache', return_value={}):
            collection = emojis.load_collection('fixture-app')
        self.assertEqual(collection[entry['key']], entry['fallback'])
        self.assertIsNone(emojis._code(entry, {}))

    def test_matching_record_keeps_id_and_animation(self):
        entry = self.entry()
        for animated in (False, True):
            record = {entry['key']: {'name': entry['name'], 'sha256': entry['sha256'],
                'id': '123456789012345678', 'animated': animated}}
            self.assertEqual(emojis._code(entry, record),
                f"<{'a' if animated else ''}:{entry['name']}:123456789012345678>")

    def test_wrong_name_hash_id_or_animation_is_never_insertable(self):
        entry = self.entry()
        valid = {'name': entry['name'], 'sha256': entry['sha256'], 'id': '123456789012345678', 'animated': False}
        for field, value in [('name', 'obsolete_name'), ('sha256', 'old'), ('id', '1'), ('animated', 'false')]:
            with self.subTest(field=field):
                self.assertIsNone(emojis._code(entry, {entry['key']: {**valid, field: value}}))

    def test_cache_cannot_be_reused_for_another_application(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)/'cache.json'
            path.write_text(json.dumps({'application_id': '123', 'emojis': {'fixture': {'id': '123456789012345678'}}}))
            with patch.object(emojis, '_cache_path', return_value=path):
                self.assertIn('fixture', emojis._cache('123'))
                self.assertEqual(emojis._cache('456'), {})

    def test_optional_cloudy_art_never_overwrites_automatic_constants(self):
        optional = [entry for entry in emojis.MANIFEST['emojis'] if entry.get('manual_only')]
        self.assertTrue(optional)
        baseline = {constant: 'keep-standard' for entry in optional for constant in entry['constants']}
        with patch.object(emojis, '_cache', return_value={}):
            collection = emojis.load_collection('fixture-app')
        result = deepcopy(baseline)
        emojis.apply_constants(result, collection)
        for constant, value in baseline.items():
            self.assertEqual(result[constant], value)
        for entry in optional:
            self.assertIn('CT_'+entry['key'].upper(), result)


if __name__ == '__main__':
    unittest.main()
