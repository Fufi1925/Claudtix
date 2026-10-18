"""Reproduce the PostgreSQL-reference crash and false startup watchdog exit."""
import asyncio
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, Mock, patch

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'bot'))
os.environ['PYTHON_DOTENV_DISABLED'] = '1'


class PublicUrlStartupTests(unittest.TestCase):
    def test_both_startup_url_steps_leave_postgres_references_untouched(self):
        snippets = re.findall(r"<<'PY'\n(.*?)\nPY", (ROOT / 'start.sh').read_text(), re.S)
        self.assertEqual(len(snippets), 2)
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            bot = root / 'bot'
            (bot / 'utils').mkdir(parents=True)
            (bot / 'utils' / 'links.py').write_bytes((ROOT / 'bot/utils/links.py').read_bytes())
            (bot / 'utils' / '__init__.py').write_text("raise AssertionError('Bot package imported during URL normalization')\n")
            (root / 'db').mkdir()
            reference = root / 'db/prefix.db'
            payload = b'CLOUDTIX_POSTGRESQL_REFERENCE_V1\n{"path":"db/prefix.db"}'
            reference.write_bytes(payload)
            env = {**os.environ, 'NEXTAUTH_URL': 'https://cloudtix.up.railway.app',
                   'DASHBOARD_URL': 'https://university-bot.up.railway.app/',
                   'CORS_ORIGINS': 'https://university-bot.up.railway.app,http://localhost:3000'}
            origin = subprocess.run([sys.executable, '-c', snippets[0],
                                     'https://cloudtix.up.railway.app/api/auth/callback/discord/', '', str(bot)],
                                    cwd=root, env=env, capture_output=True, text=True, timeout=10)
            self.assertEqual(origin.returncode, 0, origin.stderr)
            self.assertEqual(origin.stdout.strip(), env['NEXTAUTH_URL'])
            exports = subprocess.run([sys.executable, '-c', snippets[1], str(bot)],
                                     cwd=root, env=env, capture_output=True, text=True, timeout=10)
            self.assertEqual(exports.returncode, 0, exports.stderr)
            self.assertIn('DASHBOARD_URL=https://cloudtix.up.railway.app\n', exports.stdout)
            self.assertIn('CORS_ORIGINS=https://cloudtix.up.railway.app,http://localhost:3000', exports.stdout)
            self.assertEqual(reference.read_bytes(), payload)


class WatchdogStartupTests(unittest.TestCase):
    def test_heartbeat_runs_while_discord_is_not_ready(self):
        from utils import feature_services as services

        async def scenario():
            ready = asyncio.Event()
            bot = SimpleNamespace(wait_until_ready=ready.wait, is_closed=lambda: False)
            worker = services.FeatureServices(bot)
            heartbeats = 0
            tick = asyncio.Event()
            original = worker._heartbeat_loop

            async def heartbeat():
                nonlocal heartbeats
                await original()
                heartbeats += 1
                tick.set()

            worker._heartbeat_loop = heartbeat
            with patch.object(services, 'install_log_capture'):
                worker.start()
            tasks = list(worker._tasks)
            try:
                await asyncio.wait_for(tick.wait(), timeout=1)
                self.assertEqual(heartbeats, 1)
                self.assertFalse(ready.is_set())
                self.assertGreater(services.runtime.last_heartbeat_monotonic, 0)
                self.assertTrue(all(not task.done() for task in tasks))
            finally:
                worker.stop()
                await asyncio.gather(*tasks, return_exceptions=True)

        asyncio.run(scenario())

    def run_watchdog(self, *, next_tick, enabled=True):
        from utils import feature_services as services
        watcher = Mock()
        class StopWatching(Exception):
            pass
        with patch('threading.Thread', return_value=watcher) as thread, \
                patch.object(services.flags, 'is_enabled', return_value=enabled), \
                patch.object(services.time, 'monotonic', side_effect=[1000, next_tick]), \
                patch.object(services.time, 'time', return_value=10**12), \
                patch.object(services.time, 'sleep', side_effect=[None, StopWatching]), \
                patch.object(services.os, '_exit', side_effect=StopWatching) as exit_process:
            services.runtime.last_heartbeat_monotonic = 0
            services.start_deadlock_watchdog()
            target = thread.call_args.kwargs['target']
            with self.assertRaises(StopWatching):
                target()
            return exit_process.call_args

    def test_long_start_and_wall_clock_jump_do_not_trigger_restart(self):
        self.assertIsNone(self.run_watchdog(next_tick=1015))

    def test_real_event_loop_stall_still_exits(self):
        call = self.run_watchdog(next_tick=1091)
        self.assertEqual(call.args, (1,))

    def test_disabled_deadlock_restart_does_not_exit(self):
        self.assertIsNone(self.run_watchdog(next_tick=1091, enabled=False))


if __name__ == '__main__':
    unittest.main()
