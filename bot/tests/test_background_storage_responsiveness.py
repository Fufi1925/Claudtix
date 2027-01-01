"""Ready-time polling must not perform synchronous storage work on Discord."""
import asyncio
import os
from pathlib import Path
import sqlite3
import sys
import tempfile
import threading
import time
from types import SimpleNamespace
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ['PYTHON_DOTENV_DISABLED'] = '1'


class BackgroundStorageTests(unittest.IsolatedAsyncioTestCase):
    async def test_slow_privacy_backup_trial_and_jail_polls_preserve_heartbeat(self):
        from api.routes import privacy
        from cogs.commands.backup_auto import BackupAuto
        from cogs.commands.premium import Premium
        from cogs.commands.jail import Jail
        from utils import guild_backup, jail_store, premium_trial
        owner_thread = threading.get_ident()
        storage_threads, messages = [], []
        def slow(result):
            def call(*args, **kwargs):
                storage_threads.append(threading.get_ident())
                time.sleep(.06)
                return result
            return call
        async def dm(*args):
            self.assertEqual(threading.get_ident(), owner_thread)
            messages.append(args)
            return True
        backup = BackupAuto.__new__(BackupAuto)
        premium = Premium.__new__(Premium)
        jail = Jail(SimpleNamespace(get_guild=lambda _: None))
        ticks = []
        async def ticker():
            while True:
                ticks.append(time.monotonic())
                await asyncio.sleep(.005)
        with patch.object(privacy.store, 'pending_notifications', side_effect=slow([{'id':'request','user_id':'123','username':'test'}])), \
                patch.object(privacy.store, 'finish_notification', side_effect=slow(None)) as finish, \
                patch.object(privacy, '_dm', side_effect=dm), \
                patch.object(guild_backup, 'auto_faellige', side_effect=slow([])), \
                patch.object(premium_trial, 'due_for_expiry_dm', side_effect=slow([])), \
                patch.object(jail_store, 'snapshot', side_effect=slow(({}, {}))), \
                patch.object(jail_store, 'purge_history', side_effect=slow(0)):
            tick_task = asyncio.create_task(ticker())
            try:
                results = await asyncio.gather(privacy.notify_pending(object()), BackupAuto.durchlauf.coro(backup),
                    premium._notify_expired_trials(), jail.check())
            finally:
                tick_task.cancel()
                await asyncio.gather(tick_task, return_exceptions=True)
            self.assertEqual(results[0], 1)
            finish.assert_called_once_with('request', True)
            self.assertEqual(len(messages), 1)
            self.assertTrue(all(thread != owner_thread for thread in storage_threads))
            self.assertGreater(len(ticks), 10)
            self.assertLess(max(b-a for a,b in zip(ticks,ticks[1:])), .1)

    async def test_failed_trial_dm_is_marked_and_never_runs_storage_on_loop(self):
        from cogs.commands.premium import Premium
        from utils import premium_trial
        owner_thread = threading.get_ident()
        premium = Premium.__new__(Premium)
        premium.bot = SimpleNamespace(get_user=lambda _: None)
        async def unavailable(*args):
            raise RuntimeError('Local simulated Discord outage')
        premium.bot.fetch_user = unavailable
        marked = []
        def mark(user_id):
            self.assertNotEqual(threading.get_ident(), owner_thread)
            marked.append(user_id)
        with patch.object(premium_trial, 'due_for_expiry_dm', return_value=[{'user_id':'123'}]), \
                patch.object(premium_trial, 'mark_dm_sent', side_effect=mark):
            await premium._notify_expired_trials()
        self.assertEqual(marked, ['123'])

    async def test_parallel_jail_saves_keep_every_server_and_field(self):
        from utils import jail_store
        with tempfile.TemporaryDirectory() as folder, patch.object(jail_store, 'DB_PATH', os.path.join(folder, 'jail.db')):
            await asyncio.gather(*(asyncio.to_thread(jail_store.save_settings, gid, {field: gid + 100})
                                   for gid in range(1, 8) for field in ('jail_role', 'log_channel')))
            settings, _ = await asyncio.to_thread(jail_store.snapshot)
            self.assertEqual({gid: (row['jail_role'], row['log_channel']) for gid, row in settings.items()},
                             {gid: (gid + 100, gid + 100) for gid in range(1, 8)})


class SchemaTests(unittest.TestCase):
    def test_parallel_erasure_requests_keep_one_open_request(self):
        from concurrent.futures import ThreadPoolExecutor
        from utils import privacy_erasure
        with tempfile.TemporaryDirectory() as directory, \
                patch.object(privacy_erasure, 'DB_PATH', str(Path(directory)/'privacy.db')), \
                patch.object(privacy_erasure, '_schema_key', None):
            with ThreadPoolExecutor(max_workers=4) as executor:
                rows = list(executor.map(lambda _: privacy_erasure.create_request('123', 'test'), range(8)))
            self.assertEqual(len({row['id'] for row in rows}), 1)

    def test_polling_schemas_initialize_once_under_concurrency(self):
        from concurrent.futures import ThreadPoolExecutor
        from utils import privacy_erasure, premium_trial, guild_backup
        for module in (privacy_erasure, premium_trial, guild_backup):
            with self.subTest(module=module.__name__), tempfile.TemporaryDirectory() as directory, \
                    patch.object(module, 'DB_PATH', str(Path(directory)/'test.db')), \
                    patch.object(module, '_schema_key', None), \
                    patch.object(module, '_initialize', wraps=module._initialize) as initialize:
                with ThreadPoolExecutor(max_workers=4) as executor:
                    list(executor.map(lambda _: module.ensure(), range(8)))
                self.assertEqual(initialize.call_count, 1)


if __name__ == '__main__':
    unittest.main()
