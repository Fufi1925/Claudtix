"""The pinned Infynix starter must deliver the complete current bot update."""
import ast
import contextlib
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch
import zipfile

ROOT = Path(__file__).resolve().parents[2]
PREVIOUS = '1bbbb74fa15db24ecfca6022ac7e1847c0d49b07'


def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class CommandRelease(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temporary = tempfile.TemporaryDirectory()
        cls.release = Path(cls.temporary.name) / 'release'
        cls.packager = load('command_release_packager', ROOT / 'hosting/cpu_fix/prepare_release.py')
        cls.metadata = cls.packager.prepare(cls.release)
        cls.entry = load('command_release_entry', cls.release / 'start.py')
        cls.payload = (cls.release / 'cpu-update.zip').read_bytes()

    @classmethod
    def tearDownClass(cls):
        cls.temporary.cleanup()

    def seed(self, root):
        originals = {}
        for name in self.metadata['files']:
            result = subprocess.run(['git', 'show', PREVIOUS + ':' + name], cwd=ROOT, capture_output=True)
            if result.returncode == 0:
                path = root / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(result.stdout)
                originals[name] = result.stdout
        return originals

    def test_package_covers_every_runtime_change_since_the_uploaded_release(self):
        changed = subprocess.check_output(['git', 'diff', '--name-only', PREVIOUS, 'HEAD', '--', 'bot'], cwd=ROOT, text=True).splitlines()
        required = {name for name in changed if '/tests/' not in name and (name.endswith('.py') or name.endswith('/emojis.json'))}
        self.assertFalse(required - set(self.metadata['files']))
        self.assertEqual(set(self.metadata['files']), self.entry.CPU_FILES)
        self.assertIn(PREVIOUS, self.metadata['bases'])
        self.assertLessEqual(len(self.payload), 1024 * 1024)
        with zipfile.ZipFile(io.BytesIO(self.payload)) as archive:
            self.assertLessEqual(sum(member.file_size for member in archive.infolist()), 4 * 1024 * 1024)

    def test_exact_previous_source_updates_offline_and_private_files_survive(self):
        with tempfile.TemporaryDirectory() as directory, patch.dict(os.environ):
            root = Path(directory)
            originals = self.seed(root)
            private = {'.env': b'SYNTHETIC_ENV', 'db/preserved.db': b'SYNTHETIC_DATABASE',
                '.security-start/active.json': b'{"synthetic":"identity"}',
                '.infynix-https/private.pem': b'SYNTHETIC_PRIVATE_CERT',
                '.lavalink-runtime/youtube-auth.json': b'{"synthetic":"music-auth"}'}
            for name, data in private.items():
                path = root / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(data)
            with patch.object(self.entry.urllib.request, 'urlopen', side_effect=AssertionError('No source download allowed')), contextlib.redirect_stdout(io.StringIO()):
                self.entry.cpu_apply_update(root)
                first = {name: (root / name).read_bytes() for name in self.metadata['files']}
                self.entry.cpu_apply_update(root)
            for name, data in first.items():
                self.assertEqual(data, (ROOT / name).read_bytes())
                self.assertEqual(data, (root / name).read_bytes())
                if name.endswith('.py'):
                    compile(data, name, 'exec')
                if name in originals and data != originals[name]:
                    self.assertEqual((root / '.cpu-source-backups' / self.metadata['commit'] / name).read_bytes(), originals[name])
            for name, data in private.items():
                self.assertEqual((root / name).read_bytes(), data)

    def test_unknown_source_is_rejected_before_any_files_are_changed(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            self.seed(root)
            (root / 'bot/utils/help.py').write_text('custom_unknown_source = True\n')
            snapshot = {str(path.relative_to(root)): path.read_bytes() for path in root.rglob('*') if path.is_file()}
            with self.assertRaisesRegex(ValueError, 'weicht vom vorgesehenen Stand ab'):
                self.entry.cpu_apply_bytes(root, self.payload, self.metadata['patch_sha256'])
            self.assertEqual(snapshot, {str(path.relative_to(root)): path.read_bytes() for path in root.rglob('*') if path.is_file()})

    def test_starter_has_no_personal_keys_and_preserves_native_runtime_pins(self):
        values = {}
        for node in ast.parse((self.release / 'start.py').read_text()).body:
            if isinstance(node, ast.Assign) and isinstance(node.value, ast.Constant):
                for target in node.targets:
                    if isinstance(target, ast.Name): values[target.id] = node.value.value
        self.assertEqual(values['SECURITY_BUNDLE'], '')
        self.assertEqual(values['TLS_BUNDLE'], '')
        self.assertEqual(values['NATIVE_SHA256'], 'a5285ffe43328605642bb7d18a93812accb6fdb0a06165dc29913cddde9b1f1a')
        self.assertEqual(hashlib.sha256(self.payload).hexdigest(), values['CPU_PATCH_SHA256'])


if __name__ == '__main__':
    unittest.main()
