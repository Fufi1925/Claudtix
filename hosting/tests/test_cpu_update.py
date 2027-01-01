import hashlib
import base64
import importlib.util
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import zipfile

ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('cpu_updater',ROOT/'hosting/cpu_fix/updater.py')
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)


class UpdateTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup);self.root=Path(self.temp.name)
        self.before={}
        for name in m.CPU_FILES:
            old=None if name in {'bot/utils/schema_once.py','bot/cpu_sample.py','hosting/cpu_fix/boot/sitecustomize.py'} else b'retained source '+name.encode()
            self.before[name]=old
            if old is not None:
                p=self.root/name;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(old)
        (self.root/'.env').write_bytes(b'SYNTHETIC_SECRET=retained')
        (self.root/'data').mkdir();(self.root/'data/private.db').write_bytes(b'retained database fixture')
    def payload(self,extra=None):
        self.after={name:b'updated source '+name.encode() for name in m.CPU_FILES}
        manifest={'commit':'a'*40,'files':{name:{'before':hashlib.sha256(old).hexdigest() if old is not None else None,'after':hashlib.sha256(self.after[name]).hexdigest()} for name,old in self.before.items()}}
        out=io.BytesIO()
        with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as z:
            for name,data in self.after.items():z.writestr(name,data)
            z.writestr('manifest.json',json.dumps(manifest))
            if extra:z.writestr(*extra)
        data=out.getvalue();return data,hashlib.sha256(data).hexdigest()
    def intact(self):
        self.assertEqual((self.root/'.env').read_bytes(),b'SYNTHETIC_SECRET=retained')
        self.assertEqual((self.root/'data/private.db').read_bytes(),b'retained database fixture')
    def test_update_retains_sources_and_all_data_and_can_repeat(self):
        payload,sha=self.payload();m.cpu_apply_bytes(self.root,payload,sha)
        for name,data in self.after.items():self.assertEqual((self.root/name).read_bytes(),data)
        for name,data in self.before.items():
            if data is not None:self.assertEqual((self.root/'.cpu-source-backups'/('a'*40)/name).read_bytes(),data)
        m.cpu_apply_bytes(self.root,payload,sha);self.intact()
    def test_known_kept_source_stays_while_the_rest_updates(self):
        voice='bot/api/routes/personal_voice.py'
        payload,_=self.payload()
        source=zipfile.ZipFile(io.BytesIO(payload));manifest=json.loads(source.read('manifest.json'))
        own=b'known voice login source';(self.root/voice).write_bytes(own)
        manifest['files'][voice]['keep']=[hashlib.sha256(own).hexdigest()]
        out=io.BytesIO()
        with zipfile.ZipFile(out,'w') as z:
            for name in self.after:z.writestr(name,source.read(name))
            z.writestr('manifest.json',json.dumps(manifest))
        data=out.getvalue();m.cpu_apply_bytes(self.root,data,hashlib.sha256(data).hexdigest())
        self.assertEqual((self.root/voice).read_bytes(),own)
        self.assertEqual((self.root/'bot/utils/firewall.py').read_bytes(),self.after['bot/utils/firewall.py'])
    def test_removed_module_is_backed_up_and_deleted_unless_edited(self):
        gone='bot/cogs/commands/emergency.py';old=b'removed module'
        payload,_=self.payload()
        source=zipfile.ZipFile(io.BytesIO(payload));manifest=json.loads(source.read('manifest.json'))
        manifest['removed']={gone:[hashlib.sha256(old).hexdigest()]}
        out=io.BytesIO()
        with zipfile.ZipFile(out,'w') as z:
            for name in self.after:z.writestr(name,source.read(name))
            z.writestr('manifest.json',json.dumps(manifest))
        data=out.getvalue();sha=hashlib.sha256(data).hexdigest()
        (self.root/gone).write_bytes(old)
        m.cpu_apply_bytes(self.root,data,sha);m.cpu_apply_bytes(self.root,data,sha)
        self.assertFalse((self.root/gone).exists())
        self.assertEqual((self.root/'.cpu-source-backups'/('a'*40)/gone).read_bytes(),old)
        (self.root/gone).write_bytes(b'own edit');m.cpu_apply_bytes(self.root,data,sha)
        self.assertEqual((self.root/gone).read_bytes(),b'own edit');self.intact()
    def test_every_unknown_source_is_reported_and_nothing_changes(self):
        payload,sha=self.payload();names=['bot/api/routes/personal_voice.py','bot/utils/firewall.py']
        for name in names:(self.root/name).write_bytes(b'unknown edit')
        with self.assertRaises(ValueError) as error:m.cpu_apply_bytes(self.root,payload,sha)
        for name in names:
            self.assertIn(name,str(error.exception));self.assertEqual((self.root/name).read_bytes(),b'unknown edit')
        self.assertEqual((self.root/'bot/api/server.py').read_bytes(),self.before['bot/api/server.py'])
    def test_security_runtime_is_complete_and_updates_before_dependency_install(self):
        spec=importlib.util.spec_from_file_location('cpu_packager',ROOT/'hosting/cpu_fix/prepare_release.py')
        packager=importlib.util.module_from_spec(spec);spec.loader.exec_module(packager)
        self.assertEqual(set(packager.FILES),m.CPU_FILES)
        for name in ('bot/api/trusted_actor.py','bot/utils/security_keys.py','bot/utils/signed_claims.py',
                     'bot/api/archive_security.py','bot/utils/privacy_tombstones.py','requirements-release.lock',
                     'bot/requirements.txt','hosting/wispbyte/bootstrap.py',
                     'bot/assets/support-footer.gif','bot/assets/emojis/cloudtix/playback/channel.png',
                     'hosting/wispbyte/local_lavalink.py','hosting/wispbyte/lavalink-pins.json'):
            self.assertIn(name,m.CPU_FILES)
        assets=ROOT/'bot/assets/emojis/cloudtix'
        for entry in [entry for pack in ('playback','mono')
                      for entry in json.loads((assets/pack/'emojis.json').read_text())['emojis']]:
            self.assertIn('bot/assets/emojis/cloudtix/'+entry['file'],m.CPU_FILES)
        with tempfile.TemporaryDirectory() as output:
            packager.prepare(output)
            # Jede ausgelieferte Wissensdatei muss als Vorgaenger gelten, sonst
            # bricht der Starter auf dem laufenden Server ab.
            with zipfile.ZipFile(Path(output)/'cpu-update.zip') as built:
                files=json.loads(built.read('manifest.json'))['files']
            for release,published in packager.PUBLISHED.items():
                for name,digest in published.items():
                    self.assertIn(digest,[files[name]['after'],*files[name]['accepted_before']],release+' '+name)
            entry=(Path(output)/'start.py').read_text()
            begin=entry.index('def main():')
            patch_at=entry.index('cpu_apply_update(project)',begin)
            install_at=entry.index("str(starter),'--install'",begin)
            self.assertLess(patch_at,install_at)
            compile(entry,'start.py','exec')

    def test_wrong_hash_never_changes_files(self):
        payload,_=self.payload()
        with self.assertRaises(ValueError):m.cpu_apply_bytes(self.root,payload,'0'*64)
        self.assertFalse((self.root/'.cpu-source-backups').exists());self.intact()

    def test_embedded_download_bound_stays_finite_with_complete_ticket_sources(self):
        payload=b'x'*(m.CPU_PATCH_LIMIT+1)
        sha=hashlib.sha256(payload).hexdigest()
        with patch.object(m,'CPU_PATCH_URL','https://github.com/Fufi1925/Claudtix/releases/download/fixture/cpu-update.zip'), \
             patch.object(m,'CPU_PATCH_SHA256',sha), \
             patch.object(m,'CPU_PATCH_INLINE',base64.b64encode(payload).decode()):
            with self.assertRaisesRegex(ValueError,'Groesse'):m.cpu_apply_update(self.root)
        self.assertFalse((self.root/'.cpu-source-backups').exists());self.intact()
    def test_unknown_user_source_aborts_before_any_change(self):
        payload,sha=self.payload();name='bot/database/runtime.py';(self.root/name).write_bytes(b'user edited code')
        with self.assertRaisesRegex(ValueError,'weicht'):m.cpu_apply_bytes(self.root,payload,sha)
        self.assertEqual((self.root/name).read_bytes(),b'user edited code')
        self.assertFalse((self.root/'bot/cpu_sample.py').exists());self.intact()
    def test_outside_and_env_entries_are_refused(self):
        for name in ['../outside','.env','data/private.db']:
            payload,sha=self.payload((name,b'forbidden'))
            with self.assertRaises(ValueError):m.cpu_apply_bytes(self.root,payload,sha)
        self.intact()
    def test_source_symlink_is_refused(self):
        payload,sha=self.payload();target=self.root/'bot/database/runtime.py';target.unlink();target.symlink_to(self.root/'.env')
        with self.assertRaises(ValueError):m.cpu_apply_bytes(self.root,payload,sha)
        self.intact()
    def test_replacement_failure_rolls_back_and_keeps_backups(self):
        payload,sha=self.payload();original=m.os.replace;calls=0
        def replace(*args):
            nonlocal calls
            calls+=1
            if calls==2:raise OSError('fixture write failure')
            return original(*args)
        with patch.object(m.os,'replace',side_effect=replace):
            with self.assertRaises(OSError):m.cpu_apply_bytes(self.root,payload,sha)
        for name,data in self.before.items():
            if data is None:self.assertFalse((self.root/name).exists())
            else:self.assertEqual((self.root/name).read_bytes(),data)
        self.intact()


if __name__=='__main__':unittest.main()
