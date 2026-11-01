"""Personal starter: preserve old encrypted identities without any live access."""
import base64
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import secrets
import shutil
import stat
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]


def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec); spec.loader.exec_module(module)
    return module


entry = load('security_entry_test', ROOT / 'hosting/cpu_fix/security_bootstrap.py')
READ_PREVIOUS = entry.read_previous_security
generator = load('security_generator_test', ROOT / 'hosting/cpu_fix/prepare_security_entry.py')
OLD = 'Synthetic-previous-identity-V8z9J4s2T5m7Q0x3La1'


class SecurityEntry(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(); self.addCleanup(self.temp.cleanup)
        self.project = Path(self.temp.name)
        helper = self.project / 'bot/utils/security_keys.py'; helper.parent.mkdir(parents=True)
        shutil.copy2(ROOT / 'bot/utils/security_keys.py', helper)
        self.registry = {key: secrets.token_urlsafe(48) for key in entry.SECURITY_KEYS}
        self.registry['OWNER_LOUCKUP_TOTP_SECRET'] = base64.b32encode(secrets.token_bytes(20)).decode()
        self.previous = {key: '' for key in (*entry.SECURITY_KEYS, *entry.SECURITY_RINGS)}
        self.previous.update(DASHBOARD_API_KEY=OLD, NEXTAUTH_SECRET=OLD, BACKUP_SIGNING_KEY=OLD, __louckup_previous=OLD, __missing=[])
        self.bundle = patch.object(entry, 'SECURITY_BUNDLE', base64.b64encode(json.dumps(self.registry).encode()).decode())
        self.bundle.start(); self.addCleanup(self.bundle.stop)
        self.env = patch.dict(os.environ, {'DASHBOARD_API_KEY': OLD, 'CLOUDTIX_STORAGE_SCOPE': 'a'*64, 'TOKEN': 'synthetic-bot-token'}, clear=True)
        self.env.start(); self.addCleanup(self.env.stop)
        self.read = patch.object(entry, 'read_previous_security', return_value=self.previous)
        self.read.start(); self.addCleanup(self.read.stop)

    def test_rotation_keeps_all_prior_identities_private_and_changes_only_named_keys(self):
        original_env = dict(os.environ)
        with patch('sys.stdout', new_callable=io.StringIO) as output:
            prepared = entry.prepare_security_environment(self.project)
            self.assertEqual(dict(os.environ), original_env)
            self.assertFalse((self.project/'.security-start').exists())
            entry.activate_security_environment(self.project, prepared)
        self.assertEqual(os.environ['TOKEN'], original_env['TOKEN'])
        self.assertEqual(os.environ['CLOUDTIX_STORAGE_SCOPE'], 'a'*64)
        for ring in entry.SECURITY_RINGS:
            self.assertIn(OLD, json.loads(os.environ[ring]))
        self.assertEqual(os.environ['DASHBOARD_API_KEY'], self.registry['DASHBOARD_API_KEY'])
        self.assertNotIn('MAINTENANCE_OWNER_IDS', os.environ)
        self.assertEqual(os.environ['OWNER_LOUCKUP_TOTP_SECRET'], '')
        for file in (self.project/'.security-start').iterdir():
            self.assertEqual(stat.S_IMODE(file.stat().st_mode), 0o600)
        self.assertEqual(stat.S_IMODE((self.project/'.security-start').stat().st_mode), 0o700)
        self.assertNotIn(OLD, output.getvalue())
        for value in self.registry.values():self.assertNotIn(value, output.getvalue())

    def test_repeat_does_not_recapture_panel_fallbacks_or_drop_an_enrolled_totp(self):
        self.previous['OWNER_LOUCKUP_TOTP_SECRET'] = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP'
        prepared = entry.prepare_security_environment(self.project)
        with patch('sys.stdout', new_callable=io.StringIO):entry.activate_security_environment(self.project, prepared)
        self.read.stop()
        with patch.object(entry, 'read_previous_security', side_effect=AssertionError('must not recapture')):
            second = entry.prepare_security_environment(self.project)
            with patch('sys.stdout', new_callable=io.StringIO):entry.activate_security_environment(self.project, second)
        self.assertEqual(second, prepared)
        self.assertEqual(os.environ['OWNER_LOUCKUP_TOTP_SECRET'], self.previous['OWNER_LOUCKUP_TOTP_SECRET'])

    def test_existing_legacy_ring_is_retained_and_capacity_never_discards_old_keys(self):
        previous = [secrets.token_urlsafe(40) for _ in range(4)]
        self.previous['CUSTOM_BOT_LEGACY_KEYS'] = json.dumps(previous)
        with self.assertRaisesRegex(ValueError, 'voll'):entry.prepare_security_environment(self.project)
        self.assertFalse((self.project/'.security-start').exists())
        self.assertEqual(os.environ['DASHBOARD_API_KEY'], OLD)

    def test_symlink_foreign_configuration_and_write_failure_do_not_activate_keys(self):
        outside = self.project/'elsewhere'; outside.mkdir()
        (self.project/'.security-start').symlink_to(outside, target_is_directory=True)
        with self.assertRaises(ValueError):entry.prepare_security_environment(self.project)
        (self.project/'.security-start').unlink()
        prepared = entry.prepare_security_environment(self.project)
        with patch.object(entry.os, 'link', side_effect=OSError('synthetic disk failure')):
            with self.assertRaises(OSError):entry.activate_security_environment(self.project, prepared)
        self.assertEqual(os.environ['DASHBOARD_API_KEY'], OLD)
        self.assertFalse((self.project/'.security-start/active.json').exists())
        self.assertEqual(list((self.project/'.security-start').iterdir()), [])

    def test_changed_private_bundle_does_not_overwrite_active_identity(self):
        prepared = entry.prepare_security_environment(self.project)
        with patch('sys.stdout', new_callable=io.StringIO):entry.activate_security_environment(self.project, prepared)
        changed = dict(self.registry, DASHBOARD_API_KEY=secrets.token_urlsafe(48))
        with patch.object(entry, 'SECURITY_BUNDLE', base64.b64encode(json.dumps(changed).encode()).decode()):
            with self.assertRaisesRegex(ValueError, 'Andere'):entry.prepare_security_environment(self.project)

    def test_old_ciphertexts_still_decrypt_with_explicit_preserved_rings(self):
        from cryptography.fernet import Fernet
        encrypted = Fernet(base64.urlsafe_b64encode(hashlib.sha256(('cloudtix-custom-bot-v1:'+OLD).encode()).digest())).encrypt(b'synthetic-custom-token')
        prepared = entry.prepare_security_environment(self.project)
        with patch('sys.stdout', new_callable=io.StringIO):entry.activate_security_environment(self.project, prepared)
        candidates = [os.environ['CUSTOM_BOT_ENCRYPTION_KEY'], *json.loads(os.environ['CUSTOM_BOT_LEGACY_KEYS'])]
        decrypted = []
        for key in candidates:
            try:decrypted.append(Fernet(base64.urlsafe_b64encode(hashlib.sha256(('cloudtix-custom-bot-v1:'+key).encode()).digest())).decrypt(encrypted))
            except Exception:pass
        self.assertEqual(decrypted, [b'synthetic-custom-token'])

    def test_old_signed_backup_stays_authentic_after_key_rotation(self):
        archive=load('personal_backup_security_test',ROOT/'bot/api/archive_security.py')
        info={'archiv_version':3,'dateien':[],'sha256':{}}
        info['signature']=archive.signature(info,OLD)
        prepared=entry.prepare_security_environment(self.project)
        with patch('sys.stdout',new_callable=io.StringIO):entry.activate_security_environment(self.project,prepared)
        self.assertNotEqual(os.environ['BACKUP_SIGNING_KEY'],OLD)
        self.assertTrue(archive.authenticate(info))

    def test_generator_creates_one_private_file_with_correct_install_order(self):
        starter = self.project/'generic.py'
        starter.write_text("def main():\n    project = None\n    cpu_apply_update(project)\n    starter = None\n    subprocess.run([sys.executable,str(starter),'--install'], check=True)\n")
        secrets_file = self.project/'registry.json'; secrets_file.write_text(json.dumps(self.registry))
        target = self.project/'start.py'
        generator.prepare(starter, secrets_file, target)
        source = target.read_text();compile(source, 'start.py', 'exec')
        begin = source.index('def main():')
        self.assertLess(source.index('prepare_security_environment(project)',begin), source.index('cpu_apply_update(project)',begin))
        self.assertLess(source.index("str(starter),'--install'",begin), source.index('activate_security_environment(project, pending_security)',begin))
        self.assertEqual(stat.S_IMODE(target.stat().st_mode), 0o600)
        with self.assertRaises(ValueError):generator.prepare(starter, secrets_file, target)

    def test_generic_starter_does_not_generate_or_rotate_keys(self):
        with patch.object(entry, 'SECURITY_BUNDLE', ''):
            self.assertIsNone(entry.prepare_security_environment(self.project))
            entry.activate_security_environment(self.project, None)
        self.assertEqual(os.environ['DASHBOARD_API_KEY'], OLD)

    def test_generic_update_restores_existing_registry_without_rotation_or_recapture(self):
        self.previous['OWNER_LOUCKUP_TOTP_SECRET'] = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP'
        prepared = entry.prepare_security_environment(self.project)
        with patch('sys.stdout', new_callable=io.StringIO):
            entry.activate_security_environment(self.project, prepared)
        directory = self.project / '.security-start'
        original = {p.name: p.read_bytes() for p in directory.iterdir()}
        self.read.stop()
        with patch.object(entry, 'SECURITY_BUNDLE', ''), patch.dict(os.environ, {'TOKEN': 'unchanged-token'}, clear=True), \
                patch.object(entry, 'read_previous_security', side_effect=AssertionError('no new enrollment')):
            before = dict(os.environ)
            restored = entry.prepare_security_environment(self.project)
            self.assertEqual(dict(os.environ), before, 'prepare must only read private state')
            with patch('sys.stdout', new_callable=io.StringIO) as output:
                entry.activate_security_environment(self.project, restored)
                entry.activate_security_environment(self.project, entry.prepare_security_environment(self.project))
            self.assertEqual(restored, prepared)
            self.assertEqual(os.environ['INTERNAL_ACTOR_SECRET'], self.registry['INTERNAL_ACTOR_SECRET'])
            self.assertEqual(os.environ['TOKEN'], 'unchanged-token')
            self.assertEqual(os.environ['OWNER_LOUCKUP_TOTP_SECRET'], self.previous['OWNER_LOUCKUP_TOTP_SECRET'])
            for key, value in prepared['values'].items():
                self.assertEqual(os.environ[key], value)
                if value: self.assertNotIn(value, output.getvalue())
        self.assertEqual({p.name: p.read_bytes() for p in directory.iterdir()}, original)

    def test_generic_restore_rejects_exposed_symlinked_or_invalid_private_state(self):
        prepared = entry.prepare_security_environment(self.project)
        with patch('sys.stdout', new_callable=io.StringIO):
            entry.activate_security_environment(self.project, prepared)
        marker = self.project / '.security-start/active.json'
        original = marker.read_bytes()
        environment = dict(os.environ)
        with patch.object(entry, 'SECURITY_BUNDLE', ''):
            marker.chmod(0o644)
            with self.assertRaises(ValueError): entry.prepare_security_environment(self.project)
            marker.chmod(0o600)
            for value in [{}, dict(prepared, proposal_sha256='invalid'), dict(prepared, values={'INTERNAL_ACTOR_SECRET': 'missing rest'})]:
                marker.write_text(json.dumps(value))
                with self.assertRaises(ValueError): entry.prepare_security_environment(self.project)
            marker.write_bytes(original)
            target = self.project / 'other.json'; target.write_bytes(original); target.chmod(0o600)
            marker.unlink(); marker.symlink_to(target)
            with self.assertRaises(ValueError): entry.prepare_security_environment(self.project)
        self.assertEqual(dict(os.environ), environment)
        self.assertEqual(target.read_bytes(), original)

    def test_generic_restore_still_validates_keys_and_rings_before_activation(self):
        prepared = entry.prepare_security_environment(self.project)
        with patch('sys.stdout', new_callable=io.StringIO):
            entry.activate_security_environment(self.project, prepared)
        marker = self.project / '.security-start/active.json'
        before = dict(os.environ)
        with patch.object(entry, 'SECURITY_BUNDLE', ''):
            for key, value, error in [('INTERNAL_ACTOR_SECRET', 'short', RuntimeError),
                                      ('CUSTOM_BOT_LEGACY_KEYS', 'bad', ValueError)]:
                changed = dict(prepared, values=dict(prepared['values'], **{key: value}))
                marker.write_text(json.dumps(changed))
                restored = entry.prepare_security_environment(self.project)
                with self.assertRaises(error): entry.activate_security_environment(self.project, restored)
                self.assertEqual(dict(os.environ), before)

    def test_existing_dotenv_and_separate_louckup_identity_are_read_without_changing_files(self):
        self.read.stop()
        (self.project/'.venv-wispbyte').symlink_to(Path(sys.prefix), target_is_directory=True)
        env = self.project/'.env'
        original = 'AIVEN_DATABASE_URL=synthetic-database\nAIVEN_CA_CERT="synthetic\\ncertificate"\nNEXTAUTH_URL=https://example.test\nPORT=40254\nOAUTH_TOKEN_SECRET=synthetic-dedicated-prior-token-identity\n'
        env.write_text(original)
        louckup = self.project/'louckup/.env';louckup.parent.mkdir()
        louckup.write_text('LOUCKUP_SECRET_KEY=synthetic-prior-louckup-identity\n')
        values = READ_PREVIOUS(self.project)
        self.assertEqual(values['DASHBOARD_API_KEY'], OLD)
        self.assertEqual(values['OAUTH_TOKEN_SECRET'], 'synthetic-dedicated-prior-token-identity')
        self.assertEqual(values['__louckup_previous'], 'synthetic-prior-louckup-identity')
        self.assertEqual(env.read_text(), original)
        self.assertNotIn('AIVEN_DATABASE_URL', values)
        self.assertNotIn('TOKEN', values)

    def test_missing_configuration_stops_before_private_state_or_source_update(self):
        self.read.stop()
        with self.assertRaisesRegex(ValueError, 'Pflichtkonfiguration'):
            entry.prepare_security_environment(self.project)
        self.assertFalse((self.project/'.security-start').exists())
        self.assertEqual(os.environ['DASHBOARD_API_KEY'], OLD)

    def test_complete_personal_starter_updates_sources_before_install_and_activates_after_success(self):
        packager = load('personal_packager_test', ROOT/'hosting/cpu_fix/prepare_release.py')
        release = self.project/'release';packager.prepare(release)
        project = self.project/'Claudtix-kostenlos';project.mkdir()
        for name in packager.FILES:
            old = subprocess.run(['git','show','7ddd0bdd:'+name],cwd=ROOT,capture_output=True)
            if old.returncode == 0:
                target=project/name;target.parent.mkdir(parents=True,exist_ok=True);target.write_bytes(old.stdout)
        (project/'.venv-wispbyte').symlink_to(Path(sys.prefix),target_is_directory=True)
        original='AIVEN_DATABASE_URL=synthetic-database\nAIVEN_CA_CERT=synthetic-certificate\nNEXTAUTH_URL=https://example.test\nPORT=40254\n'
        (project/'.env').write_text(original)
        (project/'data').mkdir();(project/'data/retained.db').write_bytes(b'SYNTHETIC_UNCHANGED_DB')
        registry=self.project/'registry.json';registry.write_text(json.dumps(self.registry))
        starter=self.project/'start.py';generator.prepare(release/'start.py',registry,starter)
        module=load('complete_personal_starter_test',starter)
        original_run=subprocess.run;calls=[]
        def run(command,**kwargs):
            if command[-1]=='--install':
                calls.append(command)
                self.assertFalse((project/'.security-start').exists())
                self.assertTrue((project/'bot/utils/security_keys.py').is_file())
                self.assertEqual(os.environ['DASHBOARD_API_KEY'],OLD)
                return subprocess.CompletedProcess(command,0)
            return original_run(command,**kwargs)
        cwd=os.getcwd()
        try:
            with patch.object(module.subprocess,'run',side_effect=run), patch.object(module,'ensure_native'), patch.object(sys,'argv',[str(starter),'--install-only']), patch('sys.stdout',new_callable=io.StringIO) as output:
                module.main()
        finally:os.chdir(cwd)
        self.assertEqual(len(calls),1)
        self.assertTrue((project/'.security-start/active.json').is_file())
        self.assertEqual(os.environ['DASHBOARD_API_KEY'],self.registry['DASHBOARD_API_KEY'])
        self.assertEqual((project/'.env').read_text(),original)
        self.assertEqual((project/'data/retained.db').read_bytes(),b'SYNTHETIC_UNCHANGED_DB')
        for secret in [OLD,*self.registry.values()]:self.assertNotIn(secret,output.getvalue())

    def test_complete_generic_update_reaches_start_with_saved_actor_key_missing_from_panel(self):
        packager = load('generic_restore_packager_test', ROOT/'hosting/cpu_fix/prepare_release.py')
        release = self.project/'release'; packager.prepare(release)
        project = self.project/'Claudtix-kostenlos'; project.mkdir()
        for name in packager.FILES:
            old = subprocess.run(['git','show','a025cb4c:'+name],cwd=ROOT,capture_output=True)
            if old.returncode == 0:
                target=project/name;target.parent.mkdir(parents=True,exist_ok=True);target.write_bytes(old.stdout)
        prepared = entry.prepare_security_environment(project)
        with patch('sys.stdout',new_callable=io.StringIO): entry.activate_security_environment(project, prepared)
        marker = project/'.security-start/active.json'; before_marker = marker.read_bytes()
        env_file = project/'.env'; env_file.write_text('SYNTHETIC_RETAINED=true\n')
        database = project/'data/retained.db'; database.parent.mkdir(); database.write_bytes(b'unchanged-db')
        source = (release/'start.py').read_text()
        self.assertEqual(source.count("SECURITY_BUNDLE = ''"), 1)
        for value in self.registry.values(): self.assertNotIn(value, source)
        starter = self.project/'start.py'; starter.write_text(source)
        module = load('complete_generic_restore_starter_test', starter)
        bootstrap = load('restored_wispbyte_validation_test', ROOT/'hosting/wispbyte/bootstrap.py')
        panel = {'TOKEN': 'synthetic-token', 'OWNER_IDS': '123456789012345678',
                 'AIVEN_DATABASE_URL': 'synthetic-db', 'AIVEN_CA_CERT': 'synthetic-ca',
                 'CLOUDTIX_STORAGE_SCOPE': 'a'*64, 'NEXTAUTH_URL': 'https://example.test', 'PORT': '40254',
                 'DASHBOARD_API_KEY': OLD, 'CUSTOM_BOT_ENCRYPTION_KEY': secrets.token_urlsafe(48)}
        calls = []
        def installed(command, **kwargs):
            self.assertEqual(command[-1], '--install')
            self.assertNotIn('INTERNAL_ACTOR_SECRET', os.environ, 'activation must wait for dependency checks')
            calls.append('install')
            return subprocess.CompletedProcess(command, 0)
        def started(interpreter, command):
            self.assertEqual(command[-1], '--start')
            values = bootstrap.environment(os.environ)
            self.assertEqual(values['INTERNAL_ACTOR_SECRET'], prepared['values']['INTERNAL_ACTOR_SECRET'])
            self.assertEqual(values['TOKEN'], panel['TOKEN'])
            calls.append('start')
        cwd = os.getcwd()
        try:
            with patch.dict(os.environ, panel, clear=True), patch.object(module.subprocess,'run',side_effect=installed), \
                    patch.object(module,'ensure_native'), patch.object(module.os,'execv',side_effect=started), \
                    patch.object(sys,'argv',[str(starter)]), patch('sys.stdout',new_callable=io.StringIO) as output:
                module.main()
        finally: os.chdir(cwd)
        self.assertEqual(calls, ['install', 'start'])
        self.assertEqual(marker.read_bytes(), before_marker)
        self.assertEqual(env_file.read_text(), 'SYNTHETIC_RETAINED=true\n')
        self.assertEqual(database.read_bytes(), b'unchanged-db')
        for value in [OLD,*self.registry.values()]: self.assertNotIn(value, output.getvalue())

    def test_failed_install_never_activates_saved_keys(self):
        packager = load('failed_restore_packager_test', ROOT/'hosting/cpu_fix/prepare_release.py')
        release = self.project/'release'; packager.prepare(release)
        starter = self.project/'start.py'; shutil.copyfile(release/'start.py', starter)
        module = load('failed_restore_starter_test', starter)
        prepared = entry.prepare_security_environment(self.project)
        before = dict(os.environ)
        cwd = os.getcwd()
        try:
            with patch.object(module,'find_root',return_value=self.project), patch.object(module,'configure_api_tls'), \
                    patch.object(module,'ensure_native'), patch.object(module,'prepare_security_environment',return_value=prepared), \
                    patch.object(module,'cpu_apply_update'), patch.object(module,'activate_security_environment') as activate, \
                    patch.object(module.subprocess,'run',side_effect=subprocess.CalledProcessError(1,['synthetic-install'])), \
                    patch.object(sys,'argv',[str(starter)]), patch('sys.stdout',new_callable=io.StringIO):
                with self.assertRaises(subprocess.CalledProcessError): module.main()
                activate.assert_not_called()
        finally: os.chdir(cwd)
        self.assertEqual(os.environ.get('INTERNAL_ACTOR_SECRET'), before.get('INTERNAL_ACTOR_SECRET'))


if __name__ == '__main__':
    unittest.main()
