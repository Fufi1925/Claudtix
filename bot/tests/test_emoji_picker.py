"""Current asset catalog includes previews, but only verified IDs are insertable."""
from types import SimpleNamespace
import unittest
from unittest.mock import patch
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from api.routes import compose
from utils import application_emojis
from dashboard_contracts import assert_contracts


class EmojiPickerTests(unittest.IsolatedAsyncioTestCase):
    async def test_missing_uploads_have_previews_but_no_fabricated_discord_ids(self):
        bot = SimpleNamespace(application_id=123, user=SimpleNamespace(id=123))
        with patch.object(application_emojis, '_cache', return_value={}):
            answer = await compose.emojis(bot)
        self.assertGreater(answer['count'], 0)
        self.assertEqual(answer['count'], len(answer['emojis']))
        self.assertEqual(answer['cloudtix_ready'], 0)
        for entry in answer['emojis']:
            self.assertIsNone(entry['raw'])
            self.assertIsNone(entry['id'])
            self.assertTrue(entry['url'].startswith('/emojis/cloudtix/'))
            self.assertIn(entry['group'], answer['groups'])

    async def test_verified_catalog_id_is_returned_with_correct_animation(self):
        entry = next(entry for entry in application_emojis.catalog(123)['emojis'] if not entry['retired'])
        record = {entry['key']: {'name': entry['name'], 'sha256': entry['sha256'], 'id': '123456789012345678', 'animated': True}}
        with patch.object(application_emojis, '_cache', return_value=record):
            answer = await compose.emojis(SimpleNamespace(application_id=123, user=None))
        actual = next(item for item in answer['emojis'] if item['name'] == entry['name'])
        self.assertEqual(actual['raw'], f"<a:{entry['name']}:123456789012345678>")
        self.assertTrue(actual['animated'])
        self.assertEqual(answer['cloudtix_ready'], 1)

    def test_mono_pack_is_optional_complete_and_uploaded_after_login(self):
        import inspect
        pack = [entry for entry in application_emojis.MANIFEST['emojis'] if entry['file'].startswith('mono/')]
        self.assertEqual(len(pack), 300)
        self.assertEqual(len({entry['name'] for entry in pack}), 300)
        for entry in pack:
            self.assertTrue(entry['manual_only'])
            self.assertFalse(entry['constants'] or entry['replaces_keys'])
            self.assertLessEqual(len(entry['name']), 32)
            self.assertTrue((application_emojis.ASSETS / entry['file']).is_file())
        visible = {entry['key'] for entry in application_emojis.catalog(123)['emojis']}
        self.assertTrue({entry['key'] for entry in pack} <= visible)
        self.assertIn('if emoji is None and reset_verification and entry["file"].startswith("mono/"):',
                      inspect.getsource(application_emojis.sync_from_token))

    def test_picker_lazy_loads_and_cannot_insert_pending_or_retired_assets(self):
        assert_contracts(
            [('dashboard/components/dashboard/emoji-picker.tsx',
              ('if (!open || disabled) return',
               '.getBotEmojis(signal)',
               'cancelled = true',
               'disabled={!entry.raw || entry.retired}',
               'entry.raw && !entry.retired',
               'PopoverLayer',
               'aria-label=',
               'searchEmojis(',
               'groupEmojis('),
              ())]
        )


if __name__ == '__main__':
    unittest.main()
