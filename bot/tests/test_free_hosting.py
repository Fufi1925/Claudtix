"""Offline Wispbyte contract checks. No credentials or production database."""
import importlib.util
import os
from pathlib import Path
import signal
import sys
import tempfile
import threading
import time
import unittest
from unittest.mock import patch, AsyncMock

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("wispbyte_bootstrap", ROOT / "hosting/wispbyte/bootstrap.py")
launcher = importlib.util.module_from_spec(spec)
spec.loader.exec_module(launcher)


class FreeHostingTest(unittest.TestCase):
    def node_fixture(self):
        import io, tarfile, hashlib
        payload = io.BytesIO()
        with tarfile.open(fileobj=payload, mode="w:xz") as archive:
            for name, content in [("bin/node", b"synthetic-executable"), ("LICENSE", b"synthetic-license")]:
                info = tarfile.TarInfo("node-v" + launcher.NODE_VERSION + "-linux-x64/" + name)
                info.size = len(content); archive.addfile(info, io.BytesIO(content))
        return payload.getvalue(), hashlib.sha256(payload.getvalue()).hexdigest()

    def test_node_install_verifies_and_reuses_without_download(self):
        import io
        payload, digest = self.node_fixture()
        response = io.BytesIO(payload)
        response.geturl = lambda: f"https://nodejs.org/dist/v{launcher.NODE_VERSION}/node-v{launcher.NODE_VERSION}-linux-x64.tar.xz"
        with tempfile.TemporaryDirectory() as directory, patch.object(launcher, "ROOT", Path(directory)), patch.dict(os.environ, {"PATH":os.defpath}):
            with patch.object(launcher.platform, "system", return_value="Linux"), patch.object(launcher.platform, "machine", return_value="x86_64"), patch.dict(launcher.NODE_ARCHIVES, {"x86_64":("x64", digest)}), patch.object(launcher.shutil, "which", return_value=None), patch.object(launcher.urllib.request, "urlopen", return_value=response) as download, patch.object(launcher.subprocess, "check_output", return_value="v"+launcher.NODE_VERSION+"\n"):
                launcher.install_node()
                self.assertEqual(launcher.local_node().read_bytes(), b"synthetic-executable")
                launcher.install_node()
                self.assertEqual(download.call_count, 1)
                launcher.local_node().write_bytes(b"tampered")
                with self.assertRaisesRegex(launcher.SetupError, "Prüfsumme"):
                    launcher.use_local_node()

    def test_bad_node_archive_never_executes_or_installs(self):
        import io
        response = io.BytesIO(b"bad")
        response.geturl = lambda: f"https://nodejs.org/dist/v{launcher.NODE_VERSION}/node-v{launcher.NODE_VERSION}-linux-x64.tar.xz"
        with tempfile.TemporaryDirectory() as directory, patch.object(launcher, "ROOT", Path(directory)), patch.object(launcher.platform, "system", return_value="Linux"), patch.object(launcher.platform, "machine", return_value="x86_64"), patch.object(launcher.shutil, "which", return_value=None), patch.object(launcher.urllib.request, "urlopen", return_value=response), patch.object(launcher.subprocess, "check_output") as execute:
            with self.assertRaisesRegex(launcher.SetupError, "SHA256"):
                launcher.install_node()
            execute.assert_not_called()
            self.assertFalse((Path(directory)/".node-wispbyte").exists())
            self.assertEqual(list(Path(directory).iterdir()), [])

    def test_unsupported_node_platform_fails_without_network(self):
        with tempfile.TemporaryDirectory() as directory, patch.object(launcher, "ROOT", Path(directory)), patch.object(launcher.shutil, "which", return_value=None), patch.object(launcher.platform, "system", return_value="Unsupported"), patch.object(launcher.urllib.request, "urlopen") as download:
            with self.assertRaises(launcher.SetupError):
                launcher.install_node()
            download.assert_not_called()

    def test_local_node_path_survives_storage_environment_replacement(self):
        with tempfile.TemporaryDirectory() as directory, patch.dict(os.environ, self.values() | {"PATH":"/synthetic/original"}, clear=True), patch.object(launcher, "ROOT", Path(directory)), patch.object(sys, "argv", ["bootstrap.py", "--check-storage"]):
            with patch.object(launcher, "runtime_check", side_effect=lambda: os.environ.update(PATH="/synthetic/local-node/bin:/synthetic/original")), patch("database.postgres.Settings.from_environment"), patch("database.hosting.hydrate_existing_scope", return_value={"remote_writes":0}):
                self.assertEqual(launcher.main(), 0)
                self.assertEqual(os.environ["PATH"], "/synthetic/local-node/bin:/synthetic/original")

    def install_fixture(self, directory):
        root = Path(directory)
        for name in ("bot/requirements.txt", "louckup/requirements.txt", "requirements-release.lock", "bot/requirements-test.txt", ".venv-wispbyte/bin/python"):
            file = root/name; file.parent.mkdir(parents=True,exist_ok=True); file.write_text("synthetic")
        return root

    def test_pip_temp_uses_volume_is_cleaned_and_cached(self):
        calls=[]
        def run(command, **kwargs):
            env=kwargs["env"]; folder=Path(env["TMPDIR"])
            self.assertEqual(folder.parent, root)
            self.assertTrue(folder.is_dir())
            self.assertEqual(env["TMP"],str(folder)); self.assertEqual(env["TEMP"],str(folder))
            self.assertIn("--no-cache-dir", command) if "install" in command else None
            (folder/"download.tmp").write_bytes(b"synthetic")
            calls.append(folder)
        with tempfile.TemporaryDirectory() as directory:
            root=self.install_fixture(directory)
            with patch.object(launcher,"ROOT",root),patch.object(launcher.subprocess,"run",side_effect=run):
                launcher.install(); launcher.install()
            self.assertEqual(len(calls),2)  # install + check only; cached repeat does nothing
            self.assertFalse(calls[0].exists())
            self.assertTrue((root/".venv-wispbyte/.cloudtix-dependencies").is_file())

    def test_failed_pip_cleans_temp_and_never_marks_success(self):
        with tempfile.TemporaryDirectory() as directory:
            root=self.install_fixture(directory)
            failure=launcher.subprocess.CalledProcessError(1,["synthetic-pip"])
            with patch.object(launcher,"ROOT",root),patch.object(launcher.subprocess,"run",side_effect=failure),self.assertRaisesRegex(launcher.SetupError,"Panel Stop"):
                launcher.install()
            self.assertFalse((root/".venv-wispbyte/.cloudtix-dependencies").exists())
            self.assertEqual(list(root.glob(".pip-install-*")),[])

    def test_reexec_precedes_dependency_import_and_preserves_action(self):
        class Reexecuted(BaseException): pass
        for action in ("--check", "--check-storage", "--start"):
            with tempfile.TemporaryDirectory() as directory:
                root=Path(directory); interpreter=root/".venv-wispbyte/bin/python"
                interpreter.parent.mkdir(parents=True);interpreter.write_text("synthetic")
                with patch.object(launcher,"ROOT",root),patch.object(sys,"argv",["bootstrap.py",action]),patch.dict(sys.modules,{"dotenv":None}),patch.object(launcher.os,"execve",side_effect=Reexecuted) as execute:
                    with self.assertRaises(Reexecuted):launcher.main()
                    call=execute.call_args.args
                    self.assertEqual(call[0],str(interpreter));self.assertEqual(call[1][-1],action)

    def test_installed_interpreter_does_not_reexec_forever(self):
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory);interpreter=root/".venv-wispbyte/bin/python"
            interpreter.parent.mkdir(parents=True);interpreter.write_text("synthetic")
            with patch.object(launcher,"ROOT",root),patch.object(sys,"executable",str(interpreter)),patch.object(sys,"argv",["bootstrap.py","--check"]),patch.dict(os.environ,self.values(),clear=True),patch.object(launcher,"runtime_check"),patch.object(launcher.os,"execve") as execute:
                self.assertEqual(launcher.main(),0);execute.assert_not_called()

    def test_api_preloads_finish_before_features_without_blocking_loop(self):
        import asyncio
        from types import SimpleNamespace
        from hosted_lifecycle import wait_for_api_startup
        async def run():
            server=SimpleNamespace(started=False); events=[]
            async def initialize():
                await asyncio.sleep(.02);events.append("schema committed");server.started=True
            task=asyncio.create_task(initialize())
            await wait_for_api_startup(lambda:server,lambda:SimpleNamespace(is_alive=lambda:True),timeout=1)
            events.append("features started");await task
            self.assertEqual(events,["schema committed","features started"])
            with self.assertRaisesRegex(RuntimeError,"API-Start gestoppt"):
                await wait_for_api_startup(lambda:server,lambda:SimpleNamespace(is_alive=lambda:False))
            server.started=False
            with self.assertRaisesRegex(RuntimeError,"Zeitlimit"):
                await wait_for_api_startup(lambda:server,lambda:SimpleNamespace(is_alive=lambda:True),timeout=0)
        asyncio.run(run())

    def test_hosted_extension_failure_does_not_continue_gateway_start(self):
        import asyncio,importlib
        from types import SimpleNamespace
        core=importlib.import_module("core.universitybot")
        fake=SimpleNamespace(load_extension=AsyncMock(side_effect=RuntimeError("synthetic lock failure")))
        with patch.dict(os.environ,{"CLOUDTIX_HOSTING_PROFILE":"wispbyte"}),patch.object(core,"extensions",["synthetic"]),patch("utils.custom_bots.WORKER",False):
            with self.assertRaisesRegex(RuntimeError,"synthetic lock"):
                asyncio.run(core.universitybot.load_extensions(fake))

    def test_flag_batch_preserves_existing_safety_values(self):
        import asyncio,sqlite3,aiosqlite
        from utils import feature_flags as flags
        async def run(path):
            with sqlite3.connect(path) as db:
                db.execute("CREATE TABLE admin_features(key TEXT PRIMARY KEY,value TEXT NOT NULL)")
                db.execute("INSERT INTO admin_features VALUES('global_emergency_lockdown','true')")
            calls=[];original=aiosqlite.Connection.executemany
            def many(db,sql,parameters):
                calls.append(len(parameters));return original(db,sql,parameters)
            with patch.object(flags,"CONFIG_DB",str(path)),patch.object(flags,"_loaded",False),patch.object(flags,"_values",{}),patch.object(flags,"_rollouts",{}),patch.object(flags,"_reauth_epoch",0),patch.object(aiosqlite.Connection,"executemany",many):
                result=await flags.load()
                self.assertTrue(result['global_emergency_lockdown'])
                self.assertEqual(calls,[len(flags.FEATURE_DEFAULTS)])
                with sqlite3.connect(path) as db:
                    self.assertEqual(db.execute('SELECT count(*) FROM admin_features').fetchone()[0],len(flags.FEATURE_DEFAULTS))
        with tempfile.TemporaryDirectory() as directory:
            asyncio.run(run(Path(directory)/'flags.db'))

    def test_hosted_flag_failure_keeps_state_unloaded(self):
        import asyncio,aiosqlite
        from utils import feature_flags as flags
        with patch.dict(os.environ,{"CLOUDTIX_HOSTING_PROFILE":"wispbyte"}),patch.object(flags,"_loaded",False),patch.object(aiosqlite,"connect",side_effect=RuntimeError("synthetic lock")):
            with self.assertRaisesRegex(RuntimeError,"synthetic lock"):
                asyncio.run(flags.load())
            self.assertFalse(flags._loaded)

    def values(self):
        return {"TOKEN": "synthetic-never-login", "OWNER_IDS": "111111111111111111", "DASHBOARD_API_KEY": "Synthetic-host-api-key-Q6n2xD9aP0mL7tB3rV1sJ8", "INTERNAL_ACTOR_SECRET": "Synthetic-host-actor-key-M2q7nD1vA8sP3xL0tB6rJ9",
                "AIVEN_DATABASE_URL": "synthetic", "AIVEN_CA_CERT": "synthetic", "CLOUDTIX_STORAGE_SCOPE": "a" * 64,
                "NEXTAUTH_URL": "https://dashboard.example.test", "PORT": "27001", "CUSTOM_BOT_ENCRYPTION_KEY": "Synthetic-host-custom-key-V8q1xD5mL2nJ9rB0tS3aP6"}

    def test_platform_environment_and_secrets_are_preserved(self):
        values = self.values() | {"RAILWAY_ENVIRONMENT_ID": "old", "RAILWAY_SERVICE_ID": "old", "CUSTOM_BOT_WORKER": "true"}
        out = launcher.environment(values)
        self.assertEqual(out["TOKEN"], values["TOKEN"])
        self.assertEqual(out["CLOUDTIX_STORAGE_SCOPE"], "a" * 64)
        self.assertEqual(out["PORT"], "27001")
        self.assertEqual(out["API_ENABLED"], "true")
        self.assertEqual(out["ALLOW_KEYLESS_API"], "false")
        self.assertEqual(out["API_HOST"], "0.0.0.0")
        self.assertFalse(any(k.startswith("RAILWAY_") for k in out))
        self.assertNotIn("CUSTOM_BOT_WORKER", out)
        self.assertNotIn("CLOUDTIX_CUTOVER_APPROVED", out)

    def test_missing_secrets_do_not_print_values(self):
        values = self.values()
        values.pop("AIVEN_CA_CERT")
        with self.assertRaises(launcher.SetupError) as error:
            launcher.environment(values)
        self.assertIn("AIVEN_CA_CERT", str(error.exception))
        self.assertNotIn(values["TOKEN"], str(error.exception))

    def test_reject_insecure_urls_and_invalid_scope_port(self):
        for key, value in [("NEXTAUTH_URL", "http://example.test"), ("NEXTAUTH_URL", "https://u:p@example.test"),
                           ("NEXTAUTH_URL", "https://example.test/callback"), ("PORT", "8080;evil"),
                           ("PORT", "80"), ("CLOUDTIX_STORAGE_SCOPE", "a"), ("OWNER_IDS", "guess")]:
            with self.subTest(key=key, value=value), self.assertRaises(launcher.SetupError):
                launcher.environment(self.values() | {key: value})

    def test_real_voice_dependencies_exist(self):
        launcher.runtime_check()

    def test_normal_child_exit_no_restart(self):
        self.assertEqual(launcher.run_child([sys.executable, "-c", "raise SystemExit(7)"], cwd=ROOT, env=dict(os.environ)), 7)

    def test_stop_allows_cleanup_longer_than_inflight_poll(self):
        code = "import signal,time,sys; signal.signal(signal.SIGTERM,lambda *_:(time.sleep(.7),sys.exit(0))); print('ready',flush=True); time.sleep(20)"
        timer = threading.Timer(1, lambda: os.kill(os.getpid(), signal.SIGTERM))
        started = time.monotonic()
        timer.start()
        try:
            self.assertEqual(launcher.run_child([sys.executable, "-c", code], cwd=ROOT, env=dict(os.environ)), 0)
            self.assertGreater(time.monotonic() - started, 1.6)
        finally:
            timer.cancel(); timer.join()

    def test_cutover_is_not_implicitly_enabled(self):
        with patch.dict(os.environ, self.values(), clear=True), patch.object(sys, "argv", ["bootstrap.py", "--start"]):
            with patch.object(launcher, "runtime_check"), self.assertRaisesRegex(launcher.SetupError, "nicht freigegeben"):
                launcher.main()

    def test_private_env_file_loaded_before_validation_panel_values_win(self):
        values = self.values()
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)
            (path / ".env").write_text('TOKEN="file-only-synthetic"\nPORT=27002\n')
            with patch.dict(os.environ, values, clear=True), patch.object(launcher, "ROOT", path), patch.object(sys, "argv", ["bootstrap.py", "--check"]), patch.object(launcher, "runtime_check"):
                self.assertEqual(launcher.main(), 0)
                self.assertEqual(os.environ["TOKEN"], values["TOKEN"])
                self.assertEqual(os.environ["PORT"], "27001")

    def test_shutdown_closes_orphaned_sqlite_worker_without_committing(self):
        import asyncio
        import aiosqlite
        from hosted_lifecycle import track_sqlite_connections
        async def run():
            cleanup = track_sqlite_connections()
            with tempfile.TemporaryDirectory() as directory:
                path = str(Path(directory) / "synthetic.db")
                connection = await aiosqlite.connect(path)
                await connection.execute("CREATE TABLE fixture(value TEXT)")
                await connection.commit()
                await connection.execute("INSERT INTO fixture VALUES ('uncommitted')")
                await cleanup()
                self.assertIsNone(connection._connection)
                import sqlite3
                with sqlite3.connect(path) as check:
                    self.assertEqual(check.execute("SELECT count(*) FROM fixture").fetchone(), (0,))
        asyncio.run(run())

    def test_background_tasks_end_before_database_cleanup(self):
        import asyncio
        from hosted_lifecycle import run_with_shutdown
        async def run():
            stopped = asyncio.Event()
            async def background():
                try:
                    await asyncio.Event().wait()
                finally:
                    stopped.set()
            async def operation():
                asyncio.create_task(background())
                await asyncio.sleep(0)
            async def drain(): pass
            async def cleanup(): self.assertTrue(stopped.is_set())
            await run_with_shutdown(operation, drain, cleanup)
        asyncio.run(run())

    def test_presence_survives_missing_first_heartbeat(self):
        import asyncio
        from types import SimpleNamespace
        import discord
        import importlib
        module = importlib.import_module('core.universitybot')
        async def run():
            for value, expected in [(float('nan'), '—ms'), (float('inf'), '—ms'), (.125, '125ms')]:
                fake = SimpleNamespace(wait_until_ready=AsyncMock(), status_index=0, latency=value, shard_count=1,
                    _connection=SimpleNamespace(guilds=[SimpleNamespace(id=111111111111111111,member_count=50,channels=[])]),
                    change_presence=AsyncMock(), PRESENCE_STATUS=discord.Status.dnd)
                with patch.object(module, 'getConfig', AsyncMock(return_value={'prefix':'>'})):
                    await module.universitybot.status_task.coro(fake)
                self.assertTrue(any('Ping: '+expected in text for _,text in fake.status_list))
                fake.change_presence.assert_awaited_once()
        asyncio.run(run())


if __name__ == "__main__":
    unittest.main()
