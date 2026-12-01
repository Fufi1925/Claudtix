import os
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch

import discord


class VoiceRestartTests(unittest.IsolatedAsyncioTestCase):
    async def test_only_connected_channels_are_restored_once(self):
        from utils import voice_restart

        permissions = SimpleNamespace(view_channel=True, connect=True, speak=True)
        guild = SimpleNamespace(id=1, unavailable=False, me=object(), voice_client=None)
        channel = SimpleNamespace(id=2, guild=guild, connect=AsyncMock(),
                                  permissions_for=lambda member: permissions)
        guild.get_channel = lambda channel_id: channel if channel_id == 2 else None
        bot = SimpleNamespace(
            user=SimpleNamespace(id=3), get_cog=lambda name: None,
            get_guild=lambda guild_id: guild if guild_id == 1 else None,
            wait_until_ready=AsyncMock(),
            voice_clients=[
                SimpleNamespace(channel=channel, is_connected=lambda: True),
                SimpleNamespace(channel=channel, is_connected=lambda: False),
            ],
        )
        with tempfile.TemporaryDirectory() as directory:
            with patch.dict(os.environ, {"DATA_DIR": directory}), \
                    patch.object(discord, "VoiceChannel", SimpleNamespace), \
                    patch("utils.custom_bots.owns_async", new=AsyncMock(return_value=True)):
                voice_restart.save(bot)
                await voice_restart.restore(bot)
                await voice_restart.restore(bot)
                channel.connect.assert_awaited_once()


if __name__ == "__main__":
    unittest.main()
