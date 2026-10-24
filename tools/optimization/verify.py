"""Run project regressions in a disposable source copy with synthetic settings."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time

ROOT=Path(__file__).resolve().parents[2]
TESTS=[
 'test_railway_optimization.py','test_custom_bot_routing_responsiveness.py',
 'test_dashboard_storage_contention.py','test_background_storage_responsiveness.py',
 'test_ticket_workflow.py','test_ticket_restart.py','test_ticket_action_dispatch.py',
 'test_ticket_ai_workspace.py','test_support_operations_api.py','test_shift_logs.py',
 'test_private_shift_reset.py','test_panel_permission_check.py','test_premium_boosts.py',
 'test_rp_assistant.py','test_api_latency.py','test_cold_start.py','test_storage.py',
]

def copy_source(destination):
    paths=set(subprocess.check_output(['git','ls-files','-z'],cwd=ROOT).decode().split('\0'))
    # Include ONLY the new source/test files from this optimization, no arbitrary
    # untracked state, .env, database files, credentials or existing build output.
    for prefix in ('tools/optimization','bot/tests/test_railway','bot/utils/http_clients.py','bot/utils/voice_traffic.py','dashboard/lib/visible-polling.ts','dashboard/lib/private-json-validator.ts','dashboard/lib/brand-asset-manifest.json','dashboard/tests/railway-performance.test.cjs'):
        paths.update(p.relative_to(ROOT).as_posix() for p in ROOT.glob(prefix+'*') if p.is_file())
    for relative in sorted(paths):
        path=ROOT/relative
        if not relative or not path.is_file() or path.is_symlink():continue
        if (path.name.startswith('.env') and path.name != '.env.example') or path.suffix in ('.db','.sqlite','.sqlite3','.zip') or 'node_modules' in path.parts:continue
        target=destination/relative;target.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(path,target)
    (destination/'dashboard/node_modules').symlink_to((ROOT/'dashboard/node_modules').resolve(),target_is_directory=True)


def main():
    p=argparse.ArgumentParser();p.add_argument('--only',nargs='*');p.add_argument('--all',action='store_true',help='Run every existing bot test script, not only the optimization regressions');p.add_argument('--node-only',action='store_true');p.add_argument('--build',action='store_true');p.add_argument('--output',type=Path,default=ROOT/'analysis/railway_optimization/tests.json');p.add_argument('--keep',action='store_true');args=p.parse_args()
    directory=Path(tempfile.mkdtemp(prefix='cloudtix-optimization-'))
    project=directory/'project';project.mkdir();copy_source(project)
    guard=directory/'guard';guard.mkdir()
    (guard/'sitecustomize.py').write_text('''import sys,ipaddress
def guard(event,args):
 if event in ('socket.connect','socket.sendto'):
  value=args[1] if event=='socket.connect' else args[-1]
  if isinstance(value,tuple) and not ipaddress.ip_address(value[0]).is_loopback:raise RuntimeError('External network forbidden in optimization tests')
 if event=='socket.getaddrinfo' and args[0] not in ('127.0.0.1','::1','localhost'):raise RuntimeError('External DNS forbidden in optimization tests')
sys.addaudithook(guard)
''')
    (guard/'network.cjs').write_text('''const net=require('node:net');const original=net.Socket.prototype.connect;
net.Socket.prototype.connect=function(...args){const normalized=net._normalizeArgs(args)[0];const host=normalized.host||'localhost';
if(!normalized.path&&!['localhost','127.0.0.1','::1'].includes(host))throw Error('External network forbidden in optimization tests');
return original.apply(this,args)};
''')
    extra_dependencies=os.environ.get('CLOUDTIX_TEST_DEPENDENCIES','')
    if extra_dependencies and not extra_dependencies.startswith('/tmp/cloudtix-'):p.error('Test dependencies must be in an isolated /tmp/cloudtix- directory')
    environment={'PATH':os.environ.get('PATH',os.defpath),'LANG':'C.UTF-8','PYTHON_DOTENV_DISABLED':'1','PYTHONPATH':os.pathsep.join(filter(None,(str(guard),extra_dependencies,str(project/'bot'),str(project)))),'DATA_DIR':str(directory/'data'),'NO_NETWORK':'1','NEXT_TELEMETRY_DISABLED':'1','NEXTAUTH_SECRET':'offline-fixture-signing-key-not-production','ALLOW_KEYLESS_API':'true','NODE_OPTIONS':'--require='+str(guard/'network.cjs')}
    selected=args.only or ([path.name for path in sorted((project/'bot/tests').glob('test_*.py'))] if args.all else TESTS)
    cases=[(name,[sys.executable,str(project/'bot/tests'/name)],project/'bot') for name in selected]
    if args.node_only:cases=[]
    if not args.only:cases.append(('dashboard-tests',['node','--test','--test-concurrency=2',*map(str,sorted((project/'dashboard/tests').glob('*.test.cjs')))],project/'dashboard'))
    if args.build:cases.append(('dashboard-build',['node','node_modules/next/dist/bin/next','build'],project/'dashboard'))
    output=args.output.resolve();output.parent.mkdir(parents=True,exist_ok=True);results=[]
    for name,command,cwd in cases:
        started=time.perf_counter()
        try:
            value=subprocess.run(command,cwd=cwd,env=environment,capture_output=True,text=True,timeout=120)
            code=value.returncode;log=value.stdout+'\n'+value.stderr
        except subprocess.TimeoutExpired as error:code=124;log='Timed out after 120 seconds. '+str(error)
        (output.parent/(name+'.log')).write_text(log)
        results.append({'test':name,'exit_code':code,'wall_seconds':time.perf_counter()-started})
        print(json.dumps(results[-1]),flush=True)
    output.write_text(json.dumps({'boundary':'disposable source copy; sanitized environment; loopback/Unix only','source_commit':subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip(),'tests':results,'project':str(project) if args.keep else None},indent=2)+'\n')
    if args.keep:print('Source copy retained:',project)
    else:shutil.rmtree(directory)
    return int(any(item['exit_code'] for item in results))

if __name__=='__main__':raise SystemExit(main())
