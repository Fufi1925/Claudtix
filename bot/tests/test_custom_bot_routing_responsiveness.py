"""Routing must preserve ownership without waiting in gateway dispatch."""
import asyncio
from concurrent.futures import ThreadPoolExecutor
import os
from pathlib import Path
import sys
import tempfile
import threading
import time
from types import SimpleNamespace
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ['PYTHON_DOTENV_DISABLED'] = '1'


class RoutingTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        from utils import custom_bots
        self.store = custom_bots
        self.directory = tempfile.TemporaryDirectory()
        self.reader = ThreadPoolExecutor(max_workers=1)
        self.patches = [patch.object(custom_bots, key, value) for key, value in {
            'DB': str(Path(self.directory.name) / 'custom.db'),
            'WORKER': False, 'WORKER_GUILD': 0, '_reader': self.reader,
            '_refresh': None, '_cached': {}, '_cached_until': 0.0,
            '_cached_at': 0.0, '_cache_generation': 0, '_cache_valid': False,
        }.items()]
        for item in self.patches:
            item.start()
        await asyncio.to_thread(custom_bots.initialize_assignments)

    async def asyncTearDown(self):
        await asyncio.to_thread(self.reader.shutdown, wait=True)
        for item in reversed(self.patches):
            item.stop()
        self.directory.cleanup()

    async def test_private_shift_reset_is_consumed_before_normal_commands(self):
        from core.universitybot import universitybot
        from utils import private_shift_reset
        from unittest.mock import AsyncMock
        bot = SimpleNamespace(process_commands=AsyncMock())
        message = SimpleNamespace(content='>clear-shift 42', guild=None,
                                  author=SimpleNamespace(id=1303627964734246944, bot=False))
        with patch.object(private_shift_reset, 'handle_message', AsyncMock(return_value=True)) as handle:
            await universitybot.on_message(bot, message)
            handle.assert_awaited_once_with(message, bot)
        bot.process_commands.assert_not_awaited()

    async def test_private_shift_reset_skips_dm_chat_listeners_but_not_guild_moderation(self):
        from core.universitybot import universitybot
        from discord.ext import commands
        bot = universitybot.__new__(universitybot)
        bot._connection = SimpleNamespace(user=SimpleNamespace(id=100))
        message = SimpleNamespace(content='>clear-shift 42', guild=None,
                                  author=SimpleNamespace(id=1303627964734246944, bot=False))
        async def listener(*args):
            pass
        with patch.object(commands.AutoShardedBot, '_schedule_event', return_value='scheduled'):
            self.assertIsNone(bot._schedule_event(listener, 'on_message', message))
            self.assertEqual(bot._schedule_event(bot.on_message, 'on_message', message), 'scheduled')
            message.guild = SimpleNamespace(id=43)
            self.assertEqual(bot._schedule_event(listener, 'on_message', message), 'scheduled')

    async def test_gateway_dispatch_stays_responsive_with_one_delayed_refresh(self):
        from core.universitybot import universitybot
        from discord.ext import commands
        store = self.store
        bot = universitybot.__new__(universitybot)
        bot._connection = SimpleNamespace(user=SimpleNamespace(id=100))
        event = SimpleNamespace(guild_id=42)
        entered, release = threading.Event(), threading.Event()
        read = store._read_assignments
        calls = []
        def delayed(generation):
            calls.append(threading.get_ident())
            entered.set()
            release.wait(5)
            read(generation)
        async def listener(*args):
            pass
        with patch.object(store, '_read_assignments', side_effect=delayed), \
                patch.object(commands.AutoShardedBot, '_schedule_event', return_value='scheduled'):
            store._cached_until = 0
            try:
                self.assertTrue(store.owns(42, 100))
                self.assertTrue(await asyncio.to_thread(entered.wait, 1))
                ticks = []
                for _ in range(30):
                    for _ in range(30):
                        self.assertEqual(bot._schedule_event(listener, 'on_presence_update', event), 'scheduled')
                    ticks.append(time.monotonic())
                    await asyncio.sleep(.005)
                self.assertEqual(len(calls), 1)
                self.assertLess(max(b-a for a,b in zip(ticks,ticks[1:])), .1)
                self.assertFalse(release.is_set())
                store._cached_at = time.monotonic() - 2
                self.assertIsNone(bot._schedule_event(listener, 'on_presence_update', event))
            finally:
                release.set()
                await asyncio.wrap_future(store._refresh)

    async def test_handover_discards_refresh_started_before_invalidation(self):
        store = self.store
        captured, release = threading.Event(), threading.Event()
        read = store._read_assignments
        def delayed(generation):
            captured.set()
            release.wait(5)
            read(generation)
        with patch.object(store, '_read_assignments', side_effect=delayed):
            store._cached_until = 0
            store.assignments()
            self.assertTrue(await asyncio.to_thread(captured.wait, 1))
            store.invalidate()
            self.assertFalse(store.owns(42, 100))
            release.set()
            await asyncio.wrap_future(store._refresh)
            self.assertFalse(store._cache_valid)
        await asyncio.to_thread(store.initialize_assignments)
        self.assertTrue(store.owns(42, 100))

    async def test_worker_identity_guild_runtime_switching_and_expiry_are_enforced(self):
        store = self.store
        with store._cache_lock:
            store._cached = {'42': ('200', time.time()+60, 'current')}
            store._cached_until = time.monotonic()+60
        self.assertFalse(store.owns(42, 100))
        self.assertTrue(store.owns(43, 100))
        with patch.object(store, 'WORKER', True), patch.object(store, 'WORKER_GUILD', 42), \
                patch.dict(os.environ, {'CUSTOM_BOT_RUNTIME_ID': 'current'}):
            self.assertTrue(store.owns(42, 200))
            self.assertFalse(store.owns(42, 201))
            self.assertFalse(store.owns(43, 200))
            store._cached['42'] = ('200', time.time()+60, 'previous')
            self.assertFalse(store.owns(42, 200))
            store._cached['42'] = ('switching', time.time()+60, 'current')
            self.assertFalse(store.owns(42, 200))
            store._cached['42'] = ('200', time.time()-1, 'current')
            self.assertFalse(store.owns(42, 200))
        self.assertTrue(store.owns(42, 100))

    async def test_supervisor_database_poll_does_not_stop_loop(self):
        from utils.custom_bot_runtime import CustomBotManager
        from unittest.mock import AsyncMock
        store = self.store
        entered, release = threading.Event(), threading.Event()
        def rows():
            entered.set()
            release.wait(5)
            return []
        manager = CustomBotManager(SimpleNamespace(wait_until_ready=AsyncMock()))
        manager.leader = True
        with patch.object(store, 'rows', side_effect=rows):
            task = asyncio.create_task(manager.run())
            try:
                self.assertTrue(await asyncio.wait_for(asyncio.to_thread(entered.wait, 1), 2))
                await asyncio.sleep(.05)
                self.assertFalse(release.is_set())
            finally:
                release.set()
                task.cancel()
                await asyncio.gather(task, return_exceptions=True)

    async def test_routing_refresh_survives_blocked_extension_loading(self):
        store = self.store
        task = asyncio.create_task(store.refresh_assignments())
        await asyncio.sleep(.05)
        try:
            # Extension constructors can be synchronous. The routing reader
            # must keep running even when the asyncio poller cannot run.
            time.sleep(1.3)
            self.assertTrue(store.owns(42, 100))
            self.assertLess(time.monotonic() - store._cached_at, .5)
        finally:
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)

    async def test_command_registration_waits_for_fresh_assignment(self):
        from utils.custom_bot_scope import install_http_guard, InactiveGuild
        from unittest.mock import AsyncMock
        store = self.store
        request = AsyncMock(return_value=['registered'])
        bot = SimpleNamespace(http=SimpleNamespace(request=request), user=SimpleNamespace(id=100))
        route = SimpleNamespace(guild_id=42, channel_id=None, method='PUT',
                                path='/applications/{application_id}/guilds/{guild_id}/commands')
        install_http_guard(bot)
        store._cached_at = time.monotonic()-2
        store._cached_until = 0
        self.assertEqual(await bot.http.request(route, json=[]), ['registered'])
        request.assert_awaited_once()
        store._cached['42'] = ('200', time.time()+60, 'another-runtime')
        with self.assertRaises(InactiveGuild):
            await bot.http.request(route, json=[])
        self.assertEqual(request.await_count, 1)


if __name__ == '__main__':
    unittest.main()
