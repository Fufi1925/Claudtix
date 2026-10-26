"""Restore a complete synthetic release, preserving state and rejecting bad archives."""
import hashlib
import importlib.util
import io
import json
from pathlib import Path
import stat
import tempfile
import unittest
from unittest.mock import Mock, patch
import zipfile

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('botkeep_restore', ROOT / 'hosting/botkeep/restore.py')
restore = importlib.util.module_from_spec(spec); spec.loader.exec_module(restore)
URL = 'https://github.com/Fufi1925/Claudtix/releases/download/local-fixture/full.zip'


def package(extra=None, *, invalid_manifest=False):
    files = {name: b'fixture source' for name in restore.CORE if not name.endswith('source-manifest.json')}
    files['bot/utils/problem_tracker.py'] = b'fixture new CPU source'
    files['dashboard/public/clouds.gif'] = b'GIF89a preserved fixture'
    files['bot/tests/fixtures/data/example.json'] = b'{"fixture":true}'
    files.update(extra or {})
    manifest = {name: hashlib.sha256(content).hexdigest() for name, content in files.items()}
    if invalid_manifest: manifest['bot/university_bot.py'] = '0' * 64
    files['hosting/wispbyte/source-manifest.json'] = json.dumps(manifest).encode()
    out = io.BytesIO()
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as bundle:
        for name, content in files.items(): bundle.writestr(name, content)
    return out.getvalue(), files


class RestoreTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory(); self.addCleanup(self.directory.cleanup)
        self.root = Path(self.directory.name)
        self.archive, self.files = package()
        self.sha = hashlib.sha256(self.archive).hexdigest()
        self.opener = Mock()
        self.opener.open.side_effect = lambda *args, **kwargs: io.BytesIO(self.archive)

    def run_restore(self, *, digest=None):
        return restore.restore(self.root, URL, digest or self.sha, opener=self.opener)

    def test_empty_install_keeps_secrets_and_remote_cache_then_skips_download(self):
        (self.root / '.env').write_text('SYNTHETIC_TOKEN=do-not-overwrite')
        (self.root / 'data').mkdir(); (self.root / 'data/retained.db').write_bytes(b'private database fixture')
        self.assertTrue(self.run_restore())
        for name, content in self.files.items(): self.assertEqual((self.root/name).read_bytes(), content)
        self.assertEqual((self.root/'.env').read_text(), 'SYNTHETIC_TOKEN=do-not-overwrite')
        self.assertEqual((self.root/'data/retained.db').read_bytes(), b'private database fixture')
        self.assertFalse(self.run_restore())
        self.assertEqual(self.opener.open.call_count, 1)
        self.assertFalse(list(self.root.glob('.cloudtix-restore-*')))

    def test_partial_deletion_triggers_verified_recovery(self):
        self.run_restore(); (self.root/'bot/utils/problem_tracker.py').unlink()
        self.assertTrue(self.run_restore())
        self.assertEqual(self.opener.open.call_count, 2)
        self.assertEqual((self.root/'bot/utils/problem_tracker.py').read_bytes(), self.files['bot/utils/problem_tracker.py'])

    def test_wrong_checksum_leaves_existing_source_unchanged(self):
        (self.root/'bot').mkdir(); target=self.root/'bot/university_bot.py'; target.write_bytes(b'original source')
        with self.assertRaisesRegex(restore.RestoreError, 'ZIP-Prüfsumme'): self.run_restore(digest='0'*64)
        self.assertEqual(target.read_bytes(), b'original source')
        self.assertFalse(list(self.root.glob('.cloudtix-restore-*')))
        self.assertFalse((self.root/'.cloudtix-botkeep-source.json').exists())

    def test_invalid_manifest_never_replaces_source(self):
        self.archive, _ = package(invalid_manifest=True); self.sha=hashlib.sha256(self.archive).hexdigest()
        with self.assertRaisesRegex(restore.RestoreError, 'Manifest'): self.run_restore()
        self.assertFalse((self.root/'bot/university_bot.py').exists())

    def test_state_paths_and_traversal_are_rejected_before_writes(self):
        for name in ('../outside.txt', '/tmp/outside.txt', 'bot//alias.py', 'bot/./alias.py', '.env', 'bot/channels.json', 'data/retained.db', 'bot/jsondb/private.json'):
            with self.subTest(name=name):
                self.archive, _ = package({name: b'unexpected'}); self.sha=hashlib.sha256(self.archive).hexdigest()
                with self.assertRaises(restore.RestoreError): self.run_restore()
                self.assertFalse((self.root/'bot/university_bot.py').exists())

    def test_existing_symlink_does_not_redirect_restore(self):
        (self.root/'retained').mkdir(); (self.root/'bot').symlink_to(self.root/'retained', target_is_directory=True)
        with self.assertRaisesRegex(restore.RestoreError, 'verknüpft'): self.run_restore()
        self.assertEqual(list((self.root/'retained').iterdir()), [])

    def test_archive_symlink_is_rejected(self):
        output=io.BytesIO(self.archive)
        with zipfile.ZipFile(output, 'a') as bundle:
            info=zipfile.ZipInfo('bot/cogs/link.py')
            info.create_system=3; info.external_attr=(stat.S_IFLNK | 0o777) << 16
            bundle.writestr(info, '../../outside')
        self.archive=output.getvalue(); self.sha=hashlib.sha256(self.archive).hexdigest()
        with self.assertRaises(restore.RestoreError): self.run_restore()
        self.assertFalse((self.root/'bot/university_bot.py').exists())

    def test_malformed_marker_is_recovered(self):
        (self.root/'.cloudtix-botkeep-source.json').write_text('[]')
        self.assertTrue(self.run_restore())
        (self.root/'.cloudtix-botkeep-source.json').write_text('{"sha256":"bad","files":[null]}')
        self.assertTrue(self.run_restore())

    def test_download_cap_removes_temporary_files(self):
        with patch.object(restore, 'MAX_DOWNLOAD', 10), self.assertRaisesRegex(restore.RestoreError, 'Download'):
            self.run_restore()
        self.assertEqual(list(self.root.iterdir()), [])

    def test_unexpected_origins_and_redirects_are_rejected(self):
        for url in ('http://github.com/Fufi1925/Claudtix/releases/download/a/b.zip',
                    'https://untrusted.example/full.zip',
                    'https://github.com/other/repo/releases/download/a/b.zip'):
            with self.assertRaises(restore.RestoreError): restore.restore(self.root, url, self.sha, opener=self.opener)
        self.opener.open.assert_not_called()
        with self.assertRaises(restore.RestoreError):
            restore.HTTPSRedirects().redirect_request(None, None, 302, '', {}, 'http://untrusted.example/file')

    def test_install_completes_before_exec_of_normal_start(self):
        with patch.object(restore, 'restore', return_value=True), patch.object(restore.subprocess, 'run') as install, \
             patch.object(restore.os, 'execvp', side_effect=RuntimeError('fixture exec')) as execute, \
             patch('sys.argv', ['restore.py','--url',URL,'--sha256',self.sha]):
            with self.assertRaisesRegex(RuntimeError, 'fixture exec'): restore.main()
        self.assertEqual(install.call_args.args[0][-1], '--install')
        self.assertEqual(execute.call_args.args[1][-1], '--start')
        self.assertTrue(install.call_args.kwargs['check'])
        with patch.object(restore, 'restore', return_value=False), patch.object(restore.subprocess, 'run', side_effect=RuntimeError('failed install')), \
             patch.object(restore.os, 'execvp') as execute, patch('sys.argv', ['restore.py','--url',URL,'--sha256',self.sha]):
            with self.assertRaises(RuntimeError): restore.main()
        execute.assert_not_called()


if __name__ == '__main__': unittest.main()
