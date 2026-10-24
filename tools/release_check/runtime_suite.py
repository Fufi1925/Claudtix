"""Run only inside the isolated production image, with read-only source mounts."""
import json
from pathlib import Path
import shutil
import subprocess
import sys
import time


def main():
    source, root, output = Path('/source'), Path('/tmp/cloudtix-runtime/project'), Path('/results')
    if not source.is_dir() or not output.is_dir() or sys.version_info[:2] != (3, 11):
        raise RuntimeError('Requires the isolated Python 3.11 image and explicit fixture mounts')
    def excluded(directory, names):
        return [name for name in names if name in ('node_modules','.git','.next','__pycache__')
            or (name.startswith('.env') and name!='.env.example')
            or Path(name).suffix in ('.db','.sqlite','.sqlite3','.key','.p12','.pfx','.zip')
            or (Path(directory)/name).is_symlink()]
    shutil.copytree(source, root, ignore=excluded)
    if Path('/node-dependencies').is_dir():
        (root/'dashboard/node_modules').symlink_to('/node-dependencies', target_is_directory=True)
    guard = root.parent/'guard'; guard.mkdir()
    (guard/'sitecustomize.py').write_text('''import sys,ipaddress
def guard(event,args):
 if event in ('socket.connect','socket.sendto'):
  address=args[1] if event=='socket.connect' else args[-1]
  if isinstance(address,tuple) and not ipaddress.ip_address(address[0]).is_loopback:raise RuntimeError('External network forbidden')
 if event=='socket.getaddrinfo' and args[0] not in ('127.0.0.1','::1','localhost'):raise RuntimeError('External DNS forbidden')
sys.addaudithook(guard)
''')
    env={'PATH':'/usr/local/bin:/usr/bin:/bin','LANG':'C.UTF-8','PYTHON_DOTENV_DISABLED':'1','NO_NETWORK':'1',
        'PYTHONPATH':str(guard)+':'+str(root/'bot')+':'+str(root),'DATA_DIR':str(root.parent/'data'),
        'NEXT_TELEMETRY_DISABLED':'1','NEXTAUTH_SECRET':'offline-fixture-not-production','ALLOW_KEYLESS_API':'true',
        'PYTEST_DISABLE_PLUGIN_AUTOLOAD':'1'}
    tests=[(file.name,[sys.executable,str(file)],root/'bot') for file in sorted((root/'bot/tests').glob('test_*.py'))]
    tests.extend([
        ('full-cog-boot',[sys.executable,str(root/'.github/scripts/boot_test.py')],root/'bot'),
        ('louckup-flow',[sys.executable,'tests/test_louckup_flow.py'],root/'louckup'),
        ('release-recovery',[sys.executable,'-m','pytest','-p','pytest_asyncio.plugin','integration_tests/test_release_runtime.py','integration_tests/test_service_recovery.py','desktop/test_host.py','-q','--tb=short'],root),
        ('pip-check',[sys.executable,'-m','pip','check'],root),
        ('cost-tests',[sys.executable,'tools/cost_analysis/test_analysis.py'],root),
        ('projection-tests',[sys.executable,'tools/optimization/test_projection.py'],root),
    ])
    results=[]
    for name,command,cwd in tests:
        started=time.monotonic()
        with (output/(name+'.log')).open('w') as log:
            try:
                run=subprocess.run(command,cwd=cwd,env=env,stdout=log,stderr=subprocess.STDOUT,timeout=150)
                code=run.returncode
            except subprocess.TimeoutExpired:
                code=124
        results.append({'test':name,'exit_code':code,'wall_seconds':time.monotonic()-started})
        (output/'runtime-tests.json').write_text(json.dumps({'python':sys.version.split()[0],
            'node':subprocess.check_output(['node','--version'],text=True).strip(),
            'boundary':'production image, Docker network none, synthetic environment and disposable source/data; external network guard',
            'tests':results},indent=2)+'\n')
        print(json.dumps(results[-1]),flush=True)
    return int(any(row['exit_code'] for row in results))


if __name__=='__main__':
    raise SystemExit(main())
