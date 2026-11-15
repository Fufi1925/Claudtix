# © 2026 CloudTIX Devs — All Rights Reserved

import discord
from utils import nuke_alert, partner_bot, nuke_guard, nuke_thresholds
from discord.ext import commands
import aiosqlite
import asyncio
import datetime
import pytz

class AntiWebhookUpdate(commands.Cog):
    ALERT_ACTION = "webhook_update"

    def __init__(self, bot):
        self.bot = bot
        self.event_limits = {}
        self.cooldowns = {}

    async def fetch_audit_logs(self, guild, action, target_id, advanced=False):
        if advanced:
            return await nuke_thresholds.audit_entry(guild, action, 'mngweb', channel_id=target_id)
        try:
            now = datetime.datetime.now(pytz.utc)
            logs = [entry async for entry in guild.audit_logs(action=action, limit=1)]
            for entry in logs:
                if target_id in nuke_thresholds.webhook_channels(entry):
                    difference = (now - entry.created_at).total_seconds() * 1000
                    if difference < 3600000:  # Only consider entries from the last hour
                        return entry
        except Exception:
            return None
        return None

    def can_fetch_audit(self, guild_id, event_name, max_requests=6, interval=10, cooldown_duration=300):
        return nuke_thresholds.audit_budget(self, guild_id, event_name, max_requests, interval, cooldown_duration)

    async def is_blacklisted_guild(self, guild_id):
        async with aiosqlite.connect('db/block.db') as block_db:
            cursor = await block_db.execute("SELECT 1 FROM guild_blacklist WHERE guild_id = ?", (str(guild_id),))
            return await cursor.fetchone() is not None

    @commands.Cog.listener()
    async def on_webhooks_update(self, channel):
        guild = channel.guild
        if await self.is_blacklisted_guild(guild.id):
            return

        async with aiosqlite.connect('db/anti.db') as db:
            async with db.execute("SELECT status FROM antinuke WHERE guild_id = ?", (guild.id,)) as cursor:
                antinuke_status = await cursor.fetchone()

            if not antinuke_status or not antinuke_status[0]:
                return

            if not await nuke_guard.action_enabled(guild.id, "mngweb"):
                return
            threshold = await nuke_thresholds.get(guild.id, "mngweb")

        if not threshold["advanced"] and not self.can_fetch_audit(guild.id, 'webhook_update'):
            return

        entry = await self.fetch_audit_logs(guild, discord.AuditLogAction.webhook_update, channel.id, advanced=threshold["advanced"])
        if entry is None:
            return

        executor = entry.user

        if nuke_guard.should_skip(guild, executor, self.bot.user.id):
            return

        async with aiosqlite.connect('db/anti.db') as db:
            async with db.execute("SELECT mngweb FROM whitelisted_users WHERE guild_id = ? AND user_id = ?", 
                                  (guild.id, executor.id)) as cursor:
                whitelist_status = await cursor.fetchone()

            if whitelist_status and whitelist_status[0]:
                return

            async with db.execute("SELECT owner_id FROM extraowners WHERE guild_id = ? AND owner_id = ?", 
                                  (guild.id, executor.id)) as cursor:
                extra_owner_status = await cursor.fetchone()

            if extra_owner_status and extra_owner_status[0]:
                return

            try:
                if not nuke_thresholds.reached(guild.id, "mngweb", executor.id, settings=threshold, event_id=getattr(entry, "id", None), created_at=getattr(entry, "created_at", None)):
                    return

                await self.ban_executor_and_delete_webhook(guild, executor, entry.target)
                await asyncio.sleep(3)
            except Exception:
                return

    async def ban_executor_and_delete_webhook(self, guild, executor, webhook):
        banned = False
        retries = 3
        while retries > 0:
            try:
                await guild.ban(executor, reason="Webhook Update | Unwhitelisted User")
                banned = True
                if webhook:
                    await webhook.delete(reason="Webhook updated by unwhitelisted user")
                await nuke_alert.handle_stopped(
                    self.bot, guild, "webhook_update", executor=executor,
                )
                return
            except discord.Forbidden:
                await nuke_alert.handle_partial(
                    self.bot, guild, "webhook_update", executor=executor,
                    repaired=banned,
                )
                return
            except discord.HTTPException as e:
                if e.status == 429:
                    retry_after = e.response.headers.get('Retry-After')
                    if retry_after:
                        await asyncio.sleep(float(retry_after))
                else:
                    return
            except discord.errors.RateLimited as e:
                await asyncio.sleep(e.retry_after)
                retries -= 1
            except Exception:
                return

            retries -= 1
