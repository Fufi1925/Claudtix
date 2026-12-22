import json
from types import SimpleNamespace as NS
import unittest
from unittest.mock import AsyncMock, patch

import discord
from discord.http import handle_message_parameters
from utils import advertising_banner, guild_welcome as welcome


class GuildWelcome(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.guild = NS(id=123, me=object(), default_role=object(), text_channels=[],
                        system_channel=None, chunked=True, members=[None]*20)

    def channel(self, size, public=True, attach=True, send=True):
        channel = NS(position=len(self.guild.text_channels), name="chat",
                     is_news=lambda: False, is_nsfw=lambda: False, send=AsyncMock(),
                     members=[NS(bot=False)]*size)
        channel.permissions_for = lambda who: NS(
            view_channel=public or who is self.guild.me, send_messages=send, attach_files=attach)
        self.guild.text_channels.append(channel)
        return channel

    async def test_widest_public_channel_only_and_real_v2_payload(self):
        private = self.channel(20, public=False)
        self.guild.system_channel = self.channel(4)
        target = self.channel(16)
        with patch.object(welcome.links, 'support_url', return_value='https://discord.gg/example'):
            await welcome.send_welcome(self.guild)
        private.send.assert_not_awaited()
        self.guild.system_channel.send.assert_not_awaited()
        target.send.assert_awaited_once()
        opts = target.send.await_args.kwargs
        self.assertEqual(opts['allowed_mentions'].to_dict()['parse'], [])
        self.assertEqual([f.filename for f in opts['files']], list(welcome.MEDIA))
        with handle_message_parameters(view=opts['view'], files=[discord.File(welcome.ASSETS/name)
                                                                for name in welcome.MEDIA]) as packet:
            data = json.loads(packet.multipart[0]['value'])
            self.assertTrue(data['flags'] & 32768)
            self.assertIsNone(data['components'][0]['accent_color'])
            body = json.dumps(data)
            self.assertIn('/dashboard/guild/123', body)
            self.assertIn('https://discord.gg/example', body)
            self.assertEqual(body.count('attachment://'), 3)
            self.assertEqual(len(data['components']), 3)
            self.assertEqual(body.count('"type": 2,'), 5)
            for route in ('/commands', '/docs', '/status'):
                self.assertIn(route, body)
            stripped = advertising_banner.without_banner(dict(files=packet.files, form=packet.multipart))
            self.assertNotIn('attachment://', json.dumps(stripped['json']))
            self.assertIn('Open dashboard', json.dumps(stripped['json']))

    async def test_classic_is_preserved(self):
        with patch.object(welcome, 'USE_EXTENDED_WELCOME', False):
            rows = welcome.introduction(123, True).to_components()
        self.assertEqual(len(rows), 1)
        self.assertEqual(json.dumps(rows).count('attachment://'), 2)
        self.assertNotIn('join-contact', json.dumps(rows))

    async def test_no_upload_permission_or_full_member_cache(self):
        self.guild.chunked = False
        self.guild.system_channel = self.channel(3, attach=False)
        await welcome.send_welcome(self.guild)
        opts = self.guild.system_channel.send.await_args.kwargs
        self.assertEqual(opts['files'], [])
        self.assertNotIn('attachment://', json.dumps(opts['view'].to_components()))

    async def test_no_private_fallback(self):
        self.channel(4, public=False)
        self.channel(5, send=False)
        await welcome.send_welcome(self.guild)
        for channel in self.guild.text_channels:
            channel.send.assert_not_awaited()

    async def test_deleted_channel_falls_back(self):
        first, second = self.channel(10), self.channel(5)
        first.send.side_effect = discord.NotFound(NS(status=404, reason='deleted'), 'deleted')
        await welcome.send_welcome(self.guild)
        second.send.assert_awaited_once()

    async def test_real_join_event_without_invite_or_log_permissions(self):
        from cogs.events import feature_enforcement as events
        from utils import custom_bots
        target = self.channel(12)
        cog = events.FeatureEnforcement(NS())
        with patch.object(events.flags, 'is_enabled', return_value=False), patch.object(custom_bots, 'WORKER', False):
            await cog.on_guild_join(self.guild)
        target.send.assert_awaited_once()

    async def test_join_guard_rejects_before_welcome(self):
        from cogs.events import feature_enforcement as events
        target = self.channel(12)
        cog = events.FeatureEnforcement(NS())
        self.guild.name = 'Example'
        self.guild.leave = AsyncMock()
        with patch.object(events.flags, 'is_enabled', return_value=True), patch.object(
            cog, '_screen_guild', AsyncMock(return_value='blocked')
        ), patch.object(events.audit, 'log_action', AsyncMock()):
            await cog.on_guild_join(self.guild)
        self.guild.leave.assert_awaited_once()
        target.send.assert_not_awaited()
