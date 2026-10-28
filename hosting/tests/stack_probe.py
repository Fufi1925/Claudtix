"""Isolated Wispbyte-shaped bot/API probe, never an actual provider deployment.

Requires already present local cloudtix-main:release-locked and postgres images.
Uses their installed runtimes but overlays a sanitized CURRENT source copy.
All containers share a network-none loopback namespace; Discord login is mocked
in the fixture only. No host/production variables are passed into the app.
"""
from __future__ import annotations
import argparse
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import tempfile
import time

ROOT = Path(__file__).resolve().parents[2]
DOCKER = ["docker", "--host=unix:///var/run/docker.sock"]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=ROOT / "analysis/free_hosting/stack.json")
    parser.add_argument("--native-root", type=Path, help="Disposable musl test project with installed venv/native tools; no production ENV")
    parser.add_argument("--dashboard-load", action="store_true", help="Include module overview and personal shift server list under load")
    parser.add_argument("--api-https", action="store_true", help="Exercise the hosted API over hostname-verified TLS")
    parser.add_argument("--memory-mib", type=int, default=489)
    parser.add_argument("--storage-suite", action="store_true", help="Also rerun TLS regressions inside the pinned Python 3.11 image")
    parser.add_argument("--members-per-guild", type=int, default=50, help="Synthetic cached members per guild; 0 repeats the small baseline")
    parser.add_argument("--startup-cpus", type=float, default=1.0)
    parser.add_argument("--steady-cpus", type=float, default=.35)
    parser.add_argument("--idle-seconds", type=int, default=0)
    parser.add_argument("--warmup-seconds", type=int, default=0, help="Let startup maintenance settle before load/idle measurements")
    parser.add_argument("--profile-startup", action="store_true", help="Profile main-thread startup CPU; fixture only")
    parser.add_argument("--profile-storage", action="store_true", help="Count authoritative database work in the isolated fixture only")
    args = parser.parse_args()
    if not all(.05 <= value <= 1 for value in (args.startup_cpus,args.steady_cpus)) or not all(0 <= value <= 60 for value in (args.idle_seconds,args.warmup_seconds)):
        parser.error("CPU fractions must be .05–1 and idle/warmup seconds 0–60")
    output = args.output.resolve(); output.parent.mkdir(parents=True, exist_ok=True)
    env = dict(os.environ)
    for key in ("DOCKER_HOST", "DOCKER_CONTEXT", "DOCKER_TLS", "DOCKER_TLS_VERIFY", "DOCKER_CERT_PATH"):
        env.pop(key, None)
    def docker(*command, timeout=120, check=True):
        return subprocess.run(DOCKER + list(command), env=env, text=True, capture_output=True, timeout=timeout, check=check)
    image = "python:3.11.14-alpine3.22" if args.native_root else "cloudtix-main:release-locked"
    extra_mounts=[]
    executable="python"
    if args.native_root:
        native=args.native_root.resolve()
        if not (native/'.venv-wispbyte/bin/python').is_file() or not (native/'.infynix-native/library-paths.txt').is_file():
            parser.error('Use only the prepared disposable musl fixture project')
        extra_mounts=["--mount", "type=bind,src="+str(native)+",dst=/home/container/Claudtix-kostenlos"]
        executable="/home/container/Claudtix-kostenlos/.venv-wispbyte/bin/python"
    if not 384<=args.memory_mib<=4096:parser.error('Memory must be 384–4096 MiB')
    for checked_image in (image, "postgres:16-alpine"):
        docker("image", "inspect", checked_image)
    names = []
    if not 0 <= args.members_per_guild <= 500: parser.error("Use a bounded 0–500 synthetic members per guild")
    result = {"boundary": "local 130 synthetic guilds; actual current bot/API/setup_hook with mocked Discord login, TLS PostgreSQL; no external Discord/Roblox/AI connections or production data; NOT a 130-live-server capacity guarantee", "startup_cpus":args.startup_cpus,"steady_cpus":args.steady_cpus,"members_per_guild":args.members_per_guild, "synthetic_cached_members":130*args.members_per_guild, "memory_mib":args.memory_mib, "musl_fixture":bool(args.native_root)}
    with tempfile.TemporaryDirectory(prefix="cloudtix-free-stack-", dir="/workspace/scratch") as temporary:
        folder = Path(temporary); source = folder / "source"; source.mkdir()
        spec = importlib.util.spec_from_file_location("copy_source", ROOT / "tools/optimization/verify.py")
        copier = importlib.util.module_from_spec(spec); spec.loader.exec_module(copier); copier.copy_source(source)
        # Docker does not need the outer node_modules symlink.
        (source / "dashboard/node_modules").unlink()
        fixture = folder / "fixture"; fixture.mkdir()
        subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", str(fixture / "server.key"), "-out", str(fixture / "server.crt"), "-days", "2", "-subj", "/CN=localhost", "-addext", "subjectAltName=DNS:localhost,IP:127.0.0.1"], check=True, capture_output=True)
        (fixture / "sitecustomize.py").write_text('''import sys
if sys.argv[0].endswith('university_bot.py'):
 import asyncio,discord
 _profile=None
 if __import__('os').environ.get('CLOUDTIX_FIXTURE_PROFILE')=='1':
  import cProfile,time
  _profile=cProfile.Profile(timer=time.thread_time);_profile.enable()
 from unittest.mock import AsyncMock
 async def offline_start(self,*args,**kwargs):
  self._connection.user=discord.ClientUser(state=self._connection,data={'id':'111111111111111111','username':'LocalFixture','discriminator':'0','avatar':None,'bot':True})
  from utils import branding
  branding.sync_discord_branding=AsyncMock()
  await self.setup_hook()
  assert len(self.cogs) >= 130, f'Incomplete feature startup: {len(self.cogs)} cogs'
  print(f'[fixture] loaded features: {len(self.cogs)} cogs',flush=True)
  for n in range(130):
   members=int(__import__('os').environ.get('CLOUDTIX_FIXTURE_MEMBERS','0'))
   users=[{'user':{'id':str(300000000000000000+n*1000+i),'username':'SyntheticMember','discriminator':'0','avatar':None},'roles':[],'joined_at':'2026-01-01T00:00:00+00:00','deaf':False,'mute':False,'flags':0} for i in range(members)]
   guild=discord.Guild(state=self._connection,data={'id':str(200000000000000000+n),'name':'Synthetic guild','roles':[],'channels':[],'emojis':[],'features':[],'owner_id':'111111111111111111','member_count':members,'members':users})
   self._connection._add_guild(guild)
  self._ready.set()
  if __import__('os').environ.get('CLOUDTIX_FIXTURE_STORAGE_PROFILE')=='1':
   import threading,time,json
   from pathlib import Path
   from database import runtime
   counts={};guard=threading.Lock()
   def wrap(name):
    original=getattr(runtime.Connection,name)
    def measured(connection,*args,**kwargs):
     started=time.thread_time()
     try:return original(connection,*args,**kwargs)
     finally:
      with guard:
       record=counts.setdefault(name+':'+connection._path,[0,0.]);record[0]+=1;record[1]+=time.thread_time()-started
    setattr(runtime.Connection,name,measured)
   for name in ('_read_operation','_acquire','_release'):wrap(name)
   async def save_profile():
    while True:
     await asyncio.sleep(5)
     with guard:payload=json.dumps(counts)
     Path('/data/storage-profile.json').write_text(payload)
   asyncio.create_task(save_profile())
  if _profile:
   _profile.disable()
   import json,pstats
   from pathlib import Path
   stats=pstats.Stats(_profile)
   top=sorted(stats.stats.items(),key=lambda pair:pair[1][2],reverse=True)[:40]
   Path('/data/startup-main-thread-profile.json').write_text(json.dumps({'meaning':'main thread CPU timer only, excludes API/SQLite worker CPU; synthetic startup','total_main_thread_cpu_seconds':stats.total_tt,'top_self_cpu':[{'file':key[0],'line':key[1],'function':key[2],'calls':value[1],'self_cpu_seconds':value[2],'cumulative_cpu_seconds':value[3]} for key,value in top]}))
  print('[fixture] real setup_hook finished; 130 synthetic guilds, no Discord login',flush=True)
  await asyncio.Event().wait()
 discord.Client.start=offline_start
 discord.Client.change_presence=AsyncMock()
 discord.Client.latency=property(lambda self:.05)
''')
        (fixture / "seed.py").write_text('''import io,json,hashlib,sqlite3,zipfile
from database import store
from database.migration import activate
db=sqlite3.connect(':memory:');db.execute('CREATE TABLE retained(value TEXT)');db.execute("INSERT INTO retained VALUES('synthetic-preserved')");db.commit()
files={'db/fixture.db':db.serialize(),'ignore.json':b'{"guilds":{}}','channels.json':b'{}'};db.close()
meta={'archiv_version':2,'vollstaendig':True,'sha256':{k:hashlib.sha256(v).hexdigest() for k,v in files.items()}}
payload=io.BytesIO()
with zipfile.ZipFile(payload,'w',zipfile.ZIP_DEFLATED) as z:
 for k,v in files.items():z.writestr(k,v)
 z.writestr('umzug-info.json',json.dumps(meta))
data=payload.getvalue()
with store.transaction() as db:
 store.ensure_schema(db)
 db.execute('INSERT INTO public.cloudtix_legacy_handoffs(scope,sha256,payload) VALUES(%s,%s,%s)',(store.scope(),hashlib.sha256(data).hexdigest(),data))
activate();store.shutdown();print('synthetic isolated scope ready')
''')
        (fixture / "load.py").write_text('''import concurrent.futures,http.client,json,statistics,time,os,ssl
key='synthetic-fixture-api-key-at-least-40-characters'
def request(path,authenticated=True):
 started=time.perf_counter()
 client=(http.client.HTTPSConnection('127.0.0.1',8081,timeout=35,context=ssl.create_default_context(cafile='/fixture/server.crt'))
         if os.environ.get('CLOUDTIX_FIXTURE_HTTPS')=='1' else http.client.HTTPConnection('127.0.0.1',8081,timeout=35))
 try:
  client.request('GET',path,headers={'Authorization':'Bearer '+key,'x-firewall-actor':'300000000000000000'} if authenticated else {})
  response=client.getresponse();body=response.read();return {'status':response.status,'bytes':len(body),'seconds':time.perf_counter()-started,'path':path}
 finally:client.close()
assert request('/api/v1/bot/status',False)['status']==401
paths=['/api/v1/bot/status','/api/v1/guilds/200000000000000000/setup','/api/v1/supportqueue/200000000000000000']
if os.environ.get('CLOUDTIX_FIXTURE_DASHBOARD_LOAD')=='1':paths+=['/api/v1/guilds/200000000000000000/module-status','/api/v1/shift-tools/servers']
started=time.perf_counter()
with concurrent.futures.ThreadPoolExecutor(max_workers=40) as pool: results=list(pool.map(request,paths*40))
elapsed=time.perf_counter()-started
times=sorted(r['seconds'] for r in results);codes={str(code):sum(r['status']==code for r in results) for code in set(r['status'] for r in results)}
print(json.dumps({'users':40,'requests':len(results),'seconds':elapsed,'requests_per_second':len(results)/elapsed,'response_bytes':sum(r['bytes'] for r in results),'mean_response_bytes':statistics.mean(r['bytes'] for r in results),'mean_seconds':statistics.mean(times),'p95_seconds':times[int(.95*(len(times)-1))],'http_status_counts':codes,'per_path':{path:{'requests':sum(r['path']==path for r in results),'mean_ms':1000*statistics.mean(r['seconds'] for r in results if r['path']==path)} for path in paths},'server_error_fraction':sum(r['status']>=500 for r in results)/len(results),'meaning':'real local HTTP load on current Python API; synthetic cached guilds/members, no configured heavy-feature channels; HTTP application response bytes, NOT TLS/IP/provider egress'}))
''')
        stamp = str(os.getpid()); pg = "cloudtix-free-pg-" + stamp; app = "cloudtix-free-app-" + stamp
        mount = "type=bind,src=" + str(fixture) + ",dst=/fixture,readonly"
        app_mount = "type=bind,src=" + str(source) + ",dst=/app"
        values = {"AIVEN_DATABASE_URL": "postgresql://postgres:synthetic-local-password@127.0.0.1:5432/postgres?sslmode=require", "AIVEN_CA_CERT": (fixture / "server.crt").read_text().replace("\n", "\\n"),
                  "CLOUDTIX_STORAGE_SCOPE": hashlib.sha256(("isolated-free-fixture:" + stamp).encode()).hexdigest(),
                  "TOKEN": "synthetic-never-used-for-login", "OWNER_IDS": "111111111111111111", "DASHBOARD_API_KEY": "synthetic-fixture-api-key-at-least-40-characters",
                  "CUSTOM_BOT_ENCRYPTION_KEY": "synthetic-existing-crypto-identity-at-least-40-characters", "NEXTAUTH_SECRET": "synthetic-session-secret-at-least-40-characters",
                  "NEXTAUTH_URL": "https://frontend.example.test", "PORT": "8081", "DATA_DIR": "/data", "PYTHONPATH": "/fixture:/app/bot", "PYTHON_DOTENV_DISABLED": "1", "CLOUDTIX_CUTOVER_APPROVED": "1", "CLOUDTIX_FIXTURE_PROFILE": "1" if args.profile_startup else "0", "CLOUDTIX_FIXTURE_STORAGE_PROFILE": "1" if args.profile_storage else "0",
                  "EMOJI_SYNC": "false", "CLOUDTIX_EMOJI_SYNC": "false", "MALLOC_ARENA_MAX":"2", "MALLOC_TRIM_THRESHOLD_":"131072", "PYTHONUNBUFFERED":"1"}
        values["CLOUDTIX_FIXTURE_DASHBOARD_LOAD"] = "1" if args.dashboard_load else "0"
        values["CLOUDTIX_FIXTURE_MEMBERS"] = str(args.members_per_guild)
        result['api_https']=args.api_https
        if args.api_https:
            values.update(CLOUDTIX_FIXTURE_HTTPS='1',CLOUDTIX_API_SSL_CERTFILE='/fixture/server.crt',CLOUDTIX_API_SSL_KEYFILE='/fixture/server.key')
        if args.native_root:
            prefix="/home/container/Claudtix-kostenlos/.infynix-native"
            values['PATH']=prefix+'/bin:/usr/local/bin:/usr/bin:/bin'
            values['LD_LIBRARY_PATH']=':'.join(prefix+'/'+line for line in (args.native_root/'.infynix-native/library-paths.txt').read_text().splitlines())
            values['ICU_DATA']=prefix+'/usr/share/icu/76.1'
            values['OPENBLAS_NUM_THREADS']='1';values['OMP_NUM_THREADS']='1'
        config = folder / "synthetic.env"; config.write_text("\n".join(k + "=" + v for k,v in values.items()) + "\n")
        identity = str(os.getuid()) + ":" + str(os.getgid())
        try:
            docker("run", "-d", "--rm", "--name", pg, "--network", "none", "--memory", "256m", "--mount", mount, "--tmpfs", "/var/lib/postgresql/data:rw,size=128m", "-e", "POSTGRES_PASSWORD=synthetic-local-password", "--entrypoint", "sh", "postgres:16-alpine", "-c", "cp /fixture/server.key /tmp/server.key; cp /fixture/server.crt /tmp/server.crt; chown postgres:postgres /tmp/server.*; chmod 600 /tmp/server.key; exec docker-entrypoint.sh postgres -c listen_addresses=127.0.0.1 -c ssl=on -c ssl_cert_file=/tmp/server.crt -c ssl_key_file=/tmp/server.key")
            names.append(pg)
            for _ in range(40):
                if docker("exec", pg, "pg_isready", "-h", "127.0.0.1", "-U", "postgres", check=False).returncode == 0: break
                time.sleep(.25)
            if args.storage_suite:
                suite = docker("run", "--rm", "--user", identity, "--network", "container:"+pg, "--workdir", "/app/bot", "--memory", "768m", "--tmpfs", "/tmp:rw,size=512m,mode=1777", "--mount", mount, "--mount", app_mount, *extra_mounts, *sum((["-e", key+"="+values[key]] for key in ("PATH","LD_LIBRARY_PATH","ICU_DATA","OPENBLAS_NUM_THREADS","OMP_NUM_THREADS") if key in values), []),
                    "-e", "CLOUDTIX_TEST_POSTGRES_URL=postgresql://postgres:synthetic-local-password@127.0.0.1:5432/postgres?sslmode=require",
                    "-e", "CLOUDTIX_TEST_CA=/fixture/server.crt", "-e", "PYTHON_DOTENV_DISABLED=1", "-e", "PYTHONPATH=/app/bot:/app", "--entrypoint", executable, image,
                    "-m", "pytest", "/app/integration_tests/test_aiven_storage.py", "-q", "--tb=short", "-o", "tmp_path_retention_policy=failed", check=False, timeout=420)
                (output.parent / "python311-tls.log").write_text(suite.stdout+suite.stderr)
                result["python311_tls_exit"] = suite.returncode
                assert suite.returncode == 0, "TLS suite failed in production Python"
            data_mount = "/data:rw,size=128m,uid=" + str(os.getuid()) + ",gid=" + str(os.getgid()) + ",mode=0700"
            docker("run", "--rm", "--user", identity, "--network", "container:"+pg, "--mount", mount, "--mount", app_mount, "--tmpfs", data_mount, "--env-file", str(config), *extra_mounts, "--tmpfs", "/tmp:rw,size=128m", "--entrypoint", executable, image, "/fixture/seed.py")
            started = time.monotonic()
            docker("run", "-d", "--user", identity, "--name", app, "--network", "container:"+pg, "--memory", str(args.memory_mib*1024*1024), "--cpus", str(args.startup_cpus), "--mount", mount, "--mount", app_mount, "--tmpfs", data_mount, "--env-file", str(config), *extra_mounts, "--tmpfs", "/tmp:rw,size=128m", "--entrypoint", executable, image, "/app/hosting/wispbyte/bootstrap.py", "--start")
            names.append(app)
            health = None
            deadline = time.monotonic() + 240
            while time.monotonic() < deadline:
                probe = docker("exec", app, executable, "-c", "import urllib.request,json,os,ssl; tls=os.environ.get('CLOUDTIX_FIXTURE_HTTPS')=='1'; r=urllib.request.urlopen(('https' if tls else 'http')+'://127.0.0.1:8081/health',context=ssl.create_default_context(cafile='/fixture/server.crt') if tls else None,timeout=3);print(r.read().decode())", check=False, timeout=6)
                if probe.returncode == 0:
                    health = json.loads(probe.stdout)
                    if health.get("bot_ready") and health.get("guild_count") == 130: break
                elif docker("inspect", "--format", "{{.State.Running}}", app).stdout.strip() == "false":
                    raise AssertionError("Fixture process exited before readiness; see stack-app.log")
                time.sleep(.5)
            assert health and health["bot_ready"] and health["guild_count"] == 130, "Fixture startup failed"
            assert health["dashboard"] == "external"
            result["startup_seconds"] = time.monotonic() - started; result["health"] = health
            def cpu_usage():
                counters=dict(line.split() for line in docker("exec", app, "cat", "/sys/fs/cgroup/cpu.stat").stdout.splitlines())
                return int(counters['usage_usec']) / 1_000_000
            result['startup_container_cpu_seconds'] = cpu_usage()
            result['startup_average_one_core_percent'] = 100 * result['startup_container_cpu_seconds'] / result['startup_seconds']
            result['cpu_measurement_boundary'] = 'container CPU includes launcher, backup, bot, API and diagnostic execs; excludes separate PostgreSQL; not provider accounting'
            if args.profile_startup:
                result['startup_profile'] = json.loads(docker("exec",app,"cat","/data/startup-main-thread-profile.json").stdout)
            # CPU limits are LOCAL test conditions, never a Wispbyte setting.
            docker("update", "--cpus", str(args.steady_cpus), app)
            if args.warmup_seconds:
                time.sleep(args.warmup_seconds)
                result['warmup_seconds'] = args.warmup_seconds
            cpu_before=cpu_usage(); wall_before=time.monotonic()
            load = docker("exec", app, executable, "/fixture/load.py", timeout=180, check=False)
            (output.parent / "stack-load.log").write_text(load.stdout + load.stderr)
            assert load.returncode == 0, "Local HTTP load failed; see stack-load.log"
            result["load"] = json.loads(load.stdout)
            result['load_container_cpu_seconds']=cpu_usage()-cpu_before
            result['load_cpu_observation_seconds']=time.monotonic()-wall_before
            if args.idle_seconds:
                cpu_before=cpu_usage();wall_before=time.monotonic()
                time.sleep(args.idle_seconds)
                result['idle']={'seconds':time.monotonic()-wall_before,'cpu_seconds':cpu_usage()-cpu_before}
                result['idle']['average_one_core_percent']=100 * result['idle']['cpu_seconds'] / result['idle']['seconds']
            result["resources"] = json.loads(docker("stats", "--no-stream", "--format", "{{json .}}", app).stdout)
            if args.profile_storage:
                result['storage_profile'] = json.loads(docker("exec",app,"cat","/data/storage-profile.json").stdout)
            result["process_tree"] = docker("exec", app, executable, "-c", "import psutil,json;print(json.dumps([{'name':p.name(),'rss':p.memory_info().rss} for p in psutil.process_iter()]))").stdout.strip()
            docker("stop", "--time", "20", app, timeout=30)
            state = json.loads(docker("inspect", app).stdout)[0]["State"]
            result["shutdown"] = {"exit_code":state["ExitCode"],"oom_killed":state["OOMKilled"]}
            assert result["load"]["http_status_counts"] == {"200": result["load"]["requests"]}
            assert not state["OOMKilled"] and state["ExitCode"] == 0
            result["passed"] = True
        except Exception as error:
            result["passed"] = False; result["error_type"] = type(error).__name__
            if isinstance(error, subprocess.CalledProcessError):
                detail=(error.stdout or '')+'\n'+(error.stderr or '')
                for value in values.values():
                    if len(value)>8: detail=detail.replace(value,'[fixture-value]')
                (output.parent/'probe-command-error.log').write_text(detail[-12000:])
            # No exception command or env values are included in the report.
        finally:
            for name in reversed(names):
                log = docker("logs", name, check=False)
                (output.parent / ("stack-app.log" if name == app else "stack-pg.log")).write_text(log.stdout + log.stderr)
                docker("rm", "-f", name, check=False)
            output.write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps(result)); return int(not result.get("passed"))


if __name__ == "__main__":
    raise SystemExit(main())
