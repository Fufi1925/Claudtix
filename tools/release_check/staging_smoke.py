"""Disposable full-image staging: real TLS PostgreSQL, API, Next and nginx.

Discord login/branding are fixture-only mocks. All containers share the
loopback namespace of a network-none PostgreSQL container: no internet route,
published ports, production volumes, credentials, or production data.
"""
import argparse
import json
import os
from pathlib import Path
import subprocess
import tempfile
import time

ROOT = Path(__file__).resolve().parents[2]
DOCKER = ['docker', '--host=unix:///var/run/docker.sock']


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--skip-storage-suite',action='store_true',help='Repeat the stack fixture only; does not claim a new TLS suite result')
    args=parser.parse_args()
    environment = dict(os.environ)
    for key in ('DOCKER_HOST','DOCKER_CONTEXT','DOCKER_TLS','DOCKER_TLS_VERIFY','DOCKER_CERT_PATH'):
        environment.pop(key,None)
    output = ROOT/'analysis/railway_release'; output.mkdir(parents=True,exist_ok=True)
    names = []
    def docker(*args, check=True, timeout=90):
        return subprocess.run(DOCKER+list(args),env=environment,capture_output=True,text=True,check=check,timeout=timeout)
    stamp = str(os.getpid())
    pg, app, status = ['cloudtix-stage-'+name+'-'+stamp for name in ('pg','app','status')]
    results = {'boundary':'full production images; isolated synthetic TLS PostgreSQL; shared network-none loopback; fixture Discord login; not live Discord/OAuth/Voice E2E'}
    with tempfile.TemporaryDirectory(prefix='cloudtix-staging-',dir='/workspace/scratch') as temp:
        folder = Path(temp); folder.chmod(0o755)
        subprocess.run(['openssl','req','-x509','-newkey','rsa:2048','-nodes','-keyout',str(folder/'server.key'),'-out',str(folder/'server.crt'),'-days','2','-subj','/CN=localhost','-addext','subjectAltName=DNS:localhost,IP:127.0.0.1'],check=True,capture_output=True)
        (folder/'sitecustomize.py').write_text('''import sys
if sys.argv[0].endswith('university_bot.py'):
 import asyncio,discord
 from unittest.mock import AsyncMock
 async def fixture_start(self,*args,**kwargs):
  self._connection.user=discord.ClientUser(state=self._connection,data={'id':'123456789012345678','username':'CloudTIX','discriminator':'0','avatar':None,'bot':True})
  from utils import branding
  branding.sync_discord_branding=AsyncMock()
  await self.setup_hook()
  self._ready.set()
  print('[fixture] Discord login mocked; real bot setup_hook completed',flush=True)
  await asyncio.Event().wait()
 discord.Client.start=fixture_start
 discord.Client.change_presence=AsyncMock()
''')
        (folder/'seed.py').write_text('''import sys,sqlite3,io,zipfile,json,hashlib
sys.path.insert(0,'/app/bot')
from database import store
db=sqlite3.connect(':memory:');db.execute('CREATE TABLE fixture(value TEXT)');db.execute("INSERT INTO fixture VALUES('retained')");db.commit()
files={'db/fixture.db':db.serialize(),'ignore.json':b'{"guilds":{}}','channels.json':b'{}'};db.close()
meta={'archiv_version':2,'vollstaendig':True,'sha256':{n:hashlib.sha256(v).hexdigest() for n,v in files.items()}}
buffer=io.BytesIO()
with zipfile.ZipFile(buffer,'w',zipfile.ZIP_DEFLATED) as archive:
 for name,data in files.items():archive.writestr(name,data)
 archive.writestr('umzug-info.json',json.dumps(meta))
payload=buffer.getvalue()
with store.transaction() as db:
 store.ensure_schema(db)
 db.execute('INSERT INTO public.cloudtix_legacy_handoffs(scope,sha256,payload) VALUES(%s,%s,%s)',(store.scope(),hashlib.sha256(payload).hexdigest(),payload))
store.shutdown();print('synthetic handoff seeded')
''')
        (folder/'probe.py').write_text('''import urllib.request,json,psutil
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}));result={}
for path in ['/api/health','/health','/api/bot/rp-assistant/123456789012345678']:
 try:
  with opener.open('http://127.0.0.1:8080'+path,timeout=3) as response:
   body=response.read(32768);result[path]={'status':response.status}
   if path=='/health':
    value=json.loads(body);result[path]['bot_ready']=value.get('bot_ready');result[path]['bot_responsive']=value.get('bot_responsive')
 except Exception as error:result[path]={'status':getattr(error,'code',None),'error_type':type(error).__name__}
result['workers']={}
for process in psutil.process_iter(['pid','cmdline']):
 args=process.info['cmdline'] or []
 for key,target in [('bot','university_bot.py'),('dashboard','server.js'),('frontend','nginx')]:
  if any(arg==target or arg.endswith('/'+target) or (key=='dashboard' and 'next-server' in arg) for arg in args):result['workers'][key]=process.info['pid']
print(json.dumps(result))
''')
        (folder/'actions.py').write_text('''import sys,json,urllib.request,urllib.error
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}));base='http://127.0.0.1:8081/api/v1/guilds/'
headers={'Authorization':'Bearer offline-fixture-api-key','Content-Type':'application/json'}
first='123456789012345679';second='123456789012345680'
def request(guild,body=None):
 req=urllib.request.Request(base+guild+'/setup?actor=223456789012345678',data=json.dumps(body).encode() if body else None,headers=headers,method='PUT' if body else 'GET')
 with opener.open(req,timeout=15) as response:return json.load(response)
if len(sys.argv)==1:
 request(first,{'language':'de','prefix':'!'})
 assert request(first)['language']=='de' and request(first)['prefix']=='!'
 assert request(second)['language']=='en' and request(second)['prefix']=='>'
 request(first,{'language':'en','prefix':'?'})
 assert request(first)['language']=='en' and request(first)['prefix']=='?'
else:
 assert request(first)['language']=='en' and request(first)['prefix']=='?'
import sqlite3
from database.runtime import install_if_enabled
install_if_enabled()
with sqlite3.connect('/data/db/fixture.db') as db:assert db.execute('SELECT value FROM fixture').fetchone()[0]=='retained'
print('settings refreshed, guilds isolated, persisted fixture retained')
''')
        values={'AIVEN_DATABASE_URL':'postgresql://postgres:cloudtix-local-test@127.0.0.1:5432/postgres?sslmode=require',
            'AIVEN_CA_CERT':(folder/'server.crt').read_text().replace('\n','\\n'),
            'RAILWAY_SERVICE_ID':'isolated-stage-main','RAILWAY_ENVIRONMENT_ID':'isolated-stage-production',
            'TOKEN':'offline-fixture-not-a-discord-token','NEXTAUTH_SECRET':'offline-fixture-signing-secret',
            'DASHBOARD_API_KEY':'offline-fixture-api-key','DISCORD_CLIENT_ID':'123456789012345678',
            'DISCORD_CLIENT_SECRET':'offline-fixture-client-secret','NEXTAUTH_URL':'http://localhost:8080',
            'DATA_DIR':'/data','PYTHONPATH':'/fixture:/app/bot','PYTHON_DOTENV_DISABLED':'1','EMOJI_SYNC':'false',
            'API_ENABLED':'true','NEXT_TELEMETRY_DISABLED':'1'}
        (folder/'fixture.env').write_text('\n'.join(k+'='+v for k,v in values.items())+'\n')
        mount='type=bind,src='+str(folder)+',dst=/fixture,readonly'
        try:
            docker('run','-d','--rm','--name',pg,'--network','none','--memory','256m','--mount',mount,
                '--tmpfs','/var/lib/postgresql/data:rw,size=128m','-e','POSTGRES_PASSWORD=cloudtix-local-test',
                '--entrypoint','sh','postgres:16-alpine','-c',
                'cp /fixture/server.key /tmp/server.key; cp /fixture/server.crt /tmp/server.crt; chown postgres:postgres /tmp/server.*; chmod 600 /tmp/server.key; exec docker-entrypoint.sh postgres -c listen_addresses=127.0.0.1 -c ssl=on -c ssl_cert_file=/tmp/server.crt -c ssl_key_file=/tmp/server.key')
            names.append(pg)
            for _ in range(30):
                if docker('exec',pg,'pg_isready','-h','127.0.0.1','-U','postgres',check=False).returncode==0:break
                time.sleep(.3)
            if not args.skip_storage_suite:
                print('Running full TLS storage suite in the production interpreter',flush=True)
                suite=docker('run','--rm','--network','container:'+pg,'--memory','768m','--mount',mount,
                '--mount','type=bind,src=/workspace/scratch/cloudtix-docker-release,dst=/source,readonly',
                '-e','CLOUDTIX_TEST_POSTGRES_URL=postgresql://postgres:cloudtix-local-test@127.0.0.1:5432/postgres?sslmode=require',
                '-e','CLOUDTIX_TEST_CA=/fixture/server.crt','-e','PYTHON_DOTENV_DISABLED=1',
                '-e','PYTHONPATH=/source/bot:/source','--entrypoint','python','cloudtix-main:release-locked',
                '-m','pytest','/source/integration_tests/test_aiven_storage.py','-q','--tb=short',check=False,timeout=420)
                (output/'python311-tls.log').write_text(suite.stdout+suite.stderr)
                results['tls_suite_exit']=suite.returncode
                assert suite.returncode==0, 'Production-runtime TLS suite failed'
            else:
                results['tls_suite_exit']=None
                results['tls_suite_note']='Skipped explicitly on fixture rerun; use prior python311-tls.log, not a new suite pass'
            print('Starting full application',flush=True)
            docker('run','--rm','--network','container:'+pg,'--mount',mount,'--env-file',str(folder/'fixture.env'),
                '--entrypoint','python','cloudtix-main:release-locked','/fixture/seed.py')
            docker('run','-d','--name',app,'--network','container:'+pg,'--memory','512000000','--cpus','1',
                '--mount',mount,'--env-file',str(folder/'fixture.env'),'--tmpfs','/data:rw,size=128m','cloudtix-main:release-locked')
            names.append(app)
            before = None
            for _ in range(80):
                value=docker('exec',app,'python','/fixture/probe.py',check=False,timeout=12)
                if value.returncode==0:
                    before=json.loads(value.stdout)
                    if before.get('/health',{}).get('bot_ready') is True:break
                time.sleep(1)
            results['startup_probe']=before
            assert before and before.get('/health',{}).get('bot_ready') is True, 'Mock bot setup/readiness did not complete'
            assert before['/api/health']['status']==200 and before['/api/bot/rp-assistant/123456789012345678']['status']==401
            assert set(before['workers'])=={'bot','dashboard','frontend'}
            results['settings_and_fixture']=docker('exec',app,'python','/fixture/actions.py').stdout.strip()
            docker('exec',app,'python','-c','import os,signal;os.kill('+str(before['workers']['bot'])+',signal.SIGKILL)')
            after=None;website=[]
            for _ in range(60):
                value=docker('exec',app,'python','/fixture/probe.py',check=False,timeout=12)
                if value.returncode==0:
                    after=json.loads(value.stdout);website.append(after.get('/api/health',{}).get('status'))
                    if after.get('/health',{}).get('bot_ready') is True and after['workers'].get('bot')!=before['workers']['bot']:break
                time.sleep(.5)
            results['recovery_probe']=after;results['website_samples']=website
            assert after and after.get('/health',{}).get('bot_ready') is True
            assert before['workers']['bot']!=after['workers']['bot']
            assert all(before['workers'][key]==after['workers'][key] for key in ('dashboard','frontend'))
            assert website and all(code==200 for code in website)
            results['after_restart_persistence']=docker('exec',app,'python','/fixture/actions.py','verify').stdout.strip()
            results['verified_backups']=int(docker('exec',pg,'psql','-U','postgres','-Atc','SELECT count(*) FROM public.cloudtix_deploy_backups').stdout.strip())
            assert results['verified_backups']>=2
            results['resource_sample']=docker('stats','--no-stream','--format','{{json .}}',app).stdout.strip()
            results['postgres_tables']=int(docker('exec',pg,'psql','-U','postgres','-Atc',"SELECT count(*) FROM pg_tables WHERE schemaname='public'").stdout.strip())
            docker('run','-d','--rm','--name',status,'--network','container:'+pg,'--memory','128m',
                '-e','PORT=8082','-e','STATUS_DATA_DIR=/tmp/status-fixture','cloudtix-status:release-locked')
            names.append(status)
            for _ in range(20):
                value=docker('exec',status,'python','-c',"import urllib.request;print(urllib.request.urlopen('http://127.0.0.1:8082/health',timeout=2).status)",check=False)
                if value.returncode==0:break
                time.sleep(.3)
            results['status_health']=value.stdout.strip();assert results['status_health']=='200'
            docker('stop','--time','20',app,timeout=30)
            stopped=json.loads(docker('inspect',app).stdout)[0]['State']
            results['shutdown']={'exit_code':stopped['ExitCode'],'oom_killed':stopped['OOMKilled']}
            assert stopped['ExitCode']==0 and not stopped['OOMKilled']
            results['passed']=True
        except Exception as error:
            results['passed']=False;results['failure_type']=type(error).__name__;results['failure']=str(error)[:300]
        finally:
            for name in reversed(names):
                # Logs contain only our public synthetic fixtures; no live data.
                logs=docker('logs',name,check=False)
                (output/(name.split('-')[2]+'-staging.log')).write_text(logs.stdout+logs.stderr)
                docker('rm','-f',name,check=False)
            (output/'staging.json').write_text(json.dumps(results,indent=2)+'\n')
    print(json.dumps(results))
    return int(not results.get('passed'))


if __name__=='__main__':
    raise SystemExit(main())
