"""Concurrency and Discord request budgets, without sending real messages."""
import asyncio
from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


class UpdateTests(unittest.IsolatedAsyncioTestCase):
    async def test_module_overview_shares_only_inflight_reads_and_recovers(self):
        from api.routes import guilds
        gate = asyncio.Event()
        async def load(*args):
            await gate.wait()
            return {'guild_id': str(args[0])}
        bot = object()
        with patch.object(guilds, '_get_module_status', AsyncMock(side_effect=load)) as read:
            calls = [asyncio.create_task(guilds.get_module_status(7, bot)) for _ in range(20)]
            await asyncio.sleep(0)
            await asyncio.sleep(0)
            self.assertEqual(read.await_count, 1)
            calls[0].cancel()
            gate.set()
            results = await asyncio.gather(*calls, return_exceptions=True)
            self.assertEqual(sum(isinstance(row, dict) for row in results), 19)
            await guilds.get_module_status(7, bot)
            await guilds.get_module_status(8, bot)
            self.assertEqual(read.await_count, 3)
        self.assertFalse(guilds._module_status_pending)

    async def test_counter_burst_uses_two_renames_per_channel_then_latest_value(self):
        from cogs.events import server_stats
        cog = server_stats.ServerStats.__new__(server_stats.ServerStats)
        perms = SimpleNamespace(view_channel=True, manage_channels=True)
        channel = SimpleNamespace(id=10, name='old', guild=SimpleNamespace(me=object()),
                                  permissions_for=lambda _: perms, edit=AsyncMock())
        from utils import server_stats_store as stats_store
        from utils.schema_once import SchemaOnce
        with tempfile.TemporaryDirectory() as directory, patch.object(stats_store, 'DB_PATH', str(Path(directory)/'stats.db')), patch.object(stats_store, '_schema', SchemaOnce()):
            with patch.object(server_stats.time, 'monotonic', return_value=100), patch.object(stats_store.time, 'time', return_value=100):
                for index in range(30):
                    await cog._rename_counter(channel, f'Members: {index}')
            self.assertEqual(channel.edit.await_count, 2)
            with patch.object(server_stats.time, 'monotonic', return_value=711), patch.object(stats_store.time, 'time', return_value=711):
                await cog._rename_counter(channel, 'Members: 99')
            self.assertEqual(channel.edit.await_count, 3)
            self.assertEqual(channel.edit.await_args.kwargs['name'], 'Members: 99')

    async def test_team_pages_ignore_timestamp_only_changes_but_apply_new_content(self):
        import aiosqlite
        from test_teamlist import Guild, Bot, GROUPS
        from utils import teamlist_render as render, teamlist_store as store
        guild = Guild()
        config = {**store.DEFAULTS, 'channel_id': '500', 'enabled': True, 'footer': 'Updated {updated}',
                  'sections': store.default_sections(), 'show_image': False}
        render._page_state.clear()
        from utils import discord_updates
        discord_updates._after.clear()
        with tempfile.TemporaryDirectory() as directory:
            async with aiosqlite.connect(str(Path(directory) / 'team.db')) as db:
                db.row_factory = aiosqlite.Row
                await store.ensure_schema(db)
                with patch.object(render.time, 'time', return_value=1000):
                    self.assertTrue((await render.publish(Bot(guild), guild, config, GROUPS, db))['ok'])
                count = len(guild.channel.sent)
                with patch.object(render.time, 'time', return_value=2000):
                    self.assertTrue((await render.publish(Bot(guild), guild, config, GROUPS, db))['ok'])
                self.assertEqual(len(guild.channel.sent), count)
                self.assertTrue(all(message.edits == 0 for message in guild.channel.messages.values()))
                guild.owner_role.members[0].display_name = 'Changed name'
                self.assertTrue((await render.publish(Bot(guild), guild, config, GROUPS, db))['ok'])
                self.assertEqual(len(guild.channel.sent), count)
                self.assertTrue(any(message.edits > 0 for message in guild.channel.messages.values()))
                self.assertTrue(all(mentions.to_dict()['parse'] == [] for mentions in guild.mentions))


if __name__ == '__main__': unittest.main()
