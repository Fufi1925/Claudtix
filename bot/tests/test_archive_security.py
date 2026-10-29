import hashlib
import io
import json
import os
from pathlib import Path
import sqlite3
import stat
import sys
import tempfile
import time
import unittest
import zipfile
from unittest.mock import patch
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from api import umzug, archive_security as limits
from api.routes.admin import _hochgeladenes_archiv
from starlette.requests import Request
from fastapi import HTTPException
KEY='Synthetic-backup-key-V8k2pZ4nQ0jL6rM9aD1xS7'

class Archives(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory(); self.cwd=os.getcwd(); os.chdir(self.temp.name)
        self.env=patch.dict(os.environ,{'BACKUP_SIGNING_KEY':KEY,'PYTHON_DOTENV_DISABLED':'1'},clear=True);self.env.start()
    def tearDown(self):
        self.env.stop();os.chdir(self.cwd);self.temp.cleanup()
    def archive(self, entries, version=3):
        out=io.BytesIO()
        files={name: value for name,value in entries if name!=umzug.INFO_NAME}
        info={'archiv_version':version,'dateien':list(files),'sha256':{name:hashlib.sha256(value).hexdigest() for name,value in files.items()}}
        if version==3: info['signature']=limits.sign(info)
        with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as archive:
            archive.writestr(umzug.INFO_NAME,json.dumps(info))
            for name,value in entries: archive.writestr(name,value)
        return out.getvalue()
    def test_signed_export_consistent_sqlite_and_restore_preserve_data(self):
        Path('db').mkdir()
        with sqlite3.connect('db/test.db') as db: db.execute('CREATE TABLE x(v)');db.execute('INSERT INTO x VALUES(7)')
        with tempfile.TemporaryFile() as out:
            umzug.schreibe_archiv_nach(out);out.seek(0);payload=out.read()
        report=umzug.pruefe_archiv(payload)
        self.assertTrue(report['authentisch']);self.assertTrue(report['vollstaendig'])
        Path('target').mkdir();os.chdir('target')
        output=umzug.spiele_archiv_ein(payload,sicherung=False)
        self.assertEqual(output['geschrieben'],1)
        with sqlite3.connect('db/test.db') as db:self.assertEqual(db.execute('SELECT v FROM x').fetchone()[0],7)
    def test_tampering_signature_or_hash_and_wrong_key_are_denied(self):
        payload=self.archive([('db/a.db',b'content')])
        with patch.dict(os.environ,{'BACKUP_SIGNING_KEY':KEY+'wrong'}):
            with self.assertRaises(ValueError):umzug.pruefe_archiv(payload)
        out=io.BytesIO()
        with zipfile.ZipFile(io.BytesIO(payload)) as src,zipfile.ZipFile(out,'w') as dst:
            for name in src.namelist():dst.writestr(name,b'forged' if name=='db/a.db' else src.read(name))
        with self.assertRaises(ValueError):umzug.pruefe_archiv(out.getvalue())
    def test_traversal_duplicates_symlinks_bombs_and_limits_fail_before_restore(self):
        for name in ['../evil','/tmp/evil','db/../evil','db/./evil','db\\evil']:
            with self.subTest(name=name),self.assertRaises(ValueError):umzug.pruefe_archiv(self.archive([(name,b'x')]))
        for entries in [[('db/a.db',b'x'),('db/a.db',b'x')],[(umzug.INFO_NAME,b'{}'),('db/a.db',b'x')]]:
            with self.assertRaises(ValueError):umzug.pruefe_archiv(self.archive(entries))
        with self.assertRaises(ValueError):umzug.pruefe_archiv(self.archive([('db/bomb.db',b'0'*100000)]))
        with patch.object(limits,'MAX_ENTRIES',1),self.assertRaises(ValueError):umzug.pruefe_archiv(self.archive([('db/a.db',b'x')]))
        out=io.BytesIO();entry=zipfile.ZipInfo('db/link.db');entry.create_system=3;entry.external_attr=(stat.S_IFLNK|0o777)<<16
        with zipfile.ZipFile(out,'w') as z:z.writestr(entry,'/etc/passwd')
        with self.assertRaises(ValueError):umzug.pruefe_archiv(out.getvalue())
    def test_unsigned_legacy_inspection_is_explicit_but_restore_is_not_implicitly_trusted(self):
        payload=self.archive([('db/a.db',b'content')],version=2)
        self.assertFalse(umzug.pruefe_archiv(payload)['authentisch'])
        with tempfile.NamedTemporaryFile() as source:
            source.write(payload);source.flush()
            with self.assertRaises(ValueError):umzug.spiele_datei_ein(source.name,sicherung=False,verifiziert_erforderlich=True)
    def test_destinations_cannot_write_code_or_follow_nested_symlinks(self):
        for name in ['start.py','db/link/evil.db']:
            Path('db').mkdir(exist_ok=True);Path('outside').mkdir(exist_ok=True)
            if name.startswith('db/link'):Path('db/link').symlink_to(Path('outside').resolve(),target_is_directory=True)
            with self.assertRaises(ValueError):umzug.spiele_archiv_ein(self.archive([(name,b'evil')]),sicherung=False)
            self.assertFalse(Path('outside/evil.db').exists())

    def test_sibling_service_data_remains_restorable(self):
        Path('bot').mkdir();os.chdir('bot')
        payload=self.archive([('louckup/data/private.json',b'{"v":7}'),('statusbot/state.json',b'{"ok":true}')])
        result=umzug.spiele_archiv_ein(payload,sicherung=False)
        self.assertEqual(result['geschrieben'],2)
        self.assertEqual(Path('../louckup/data/private.json').read_bytes(),b'{"v":7}')
        self.assertEqual(Path('../statusbot/state.json').read_bytes(),b'{"ok":true}')

    def test_all_destinations_are_checked_before_any_file_is_changed(self):
        Path('db').mkdir();Path('db/a.json').write_text('original')
        payload=self.archive([('db/a.json',b'changed'),('start.py',b'bad')])
        with self.assertRaises(ValueError):umzug.spiele_archiv_ein(payload,sicherung=False)
        self.assertEqual(Path('db/a.json').read_text(),'original')


    def test_export_rejects_oversize_before_snapshot_and_roundtrips_compressible_data(self):
        Path('db').mkdir();Path('db/a.json').write_bytes(b'0'*100000)
        with patch.object(limits,'MAX_FILE',4), patch.object(umzug,'_konsistente_kopie', wraps=umzug._konsistente_kopie) as copy:
            with tempfile.TemporaryFile() as out,self.assertRaises(RuntimeError):umzug.schreibe_archiv_nach(out)
        with tempfile.TemporaryFile() as out:
            umzug.schreibe_archiv_nach(out);out.seek(0)
            self.assertTrue(umzug.pruefe_archiv(out.read())['authentisch'])


class Uploads(unittest.IsolatedAsyncioTestCase):
    async def test_overrun_without_content_length_and_disconnect_remove_partial_files(self):
        with tempfile.TemporaryDirectory() as temp, patch('tempfile.tempdir',temp), patch.object(limits,'MAX_UPLOAD',4):
            for messages in [[{'type':'http.request','body':b'12345','more_body':False}], [{'type':'http.request','body':b'12','more_body':True},{'type':'http.disconnect'}]]:
                pending=list(messages)
                async def receive():return pending.pop(0)
                request=Request({'type':'http','method':'POST','path':'/','headers':[],'query_string':b''},receive)
                with self.assertRaises(Exception):await _hochgeladenes_archiv(request)
                self.assertEqual(list(Path(temp).iterdir()),[])
    async def test_declared_oversize_rejected_without_reading(self):
        async def receive():raise AssertionError('Body must not be read')
        with patch.object(limits,'MAX_UPLOAD',4):
            request=Request({'type':'http','method':'POST','path':'/','headers':[(b'content-length',b'5')],'query_string':b''},receive)
            with self.assertRaises(HTTPException) as raised:await _hochgeladenes_archiv(request)
            self.assertEqual(raised.exception.status_code,413)

if __name__=='__main__':unittest.main()
