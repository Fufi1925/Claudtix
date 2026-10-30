"""Offline safety boundaries for the portable private music server."""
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
        self.assertTrue(local.selection({})[0])
        self.assertTrue(local.selection({'LAVALINK_HOST':'http://lavalink.jirayu.net:13592', 'LAVALINK_PASSWORD':'youshallnotpass'})[0])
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
        self.assertFalse(config['plugins']['lavasrc']['sources']['spotify'])
        self.assertTrue(local.configuration(2333,True)['plugins']['lavasrc']['sources']['spotify'])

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
        for name in ('bot/.lavalink-runtime/private.json', 'hosting/wispbyte/.lavalink-runtime/Lavalink.jar'):
            self.assertFalse(package.allowed(name))


if __name__=='__main__':unittest.main()
