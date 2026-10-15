"""Keep role-based member nicknames synchronized after events and restarts."""
import asyncio
import logging

from discord.ext import commands, tasks
from core import Cog
from utils import nickname_rules as nicknames
from utils import guild_modules


class NicknameRules(Cog):
    def __init__(self, bot):
        self.bot = bot
        self.reconcile.start()

    def cog_unload(self):
        self.reconcile.cancel()
        nicknames.cancel_jobs()

    @commands.Cog.listener()
    async def on_member_update(self, before, after):
        if nicknames.expected_update(before,after): return
        if before.roles != after.roles or before.nick != after.nick or before.global_name != after.global_name:
            await nicknames.apply_member(self.bot, after)

    @commands.Cog.listener()
    async def on_member_join(self, member):
        await nicknames.apply_member(self.bot, member)

    @commands.Cog.listener()
    async def on_user_update(self, before, after):
        if before.name != after.name or before.global_name != after.global_name:
            for guild in self.bot.guilds:
                member = guild.get_member(after.id)
                if member is not None:
                    await nicknames.apply_member(self.bot, member)

    @commands.Cog.listener()
    async def on_guild_role_update(self, before, after):
        if before.position != after.position or before.permissions != after.permissions:
            await self._schedule_configured(after.guild)

    @commands.Cog.listener()
    async def on_guild_role_delete(self, role):
        await self._schedule_configured(role.guild)

    async def _schedule_configured(self, guild):
        async with nicknames.connection() as db:
            async with db.execute("SELECT 1 FROM nickname_rules WHERE guild_id=? UNION SELECT 1 FROM nickname_members WHERE guild_id=? LIMIT 1", (guild.id, guild.id)) as cursor:
                configured = await cursor.fetchone()
        if configured:
            nicknames.start_apply(self.bot, guild)

    @tasks.loop(minutes=15)
    async def reconcile(self):
        try:
            for guild_id in await nicknames.configured_guilds():
                guild = self.bot.get_guild(guild_id)
                if guild and guild_modules.is_enabled(guild_id, "nickname"):
                    nicknames.start_apply(self.bot, guild)
                    await asyncio.sleep(1)
        except Exception:
            logging.exception("Could not schedule nickname reconciliation")

    @reconcile.before_loop
    async def before_reconcile(self):
        await self.bot.wait_until_ready()
