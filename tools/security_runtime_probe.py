"""Offline permission probe with current source and an explicitly supplied local image.

This does NOT replace a successful full production Dockerfile build. No credentials,
public ports, Discord login, production DB or external network are available.
"""
import argparse
import importlib.util
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

ROOT=Path(__file__).resolve().parents[1]

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--image',default='cloudtix-security:permission-smoke')
    parser.add_argument('--output',type=Path,required=True)
    args=parser.parse_args()
    if not args.image.startswith('cloudtix-security:'): parser.error('Use only the local verification image')
    environment=dict(os.environ,DOCKER_CONFIG='/workspace/scratch/cloudtix-security-docker')
    for name in ('DOCKER_HOST','DOCKER_CONTEXT','DOCKER_TLS','DOCKER_TLS_VERIFY','DOCKER_CERT_PATH'):environment.pop(name,None)
    docker=['docker','--host=unix:///var/run/docker.sock']
    def run(command,**kwargs):return subprocess.run(docker+command,env=environment,capture_output=True,text=True,timeout=180,**kwargs)
    result={'boundary':'current sanitized source, isolated container, no network; cached base with patched PyNaCl; NOT the complete Dockerfile build', 'image':args.image}
    with tempfile.TemporaryDirectory(prefix='cloudtix-security-runtime-',dir='/tmp') as folder:
        source=Path(folder)/'source';source.mkdir()
        spec=importlib.util.spec_from_file_location('sanitized_source',ROOT/'tools/optimization/verify.py')
        copier=importlib.util.module_from_spec(spec);spec.loader.exec_module(copier);copier.copy_source(source)
        # node_modules symlink is not needed by the Python permission probe.
        (source/'dashboard/node_modules').unlink()
        mount=['--mount','type=bind,src='+str(source)+',dst=/app']
        try:
            changed=run(['run','--rm','--network','none','--user','0',*mount,'--entrypoint','chown',args.image,'-hR','10001:10001','/app'])
            if changed.returncode:raise RuntimeError('Cannot prepare synthetic fixture ownership')
            identity=run(['run','--rm','--network','none','--tmpfs','/data:rw,size=128m,uid=10001,gid=10001,mode=0700',*mount,'--workdir','/app/bot','-e','PYTHON_DOTENV_DISABLED=1','-e','TOKEN=synthetic-never-used','-e','OWNER_IDS=111111111111111111','--entrypoint','python',args.image,'-c',
                'import os,sqlite3; assert os.geteuid()==10001; assert os.getegid()==10001; db=sqlite3.connect("/data/probe.db"); db.execute("CREATE TABLE writable(x)"); db.close(); print("UID/GID 10001 and private writable volume verified")'])
            result['identity_exit']=identity.returncode
            boot=run(['run','--rm','--network','none','--tmpfs','/data:rw,size=128m,uid=10001,gid=10001,mode=0700',*mount,'--workdir','/app/bot','-e','PYTHON_DOTENV_DISABLED=1','-e','TOKEN=synthetic-never-used','-e','OWNER_IDS=111111111111111111','-e','ENABLE_JISHAKU=false','--entrypoint','python',args.image,'/app/.github/scripts/boot_test.py'])
            result['boot_exit']=boot.returncode
            args.output.parent.mkdir(parents=True,exist_ok=True)
            args.output.with_suffix('.boot.log').write_text(boot.stdout+boot.stderr)
            nginx=run(['run','--rm','--network','none','--tmpfs','/tmp:rw,size=64m,mode=1777',*mount,'--workdir','/app','--entrypoint','python',args.image,'-c',
                'import runpy,pathlib,subprocess; module=runpy.run_path("tools/service_supervisor.py"); text=module["configuration"]({"NEXTAUTH_URL":"https://frontend.example.test"}); assert "__PUBLIC_" not in text; assert "$http_x_forwarded_host" not in text; pathlib.Path("/tmp/probe.conf").write_text(text); subprocess.run(["nginx","-t","-c","/tmp/probe.conf"],check=True)'])
            result['nginx_exit']=nginx.returncode
            args.output.with_suffix('.nginx.log').write_text(nginx.stdout+nginx.stderr)
            result['passed']=all(result[key]==0 for key in ('identity_exit','boot_exit','nginx_exit'))
        finally:
            # Restore only this disposable source copy, never the actual checkout.
            run(['run','--rm','--network','none','--user','0',*mount,'--entrypoint','chown',args.image,'-hR',str(os.getuid())+':'+str(os.getgid()),'/app'])
    args.output.write_text(json.dumps(result,indent=2)+'\n');print(json.dumps(result))
    return int(not result['passed'])
if __name__=='__main__':raise SystemExit(main())
