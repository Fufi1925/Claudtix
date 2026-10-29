import logging
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import discord
from utils import webhook_admin


class WebhookSecurity(unittest.IsolatedAsyncioTestCase):
    def context(self, admin=True):
        hook = SimpleNamespace(id=42, guild_id=7, url='https://discord.com/api/webhooks/42/SYNTHETIC_PRIVATE_VALUE', delete=AsyncMock())
        ctx = SimpleNamespace(guild=SimpleNamespace(id=7), send=AsyncMock(), message=SimpleNamespace(delete=AsyncMock()),
            author=SimpleNamespace(id=123, guild_permissions=SimpleNamespace(administrator=admin), send=AsyncMock()),
            channel=SimpleNamespace(create_webhook=AsyncMock(return_value=hook), webhooks=AsyncMock(return_value=[hook])))
        return ctx, hook

    async def test_dm_failure_rolls_back_and_does_not_publish_secret(self):
        ctx, hook = self.context()
        ctx.author.send.side_effect = discord.Forbidden(SimpleNamespace(status=403, reason='fixture'), 'DM unavailable')
        with self.assertLogs(webhook_admin.log, logging.WARNING) as logs:
            await webhook_admin.create(ctx, 'Support')
        hook.delete.assert_awaited_once()
        self.assertNotIn(hook.url, str(ctx.send.await_args_list) + '\n'.join(logs.output))

    async def test_success_only_sends_url_privately(self):
        ctx, hook = self.context()
        await webhook_admin.create(ctx, 'Support')
        self.assertIn(hook.url, ctx.author.send.await_args.args[0])
        self.assertNotIn(hook.url, str(ctx.send.await_args_list))
        hook.delete.assert_not_awaited()

    async def test_regular_members_cannot_create_or_delete(self):
        ctx, hook = self.context(False)
        await webhook_admin.create(ctx, 'Support')
        await webhook_admin.delete(ctx, '42')
        ctx.channel.create_webhook.assert_not_awaited()
        ctx.channel.webhooks.assert_not_awaited()
        hook.delete.assert_not_awaited()

    async def test_delete_is_id_based_channel_bound_and_never_uses_pasted_urls(self):
        ctx, hook = self.context()
        await webhook_admin.delete(ctx, hook.url)
        ctx.message.delete.assert_awaited_once()
        hook.delete.assert_not_awaited()
        await webhook_admin.delete(ctx, '999')
        hook.delete.assert_not_awaited()
        hook.guild_id = 8
        await webhook_admin.delete(ctx, '42')
        hook.delete.assert_not_awaited()
        hook.guild_id = 7
        await webhook_admin.delete(ctx, '42')
        hook.delete.assert_awaited_once()
        self.assertNotIn(hook.url, str(ctx.send.await_args_list))


if __name__ == '__main__': unittest.main()
