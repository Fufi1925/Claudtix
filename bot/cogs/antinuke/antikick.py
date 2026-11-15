# © 2026 CloudTIX Devs — All Rights Reserved

import discord
from utils import nuke_alert, partner_bot, nuke_guard, nuke_thresholds
from discord.ext import commands
import aiosqlite
import asyncio
import datetime
import pytz

class AntiKick(commands.Cog):
    ALERT_ACTION = "kick"

    def __init__(self, bot):
        self.bot = bot
        self.event_limits = {}
        self.cooldowns = {}

    async def is_blacklisted_guild(self, guild_id):
        async with aiosqlite.connect('db/block.db') as block_db:
            cursor = await block_db.execute("SELECT 1 FROM guild_blacklist WHERE guild_id = ?", (str(guild_id),))
            return await cursor.fetchone() is not None

    async def fetch_audit_logs(self, guild, action, target_id, advanced=False):
        if advanced:
            return await nuke_thresholds.audit_entry(guild, action, 'kick', target_id=target_id)
        if not guild.me.guild_permissions.ban_members:
            await nuke_alert.handle_blind(self.bot, guild, self.ALERT_ACTION)
            return None
        try:
            async for entry in guild.audit_logs(action=action, limit=1):
                if entry.target.id == target_id:
                    now = datetime.datetime.now(pytz.utc)
                    created_at = entry.created_at
                    difference = (now - created_at).total_seconds() * 1000
                    if difference >= 3600000:
                        return None
                    return entry
        except Exception:
            pass
        return None

    def can_fetch_audit(self, guild_id, event_name, max_requests=6, interval=10, cooldown_duration=300):
        return nuke_thresholds.audit_budget(self, guild_id, event_name, max_requests, interval, cooldown_duration)

    @commands.Cog.listener()
    async def on_member_remove(self, member):
        if await self.is_blacklisted_guild(member.guild.id):
            return

        async with aiosqlite.connect('db/anti.db') as db:
            async with db.execute("SELECT status FROM antinuke WHERE guild_id = ?", (member.guild.id,)) as cursor:
                antinuke_status = await cursor.fetchone()
            if not antinuke_status or not antinuke_status[0]:
                return

            if not await nuke_guard.action_enabled(member.guild.id, "kick"):
                return
            threshold = await nuke_thresholds.get(member.guild.id, "kick")

        if not threshold["advanced"] and not self.can_fetch_audit(member.guild.id, 'kick'):
            return

        log_entry = await self.fetch_audit_logs(member.guild, discord.AuditLogAction.kick, member.id, advanced=threshold["advanced"])
        if log_entry is None:
            return

        executor = log_entry.user
        if nuke_guard.should_skip(member.guild, executor, self.bot.user.id):
            return

        async with aiosqlite.connect('db/anti.db') as db:
            async with db.execute("SELECT owner_id FROM extraowners WHERE guild_id = ? AND owner_id = ?", 
                                  (member.guild.id, executor.id)) as cursor:
                extraowner_status = await cursor.fetchone()
            if extraowner_status:
                return

            async with db.execute("SELECT kick FROM whitelisted_users WHERE guild_id = ? AND user_id = ?", 
                                  (member.guild.id, executor.id)) as cursor:
                whitelist_status = await cursor.fetchone()
            if whitelist_status and whitelist_status[0]:
                return

        if not nuke_thresholds.reached(member.guild.id, "kick", executor.id, settings=threshold, event_id=getattr(log_entry, "id", None), created_at=getattr(log_entry, "created_at", None)):
            return

        await self.ban_executor(member.guild, executor)
        await asyncio.sleep(2)

    async def ban_executor(self, guild, executor):
        retries = 3
        while retries > 0:
            try:
                await guild.ban(executor, reason="Member Kick | Unwhitelisted User")
                await nuke_alert.handle_stopped(
                    self.bot, guild, "kick", executor=executor,
                    clean=False,
                )
                return
            except discord.Forbidden:
                await nuke_alert.handle_partial(
                    self.bot, guild, "kick", executor=executor,
                    repaired=False,
                )
                return
            except discord.HTTPException as e:
                if e.status == 429:
                    retry_after = e.response.headers.get('Retry-After')
                    if retry_after:
                        await asyncio.sleep(float(retry_after))
                        retries -= 1
                else:
                    return
            except discord.errors.RateLimited as e:
                await asyncio.sleep(e.retry_after)
                retries -= 1
            except Exception:
                return
        return
