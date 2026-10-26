"""Execute the exact copy/paste starter in fresh subprocesses, without network IO."""
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import shlex
import subprocess
import sys
import tempfile
import unittest

ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('prepare_botkeep_release',ROOT/'hosting/botkeep/prepare_release.py')
prepare=importlib.util.module_from_spec(spec);spec.loader.exec_module(prepare)
SCRIPT_URL='https://github.com/Fufi1925/Claudtix/releases/download/test/restore.py'
ARCHIVE_URL='https://github.com/Fufi1925/Claudtix/releases/download/test/full.zip'


class StartupTests(unittest.TestCase):
    def setUp(self):
        self.directory=tempfile.TemporaryDirectory();self.addCleanup(self.directory.cleanup)
        self.root=Path(self.directory.name);self.guard=self.root/'guard';self.guard.mkdir()
        self.script=self.root/'source.py'
        self.script.write_text("import json,sys\nfrom pathlib import Path\nPath('handoff.json').write_text(json.dumps(sys.argv[1:]))\n")
        self.sha=hashlib.sha256(self.script.read_bytes()).hexdigest()
        (self.guard/'sitecustomize.py').write_text('''import io,os,urllib.request
from pathlib import Path
def fixture(url,**kwargs):
 if os.environ.get('TEST_NO_NETWORK')=='1':raise RuntimeError('Unexpected download on restart')
 if url!='https://github.com/Fufi1925/Claudtix/releases/download/test/restore.py':raise RuntimeError('Unexpected download target')
 counter=Path('download-count.txt');counter.write_text(str(int(counter.read_text() if counter.exists() else '0')+1))
 return io.BytesIO(Path(os.environ['TEST_SCRIPT']).read_bytes())
urllib.request.urlopen=fixture
''')
        self.env={'PATH':os.environ.get('PATH',os.defpath),'LANG':'C.UTF-8',
                  'PYTHONPATH':str(self.guard),'TEST_SCRIPT':str(self.script)}

    def execute(self,sha=None,no_network=False):
        command=prepare.starter_command(sha or self.sha,SCRIPT_URL,'a'*64,ARCHIVE_URL)
        self.assertLess(len(command),4000)
        env=dict(self.env)
        if no_network:env['TEST_NO_NETWORK']='1'
        return subprocess.run([sys.executable,*shlex.split(command)[1:]],cwd=self.root,env=env,capture_output=True,text=True,timeout=10)

    def test_fresh_cache_reuse_and_corrupt_cache_repair(self):
        (self.root/'.env').write_text('retained fixture')
        result=self.execute();self.assertEqual(result.returncode,0,result.stderr)
        self.assertEqual(json.loads((self.root/'handoff.json').read_text()),['--url',ARCHIVE_URL,'--sha256','a'*64])
        self.assertEqual((self.root/'.env').read_text(),'retained fixture')
        self.assertEqual((self.root/'download-count.txt').read_text(),'1')
        result=self.execute(no_network=True);self.assertEqual(result.returncode,0,result.stderr)
        (self.root/'.cloudtix-botkeep-restore.py').write_text('partial old download')
        result=self.execute();self.assertEqual(result.returncode,0,result.stderr)
        self.assertEqual((self.root/'download-count.txt').read_text(),'2')
        self.assertEqual((self.root/'.cloudtix-botkeep-restore.py').read_bytes(),self.script.read_bytes())

    def test_wrong_starter_hash_never_executes_downloaded_source(self):
        result=self.execute(sha='0'*64)
        self.assertNotEqual(result.returncode,0)
        self.assertIn('Starter-Pruefsumme falsch',result.stderr)
        self.assertFalse((self.root/'handoff.json').exists())
        self.assertFalse((self.root/'.cloudtix-botkeep-restore.py').exists())


if __name__=='__main__':unittest.main()
