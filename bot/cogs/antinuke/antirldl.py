# © 2026 CloudTIX Devs — All Rights Reserved

import discord
from utils import nuke_alert, partner_bot, nuke_guard, nuke_thresholds
from discord.ext import commands
import aiosqlite
import asyncio
import datetime
import pytz

class AntiRoleDelete(commands.Cog):
    ALERT_ACTION = "role_delete"

    def __init__(self, bot):
        self.bot = bot
        self.event_limits = {}
        self.cooldowns = {}

    async def is_blacklisted_guild(self, guild_id):
        async with aiosqlite.connect('db/block.db') as block_db:
            cursor = await block_db.execute("SELECT 1 FROM guild_blacklist WHERE guild_id = ?", (str(guild_id),))
            return await cursor.fetchone() is not None

    async def fetch_audit_logs(self, guild, action, advanced=False, target_id=None):
        if advanced:
            return await nuke_thresholds.audit_entry(guild, action, 'rldl', target_id=target_id)
        if not guild.me.guild_permissions.ban_members:
            await nuke_alert.handle_blind(self.bot, guild, self.ALERT_ACTION)
            return None
        try:
            async for entry in guild.audit_logs(action=action, limit=1):
                now = datetime.datetime.now(pytz.utc)
                created_at = entry.created_at
                difference = (now - created_at).total_seconds() * 1000

                if difference >= 3600000:
                    return None
                return entry
        except Exception:
            pass
        return None

    def can_fetch_audit(self, guild_id, event_name, max_requests=5, interval=10, cooldown_duration=300):
        return nuke_thresholds.audit_budget(self, guild_id, event_name, max_requests, interval, cooldown_duration)

    @commands.Cog.listener()
    async def on_guild_role_delete(self, role):
        guild = role.guild
        if await self.is_blacklisted_guild(guild.id):
            return

        async with aiosqlite.connect('db/anti.db') as db:
            async with db.execute("SELECT status FROM antinuke WHERE guild_id = ?", (guild.id,)) as cursor:
                antinuke_status = await cursor.fetchone()
            if not antinuke_status or not antinuke_status[0]:
                return

            if not await nuke_guard.action_enabled(guild.id, "rldl"):
                return
            threshold = await nuke_thresholds.get(guild.id, "rldl")

        if not threshold["advanced"] and not self.can_fetch_audit(guild.id, 'role_delete'):
            return

        log_entry = await self.fetch_audit_logs(guild, discord.AuditLogAction.role_delete, advanced=threshold["advanced"], target_id=role.id)
        if log_entry is None:
            return

        executor = log_entry.user

        if nuke_guard.should_skip(guild, executor, self.bot.user.id):
            return

        async with aiosqlite.connect('db/anti.db') as db:
            async with db.execute("SELECT owner_id FROM extraowners WHERE guild_id = ? AND owner_id = ?", 
                                  (guild.id, executor.id)) as cursor:
                extra_owner_status = await cursor.fetchone()
            if extra_owner_status:
                return

            async with db.execute("SELECT rldl FROM whitelisted_users WHERE guild_id = ? AND user_id = ?", 
                                  (guild.id, executor.id)) as cursor:
                whitelist_status = await cursor.fetchone()
            if whitelist_status and whitelist_status[0]:
                return

        if not nuke_thresholds.reached(guild.id, "rldl", executor.id, settings=threshold, event_id=getattr(log_entry, "id", None), created_at=getattr(log_entry, "created_at", None)):
            return

        await self.ban_executor_and_recreate_role(guild, executor, role)
        await asyncio.sleep(2)

    async def ban_executor_and_recreate_role(self, guild, executor, role):
        retries = 3
        while retries > 0:
            try:
                await self.ban_executor(guild, executor)
                await self.recreate_role(guild, role)
                await nuke_alert.handle_stopped(
                    self.bot, guild, "role_delete", executor=executor,
                    clean=False,
                )
                return
            except discord.Forbidden:
                await nuke_alert.handle_forbidden(
                    self.bot, guild, "role_delete", executor=executor,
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

    async def ban_executor(self, guild, executor):
        retries = 3
        while retries > 0:
            try:
                await guild.ban(executor, reason="Role Delete | Unwhitelisted User")
                return
            except discord.Forbidden:
                await nuke_alert.handle_partial(
                    self.bot, guild, "role_delete", executor=executor,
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

    async def recreate_role(self, guild, role):
        try:
            await guild.create_role(
                name=role.name,
                permissions=role.permissions,
                color=role.color,
                hoist=role.hoist,
                mentionable=role.mentionable,
                reason="Role deleted by unwhitelisted user"
            )
        except discord.Forbidden:
            return
        except discord.HTTPException as e:
            if e.status == 429:
                retry_after = e.response.headers.get('Retry-After')
                if retry_after:
                    await asyncio.sleep(float(retry_after))
        except Exception:
            return
