"""Local-only tests for the PC package, cache safety and real process shutdown."""
from __future__ import annotations

import contextlib
import errno
import importlib.util
import io
import json
import hashlib
import os
from pathlib import Path
import signal
import sqlite3
import subprocess
import sys
import tempfile
import time
import types
import unittest
from unittest.mock import patch
import zipfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(ROOT / 'bot'))


def module(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    result = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


builder = module('pc_builder', HERE / 'build.py')
storage = module('pc_storage', HERE / 'host/storage.py')
diagnostics = module('pc_diagnostics', HERE / 'host/diagnostics.py')


class DirectDatabaseProbe(unittest.TestCase):
    def load_probe(self):
        source = (HERE / 'windows/test_database_connection.ps1').read_text(encoding='utf-8-sig')
        embedded = source.split("$probe = @'\n", 1)[1].split("\n'@", 1)[0]
        namespace = {'__name__': 'pc_database_probe'}
        exec(compile(embedded, 'embedded_database_probe.py', 'exec'), namespace)
        return namespace['probe_values']

    def test_probe_uses_saved_values_and_only_reads_without_exposing_password(self):
        from database import postgres
        probe = self.load_probe()
        queries = []
        uri = 'postgresql://fixture-user:PRIVATE%40password@fixture.invalid:17003/defaultdb?sslmode=require'
        values = {'AIVEN_DATABASE_URL': uri, 'AIVEN_CA_CERT': 'PRIVATE-CERT'}

        class DB:
            def execute(self, sql):
                queries.append(sql)
                return self
            def fetchone(self):
                return (1,)

        @contextlib.contextmanager
        def connection(**kwargs):
            self.assertEqual(kwargs, {'read_only': True})
            self.assertEqual(os.environ['AIVEN_DATABASE_URL'], uri)
            self.assertEqual(os.environ['AIVEN_CA_CERT'], 'PRIVATE-CERT')
            yield DB()

        output = io.StringIO()
        with patch.dict(os.environ, {'AIVEN_DATABASE_URL': 'stale-value'}, clear=False), patch.dict(sys.modules, {'diagnostics': diagnostics}), patch.object(postgres.Settings, 'from_environment', return_value=types.SimpleNamespace(url=uri)), patch.object(postgres, 'connection', connection), contextlib.redirect_stdout(output):
            self.assertEqual(probe(values, ROOT), 0)
        self.assertEqual(queries, ['SELECT 1'])
        self.assertIn('AIVEN_OK:', output.getvalue())
        self.assertIn('fixture.invalid', output.getvalue())
        for value in ('PRIVATE', uri, 'stale-value'):
            self.assertNotIn(value, output.getvalue())

    def test_auth_rejection_does_not_disclose_raw_driver_error(self):
        from database import postgres
        probe = self.load_probe()
        uri = 'postgresql://fixture-user:PRIVATE-password@fixture.invalid:17003/defaultdb'
        failure = Exception('password authentication failed URI=' + uri)
        output = io.StringIO()
        with patch.dict(os.environ, {}, clear=False), patch.dict(sys.modules, {'diagnostics': diagnostics}), patch.object(postgres.Settings, 'from_environment', return_value=types.SimpleNamespace(url=uri)), patch.object(postgres, 'connection', side_effect=failure), contextlib.redirect_stdout(output):
            self.assertEqual(probe({'AIVEN_DATABASE_URL':uri, 'AIVEN_CA_CERT':'PRIVATE-CERT'}, ROOT), 1)
        self.assertIn('AIVEN_AUTH:', output.getvalue())
        self.assertNotIn('PRIVATE', output.getvalue())
        self.assertNotIn(uri, output.getvalue())

    def test_invalid_saved_configuration_fails_before_connection(self):
        from database import postgres
        probe = self.load_probe()
        output = io.StringIO()
        with patch.dict(os.environ, {}, clear=False), patch.dict(sys.modules, {'diagnostics': diagnostics}), patch.object(postgres, 'connection') as connect, contextlib.redirect_stdout(output):
            self.assertEqual(probe({}, ROOT), 2)
        connect.assert_not_called()
        self.assertIn('AIVEN_CONFIG:', output.getvalue())


class StorageDiagnostics(unittest.TestCase):
    def test_classifies_driver_errors_without_echoing_credentials_or_sql(self):
        secret = 'postgresql://private-user:DO-NOT-PRINT@private-host:1234/private-db'
        cases = [
            ('password authentication failed', '28P01', 'AIVEN_AUTH'),
            ('certificate verify failed', None, 'AIVEN_TLS'),
            ('could not translate host name', None, 'AIVEN_DNS'),
            ('connection refused', None, 'AIVEN_CONNECTION'),
            ('timeout expired', None, 'AIVEN_CONNECTION'),
            ('server unavailable', '08006', 'AIVEN_CONNECTION'),
            ('SELECT private_data FROM internal', '42501', 'AIVEN_PERMISSION'),
            ('missing relation', '42P01', 'AIVEN_DATABASE'),
            ('canceling statement', '57014', 'AIVEN_QUERY_TIMEOUT'),
            ('unknown failure', None, 'STORAGE_UNKNOWN'),
        ]
        for message, state, code in cases:
            with self.subTest(code=code):
                error = Exception(message + ' ' + secret)
                error.sqlstate = state
                result = diagnostics.storage_diagnostic(error)
                self.assertTrue(result.startswith(code + ':'), result)
                for private in ('private-user', 'DO-NOT-PRINT', 'private-host', 'private-db', 'SELECT private_data'):
                    self.assertNotIn(private, result)

    def test_distinguishes_local_storage_failures(self):
        for error, code in [
            (OSError(errno.ENOSPC, 'private path'), 'LOCAL_SPACE'),
            (PermissionError(errno.EACCES, 'private path'), 'LOCAL_ACCESS'),
            (sqlite3.OperationalError('database is locked'), 'LOCAL_LOCKED'),
            (sqlite3.OperationalError('unable to open database file'), 'LOCAL_DATABASE'),
        ]:
            with self.subTest(code=code):
                self.assertTrue(diagnostics.storage_diagnostic(error).startswith(code + ':'))

    def test_runtime_reports_storage_diagnostic_and_does_not_launch_bot(self):
        runtime = module('pc_runtime_diagnostic', HERE / 'host/runtime.py')
        failure = Exception('connection refused postgresql://secret:password@private-host/db')
        output = io.StringIO()
        with patch.dict(sys.modules, {'storage': storage, 'diagnostics': diagnostics}), patch.object(storage, 'configure', side_effect=failure), patch.object(runtime, 'configure_environment'), patch.object(runtime.threading, 'Thread'), patch.object(runtime.signal, 'signal'), patch.object(runtime.subprocess, 'Popen') as launch, patch.object(sys, 'stdin', io.StringIO('{"values":{},"mode":"aiven"}\n')), contextlib.redirect_stdout(output):
            with self.assertRaises(Exception) as caught:
                runtime.main()
        self.assertIs(caught.exception, failure)
        launch.assert_not_called()
        self.assertIn('[Speicher] AIVEN_CONNECTION:', output.getvalue())
        self.assertNotIn('secret', output.getvalue())
        self.assertNotIn('private-host', output.getvalue())


class PackageSafety(unittest.TestCase):
    def test_no_runtime_secrets_or_user_data_are_packaged(self):
        for name in ['bot/.env', 'dashboard/.env.local', 'bot/jsondb/tokens.json', 'bot/db/tickets.db', 'bot/ignore.json', 'bot/channels.json', 'louckup/data/users.db', 'bot/data/123456789.png', '.git/config', 'dashboard/node_modules/test.js', 'desktop/secrets.dpapi', 'bot/client.pfx']:
            self.assertFalse(builder.allowed(name), name)
        self.assertTrue(builder.allowed('bot/university_bot.py'))
        self.assertTrue(builder.allowed('dashboard/app/page.tsx'))
        self.assertTrue(builder.allowed('requirements-release.lock'))
        self.assertTrue(builder.allowed('railway.toml'))
        archive = HERE / 'payload/app.zip'
        if archive.exists():
            with zipfile.ZipFile(archive) as source:
                names = source.namelist()
                self.assertEqual(len(names), len(set(names)))
                for name in names:
                    self.assertTrue(builder.allowed(name) or name.startswith('bot/data/cards/'), name)
                self.assertTrue('bot/assets/emojis/cloudtix/emojis.json' in names, 'Emoji-Manifest fehlt')
                self.assertTrue('desktop/host/runtime.py' in names, 'Host-Laufzeit fehlt')
                self.assertIn('requirements-release.lock', names, 'Geprüfte Paketversionen fehlen')
                self.assertIn('railway.toml', names, 'Paket enthält eine unvollständige Deploymentquelle')


class StorageSafety(unittest.TestCase):
    def test_local_storage_removes_remote_routing_and_persists_files(self):
        with tempfile.TemporaryDirectory() as temp, patch.dict(os.environ, {'AIVEN_DATABASE_URL': 'never-use', 'AIVEN_CA_CERT':'never-use', 'RAILWAY_SERVICE_ID':'old', 'RAILWAY_ENVIRONMENT_ID':'old'}, clear=False):
            directory = storage.configure({}, 'local', base=Path(temp))
            (directory / 'preserved.txt').write_text('keep')
            self.assertNotIn('AIVEN_DATABASE_URL', os.environ)
            self.assertNotIn('RAILWAY_SERVICE_ID', os.environ)
            storage.configure({}, 'local', base=Path(temp))
            self.assertEqual((directory / 'preserved.txt').read_text(), 'keep')

    def test_unknown_aiven_scope_cannot_create_or_migrate_remote_data(self):
        from database import store, postgres
        calls = []

        class DB:
            def execute(self, sql, *args):
                calls.append(sql)
                return self

            def fetchone(self):
                return None

            def fetchall(self):
                return []

        @contextlib.contextmanager
        def connection(**kwargs):
            self.assertTrue(kwargs['read_only'])
            yield DB()

        with tempfile.TemporaryDirectory() as temp, patch.dict(os.environ, {}, clear=False), patch.object(postgres, 'connection', connection):
            with self.assertRaises(storage.StorageSetupError):
                storage.configure({}, 'aiven', base=Path(temp))
            self.assertTrue(all(sql.startswith(('SET TRANSACTION', 'SELECT')) for sql in calls), calls)
            self.assertFalse(any(Path(temp).rglob('.cloudtix-postgres-active.json')))

    def test_scope_discovery_uses_existing_data_and_refuses_ambiguity(self):
        from database import store

        class DB:
            def __init__(self, scopes): self.scopes = scopes
            def execute(self, sql, *args):
                self.last = sql
                return self
            def fetchall(self): return [(value,) for value in self.scopes]

        with patch.dict(os.environ, {}, clear=True):
            expected = hashlib.sha256(b'local:cloudtix-main').hexdigest()
            self.assertEqual(store.scope(), expected)
            self.assertEqual(storage.resolve_scope(DB(['a' * 64])), 'a' * 64)
            self.assertEqual(store.scope(), 'a' * 64)
            os.environ.pop('CLOUDTIX_STORAGE_SCOPE')
            with self.assertRaises(storage.StorageSetupError):
                storage.resolve_scope(DB(['a' * 64, 'b' * 64]))
            self.assertNotIn('CLOUDTIX_STORAGE_SCOPE', os.environ)
            known = hashlib.sha256(b'28bd9b17-7cd6-4011-af9f-7ad642df7ed6:0f61839e-0fab-4073-b19d-aa3068d5c554').hexdigest()
            self.assertEqual(storage.resolve_scope(DB(['a' * 64, known])), known)
            os.environ['CLOUDTIX_STORAGE_SCOPE'] = '../unsafe'
            with self.assertRaises(ValueError): store.scope()

    def test_discovered_scope_restores_real_verified_sqlite_without_remote_writes(self):
        from database import postgres, store
        with sqlite3.connect(':memory:') as source:
            source.execute('CREATE TABLE guilds (id TEXT PRIMARY KEY, prefix TEXT)')
            source.execute("INSERT INTO guilds VALUES ('1558791919444697191', '>')")
            payload = source.serialize()
        digest = hashlib.sha256(payload).hexdigest()
        queries = []

        class DB:
            def execute(self, sql, *args):
                queries.append(sql)
                if 'm.scope FROM' in sql: self.rows = [('c' * 64,)]
                elif 'path,sha256,size,revision' in sql: self.rows = [('db/prefix.db', digest, len(payload), 1)]
                elif 'SELECT path,page,payload' in sql: self.rows = [('db/prefix.db', i // store.PAGE_BYTES, payload[i:i+store.PAGE_BYTES]) for i in range(0, len(payload), store.PAGE_BYTES)]
                elif 'path,sha256,payload' in sql: self.rows = []
                else: self.rows = []
                return self
            def fetchall(self): return self.rows

        @contextlib.contextmanager
        def connection(**kwargs):
            self.assertTrue(kwargs['read_only'])
            yield DB()

        with tempfile.TemporaryDirectory() as temp, patch.dict(os.environ, {}, clear=True), patch.object(postgres, 'connection', connection):
            root = storage.configure({}, 'aiven', base=Path(temp))
            self.assertEqual(store.scope(), 'c' * 64)
            self.assertTrue((root / '.cloudtix-postgres-active.json').exists())
            restored = root / 'backups/pg-current/db/prefix.db'
            with sqlite3.connect(restored) as db:
                self.assertEqual(db.execute('SELECT * FROM guilds').fetchall(), [('1558791919444697191', '>')])
            self.assertTrue(all(sql.startswith(('SET TRANSACTION', 'SELECT')) for sql in queries))


class InstallFailureDiagnostics(unittest.TestCase):
    def test_failure_categories_never_echo_exception_details(self):
        checker = module('pc_install_diagnostics', HERE/'host/check_install.py')
        cases = [(PermissionError('PRIVATE'), 'LOCAL_ACCESS'), (FileNotFoundError('PRIVATE'), 'LOCAL_FILES'),
                 (ModuleNotFoundError('PRIVATE'), 'LOCAL_DEPENDENCY'),
                 (subprocess.CalledProcessError(1,['PRIVATE']), 'LOCAL_RUNTIME'), (RuntimeError('PRIVATE'), 'LOCAL_CHECK')]
        for error, category in cases:
            with self.subTest(category=category):
                message = checker.failure_message(error)
                self.assertIn(category,message)
                self.assertNotIn('PRIVATE',message)


class WebsiteInstallation(unittest.TestCase):
    def test_previous_bot_only_marker_requires_website_installation(self):
        checker = module('pc_install_checker_marker', HERE/'host/check_install.py')
        with tempfile.TemporaryDirectory() as directory:
            base = Path(directory)
            (base/'installed.json').write_text('{"stamp":"fixture"}')
            (base/'dashboard-installed').write_text('false')
            with self.assertRaisesRegex(RuntimeError, 'Website'):
                checker.verify('fixture', base=base)

    def test_missing_standalone_build_prevents_false_installation_success(self):
        checker = module('pc_install_checker_missing', HERE/'host/check_install.py')
        with tempfile.TemporaryDirectory() as directory:
            base = Path(directory)
            (base/'installed.json').write_text('{"stamp":"fixture"}')
            (base/'dashboard-installed').write_text('true')
            for name in ('app/bot/university_bot.py', 'app/desktop/host/runtime.py', 'app/self-test-tooling/typescript.js', 'node/bin/node'):
                path = base/name; path.parent.mkdir(parents=True, exist_ok=True); path.touch()
            with self.assertRaisesRegex(RuntimeError, 'Datei fehlt'):
                checker.verify('fixture', base=base)


class WebsiteRuntime(unittest.TestCase):
    def test_local_urls_override_old_railway_origin_without_changing_secrets(self):
        runtime = module('pc_runtime_local_urls', HERE/'host/runtime.py')
        with patch.dict(os.environ, {}, clear=True):
            runtime.configure_environment({'NEXTAUTH_URL':'https://old.invalid', 'WEBSITE_URL':'https://old.invalid', 'RAILWAY_PUBLIC_DOMAIN':'old.invalid', 'NEXTAUTH_SECRET':'original-secret', 'DASHBOARD_API_KEY':'original-key'}, True)
            self.assertEqual(os.environ['NEXTAUTH_URL'], 'http://localhost:3000')
            self.assertEqual(os.environ['WEBSITE_URL'], 'http://localhost:3000')
            self.assertNotIn('RAILWAY_PUBLIC_DOMAIN', os.environ)
            self.assertEqual(os.environ['NEXTAUTH_SECRET'], 'original-secret')
            self.assertEqual(os.environ['DASHBOARD_API_KEY'], 'original-key')

    def test_website_readiness_requires_http_success_independent_of_discord(self):
        runtime = module('pc_runtime_website_health', HERE/'host/runtime.py')
        for healthy in (True, False):
            with self.subTest(healthy=healthy):
                bot = io.StringIO('{"bot_ready":true,"bot_responsive":true,"guild_count":7}')
                website = types.SimpleNamespace(status=200)
                @contextlib.contextmanager
                def response(): yield website
                values = [bot, response() if healthy else OSError('offline')]
                with patch.object(runtime.urllib.request, 'urlopen', side_effect=values) as urlopen, patch.object(runtime, 'event') as event:
                    runtime.check_health(True)
                self.assertEqual(event.call_args.kwargs['dashboard_ready'], healthy)
                self.assertTrue(event.call_args.kwargs['bot_ready'])
                self.assertEqual(urlopen.call_args_list[1].args[0], 'http://127.0.0.1:3000/api/auth/providers')


class SupervisorIntegration(unittest.TestCase):
    @unittest.skipUnless(sys.platform.startswith('linux'), 'Linux/WSL process groups')
    def test_stdin_stop_and_lost_launcher_stop_bot_and_grandchild(self):
        runtime_path = HERE / 'host/runtime.py'
        for stop_command, dashboard in (('stop', False), ('eof', False), ('stop', True), ('eof', True)):
            with self.subTest(stop=stop_command, dashboard=dashboard), tempfile.TemporaryDirectory() as temp:
                root = Path(temp)
                (root / 'bot').mkdir()
                (root / 'dashboard').mkdir()
                (root / 'bot/university_bot.py').write_text(
                    'import subprocess,sys,time,pathlib,os\n'
                    'child=subprocess.Popen([sys.executable,"-c","import time; time.sleep(600)"])\n'
                    'pathlib.Path("worker.json").write_text(__import__("json").dumps([os.getpid(),child.pid]))\n'
                    'pathlib.Path("environment.json").write_text(__import__("json").dumps({k:os.environ.get(k) for k in ("PORT","HOSTNAME","API_BASE_URL","NEXTAUTH_URL")}))\n'
                    'time.sleep(600)\n'
                )
                (root / 'dashboard/stub.py').write_text((root / 'bot/university_bot.py').read_text())
                runner = (
                    'import importlib.util,pathlib,sys,types\n'
                    f'spec=importlib.util.spec_from_file_location("pc_runtime",{str(runtime_path)!r})\n'
                    'worker=importlib.util.module_from_spec(spec);spec.loader.exec_module(worker)\n'
                    f'worker.ROOT=pathlib.Path({temp!r})\n'
                    'sys.modules["storage"]=types.SimpleNamespace(configure=lambda *a,**k:None)\n'
                    'worker.check_health=lambda *a:None\n'
                    f'worker.worker_commands=lambda enabled: {{"Bot":[sys.executable,"university_bot.py"],**({{"Dashboard":[sys.executable,"stub.py"]}} if enabled else {{}})}}\n'
                    'worker.main()\n'
                )
                process = subprocess.Popen([sys.executable, '-u', '-c', runner], stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True)
                pids = []
                try:
                    process.stdin.write(json.dumps({'values':{},'mode':'local','dashboard':dashboard}) + '\n')
                    process.stdin.flush()
                    end = time.monotonic() + 15
                    while time.monotonic() < end and not (root / 'bot/worker.json').exists() and process.poll() is None:
                        time.sleep(.1)
                    self.assertTrue((root / 'bot/worker.json').exists(), 'stub bot did not start')
                    pids = json.loads((root / 'bot/worker.json').read_text())
                    if dashboard:
                        end = time.monotonic() + 10
                        while time.monotonic() < end and not (root/'dashboard/environment.json').exists(): time.sleep(.05)
                        self.assertTrue((root/'dashboard/worker.json').exists(), 'dashboard did not start')
                        pids += json.loads((root/'dashboard/worker.json').read_text())
                        web = json.loads((root/'dashboard/environment.json').read_text())
                        bot = json.loads((root/'bot/environment.json').read_text())
                        self.assertEqual(web['PORT'], '3000')
                        self.assertEqual(web['HOSTNAME'], '127.0.0.1')
                        self.assertEqual(bot['PORT'], '8081')
                        self.assertEqual(web['API_BASE_URL'], 'http://127.0.0.1:8081/api/v1')
                        self.assertEqual(web['NEXTAUTH_URL'], 'http://localhost:3000')
                    if stop_command == 'stop':
                        process.stdin.write('{"command":"stop"}\n'); process.stdin.flush()
                    else:
                        process.stdin.close()
                    self.assertEqual(process.wait(timeout=20), 0, process.stderr.read())
                    for pid in pids:
                        path = Path(f'/proc/{pid}/stat')
                        self.assertTrue(not path.exists() or path.read_text().split()[2] == 'Z', f'process {pid} survived')
                finally:
                    if process.poll() is None:
                        process.kill(); process.wait()
                    for pid in pids:
                        try: os.kill(pid, signal.SIGKILL)
                        except ProcessLookupError: pass
                    if not process.stdin.closed: process.stdin.close()
                    process.stderr.close()


if __name__ == '__main__':
    unittest.main()
