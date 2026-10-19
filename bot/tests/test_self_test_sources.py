"""Real fixture sources and pytest fixtures must survive production isolation."""
import json
from pathlib import Path
import sys
import tempfile
import unittest
import zipfile

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from utils import self_test_sources as sources


class SourcesTests(unittest.TestCase):
    def test_bundle_contains_source_and_example_config_without_private_state(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            for name in ('dashboard/app/page.tsx','statusbot/history.py','tools/service_supervisor.py',
                         '.env.example','dashboard/.env','statusbot/db/private.json','statusbot/.env',
                         'statusbot/node_modules/private.js'):
                path=root/name;path.parent.mkdir(parents=True,exist_ok=True);path.write_text(name)
            sources.build(root,root/'self-test-sources.zip')
            target = root/'copy'
            sources.copy(root,target,lambda:False)
            self.assertTrue((target/'dashboard/app/page.tsx').exists())
            self.assertTrue((target/'statusbot/history.py').exists())
            self.assertTrue((target/'.env.example').exists())
            for name in ('dashboard/.env','statusbot/db/private.json','statusbot/.env','statusbot/node_modules/private.js'):
                self.assertFalse((target/name).exists())

    def test_archive_cannot_escape_the_isolated_tree(self):
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory)
            with zipfile.ZipFile(root/'self-test-sources.zip','w') as archive:
                archive.writestr('../outside.txt','must not escape')
            with self.assertRaises(ValueError):sources.copy(root,root/'copy',lambda:False)
            self.assertFalse((root/'outside.txt').exists())


class PytestFixtureTests(unittest.IsolatedAsyncioTestCase):
    async def test_real_pytest_fixture_and_sibling_import_are_executed(self):
        from utils.system_self_test import isolated_test
        with tempfile.TemporaryDirectory() as directory:
            path=Path(directory)/'test_fixture.py'
            path.write_text('import pytest\n@pytest.fixture\ndef number(): return 42\ndef test_answer(number): assert number==42\n')
            result=await isolated_test(path,timeout=15)
            self.assertEqual(result['status'],'pass',result)
            self.assertIn('1 passed',result['output_tail'])

    async def test_builtin_fixture_without_pytest_import_executes_assertions(self):
        from utils.system_self_test import isolated_test
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)/'test_implicit_fixture.py'
            for expected in ("42", "43"):
                path.write_text('import os\ndef test_env(monkeypatch):\n'
                    '    monkeypatch.setenv("CLOUDTIX_FIXTURE_VALUE", "42")\n'
                    f'    assert os.getenv("CLOUDTIX_FIXTURE_VALUE") == "{expected}"\n')
                result = await isolated_test(path, timeout=15)
                self.assertEqual(result['status'], 'pass' if expected == "42" else 'fail', result)

    async def test_own_ephemeral_http_fixture_works_but_live_api_remains_blocked(self):
        from utils.system_self_test import isolated_test
        with tempfile.TemporaryDirectory() as directory:
            path=Path(directory)/'test_fixture.py'
            path.write_text('''import http.server,threading,urllib.request,socket
class Handler(http.server.BaseHTTPRequestHandler):
 def do_GET(self): self.send_response(200);self.end_headers();self.wfile.write(b'fixture')
 def log_message(self,*args): pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
try:
 with urllib.request.urlopen('http://127.0.0.1:'+str(server.server_port)) as response: assert response.read()==b'fixture'
 try: socket.create_connection(('127.0.0.1',8080),timeout=.1)
 except PermissionError: pass
 else: raise AssertionError('Live API access permitted')
finally: server.shutdown();server.server_close()
''')
            result=await isolated_test(path,timeout=15)
            self.assertEqual(result['status'],'pass',result)

    async def test_node_math_runs_without_network_or_child_process_access(self):
        from utils.system_self_test import isolated_test
        import shutil
        if shutil.which('node') is None:self.skipTest('Node is required in the production image')
        with tempfile.TemporaryDirectory() as directory:
            path=Path(directory)/'test_fixture.py'
            path.write_text('''import subprocess
result=subprocess.run(['node','-e','console.log(2+2)'],capture_output=True,text=True)
assert result.returncode==0 and result.stdout.strip()=='4',result.stderr
for code in ["require('node:net').connect(8080,'127.0.0.1')", "require('node:child_process').spawn('node',['-e','console.log(1)'])"]:
 result=subprocess.run(['node','-e',code],capture_output=True,text=True)
 assert result.returncode!=0 and 'Network disabled' in result.stderr
''')
            result=await isolated_test(path,timeout=15)
            self.assertEqual(result['status'],'pass',result)


if __name__=='__main__':unittest.main()
