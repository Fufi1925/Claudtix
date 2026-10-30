"""Offline-only legacy flow: fake players/searches; no external node connections."""
import asyncio
import importlib.util
import os
from pathlib import Path
import sys
from types import SimpleNamespace as NS
import unittest
from unittest.mock import AsyncMock, patch
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from utils import lavalink_config as cfg, spotify_public
import wavelink
ROOT = Path(__file__).resolve().parents[2]
URL = 'https://open.spotify.com/playlist/' + 'A' * 22


def track():
    return wavelink.Playable({'encoded':'synthetic', 'info':{'identifier':'synthetic',
        'isSeekable':True, 'author':'Synthetic Artist', 'length':180000,
        'isStream':False, 'position':0, 'title':'Synthetic Song',
        'sourceName':'spotify', 'uri':URL}, 'pluginInfo':{}})


class LegacyFlow(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.enterContext(patch.dict(os.environ, {'PYTHON_DOTENV_DISABLED':'1',
            'CLOUDTIX_LAVALINK_PROFILE':'legacy'}, clear=True))
        from cogs.commands.music import Music
        self.cog = Music.__new__(Music)
        self.cog.display_player_embed = AsyncMock()
        self.cog._set_voice_status = AsyncMock()
        self.ctx = NS(guild=NS(id=1), send=AsyncMock())
        self.player = NS(guild=self.ctx.guild, ctx=self.ctx, connected=True,
            play=AsyncMock(), autoplay=wavelink.AutoPlayMode.disabled,
            queue=NS(get_wait=AsyncMock()))

    def test_profile_is_inactive_by_default_and_contains_historical_tls_targets(self):
        self.assertEqual([uri for uri,_ in cfg.nodes()], [
            'https://lavalinkv4.serenetia.com', 'https://lavalink.serenetia.com'])
        with patch.dict(os.environ, {}, clear=True):
            self.assertFalse(cfg.legacy_mode())
            self.assertEqual(cfg.nodes(), [])

    def test_private_password_is_not_forwarded_to_public_fallback(self):
        with patch.dict(os.environ, {'LAVALINK_HOST':'http://127.0.0.1:48813',
                'LAVALINK_PASSWORD':'synthetic-private-owner-secret'}):
            self.assertNotIn('synthetic-private-owner-secret', [pw for _,pw in cfg.nodes()])

    def test_custom_private_host_is_preserved(self):
        with patch.dict(os.environ, {'LAVALINK_HOST':'https://owned.example.test',
                'LAVALINK_PASSWORD':'synthetic-private-owner-password'}):
            self.assertEqual(cfg.nodes(), [('https://owned.example.test','synthetic-private-owner-password')])

    def test_legacy_skips_local_java_and_google_setup_without_starting_any_process(self):
        spec = importlib.util.spec_from_file_location('legacy_fixture_local',ROOT/'hosting/wispbyte/local_lavalink.py')
        local = importlib.util.module_from_spec(spec); spec.loader.exec_module(local)
        values = dict(os.environ, CLOUDTIX_YOUTUBE_AUTHORIZE='1', CLOUDTIX_LOCAL_LAVALINK='true')
        with patch.object(local.subprocess, 'Popen', side_effect=AssertionError('no process allowed')):
            with local.managed(ROOT, values):
                pass
        self.assertFalse(local.selection(values)[0])

    async def test_direct_play_does_not_wait_for_progress_or_use_local_audio_matching(self):
        item = track()
        with patch.object(spotify_public, 'audio', AsyncMock(side_effect=AssertionError('no local matching'))):
            async with asyncio.timeout(.1):
                self.assertTrue(await self.cog._play_track(self.player,item,self.ctx))
        self.player.play.assert_awaited_once_with(item)
        self.cog.display_player_embed.assert_awaited_once_with(self.player,item,self.ctx)

    async def test_spotify_url_is_passed_unchanged_to_fake_node_search(self):
        item = track()
        with patch.object(wavelink.Playable, 'search', AsyncMock(return_value=[item])) as search:
            self.assertEqual(await self.cog.search_tracks(URL,self.player), [item])
        search.assert_awaited_once_with(URL)

    async def test_saved_spotify_track_uses_node_instead_of_python_embed_import(self):
        item = track()
        with patch.object(spotify_public, 'audio', AsyncMock(side_effect=AssertionError('no local matching'))), patch.object(wavelink.Playable, 'search', AsyncMock(return_value=[item])) as search:
            result,reason = await self.cog._resolve_one({'uri':URL,'title':'Synthetic','author':'Artist'})
        self.assertIs(result,item); self.assertIsNone(reason)
        search.assert_awaited_once_with(URL)

    async def test_dashboard_import_uses_fake_native_playlist(self):
        from api.routes.music import _resolve
        items = NS(tracks=[track()])
        with patch('api.routes.music._lavalink_state',return_value={'ready':True}), patch.object(spotify_public, 'metadata', AsyncMock(side_effect=AssertionError('no public embed request'))), patch.object(wavelink.Playable,'search',AsyncMock(return_value=items)) as search:
            result = await _resolve(URL)
        self.assertEqual(len(result),1)
        search.assert_awaited_once_with(URL)

    async def test_error_preserves_queue_without_starting_google_flow_or_retry_sweep(self):
        self.cog._music_notice = AsyncMock()
        payload = NS(player=self.player,track=track(),exception={'cause':'This video requires login'})
        await self.cog._playback_failed(payload)
        await self.cog._playback_failed(payload)
        self.player.queue.get_wait.assert_not_awaited()
        self.cog._music_notice.assert_awaited_once()
        self.assertNotIn('Google',self.cog._music_notice.await_args.args[-1])


if __name__ == '__main__':
    unittest.main()
