"""Webhook credentials are delivered privately or rolled back, never echoed."""
import logging
import re
import discord

log = logging.getLogger(__name__)


def allowed(ctx):
    from utils.owner_commands import is_owner_actor
    return bool(ctx.guild is not None and (is_owner_actor(ctx.author) or getattr(ctx.author.guild_permissions, 'administrator', False)))


async def notice(ctx, text):
    return await ctx.send(text, allowed_mentions=discord.AllowedMentions.none())


async def create(ctx, name):
    if not allowed(ctx):
        return await notice(ctx, 'Only server administrators may manage webhooks.')
    if not isinstance(name, str) or not 1 <= len(name.strip()) <= 80 or re.search(r'https?://', name, re.I):
        return await notice(ctx, 'Provide a webhook name of 1–80 characters, without URLs.')
    webhook = None
    try:
        webhook = await ctx.channel.create_webhook(name=name.strip(), reason=f'Administrator {ctx.author.id}')
        await ctx.author.send('Private webhook URL (keep it secret):\n' + webhook.url,
                              allowed_mentions=discord.AllowedMentions.none())
    except Exception as error:
        rolled_back = False
        if webhook is not None:
            try:
                await webhook.delete(reason='Private credential delivery failed; rollback')
                rolled_back = True
            except Exception:
                log.warning('Webhook rollback needs administrator attention: id=%s', webhook.id)
        log.warning('Webhook creation/private delivery failed (%s)', type(error).__name__)
        if webhook is None or rolled_back:
            return await notice(ctx, 'The webhook could not be delivered privately. No new usable webhook was left behind.')
        return await notice(ctx, f'Private delivery failed. Remove webhook ID {webhook.id} with delete_hook; no URL is published here.')
    await notice(ctx, 'Webhook created. Its secret URL was sent only to your DMs.')


async def delete(ctx, webhook_id):
    if not allowed(ctx):
        return await notice(ctx, 'Only server administrators may manage webhooks.')
    if not isinstance(webhook_id, str) or not re.fullmatch(r'[1-9][0-9]{0,19}', webhook_id) or int(webhook_id) >= 2**64:
        # Do not echo or use a URL accidentally pasted in an old command form.
        if 'http' in str(webhook_id).lower():
            try:
                await ctx.message.delete()
            except Exception:
                pass
        return await notice(ctx, 'Use delete_hook WEBHOOK-ID from list_hooks. Never post a secret URL.')
    try:
        hooks = await ctx.channel.webhooks()
        hook = next((item for item in hooks if item.id == int(webhook_id)), None)
        if hook is None or getattr(hook, 'guild_id', ctx.guild.id) != ctx.guild.id:
            return await notice(ctx, 'Webhook not found in this server channel.')
        await hook.delete(reason=f'Administrator {ctx.author.id}')
    except Exception as error:
        log.warning('Webhook deletion failed (%s)', type(error).__name__)
        return await notice(ctx, 'Webhook deletion failed. Check Manage Webhooks permission.')
    return await notice(ctx, 'Webhook deleted.')
