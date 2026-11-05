"""Offline safety boundaries for the portable private music server."""
from contextlib import redirect_stdout
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import tarfile
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('portable_music', ROOT/'hosting/wispbyte/local_lavalink.py')
local = importlib.util.module_from_spec(spec); spec.loader.exec_module(local)


class LocalMusicTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(); self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)

    def test_external_configuration_and_opt_out_never_start_download_or_change_secrets(self):
        for env in ({'LAVALINK_HOST': 'https://owned.example.test', 'LAVALINK_PASSWORD': 'synthetic-private-secret'},
                    {'CLOUDTIX_LOCAL_LAVALINK': 'false'}):
            before = dict(env)
            with patch.object(local, 'download', side_effect=AssertionError('must not download')):
                with local.managed(self.root, env):
                    self.assertEqual(env, before)
            self.assertEqual(env, before)
            self.assertFalse((self.root/'.lavalink-runtime').exists())

    def test_only_empty_config_and_exact_obsolete_defaults_select_the_managed_node(self):
        self.assertFalse(local.selection({})[0])
        self.assertFalse(local.selection({'CLOUDTIX_LAVALINK_PROFILE':'external','CLOUDTIX_LOCAL_LAVALINK':'true'})[0])
        self.assertTrue(local.selection({'CLOUDTIX_LOCAL_LAVALINK':'true'})[0])
        self.assertFalse(local.selection({'LAVALINK_HOST':'http://lavalink.jirayu.net:13592', 'LAVALINK_PASSWORD':'youshallnotpass'})[0])
        self.assertFalse(local.selection({'LAVALINK_HOST':'https://my-server.example.test', 'LAVALINK_PASSWORD':'youshallnotpass'})[0])
        self.assertFalse(local.selection({'LAVALINK_HOST':'https://lavalink.jirayu.net', 'LAVALINK_PASSWORD':'private-new-password'})[0])

    def test_private_identity_is_stable_and_never_replaced_or_world_readable(self):
        first = local.identity(self.root)
        second = local.identity(self.root)
        self.assertEqual(first, second)
        self.assertGreaterEqual(len(first['password']), 32)
        self.assertEqual((self.root/'private.json').stat().st_mode & 0o777, 0o600)
        (self.root/'private.json').write_text('{"password":"bad"}')
        with self.assertRaises(local.LocalSetupError):local.identity(self.root)
        self.assertEqual(json.loads((self.root/'private.json').read_text())['password'], 'bad')

    def test_java_child_receives_only_needed_secrets(self):
        env = dict(TOKEN='synthetic-discord-secret', DASHBOARD_API_KEY='synthetic-dashboard-secret',
                   AIVEN_DATABASE_URL='synthetic-database-secret', PATH='/bin',
                   SPOTIFY_CLIENT_ID='synthetic-spotify-id', SPOTIFY_CLIENT_SECRET='synthetic-spotify-secret')
        result = local.child_environment(env, 'synthetic-local-password')
        self.assertEqual(result['LAVALINK_SERVER_PASSWORD'], 'synthetic-local-password')
        self.assertEqual(result['SPOTIFY_CLIENT_SECRET'], env['SPOTIFY_CLIENT_SECRET'])
        for field in ('TOKEN','DASHBOARD_API_KEY','AIVEN_DATABASE_URL'):
            self.assertNotIn(field, result)

    def test_loopback_configuration_disables_unused_network_sources_and_spotify_until_set(self):
        config = local.configuration(2333)
        self.assertEqual(config['server'], {'address':'127.0.0.1','port':2333})
        self.assertEqual(config['lavalink']['server']['password'], '${LAVALINK_SERVER_PASSWORD}')
        self.assertFalse(config['lavalink']['server']['sources']['twitch'])
        self.assertTrue(config['lavalink']['server']['soundcloudFilterOutPreviewTracks'])
        self.assertNotIn('oauth',config['plugins']['youtube'])
        self.assertFalse(config['plugins']['lavasrc']['sources']['spotify'])
        self.assertTrue(local.configuration(2333,True)['plugins']['lavasrc']['sources']['spotify'])

    def test_youtube_oauth_is_opt_in_and_stored_token_uses_environment_placeholder(self):
        setup=local.configuration(2333,youtube_setup=True)
        self.assertIn('TV',setup['plugins']['youtube']['clients'])
        self.assertEqual(setup['plugins']['youtube']['oauth'],{'enabled':True,'skipInitialization':False})
        stored=local.configuration(2333,youtube_auth=True)
        self.assertEqual(stored['plugins']['youtube']['oauth']['refreshToken'],'${YOUTUBE_REFRESH_TOKEN}')
        self.assertTrue(stored['plugins']['youtube']['oauth']['skipInitialization'])
        self.assertNotIn('dev.lavalink.youtube.http.YoutubeOauth2Handler',stored['logging']['level'])

    def test_only_official_device_url_and_user_code_are_relayed_not_tokens(self):
        output=io.StringIO()
        with redirect_stdout(output):
            local.oauth_line(self.root,'OAUTH INTEGRATION: To give youtube-source access to your account, go to https://evil.test/device and enter code ABCD-EFGH')
            self.assertEqual(output.getvalue(),'')
            local.oauth_line(self.root,'OAUTH INTEGRATION: To give youtube-source access to your account, go to https://www.google.com/device and enter code ABCD-EFGH')
        self.assertIn('https://www.google.com/device',output.getvalue())
        self.assertIn('ABCD-EFGH',output.getvalue())

    def test_refresh_token_is_private_stable_and_not_printed(self):
        token='SYNTHETIC_PRIVATE_REFRESH_TOKEN_ONLY_FOR_TEST'
        output=io.StringIO()
        with redirect_stdout(output):
            self.assertTrue(local.oauth_line(self.root,'OAUTH INTEGRATION: Token retrieved successfully. Store your refresh token as this can be reused. ('+token+')'))
        self.assertNotIn(token,output.getvalue())
        self.assertEqual(local.youtube_token(self.root),token)
        self.assertEqual((self.root/'youtube-auth.json').stat().st_mode & 0o777,0o600)
        self.assertEqual(list(self.root.glob('.youtube-auth-*')),[])
        env={'YOUTUBE_REFRESH_TOKEN':token,'TOKEN':'synthetic-discord-secret','DASHBOARD_API_KEY':'synthetic-api-secret'}
        child=local.child_environment(env,'synthetic-node-password')
        self.assertEqual(child['YOUTUBE_REFRESH_TOKEN'],token)
        self.assertNotIn('TOKEN',child);self.assertNotIn('DASHBOARD_API_KEY',child)

    def test_youtube_auth_does_not_follow_symlinks_or_replace_invalid_private_state(self):
        outside=self.root/'outside';outside.write_text('preserve fixture')
        (self.root/'youtube-auth.json').symlink_to(outside)
        with self.assertRaises(local.LocalSetupError):local.youtube_token(self.root)
        with self.assertRaises(local.LocalSetupError):
            local.oauth_line(self.root,'Token retrieved successfully. Store your refresh token as this can be reused. (SYNTHETIC_PRIVATE_REFRESH_TOKEN_ONLY_FOR_TEST)')
        self.assertEqual(outside.read_text(),'preserve fixture')
        (self.root/'youtube-auth.json').unlink()
        (self.root/'youtube-auth.json').write_text('{"refresh_token":"invalid"}')
        with self.assertRaises(local.LocalSetupError):local.youtube_token(self.root)
        self.assertEqual(json.loads((self.root/'youtube-auth.json').read_text())['refresh_token'],'invalid')

    def test_oauth_cancel_and_shutdown_end_watcher_without_saving_secrets(self):
        import threading
        (self.root/'console.log').write_text('OAUTH INTEGRATION: Account linking was denied. OAuth integration has been canceled.\n')
        with redirect_stdout(io.StringIO()):
            local.watch_oauth(self.root,threading.Event())
        self.assertFalse((self.root/'youtube-auth.json').exists())
        stopped=threading.Event();stopped.set()
        local.watch_oauth(self.root,stopped)

    def test_download_hash_and_size_checked_before_atomic_install_and_cache_is_verified(self):
        content=b'synthetic official package'
        pin={'url':'https://example.test/package','sha256':hashlib.sha256(content).hexdigest(),'bytes':len(content)}
        target=self.root/'package'
        with patch.object(local.urllib.request,'urlopen',return_value=io.BytesIO(content)) as request:
            local.download(pin,target);local.download(pin,target)
            request.assert_called_once()
        self.assertEqual(target.read_bytes(),content)
        target.write_bytes(b'modified fixture')
        with self.assertRaises(local.LocalSetupError):local.download(pin,target)
        self.assertEqual(target.read_bytes(),b'modified fixture')
        target.unlink()
        with patch.object(local.urllib.request,'urlopen',return_value=io.BytesIO(b'bad')):
            with self.assertRaises(local.LocalSetupError):local.download(pin,target)
        self.assertFalse(target.exists())

    def test_java_archive_cannot_escape_or_install_device_files(self):
        for kind in ('parent','symlink','device'):
            with self.subTest(kind=kind):
                archive=self.root/(kind+'.tar.gz')
                with tarfile.open(archive,'w:gz') as tar:
                    item=tarfile.TarInfo('../escape' if kind=='parent' else 'runtime/danger')
                    if kind=='symlink':item.type=tarfile.SYMTYPE;item.linkname='../../outside'
                    elif kind=='device':item.type=tarfile.CHRTYPE
                    tar.addfile(item)
                with patch.object(local,'download',return_value=archive):
                    with self.assertRaises((tarfile.FilterError,local.LocalSetupError)):
                        local.java_runtime(self.root)
                self.assertFalse((self.root.parent/'escape').exists())
                self.assertFalse((self.root/'java').exists())

    def test_symlinks_to_private_files_are_never_overwritten(self):
        original=self.root/'retained';original.write_text('retained')
        (self.root/'private.json').symlink_to(original)
        with self.assertRaises(local.LocalSetupError):local.identity(self.root)
        self.assertEqual(original.read_text(),'retained')

    def test_local_music_password_and_binaries_never_enter_source_packages(self):
        spec = importlib.util.spec_from_file_location('source_package', ROOT/'hosting/wispbyte/package.py')
        package = importlib.util.module_from_spec(spec); spec.loader.exec_module(package)
        for name in ('bot/.lavalink-runtime/private.json', 'hosting/wispbyte/.lavalink-runtime/Lavalink.jar','bot/.lavalink-runtime/youtube-auth.json'):
            self.assertFalse(package.allowed(name))


if __name__=='__main__':unittest.main()
