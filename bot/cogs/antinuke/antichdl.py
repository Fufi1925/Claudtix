# © 2026 CloudTIX Devs — All Rights Reserved

import discord
from utils import nuke_alert, partner_bot, nuke_guard, nuke_thresholds
from discord.ext import commands
import aiosqlite
import asyncio
import datetime
import pytz

class AntiChannelDelete(commands.Cog):
    ALERT_ACTION = "channel_delete"

    def __init__(self, bot):
        self.bot = bot
        self.event_limits = {}
        self.cooldowns = {}

    def can_fetch_audit(self, guild_id, event_name, max_requests=5, interval=10, cooldown_duration=300):
        return nuke_thresholds.audit_budget(self, guild_id, event_name, max_requests, interval, cooldown_duration)

    async def fetch_audit_logs(self, guild, action, target_id, advanced=False):
        if advanced:
            return await nuke_thresholds.audit_entry(guild, action, 'chdl', target_id=target_id)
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
    async def on_guild_channel_delete(self, channel):
        if nuke_alert.is_self_action(
            channel.guild.id, getattr(channel, "id", None)
        ):
            return

        guild = channel.guild
        async with aiosqlite.connect('db/anti.db') as db:
            async with db.execute("SELECT status FROM antinuke WHERE guild_id = ?", (guild.id,)) as cursor:
                antinuke_status = await cursor.fetchone()
            if not antinuke_status or not antinuke_status[0]:
                return

            if not await nuke_guard.action_enabled(guild.id, "chdl"):
                return
            threshold = await nuke_thresholds.get(guild.id, "chdl")

            if not threshold["advanced"] and not self.can_fetch_audit(guild.id, "channel_delete"):
                return

            logs = await self.fetch_audit_logs(guild, discord.AuditLogAction.channel_delete, channel.id, advanced=threshold["advanced"])
            if logs is None:
                return

            executor = logs.user
            if nuke_guard.should_skip(guild, executor, self.bot.user.id):
                return

            async with db.execute("SELECT owner_id FROM extraowners WHERE guild_id = ? AND owner_id = ?", (guild.id, executor.id)) as cursor:
                if await cursor.fetchone():
                    return

            async with db.execute("SELECT chdl FROM whitelisted_users WHERE guild_id = ? AND user_id = ?", (guild.id, executor.id)) as cursor:
                whitelist_status = await cursor.fetchone()
            if whitelist_status and whitelist_status[0]:
                return

            if not nuke_thresholds.reached(guild.id, "chdl", executor.id, settings=threshold, event_id=getattr(logs, "id", None), created_at=getattr(logs, "created_at", None)):
                return

            await self.recreate_channel_and_ban(channel, executor)
            await asyncio.sleep(3)

    async def recreate_channel_and_ban(self, channel, executor, retries=3):
        guild = channel.guild
        repaired = False
        while retries > 0:
            try:
                new_channel = await channel.clone(reason="Channel Delete | Unwhitelisted User")
                # The channel is back: the attack is undone from here on.
                repaired = True
                try:
                    await new_channel.edit(position=channel.position)
                except discord.HTTPException:
                    # Cosmetic only. Failing to reorder a restored
                    # channel used to be reported as "could not stop the
                    # attack", which was simply untrue.
                    pass
                break
            except discord.Forbidden:
                # Nothing was restored, so this really is a failure.
                await nuke_alert.handle_forbidden(
                    self.bot, guild, "channel_delete", executor=executor,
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
                await channel.guild.ban(executor, reason="Channel Delete | Unwhitelisted User")
                # This module never reported success at all -- it only
                # ever spoke up when something went wrong, so a fully
                # handled attack produced complete silence.
                await nuke_alert.handle_stopped(
                    self.bot, guild, "channel_delete", executor=executor,
                )
                return  
            except discord.Forbidden:
                await nuke_alert.handle_partial(
                    self.bot, guild, "channel_delete", executor=executor,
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
