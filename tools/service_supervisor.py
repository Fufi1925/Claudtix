"""Keep the public website alive while Discord/API workers recover."""
from __future__ import annotations

import os
from pathlib import Path
import signal
import subprocess
import sys
import time
import re
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]


def ports(environment):
    values = [int(environment.get(key,default)) for key,default in (
        ('PORT','8080'),('DASHBOARD_PORT','3000'),('BOT_API_PORT','8081'))]
    if len(set(values))!=3 or any(not 1<=port<=65535 for port in values):
        raise ValueError('Public, dashboard and bot API ports must be distinct valid ports')
    return values


def configuration(environment):
    public,dashboard,api = ports(environment)
    origin = urlsplit(environment.get('NEXTAUTH_URL') or f'http://localhost:{public}')
    if origin.scheme not in {'http','https'} or origin.username or origin.password or not re.fullmatch(r'(?:[a-zA-Z0-9.-]+|\[[0-9a-fA-F:]+\])(?::[0-9]{1,5})?', origin.netloc):
        raise ValueError('NEXTAUTH_URL must define a valid canonical public origin')
    return (ROOT/'tools/frontend.nginx.conf').read_text().replace('__PUBLIC_PORT__',str(public)).replace(
        '__DASHBOARD_PORT__',str(dashboard)).replace('__BOT_API_PORT__',str(api)).replace(
        '__PUBLIC_HOST__',origin.netloc).replace('__PUBLIC_SCHEME__',origin.scheme)


def worker_environment(environment,worker):
    result = dict(environment)
    public,dashboard,api = ports(result)
    result.setdefault('MALLOC_ARENA_MAX','2')
    result.setdefault('MALLOC_TRIM_THRESHOLD_','131072')
    result['API_BASE_URL'] = f'http://127.0.0.1:{api}/api/v1'
    if worker=='bot':
        result['PORT'] = str(api)
    elif worker=='dashboard':
        result.update(PORT=str(dashboard),HOSTNAME='0.0.0.0')
        if '--max-old-space-size' not in result.get('NODE_OPTIONS',''):
            result['NODE_OPTIONS'] = (result.get('NODE_OPTIONS','')+' --max-old-space-size=256').strip()
    return result


def restart_delay(worker,returncode,failures):
    if worker=='bot' and returncode==75:
        return 900
    return min(60,2**min(failures,6))


def main():
    environment = os.environ.copy()
    config = Path('/tmp/cloudtix-frontend.conf')
    config.write_text(configuration(environment))
    commands = {
        'frontend':(['nginx','-c',str(config),'-g','daemon off;'],ROOT),
        'dashboard':(['node','server.js'],ROOT/'dashboard/standalone'),
        'bot':([sys.executable,'university_bot.py'],ROOT/'bot'),
    }
    running,failures,due,started = {},{}, {},{}
    needs_backup = False
    stopping = False
    def stop(*_):
        nonlocal stopping
        stopping = True
    signal.signal(signal.SIGTERM,stop)
    signal.signal(signal.SIGINT,stop)
    try:
        while not stopping:
            now = time.monotonic()
            for worker,(command,cwd) in commands.items():
                process = running.get(worker)
                if process is not None:
                    code = process.poll()
                    if code is None:
                        continue
                    # Kill children too; an API worker must not leave custom bots behind.
                    try: os.killpg(process.pid,signal.SIGTERM)
                    except ProcessLookupError: pass
                    failures[worker] = 1 if now-started[worker]>=300 else failures.get(worker,0)+1
                    delay = restart_delay(worker,code,failures[worker])
                    print(f'[supervisor] {worker} exited ({code}); restart in {delay}s; other services stay running',flush=True)
                    running.pop(worker)
                    due[worker] = now+delay
                    if worker=='bot':
                        needs_backup = True
                if now<due.get(worker,0):
                    continue
                # Bootstrap can write settings; retain the verified pre-start backup on recovery.
                if worker=='bot' and needs_backup:
                    backup = running.get('backup')
                    if backup is None:
                        running['backup'] = subprocess.Popen([sys.executable,str(ROOT/'tools/aiven_deploy_backup.py'),'--before-start'],
                            cwd=ROOT,env=environment,start_new_session=True)
                        started['backup'] = now
                        continue
                    if backup.poll() is None and now-started['backup']<90:
                        continue
                    if backup.poll() is None:
                        os.killpg(backup.pid,signal.SIGKILL)
                        backup.wait()
                    running.pop('backup')
                    if backup.returncode:
                        due[worker] = now+30
                        print('[supervisor] Bot recovery waits for verified storage backup',flush=True)
                        continue
                    needs_backup = False
                running[worker] = subprocess.Popen(command,cwd=cwd,
                    env=worker_environment(environment,worker),start_new_session=True)
                started[worker] = time.monotonic()
                print(f'[supervisor] {worker} started (pid={running[worker].pid})',flush=True)
            time.sleep(.25)
    finally:
        for process in running.values():
            try: os.killpg(process.pid,signal.SIGTERM)
            except ProcessLookupError: pass
        deadline = time.monotonic()+10
        for process in running.values():
            try: process.wait(timeout=max(.01,deadline-time.monotonic()))
            except subprocess.TimeoutExpired:
                try: os.killpg(process.pid,signal.SIGKILL)
                except ProcessLookupError: pass
                process.wait()


if __name__=='__main__':
    main()
