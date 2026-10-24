"""Root installer -> unprivileged worker handoff; disposable fixtures only.

Run as root in a test container or sudo in CI. The worker never receives secrets.
Optional real dependencies/Node can replace explicitly identified test doubles.
"""
import importlib.util
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

HERE = Path(__file__).resolve().parent
WORKER = 10001
MODULES = ('discord','fastapi','aiosqlite','psycopg','PIL','uvicorn','pydantic_settings','jinja2')


@unittest.skipUnless(sys.platform.startswith('linux') and os.geteuid() == 0, 'requires disposable Linux root context')
class InstallPermissions(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temporary = tempfile.TemporaryDirectory(prefix='cloudtix-permission-test-')
        cls.root = Path(cls.temporary.name); cls.root.chmod(0o755)
        cls.launcher = cls.root/'launcher-only'; cls.launcher.mkdir(mode=0o700)
        cls.host = cls.root/'host'; cls.host.mkdir(mode=0o755)
        for name in ('check_install.py', 'node_install.py'):
            target = cls.host/name; shutil.copyfile(HERE/'host'/name,target);target.chmod(0o644)
        cls.node = None
        archive = os.environ.get('CLOUDTIX_NODE_24_ARCHIVE')
        if archive:
            spec = importlib.util.spec_from_file_location('node_installer', HERE/'host/node_install.py')
            installer = importlib.util.module_from_spec(spec); spec.loader.exec_module(installer)
            cls.node = cls.root/'shared-node'
            mask = os.umask(0o077)
            try:
                installer.install({'node_url':Path(archive).resolve().as_uri(), 'node_sha256':'6c172a9ab6718f7b801fb5a7bd486af2ee5e32758086a04b84fcce2aa77095e6'}, cls.node)
            finally: os.umask(mask)
            for path in [cls.node, *cls.node.rglob('*')]: os.chown(path,WORKER,WORKER,follow_symlinks=False)
        elif os.environ.get('CLOUDTIX_TEST_NODE_PREFIX'):
            cls.node = Path(os.environ['CLOUDTIX_TEST_NODE_PREFIX'])
        cls.modules = cls.root/'modules'; cls.modules.mkdir(mode=0o755)
        if os.environ.get('CLOUDTIX_TEST_REAL_DEPS') != '1':
            for name in MODULES:
                path = cls.modules/(name+'.py'); path.write_text('# synthetic import fixture\n'); path.chmod(0o644)

    @classmethod
    def tearDownClass(cls): cls.temporary.cleanup()

    def setUp(self):
        self.base = Path(tempfile.mkdtemp(prefix='profile-',dir=self.root)); os.chown(self.base,WORKER,WORKER);self.base.chmod(0o700)
        for relative in ('app/bot/university_bot.py','app/desktop/host/runtime.py','app/self-test-tooling/typescript.js',
                         'app/dashboard/.next/standalone/server.js','app/dashboard/.next/standalone/.next/BUILD_ID','data/keep.txt'):
            path = self.base/relative; path.parent.mkdir(parents=True,exist_ok=True);path.write_text('fixture');path.chmod(0o644)
        for relative in ('app/dashboard/.next/standalone/.next/static','app/dashboard/.next/standalone/public','node/bin','node/lib/node_modules'):
            (self.base/relative).mkdir(parents=True,exist_ok=True)
        for path in self.base.rglob('*'):
            os.chown(path,WORKER,WORKER)
            if path.is_dir():path.chmod(0o700)
        if self.node:
            (self.base/'node/bin/node').symlink_to(self.node/'bin/node')
            (self.base/'node/lib/node_modules/npm').symlink_to(self.node/'lib/node_modules/npm',target_is_directory=True)
        else:
            node = self.base/'node/bin/node';node.write_text('#!/bin/sh\nexit 0\n');node.chmod(0o755)
        self.legacy()

    def legacy(self):
        (self.base/'installed.json').write_text(json.dumps({'stamp':'fixture-stamp'}));(self.base/'installed.json').chmod(0o644)
        marker=self.base/'dashboard-installed';marker.write_text('true\n');marker.chmod(0o600)

    def worker_check(self):
        code = (
            'import sys;sys.path.insert(0,'+repr(str(self.host))+');import check_install\n'
            'from pathlib import Path\n'
            'try: check_install.verify("fixture-stamp",base=Path('+repr(str(self.base))+'));print("VERIFIED")\n'
            'except Exception as error: print(check_install.failure_message(error));print(getattr(error,"stderr",""));sys.exit(1)\n'
        )
        def drop():os.setgroups([]);os.setgid(WORKER);os.setuid(WORKER)
        return subprocess.run([sys.executable,'-c',code],cwd=self.launcher,preexec_fn=drop,capture_output=True,text=True,timeout=45,
                              env={'PATH':os.defpath,'HOME':str(self.base),'LANG':'C.UTF-8','PYTHON_DOTENV_DISABLED':'1','PYTHONPATH':str(self.modules),'DATA_DIR':str(self.base/'data')})

    def production_metadata(self):
        source=(HERE/'host/install.sh').read_text()
        block=source.split('# BEGIN INSTALL METADATA\n',1)[1].split('# END INSTALL METADATA',1)[0]
        # Only generated safe tempfile paths are substituted in the actual shell block.
        self.assertTrue(all(ch.isalnum() or ch in '/-_' for ch in str(self.base)))
        block=block.replace('/opt/cloudtix',str(self.base))
        environment={'PATH':str(Path(sys.executable).parent)+os.pathsep+os.defpath,'LANG':'C.UTF-8'}
        subprocess.run(['bash','--noprofile','--norc','-c','umask 077\n'+block,'fixture','app.zip','true','fixture-stamp'],check=True,env=environment,capture_output=True,text=True,timeout=15)

    def test_v8_root_only_marker_reproduces_failed_worker_check(self):
        self.assertEqual((self.base/'dashboard-installed').stat().st_uid,0)
        result=self.worker_check()
        self.assertEqual(result.returncode,1,result.stdout+result.stderr)
        self.assertIn('LOCAL_ACCESS',result.stdout)

    def test_real_installer_metadata_repairs_legacy_permissions(self):
        self.production_metadata()
        result=self.worker_check()
        self.assertEqual(result.returncode,0,result.stdout+result.stderr)
        self.assertIn('VERIFIED',result.stdout)
        self.assertEqual((self.base/'data/keep.txt').read_text(),'fixture')
        self.assertEqual((self.base/'dashboard-installed').stat().st_mode & 0o777,0o644)
        self.assertEqual(self.base.stat().st_mode & 0o777,0o700)

    def test_repeated_metadata_write_preserves_worker_readability(self):
        self.production_metadata();self.production_metadata()
        result=self.worker_check();self.assertEqual(result.returncode,0,result.stdout+result.stderr)
        self.assertEqual((self.base/'data/keep.txt').read_text(),'fixture')

    def test_missing_website_is_still_rejected(self):
        self.production_metadata();(self.base/'app/dashboard/.next/standalone/server.js').unlink()
        result=self.worker_check();self.assertEqual(result.returncode,1,result.stdout+result.stderr)
        self.assertIn('LOCAL_CHECK',result.stdout)


if __name__ == '__main__':unittest.main()
