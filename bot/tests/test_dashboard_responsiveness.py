"""Regression checks for Discord and dashboard database contention."""
import asyncio
import threading
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from api.routes import guilds
from cogs.events.ticket_notify import TicketNotify
from utils import premium_membership


class Responsiveness(unittest.IsolatedAsyncioTestCase):
    async def test_message_lookup_off_gateway_thread(self):
        cog = object.__new__(TicketNotify)
        msg = SimpleNamespace(author=SimpleNamespace(bot=False), guild=True,
                              channel=SimpleNamespace(id=1))
        threads = []
        with patch.object(cog, '_ticket_row', side_effect=lambda _: threads.append(threading.get_ident())):
            await cog.on_message(msg)
        self.assertEqual(len(threads), 1)
        self.assertNotEqual(threads[0], threading.get_ident())

    async def test_only_overlapping_picker_reads_are_shared(self):
        bot = SimpleNamespace(guilds=[SimpleNamespace(
            id=123, name='Demo', icon=None, owner_id=4, member_count=1)])
        release = threading.Event()
        entered = asyncio.Event()
        loop = asyncio.get_running_loop()

        def statuses(ids):
            loop.call_soon_threadsafe(entered.set)
            if not release.wait(3):
                raise TimeoutError
            return {123: {}}

        with patch.object(premium_membership, 'guild_statuses', side_effect=statuses) as lookup:
            first = asyncio.create_task(guilds.list_guilds(bot))
            await asyncio.wait_for(entered.wait(), 2)
            second = asyncio.create_task(guilds.list_guilds(bot))
            await asyncio.sleep(0)
            release.set()
            self.assertEqual(await first, await second)
            self.assertEqual(lookup.call_count, 1)
            await guilds.list_guilds(bot)
            self.assertEqual(lookup.call_count, 2)

    async def test_server_picker_includes_cached_banner_when_present(self):
        guild = SimpleNamespace(id=123, name='Demo', icon=None, owner_id=4, member_count=1)
        bot = SimpleNamespace(guilds=[guild])
        with patch.object(premium_membership, 'guild_statuses', return_value={123: {}}):
            self.assertIsNone((await guilds.list_guilds(bot))[0].banner)
            guild.banner = SimpleNamespace(key='a_' + 'f' * 32)
            self.assertEqual((await guilds.list_guilds(bot))[0].banner, guild.banner.key)
