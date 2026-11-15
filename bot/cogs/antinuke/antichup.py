# © 2026 CloudTIX Devs — All Rights Reserved

import discord
from utils import nuke_alert, partner_bot, nuke_guard, nuke_thresholds
from discord.ext import commands
import aiosqlite
import asyncio
import datetime
import pytz

class AntiChannelUpdate(commands.Cog):
    ALERT_ACTION = "channel_update"

    def __init__(self, bot):
        self.bot = bot
        self.event_limits = {}
        self.cooldowns = {}

    def can_fetch_audit(self, guild_id, event_name, max_requests=5, interval=10, cooldown_duration=300):
        return nuke_thresholds.audit_budget(self, guild_id, event_name, max_requests, interval, cooldown_duration)

    async def fetch_audit_logs(self, guild, action, target_id, advanced=False):
        if advanced:
            return await nuke_thresholds.audit_entry(guild, action, 'chup', target_id=target_id)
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
    async def on_guild_channel_update(self, before, after):
        if nuke_alert.is_self_action(
            after.guild.id, getattr(after, "id", None)
        ):
            return

        guild = before.guild
        async with aiosqlite.connect('db/anti.db') as db:
            async with db.execute("SELECT status FROM antinuke WHERE guild_id = ?", (guild.id,)) as cursor:
                antinuke_status = await cursor.fetchone()
            if not antinuke_status or not antinuke_status[0]:
                return

            if not await nuke_guard.action_enabled(guild.id, "chup"):
                return
            threshold = await nuke_thresholds.get(guild.id, "chup")

            if not threshold["advanced"] and not self.can_fetch_audit(guild.id, "channel_update"):
                return

            logs = await self.fetch_audit_logs(guild, discord.AuditLogAction.channel_update, after.id, advanced=threshold["advanced"])
            if logs is None:
                return

            executor = logs.user
            if nuke_guard.should_skip(guild, executor, self.bot.user.id):
                return

            async with db.execute("SELECT owner_id FROM extraowners WHERE guild_id = ? AND owner_id = ?", (guild.id, executor.id)) as cursor:
                if await cursor.fetchone():
                    return

            async with db.execute("SELECT chup FROM whitelisted_users WHERE guild_id = ? AND user_id = ?", (guild.id, executor.id)) as cursor:
                whitelist_status = await cursor.fetchone()
            if whitelist_status and whitelist_status[0]:
                return

            if not nuke_thresholds.reached(guild.id, "chup", executor.id, settings=threshold, event_id=getattr(logs, "id", None), created_at=getattr(logs, "created_at", None)):
                return

            await self.revert_channel_update_and_ban(before, after, executor)
            await asyncio.sleep(3)

    async def revert_channel_update_and_ban(self, before, after, executor, retries=3):
        guild = after.guild
        repaired = False
        while retries > 0:
            try:
                await after.edit(
                    name=before.name,
                    topic=before.topic,
                    position=before.position,
                    nsfw=before.nsfw,
                    bitrate=before.bitrate if hasattr(before, 'bitrate') else None,
                    user_limit=before.user_limit if hasattr(before, 'user_limit') else None,
                    reason="Channel Update | Unwhitelisted User"
                )
                # The settings are back to what they were: undone.
                repaired = True
                break
            except discord.Forbidden:
                await nuke_alert.handle_forbidden(
                    self.bot, guild, "channel_update", executor=executor,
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

        if retries == 0:
            return

        retries = 3  
        while retries > 0:
            try:
                await before.guild.ban(executor, reason="Channel Update | Unwhitelisted User")
                # This module never reported success -- it only ever
                # spoke up on failure, so a handled attack was silent.
                await nuke_alert.handle_stopped(
                    self.bot, guild, "channel_update", executor=executor,
                )
                return  
            except discord.Forbidden:
                await nuke_alert.handle_partial(
                    self.bot, guild, "channel_update", executor=executor,
                    repaired=repaired,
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
