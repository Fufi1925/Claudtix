"""Durable quotas, nonblocking message counts and independent admin reads."""
import ast
import asyncio
from collections import OrderedDict
from contextlib import contextmanager
import json
import os
from pathlib import Path
import sqlite3
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, Mock, patch

BOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BOT))


class UpdateTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.cwd = Path.cwd()
        self.environment = patch.dict(os.environ, {'PATH': os.defpath, 'PYTHON_DOTENV_DISABLED': '1', 'DATA_DIR': self.directory.name}, clear=True)
        self.environment.start()
        os.chdir(self.directory.name)
        Path('db').mkdir()

    async def asyncTearDown(self):
        os.chdir(self.cwd)
        self.environment.stop()
        self.directory.cleanup()

    async def test_counter_reservations_are_atomic_and_survive_new_schema_cache(self):
        from utils import server_stats_store as stats
        from utils.schema_once import SchemaOnce
        with patch.object(stats, '_schema', SchemaOnce()):
            values = await asyncio.gather(*(stats.reserve_rename(99, now=100) for _ in range(24)))
            self.assertEqual(sum(values), 2)
            with patch.object(stats, '_schema', SchemaOnce()):
                self.assertFalse(await stats.reserve_rename(99, now=101))
                self.assertTrue(await stats.reserve_rename(100, now=101))
                self.assertTrue(await stats.reserve_rename(99, now=711))

    async def test_legacy_global_counter_does_not_compete_with_configured_counter(self):
        from utils import server_stats_store as stats
        await stats.save(7, {'humans_enabled': True})
        await stats.set_channel(7, 'humans', 99)
        custom = SimpleNamespace(id=99, name='Custom label: 3', guild=SimpleNamespace(id=7), edit=AsyncMock())
        unchanged = SimpleNamespace(id=100, name='Users: 3', guild=SimpleNamespace(id=7), edit=AsyncMock())
        client = SimpleNamespace(wait_until_ready=AsyncMock(), is_closed=Mock(side_effect=[False, True]),
            _connection=SimpleNamespace(guilds=[SimpleNamespace(member_count=3)]), get_channel=lambda channel: custom if channel == 99 else unchanged)
        module = ast.parse((BOT / 'university_bot.py').read_text())
        function = next(node for node in module.body if isinstance(node, ast.AsyncFunctionDef) and node.name == 'update_stats')
        namespace = {'asyncio': asyncio, 'client': client, '_stats_channels': lambda: (99, 100),
            'bot_settings': SimpleNamespace(load=AsyncMock(), get_int=lambda *args: 600)}
        exec(compile(ast.Module(body=[function], type_ignores=[]), 'actual-update-stats', 'exec'), namespace)
        with patch.object(asyncio, 'sleep', AsyncMock()):
            await namespace['update_stats']()
        custom.edit.assert_not_awaited()
        unchanged.edit.assert_not_awaited()

    async def test_message_history_and_concurrent_increments_are_preserved(self):
        from utils import message_counts as counts
        from utils.schema_once import SchemaOnce
        with sqlite3.connect(counts.DB_PATH) as db:
            db.execute('CREATE TABLE messages(guild_id INTEGER,user_id INTEGER,date TEXT,count INTEGER)')
            db.execute("INSERT INTO messages VALUES(7,8,'2020-01-01',12)")
        with patch.object(counts, '_schema', SchemaOnce()):
            await asyncio.gather(*(counts.increment(7, 8, '2026-10-29') for _ in range(40)))
            self.assertEqual(await counts.summary(7, 8, '2026-10-29'), (52, 40, 26))
            self.assertEqual(await counts.summary(7, 9, '2026-10-29'), (0, 0, 0))
        with sqlite3.connect(counts.DB_PATH) as db:
            self.assertEqual(db.execute("SELECT count FROM messages WHERE date='2020-01-01'").fetchone()[0], 12)

    async def test_listener_reports_storage_outage_once_without_replaying_a_mutation(self):
        from cogs.commands.messages import Messages
        from utils import message_counts as counts
        from database import resilience
        from psycopg_pool import PoolTimeout
        cog = Messages(SimpleNamespace())
        message = SimpleNamespace(author=SimpleNamespace(bot=False, id=8), guild=SimpleNamespace(id=7))
        with patch.object(counts, 'increment', AsyncMock(side_effect=PoolTimeout('fixture'))) as increment, patch.object(resilience, 'report_unavailable') as report:
            await cog.on_message(message)
            increment.assert_awaited_once_with(7, 8)
            report.assert_called_once()
        with patch.object(counts, 'increment', AsyncMock(side_effect=RuntimeError('actual bug'))):
            with self.assertRaisesRegex(RuntimeError, 'actual bug'):
                await cog.on_message(message)

    async def test_shared_message_writers_are_paced_but_other_channels_are_independent(self):
        from utils import discord_updates as updates
        now = [0.0]
        original_sleep = asyncio.sleep
        async def advance(delay):
            now[0] += delay
            await original_sleep(0)
        events = []
        async def writer(channel):
            async with updates.message_update(channel):
                events.append((channel, now[0]))
                await original_sleep(0)
        with patch.object(updates, '_after', OrderedDict()), patch.object(updates, '_clock', side_effect=lambda: now[0]), patch.object(updates.asyncio, 'sleep', advance):
            await asyncio.gather(writer(1), writer(1), writer(2))
        first = [stamp for channel, stamp in events if channel == 1]
        other = next(stamp for channel, stamp in events if channel == 2)
        self.assertGreaterEqual(first[1] - first[0], 2.1)
        self.assertLess(other, first[1])

    async def test_admin_counts_are_fresh_and_real_storage_failures_never_become_zero(self):
        from utils import dashboard_reads as reads
        from database.resilience import StorageUnavailable
        with sqlite3.connect('db/premium_membership.db') as db:
            db.execute('CREATE TABLE premium_accounts(revoked INTEGER,lifetime INTEGER,expires_at INTEGER)')
            db.execute('INSERT INTO premium_accounts VALUES(0,1,0)')
        self.assertEqual((await asyncio.to_thread(reads.admin_counts, 0, 1000))['premium_active'], 1)
        with sqlite3.connect('db/premium_membership.db') as db:
            db.execute('UPDATE premium_accounts SET revoked=1')
        self.assertEqual((await asyncio.to_thread(reads.admin_counts, 0, 1000))['premium_active'], 0)
        with patch.object(reads, 'read_snapshots', side_effect=StorageUnavailable()):
            with self.assertRaises(StorageUnavailable):
                await asyncio.to_thread(reads.admin_counts, 0, 1000)

    def test_duplicate_auth_errors_are_summarized_but_server_bugs_remain_visible(self):
        from api.request_logging import RequestLogPolicy
        policy = RequestLogPolicy()
        logger = Mock()
        with patch('api.request_logging.time.monotonic', return_value=1):
            for _ in range(100):policy.emit(logger, 'GET', '/api/v1/admin/settings', 401, 50)
            policy.emit(logger, 'GET', '/api/v1/admin/settings', 403, 50)
            policy.emit(logger, 'GET', '/api/v1/admin/settings', 500, 50)
            policy.emit(logger, 'GET', '/api/v1/admin/settings', 500, 50)
        self.assertEqual(logger.warning.call_count, 4)
        with patch('api.request_logging.time.monotonic', return_value=32):
            policy.emit(logger, 'GET', '/api/v1/admin/settings', 401, 50)
        self.assertEqual(json.loads(logger.warning.call_args.args[0])['similar_http_errors_suppressed'], 99)


if __name__ == '__main__':unittest.main()
