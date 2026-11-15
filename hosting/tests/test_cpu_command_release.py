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
        changed = subprocess.check_output(['git', 'diff', '--name-only', PREVIOUS, '--', 'bot'], cwd=ROOT, text=True).splitlines()
        required = {name for name in changed if '/tests/' not in name and (name.endswith('.py') or name.endswith('/emojis.json'))}
        self.assertFalse(required - set(self.metadata['files']))
        self.assertEqual(set(self.metadata['files']), self.entry.CPU_FILES)
        self.assertIn(PREVIOUS, self.metadata['bases'])
        self.assertLessEqual(len(self.payload), 2 * 1024 * 1024)
        with zipfile.ZipFile(io.BytesIO(self.payload)) as archive:
            self.assertLessEqual(sum(member.file_size for member in archive.infolist()), 4 * 1024 * 1024)

    def test_compact_manifest_keeps_every_known_source_hash(self):
        history=self.packager.historical_hashes(self.packager.BASES,self.packager.FILES)
        with zipfile.ZipFile(io.BytesIO(self.payload)) as archive:
            manifest=json.loads(archive.read('manifest.json'))
        for name,meta in manifest['files'].items():
            old={history[base].get(name) for base in self.packager.BASES}
            self.assertEqual(set(meta['accepted_before'])|{meta['after']},old|{meta['after']},name)
            self.assertNotIn(meta['after'],meta['accepted_before'],name)

    def test_oversized_known_source_archive_is_rejected_before_writes(self):
        buffer=io.BytesIO()
        with zipfile.ZipFile(buffer,'w',zipfile.ZIP_DEFLATED) as archive:
            archive.writestr('bot/utils/nuke_thresholds.py',b'x'*(4*1024*1024+1))
        payload=buffer.getvalue()
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory);private=root/'.env';private.write_bytes(b'SYNTHETIC_ENV')
            with self.assertRaisesRegex(ValueError,'zu gross'):
                self.entry.cpu_apply_bytes(root,payload,hashlib.sha256(payload).hexdigest())
            self.assertEqual(private.read_bytes(),b'SYNTHETIC_ENV')
            self.assertFalse((root/'bot').exists())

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

    def test_stale_starter_rejects_newer_absences_and_current_starter_recovers_a_mixed_checkout(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            self.seed(root)
            name = 'bot/api/routes/absences.py'
            recent = subprocess.check_output(['git', 'show', 'fb2d67cecb3f39dbaab3b5821d15ace7a0e8b76a:' + name], cwd=ROOT)
            (root/name).write_bytes(recent)
            old = subprocess.check_output(['git', 'show', PREVIOUS + ':' + name], cwd=ROOT)
            out = io.BytesIO()
            with zipfile.ZipFile(io.BytesIO(self.payload)) as source, zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as target:
                manifest = json.loads(source.read('manifest.json'))
                digest = hashlib.sha256(old).hexdigest()
                manifest['commit'] = PREVIOUS
                manifest['files'][name] = {'before': digest, 'accepted_before': [digest], 'after': digest}
                for entry in source.namelist():
                    if entry == 'manifest.json':
                        target.writestr(entry, json.dumps(manifest))
                    else:
                        target.writestr(entry, old if entry == name else source.read(entry))
            stale = out.getvalue()
            snapshot = {str(path.relative_to(root)): path.read_bytes() for path in root.rglob('*') if path.is_file()}
            with self.assertRaisesRegex(ValueError, 'bot/api/routes/absences.py.*start.py'):
                self.entry.cpu_apply_bytes(root, stale, hashlib.sha256(stale).hexdigest())
            self.assertEqual(snapshot, {str(path.relative_to(root)): path.read_bytes() for path in root.rglob('*') if path.is_file()})
            with contextlib.redirect_stdout(io.StringIO()):
                self.entry.cpu_apply_bytes(root, self.payload, self.metadata['patch_sha256'])
                self.entry.cpu_apply_bytes(root, self.payload, self.metadata['patch_sha256'])
            for path in self.metadata['files']:
                self.assertEqual((root/path).read_bytes(), (ROOT/path).read_bytes())

    def test_missing_git_blob_is_not_accepted_as_an_absent_source_file(self):
        original = self.packager.subprocess.run
        def missing_blob(command, **kwargs):
            if command[:3] == ['git', 'cat-file', '--batch']:
                return subprocess.CompletedProcess(command, 0, stdout=b'missing blob\n', stderr=b'')
            return original(command, **kwargs)
        with tempfile.TemporaryDirectory() as directory, patch.object(self.packager.subprocess, 'run', side_effect=missing_blob):
            output = Path(directory)/'blocked-release'
            with self.assertRaisesRegex(ValueError, 'Historische Quelldatei fehlt'):
                self.packager.prepare(output)
            self.assertFalse(output.exists(), 'An incomplete history must not produce a starter or an accepted None hash')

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
