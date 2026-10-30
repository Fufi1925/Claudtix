"""Real Discord controls, bundled image validation and resumable app uploads."""
import asyncio
import base64
import hashlib
import io
import json
from pathlib import Path
import re
import sys
import tempfile
from types import SimpleNamespace as NS
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import discord
from PIL import Image
from utils import application_emojis as app, emoji, panel_emojis
from utils.support_case_views import case_view
from cogs.commands.music import MusicControlView

ENTRIES = [e for e in app.MANIFEST['emojis'] if e['file'].startswith('playback/')]
APP_ID = '123456789012345678'


class FakeSession:
    def __init__(self, **kwargs):
        pass
    async def __aenter__(self):
        return self
    async def __aexit__(self, *args):
        pass


class PlaybackEmojis(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.addCleanup(panel_emojis.refresh_mapping)
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.enterContext(patch.dict('os.environ', {
            'CLOUDTIX_EMOJI_CACHE_DIR': self.temporary.name,
            app._VERIFIED_APP_ENV: APP_ID, 'CLOUDTIX_EMOJI_SYNC': 'true',
        }))
        self.enterContext(patch('utils.guild_locale.language', return_value='de'))
        self.records = {
            entry['key']: {'id': str(223456789012345678 + index), 'name': entry['name'],
                           'animated': False, 'sha256': entry['sha256']}
            for index, entry in enumerate(ENTRIES)
        }
        app._save(APP_ID, self.records)
        panel_emojis.refresh_mapping()

    def buttons(self, view):
        return [item for item in view.walk_children() if isinstance(item, discord.ui.Button)]

    def view(self, paused=False):
        return MusicControlView(NS(paused=paused), NS(guild=NS(id=10), author=NS(display_name='Anfrage')),
                                NS(length=187000, title='Titel', uri='https://example.test/song',
                                   author='Interpret', artwork='https://example.test/cover.png'))

    async def test_each_control_serializes_its_own_available_custom_emoji_and_callback(self):
        view = self.view()
        self.addCleanup(view.stop)
        expected = ['pause', 'skip', 'stop', 'repeat', 'autoplay', 'previous', 'shuffle', 'rewind', 'forward', 'replay']
        actions = ['pause', 'skip', 'stop', 'loop', 'autoplay', 'previous', 'shuffle', 'rewind', 'forward', 'replay']
        buttons = self.buttons(view)
        self.assertEqual(len(buttons), 10)
        for button, key, action in zip(buttons, expected, actions):
            payload = button.to_component_dict()
            self.assertEqual(str(payload['emoji']['id']), self.records['player_' + key]['id'])
            self.assertEqual(button.callback.__func__, getattr(MusicControlView, '_cb_' + action))
            self.assertTrue(button.label)
        body = json.dumps(view.to_components())
        for key in ('track', 'artist', 'duration', 'user'):
            self.assertIn(self.records['player_' + key]['name'], body)
        self.assertIn('https://example.test/cover.png', body)
        self.assertEqual(len({str(b.emoji.id) for b in buttons}), 10)

    async def test_paused_player_offers_play_instead_of_another_pause_symbol(self):
        view = self.view(paused=True)
        self.addCleanup(view.stop)
        first = self.buttons(view)[0]
        self.assertEqual(str(first.emoji.id), self.records['player_play']['id'])
        self.assertEqual(first.label, 'Fortsetzen')

    async def test_waiting_card_member_icon_does_not_change_ping_claim_or_banner(self):
        case = dict(id='S-0123456789', guild_id=10, user_id=20, supporter_id=None,
                    status='waiting', created_at=100, room_name='Support', comments='[]')
        view = case_view(case, role_id=30)
        self.addCleanup(view.stop)
        body = json.dumps(view.to_components())
        self.assertIn(emoji.PANEL_USER + ' **Nutzer:', body)
        self.assertIn('<@20>', body)
        self.assertIn('<@&30>', body)
        self.assertIn('cloudtix:sc:S-0123456789:claim', body)
        self.assertIn('attachment://support-footer.gif', body)

    async def test_bundled_assets_are_unique_transparent_and_match_discord_limits(self):
        self.assertEqual(len(ENTRIES), 15)
        hashes = set()
        for entry in ENTRIES:
            data = (app.ASSETS / entry['file']).read_bytes()
            self.assertEqual(hashlib.sha256(data).hexdigest(), entry['sha256'])
            self.assertEqual(len(data), entry['bytes'])
            self.assertLess(len(data), 256 * 1024)
            self.assertRegex(entry['name'], r'^[a-z0-9_]{2,32}$')
            with Image.open(io.BytesIO(data)) as image:
                self.assertEqual(image.size, (128, 128))
                self.assertIn('A', image.getbands())
                self.assertEqual(image.getchannel('A').getextrema()[0], 0)
            hashes.add(entry['sha256'])
        self.assertEqual(len(hashes), 15)

    async def test_uploads_use_real_returned_ids_and_repeat_start_performs_no_posts(self):
        # Test the actual startup sync against a synthetic Discord service.
        live, posts = {}, []
        async def request(session, method, path, deadline, payload=None):
            if path == '/oauth2/applications/@me':
                return {'id': APP_ID}
            if method == 'GET':
                return {'items': list(live.values())}
            self.assertEqual(method, 'POST')
            self.assertEqual(path, f'/applications/{APP_ID}/emojis')
            entry = next(e for e in ENTRIES if e['name'] == payload['name'])
            self.assertEqual(base64.b64decode(payload['image'].split(',', 1)[1]),
                             (app.ASSETS / entry['file']).read_bytes())
            result = {'id': str(323456789012345678 + len(posts)), 'name': payload['name'], 'animated': False}
            live[result['name']] = result
            posts.append(result)
            return result
        with patch.object(app, 'MANIFEST', {'emojis': ENTRIES}), \
             patch('aiohttp.ClientSession', FakeSession), patch.object(app, '_request', request):
            await app.sync_from_token('synthetic-fixture')
            self.assertEqual(len(posts), 15)
            await app.sync_from_token('synthetic-fixture')
            self.assertEqual(len(posts), 15, 'second startup must not duplicate uploads')
        panel_emojis.refresh_mapping()
        view = self.view()
        self.addCleanup(view.stop)
        self.assertEqual(str(self.buttons(view)[0].emoji.id), live[next(e['name'] for e in ENTRIES if e['key'] == 'player_pause')]['id'])
        self.assertTrue(re.fullmatch(r'<:ct_player_user_\w+:\d+>', emoji.PANEL_USER))

    async def test_partial_upload_resumes_without_erasing_available_ids(self):
        live, attempts = {}, []
        block = True
        async def request(session, method, path, deadline, payload=None):
            if path == '/oauth2/applications/@me':
                return {'id': APP_ID}
            if method == 'GET':
                return {'items': list(live.values())}
            attempts.append(payload['name'])
            if block and len(live) == 2:
                raise app._DiscordError(429)
            result = {'id': str(423456789012345678 + len(live)), 'name': payload['name'], 'animated': False}
            live[result['name']] = result
            return result
        with patch.object(app, 'MANIFEST', {'emojis': ENTRIES}), \
             patch('aiohttp.ClientSession', FakeSession), patch.object(app, '_request', request):
            await app.sync_from_token('synthetic-fixture')
            self.assertEqual(len(app._cache(APP_ID)), 2)
            retained = dict(live)
            block = False
            await app.sync_from_token('synthetic-fixture', reset_verification=False)
            self.assertEqual(len(app._cache(APP_ID)), 15)
            for name, value in retained.items():
                self.assertEqual(live[name], value)
                self.assertEqual(attempts.count(name), 1)

    async def test_missing_or_other_application_cache_never_invents_custom_ids(self):
        app._save('999456789012345678', self.records)
        panel_emojis.refresh_mapping()
        view = self.view()
        self.addCleanup(view.stop)
        self.assertTrue(all(b.emoji.id is None for b in self.buttons(view)))
        self.assertEqual(emoji.PANEL_USER, '👤')


if __name__ == '__main__':
    unittest.main()
