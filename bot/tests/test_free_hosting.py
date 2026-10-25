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
    def values(self):
        return {"TOKEN": "synthetic-never-login", "OWNER_IDS": "111111111111111111", "DASHBOARD_API_KEY": "s" * 40,
                "AIVEN_DATABASE_URL": "synthetic", "AIVEN_CA_CERT": "synthetic", "CLOUDTIX_STORAGE_SCOPE": "a" * 64,
                "NEXTAUTH_URL": "https://dashboard.example.test", "PORT": "27001", "CUSTOM_BOT_ENCRYPTION_KEY": "keep-existing-value"}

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
