# © 2026 CloudTIX Devs — All Rights Reserved

import discord
from utils import nuke_alert, partner_bot, nuke_guard, nuke_thresholds
from discord.ext import commands
import aiosqlite
import asyncio
import datetime
import pytz

class AntiBan(commands.Cog):
    ALERT_ACTION = "ban"

    def __init__(self, bot):
        self.bot = bot
        self.event_limits = {}
        self.cooldowns = {}

    def can_fetch_audit(self, guild_id, event_name, max_requests=5, interval=10, cooldown_duration=300):
        return nuke_thresholds.audit_budget(self, guild_id, event_name, max_requests, interval, cooldown_duration)

    async def fetch_audit_logs(self, guild, action, target_id, advanced=False):
        if advanced:
            return await nuke_thresholds.audit_entry(guild, action, 'ban', target_id=target_id)
        if not guild.me.guild_permissions.ban_members:
            await nuke_alert.handle_blind(self.bot, guild, self.ALERT_ACTION)
            return None
        try:
            async for entry in guild.audit_logs(action=action, limit=1):
                if entry.target.id == target_id:
                    now = datetime.datetime.now(pytz.utc)
                    if (now - entry.created_at).total_seconds() * 1000 >= 3600000:
                        return None
                    return entry
        except Exception:
            pass
        return None

    @commands.Cog.listener()
    async def on_member_ban(self, guild, user):
        async with aiosqlite.connect('db/anti.db') as db:
            async with db.execute("SELECT status FROM antinuke WHERE guild_id = ?", (guild.id,)) as cursor:
                antinuke_status = await cursor.fetchone()
            if not antinuke_status or not antinuke_status[0]:
                return

            if not await nuke_guard.action_enabled(guild.id, "ban"):
                return
            threshold = await nuke_thresholds.get(guild.id, "ban")

            if not threshold["advanced"] and not self.can_fetch_audit(guild.id, "member_ban"):
                return

            entry = await self.fetch_audit_logs(guild, discord.AuditLogAction.ban, user.id, advanced=threshold["advanced"])
            if not entry:
                return

            executor = entry.user
            if nuke_guard.should_skip(guild, executor, self.bot.user.id):
                return

            async with db.execute("SELECT ban FROM whitelisted_users WHERE guild_id = ? AND user_id = ?", (guild.id, executor.id)) as cursor:
                whitelist_status = await cursor.fetchone()
            if whitelist_status and whitelist_status[0]:
                return

            if not nuke_thresholds.reached(guild.id, "ban", executor.id, settings=threshold, event_id=getattr(entry, "id", None), created_at=getattr(entry, "created_at", None)):
                return

            await self.ban_executor(guild, executor, user)

    async def ban_executor(self, guild, executor, user, retries=3):
        while retries > 0:
            try:
                await guild.ban(executor, reason="Member Ban | Unwhitelisted User")
                await guild.unban(user, reason="Reverting ban by unwhitelisted user")
                await nuke_alert.handle_stopped(
                    self.bot, guild, "ban", executor=executor,
                    clean=False,
                )
                return
            except discord.Forbidden:
                await nuke_alert.handle_partial(
                    self.bot, guild, "ban", executor=executor,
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
                        break
            except Exception:
                return

        retries = 3 
        while retries > 0:
            try:
                await guild.unban(user, reason="Reverting ban by unwhitelisted user")
                return
            except discord.Forbidden:
                await nuke_alert.handle_forbidden(
                    self.bot, guild, "ban", executor=executor,
                )
                return
            except discord.HTTPException as e:
                if e.status == 429:
                    retry_after = e.response.headers.get('Retry-After')
                    if retry_after:
                        await asyncio.sleep(float(retry_after))
                        retries -= 1
                    else:
                        break
            except Exception:
                return

