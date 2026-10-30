"""Music configuration and node states must report real readiness, never secrets."""
import asyncio
import json
import os
from pathlib import Path
import sys
from types import SimpleNamespace as NS
import unittest
from unittest.mock import AsyncMock, patch
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from utils import lavalink_config as cfg
import wavelink


class ConfigurationTests(unittest.TestCase):
    def setUp(self):
        self.enterContext(patch.dict(os.environ, {}, clear=True))
        self.enterContext(patch.object(wavelink.Pool, '_Pool__nodes', {}))

    def test_no_server_reports_setup_needed_without_claiming_waiting_helps(self):
        self.assertEqual(cfg.nodes(), [])
        state = cfg.diagnostic()
        self.assertEqual(state['code'], 'not_configured')
        self.assertFalse(state['ready'])
        with patch('utils.guild_locale.language', return_value='en'):
            self.assertIn('waiting alone will not fix', cfg.user_message())

    def test_real_private_https_and_internal_loopback_are_allowed(self):
        password = 'synthetic-private-password-012345'
        os.environ.update(LAVALINK_HOST='owned.example.test', LAVALINK_PASSWORD=password, LAVALINK_PORT='443')
        self.assertEqual(cfg.nodes(), [('https://owned.example.test:443', password)])
        os.environ.update(LAVALINK_HOST='http://127.0.0.1', LAVALINK_SECURE='false', LAVALINK_PORT='2333', LAVALINK_ALLOW_INSECURE_PRIVATE='true')
        self.assertEqual(cfg.nodes(), [('http://127.0.0.1:2333', password)])

    def test_invalid_values_and_public_passwords_do_not_leak_values_or_relax_tls(self):
        secret = 'synthetic-private-password-012345'
        for values, code in (
            ({'LAVALINK_PASSWORD': 'youshallnotpass'}, 'invalid_password'),
            ({'LAVALINK_HOST': 'http://remote.example.test'}, 'tls_required'),
            ({'LAVALINK_HOST': 'https://user:private@remote.example.test'}, 'invalid_host'),
            ({'LAVALINK_PORT': '65536'}, 'invalid_port'),
            ({'LAVALINK_HOST': 'https://remote.example.test:0'}, 'invalid_port'),
            ({'LAVALINK_HOST': 'https://remote.example.test:443', 'LAVALINK_PORT': '2333'}, 'conflicting_ports'),
            ({'LAVALINK_SECURE': 'yes'}, 'invalid_tls_setting'),
        ):
            with self.subTest(code=code), patch.dict(os.environ, {'LAVALINK_HOST': 'https://remote.example.test', 'LAVALINK_PASSWORD': secret, **values}, clear=True):
                state = cfg.diagnostic()
                self.assertEqual(state['code'], code)
                self.assertFalse(state['ready'])
                self.assertNotIn(secret, json.dumps(state))
                self.assertNotIn('user:private', json.dumps(state))

    def test_disconnected_and_connecting_are_not_connected(self):
        for state in ('DISCONNECTED', 'CONNECTING', 'NodeStatus.DISCONNECTED', 'not connected'):
            self.assertFalse(cfg.connected(state))
        for state in ('CONNECTED', 'NodeStatus.CONNECTED', NS(name='CONNECTED')):
            self.assertTrue(cfg.connected(state))

    def test_music_api_does_not_treat_a_registered_disconnected_node_as_ready(self):
        from api.routes.music import _lavalink_state
        pool = {'fixture': NS(status=wavelink.NodeStatus.DISCONNECTED)}
        with patch.object(wavelink.Pool, '_Pool__nodes', pool):
            self.assertFalse(_lavalink_state()['ready'])
            pool['fixture'].status = wavelink.NodeStatus.CONNECTED
            self.assertTrue(_lavalink_state()['ready'])

    def test_local_setup_failure_is_distinct_from_missing_config(self):
        os.environ['CLOUDTIX_LOCAL_LAVALINK_STATUS'] = 'setup_failed'
        self.assertEqual(cfg.diagnostic()['code'], 'local_setup_failed')

    def test_spotify_setup_is_separate_from_a_working_local_lavalink(self):
        os.environ['CLOUDTIX_LOCAL_LAVALINK_STATUS'] = 'ready'
        self.assertTrue(cfg.spotify_unavailable('https://open.spotify.com/playlist/fixture'))
        self.assertFalse(cfg.spotify_unavailable('https://www.youtube.com/watch?v=fixture'))
        os.environ.update(SPOTIFY_CLIENT_ID='synthetic-client', SPOTIFY_CLIENT_SECRET='synthetic-secret')
        self.assertFalse(cfg.spotify_unavailable('https://open.spotify.com/playlist/fixture'))


class ConnectionTests(unittest.IsolatedAsyncioTestCase):
    async def test_health_failover_triggers_for_disconnected_instead_of_matching_substring(self):
        from utils.feature_services import FeatureServices, runtime
        service = FeatureServices.__new__(FeatureServices)
        service._reconnect_lavalink = AsyncMock()
        pool = {'fixture': NS(status=wavelink.NodeStatus.DISCONNECTED)}
        with patch.object(wavelink.Pool, '_Pool__nodes', pool), patch('utils.feature_services.flags.is_enabled', return_value=True):
            await service._check_lavalink()
            service._reconnect_lavalink.assert_awaited_once()
            pool['fixture'].status = wavelink.NodeStatus.CONNECTED
            await service._check_lavalink()
            self.assertEqual(service._reconnect_lavalink.await_count, 1)

    async def test_repeated_connection_requests_reuse_the_existing_attempt(self):
        from cogs.commands import music
        cog = music.Music(NS(wait_until_ready=AsyncMock()))
        pending = asyncio.create_task(asyncio.Event().wait())
        cog._lavalink_tasks.append(pending)
        cog._lavalink_nodes.append(NS())
        with patch.object(cog, 'music_ready', return_value=False), patch.object(cfg, 'nodes', return_value=[('https://fixture.example.test', 'synthetic')]), patch.object(music.aiohttp, 'ClientSession') as session:
            await asyncio.gather(cog.connect_nodes(), cog.connect_nodes())
            session.assert_not_called()
        pending.cancel()
        await asyncio.gather(pending, return_exceptions=True)

    async def test_spotify_missing_config_is_reported_before_joining_voice(self):
        from cogs.commands.music import Music
        cog = Music.__new__(Music)
        cog.require_music = AsyncMock(return_value=True)
        channel = NS(connect=AsyncMock())
        ctx = NS(author=NS(voice=NS(channel=channel)), guild=NS(id=1), send=AsyncMock())
        with patch.object(cfg, 'spotify_unavailable', return_value=True):
            await cog.play_source(ctx, 'https://open.spotify.com/playlist/fixture')
        channel.connect.assert_not_awaited()
        ctx.send.assert_awaited_once()


if __name__ == '__main__':
    unittest.main()
