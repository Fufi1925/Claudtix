"""PC worker supervisor. Secrets arrive through stdin, never command arguments/files."""
from __future__ import annotations

import json
import os
from pathlib import Path
import signal
import socket
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parents[2]
STOP = threading.Event()
LAST_HEARTBEAT = time.monotonic()


def event(**values):
    print(json.dumps({'cloudtix_event': True, **values}), flush=True)


def controls(stream):
    global LAST_HEARTBEAT
    try:
        for line in stream:
            message = json.loads(line)
            if message.get('command') == 'stop':
                break
            if message.get('command') == 'ping':
                LAST_HEARTBEAT = time.monotonic()
    except (ValueError, OSError):
        pass
    finally:
        STOP.set()


def stop_process(process):
    # Kill the entire Linux process group, including hosted custom-bot children.
    try:
        os.killpg(process.pid, signal.SIGTERM)
    except ProcessLookupError:
        return
    try:
        process.wait(timeout=8)
    except subprocess.TimeoutExpired:
        pass
    try:
        os.killpg(process.pid, signal.SIGKILL)
    except ProcessLookupError:
        pass
    process.wait(timeout=5)


def ensure_ports(ports):
    for port in ports:
        with socket.socket() as probe:
            probe.bind(('127.0.0.1', port))


def check_health(dashboard=False):
    status = {'bot_ready': False, 'bot_responsive': False}
    try:
        try:
            response = urllib.request.urlopen('http://127.0.0.1:8081/health', timeout=4)
        except urllib.error.HTTPError as error:
            response = error  # A deployment gate can return 503 with useful readiness JSON.
        with response:
            data = json.load(response)
        status.update(bot_ready=data.get('bot_ready') is True, bot_responsive=data.get('bot_responsive') is True, guild_count=data.get('guild_count', 0))
    except Exception:
        pass
    status['dashboard_ready'] = False
    if dashboard:
        try:
            with urllib.request.urlopen('http://127.0.0.1:3000/api/auth/providers', timeout=3) as response:
                status['dashboard_ready'] = response.status == 200
        except Exception:
            pass
    event(**status)


def configure_environment(values, dashboard):
    # The Go side supplies only validated application keys. Do not inherit a
    # stale Railway / public URL from an old installation into this local run.
    os.environ.update(values)
    os.environ.update({
        'API_ENABLED': 'true', 'API_HOST': '127.0.0.1', 'API_PORT': '8081', 'PORT': '8081',
        'PYTHONUNBUFFERED': '1', 'PYTHONUTF8': '1', 'NEXT_TELEMETRY_DISABLED': '1',
        'API_BASE_URL': 'http://127.0.0.1:8081/api/v1',
        'CORS_ORIGINS': 'http://localhost:3000', 'NEXTAUTH_URL': 'http://localhost:3000',
        'NEXTAUTH_URL_INTERNAL': 'http://127.0.0.1:3000',
        'DASHBOARD_URL': 'http://localhost:3000',
        'WEBSITE_URL': 'http://localhost:3000', 'NODE_ENV': 'production',
    })
    os.environ.pop('RAILWAY_PUBLIC_DOMAIN', None)
    os.environ.pop('CUSTOM_BOT_WORKER', None)
    os.environ['PATH'] = '/opt/cloudtix/node/bin:' + os.environ.get('PATH', '')


def worker_commands(dashboard):
    workers = {'Bot': [sys.executable, 'university_bot.py']}
    if dashboard:
        workers['Dashboard'] = ['/opt/cloudtix/node/bin/node', '.next/standalone/server.js']
    return workers


def main():
    packet = json.loads(sys.stdin.readline(3 * 1024 * 1024))
    dashboard = packet.get('dashboard') is True
    values = packet['values']
    configure_environment(values, dashboard)
    threading.Thread(target=controls, args=(sys.stdin,), daemon=True).start()
    signal.signal(signal.SIGTERM, lambda *_: STOP.set())
    signal.signal(signal.SIGINT, lambda *_: STOP.set())
    sys.path.insert(0, str(ROOT / 'bot'))
    from storage import configure
    event(phase='storage', message='Vorhandene Serverdaten automatisch erkennen und prüfen …')
    try:
        configure(values, packet['mode'])
    except Exception as error:
        from storage import StorageSetupError
        if isinstance(error, StorageSetupError):
            print('[Speicher] ' + str(error), flush=True)
        else:
            from diagnostics import storage_diagnostic
            print('[Speicher] ' + storage_diagnostic(error), flush=True)
        raise
    if STOP.is_set() or time.monotonic() - LAST_HEARTBEAT > 45:
        return
    ensure_ports([8081, 3000] if dashboard else [8081])
    workers = worker_commands(dashboard)
    processes = {}
    failures = {name: [] for name in workers}
    next_start = {name: 0.0 for name in workers}
    started_at = {}
    health_due = 0
    try:
        while not STOP.wait(1):
            now = time.monotonic()
            if now - LAST_HEARTBEAT > 45:
                print('[Host] Starter-Verbindung verloren; alle eigenen Prozesse werden beendet.', flush=True)
                break
            for name, command in workers.items():
                process = processes.get(name)
                if process is not None and process.poll() is None:
                    continue
                if process is not None:
                    code = process.returncode
                    stop_process(process)
                    del processes[name]
                    # A long healthy run does not count as a rapid restart loop.
                    failures[name] = [t for t in failures[name] if now - t < 600]
                    failures[name].append(now)
                    if len(failures[name]) >= 4:
                        raise RuntimeError(f'{name}: wiederholter Startfehler. Secrets und Protokoll prüfen, anschließend neu starten.')
                    wait = 1800 if code == 75 else min(120, 15 * 2 ** (len(failures[name]) - 1))
                    next_start[name] = now + wait
                    status = {'dashboard_ready': False} if name == 'Dashboard' else {'bot_ready': False, 'bot_responsive': False}
                    event(message=f'{name} beendet (Code {code}); Neustart in {wait} Sekunden.', **status)
                if now >= next_start[name] and name not in processes:
                    working = ROOT / ('bot' if name == 'Bot' else 'dashboard')
                    event(phase='connecting', message='Website wird unter http://localhost:3000 gestartet …' if name == 'Dashboard' else 'Bot wird gestartet; Discord-Server werden automatisch erkannt …')
                    environment = os.environ.copy()
                    if name == 'Dashboard':
                        environment.update(PORT='3000', HOSTNAME='127.0.0.1')
                    processes[name] = subprocess.Popen(command, cwd=working, env=environment, stdin=subprocess.DEVNULL, start_new_session=True)
                    started_at[name] = now
            if now >= health_due:
                check_health(dashboard)
                health_due = now + 10
    finally:
        for process in processes.values():
            stop_process(process)
        event(bot_ready=False, bot_responsive=False, dashboard_ready=False, message='Eigene Bot-/Dashboard-Prozesse beendet.')


if __name__ == '__main__':
    try:
        main()
    except Exception as error:
        # Never serialize arbitrary exception text, libpq URLs or configuration.
        print(f'[Host] Start fehlgeschlagen ({type(error).__name__}). Speicher, Zugangsdaten und freie Ports prüfen.', flush=True)
        sys.exit(1)
