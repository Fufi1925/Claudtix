"""Offline installer regressions; optional real official Node 22 -> 24 upgrade."""
import hashlib
import importlib.util
import io
import os
from pathlib import Path
import subprocess
import tarfile
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('pc_node_install', ROOT/'host/node_install.py')
installer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(installer)


class NodeInstallation(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.root = Path(self.directory.name)
        self.destination = self.root/'node'
        self.destination.mkdir()
        (self.destination/'old-npm-dependency.js').write_text('obsolete')
        (self.root/'data').mkdir()
        (self.root/'data/keep.txt').write_text('preserve')

    def archive(self, unsafe=None):
        path = self.root/'node.tar.xz'
        with tarfile.open(path, 'w:xz') as archive:
            for name in ('bin/node', 'lib/node_modules/npm/bin/npm-cli.js', 'lib/node_modules/npm/lib/commands/install.js'):
                info = tarfile.TarInfo('node-release/'+name)
                body = b'fixture'; info.size = len(body); info.mode = 0o755
                archive.addfile(info, io.BytesIO(body))
            if unsafe:
                info = tarfile.TarInfo(unsafe)
                info.size = 4
                archive.addfile(info, io.BytesIO(b'evil'))
        return {'node_url': path.as_uri(), 'node_sha256': hashlib.sha256(path.read_bytes()).hexdigest()}

    def assert_preserved(self):
        self.assertEqual((self.destination/'old-npm-dependency.js').read_text(), 'obsolete')
        self.assertEqual((self.root/'data/keep.txt').read_text(), 'preserve')

    def test_replacement_removes_obsolete_npm_without_touching_data(self):
        with patch.object(installer.subprocess, 'run') as run:
            installer.install(self.archive(), self.destination)
        self.assertFalse((self.destination/'old-npm-dependency.js').exists())
        self.assertTrue((self.destination/'bin/node').is_file())
        self.assertEqual((self.root/'data/keep.txt').read_text(), 'preserve')
        self.assertEqual(len(run.call_args_list), 3)
        self.assertIn('require(process.argv[1])', run.call_args_list[-1].args[0])

    def test_hash_mismatch_preserves_previous_installation(self):
        manifest = self.archive(); manifest['node_sha256'] = '0'*64
        with self.assertRaisesRegex(ValueError, 'Prüfsumme'):
            installer.install(manifest, self.destination)
        self.assert_preserved()

    def test_invalid_npm_is_not_promoted(self):
        with patch.object(installer, 'verify_runtime', side_effect=RuntimeError('npm broken')):
            with self.assertRaisesRegex(RuntimeError, 'npm broken'):
                installer.install(self.archive(), self.destination)
        self.assert_preserved()

    def test_failed_promotion_restores_old_installation(self):
        original = Path.rename
        destination = self.destination
        def rename(path, target):
            if path.parent.name == 'unpacked' and target == destination:
                raise OSError('simulated rename failure')
            return original(path, target)
        with patch.object(installer, 'verify_runtime'), patch.object(Path, 'rename', rename):
            with self.assertRaisesRegex(OSError, 'rename failure'):
                installer.install(self.archive(), destination)
        self.assert_preserved()

    def test_unsafe_paths_and_mixed_roots_preserve_old_installation(self):
        for unsafe in ('node-release/../../escaped', '/absolute', 'other-root/file', 'node-release/a\\b'):
            with self.subTest(path=unsafe):
                with self.assertRaises(ValueError):
                    installer.install(self.archive(unsafe), self.destination)
                self.assert_preserved()
        self.assertFalse((self.root/'escaped').exists())

    def test_failed_download_preserves_old_installation(self):
        with self.assertRaises(OSError):
            installer.install({'node_url': (self.root/'missing').as_uri(), 'node_sha256':'0'*64}, self.destination)
        self.assert_preserved()

    @unittest.skipUnless(os.environ.get('CLOUDTIX_NODE_22_ARCHIVE') and os.environ.get('CLOUDTIX_NODE_24_ARCHIVE'), 'official archives not supplied')
    def test_real_22_to_24_reproduces_failure_and_repairs_npm_install(self):
        archives = [(Path(os.environ['CLOUDTIX_NODE_22_ARCHIVE']), '1805bcd35e6815559bd2eb97db438d3fdb0eb3a5e6a977b7c1badca76337e9ce'),
                    (Path(os.environ['CLOUDTIX_NODE_24_ARCHIVE']), '6c172a9ab6718f7b801fb5a7bd486af2ee5e32758086a04b84fcce2aa77095e6')]
        # Exact former extraction path: merging these official npm trees breaks install.
        for path, digest in archives:
            self.assertEqual(hashlib.sha256(path.read_bytes()).hexdigest(), digest)
            with tarfile.open(path) as archive:
                for member in archive.getmembers():
                    member.name = '/'.join(member.name.split('/')[1:])
                    if member.name: archive.extract(member, self.destination, filter='data')
        npm = self.destination/'lib/node_modules/npm'
        command = [str(self.destination/'bin/node'), '-e', 'require(process.argv[1])', str(npm/'lib/commands/install.js')]
        failed = subprocess.run(command, capture_output=True, text=True, timeout=30)
        self.assertNotEqual(failed.returncode, 0)
        self.assertIn('Class extends value undefined', failed.stderr)
        installer.install({'node_url': archives[1][0].as_uri(), 'node_sha256':archives[1][1]}, self.destination)
        installer.verify_runtime(self.destination)
        # No external packages, scripts, auditing or network are involved.
        fixture = self.root/'empty-package'; fixture.mkdir()
        (fixture/'package.json').write_text('{"name":"cloudtix-offline-fixture","version":"1.0.0","private":true}')
        subprocess.run([str(self.destination/'bin/node'), str(npm/'bin/npm-cli.js'), '--prefix', str(fixture),
                        'install', '--offline', '--ignore-scripts', '--no-audit', '--no-fund'],
                       check=True, capture_output=True, text=True, timeout=30,
                       env=dict(os.environ, PATH=str(self.destination/'bin')+os.pathsep+os.environ.get('PATH',''),
                                npm_config_cache=str(self.root/'npm-cache')))
        self.assertFalse((self.destination/'old-npm-dependency.js').exists())
        self.assertEqual((self.root/'data/keep.txt').read_text(), 'preserve')


if __name__ == '__main__':
    unittest.main()
