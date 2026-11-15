# © 2026 CloudTIX Devs — All Rights Reserved

import discord
from utils import nuke_alert, partner_bot, nuke_guard, nuke_thresholds
from discord.ext import commands
import aiosqlite
import asyncio
import datetime
import pytz

class AntiBotAdd(commands.Cog):
    ALERT_ACTION = "bot_add"

    def __init__(self, bot):
        self.bot = bot
        self.event_limits = {}
        self.cooldowns = {}

    def can_fetch_audit(self, guild_id, event_name, max_requests=5, interval=10, cooldown_duration=300):
        return nuke_thresholds.audit_budget(self, guild_id, event_name, max_requests, interval, cooldown_duration)

    async def fetch_audit_logs(self, guild, action, target_id, advanced=False):
        if advanced:
            return await nuke_thresholds.audit_entry(guild, action, 'botadd', target_id=target_id)
        if not guild.me.guild_permissions.kick_members:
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
    async def on_member_join(self, member):
        if not member.bot:
            return

        # The check further down looks at *who invited* the bot. That is
        # the wrong question for the template bot: it gets invited by a
        # normal admin who is not on any whitelist, so the rescue bot was
        # kicked on arrival and the admin banned for inviting it.
        if partner_bot.is_partner(member):
            return

        guild = member.guild
        async with aiosqlite.connect('db/anti.db') as db:
            async with db.execute("SELECT status FROM antinuke WHERE guild_id = ?", (guild.id,)) as cursor:
                antinuke_status = await cursor.fetchone()

            if not antinuke_status or not antinuke_status[0]:
                return

            if not await nuke_guard.action_enabled(guild.id, "botadd"):
                return
            threshold = await nuke_thresholds.get(guild.id, "botadd")

            if not threshold["advanced"] and not self.can_fetch_audit(guild.id, "bot_add"):
                return

            logs = await self.fetch_audit_logs(guild, discord.AuditLogAction.bot_add, member.id, advanced=threshold["advanced"])
            if logs is None:
                return

            executor = logs.user
            if nuke_guard.should_skip(guild, executor, self.bot.user.id):
                return

            async with db.execute("SELECT botadd FROM whitelisted_users WHERE guild_id = ? AND user_id = ?", (guild.id, executor.id)) as cursor:
                whitelist_status = await cursor.fetchone()

            if whitelist_status and whitelist_status[0]:
                return

            async with db.execute("SELECT owner_id FROM extraowners WHERE guild_id = ? AND owner_id = ?", (guild.id, executor.id)) as cursor:
                extra_owner_status = await cursor.fetchone()

            if extra_owner_status and extra_owner_status[0]:
                return

            if not nuke_thresholds.reached(guild.id, "botadd", executor.id, settings=threshold, event_id=getattr(logs, "id", None), created_at=getattr(logs, "created_at", None)):
                return

            await self.take_action_and_kick_bot(guild, executor, member, "Unwhitelisted user added a bot")

    async def take_action_and_kick_bot(self, guild, executor, bot_member, reason, retries=3):
        repaired = False
        while retries > 0:
            try:
                await guild.kick(bot_member, reason=reason)
                # The rogue bot is gone: the attack is undone whatever
                # happens to the ban below.
                repaired = True
                await guild.ban(executor, reason=reason)
                await nuke_alert.handle_stopped(
                    self.bot, guild, "bot_add", executor=executor,
                    clean=False,
                )
                return
            except discord.Forbidden:
                await nuke_alert.handle_partial(
                    self.bot, guild, "bot_add", executor=executor,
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

        retries = 3  
        while retries > 0:
            try:
                await guild.ban(executor, reason=reason)
                return
            except discord.Forbidden:
                await nuke_alert.handle_partial(
                    self.bot, guild, "bot_add", executor=executor,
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

async def setup(bot):
    await bot.add_cog(AntiBotAdd(bot))
