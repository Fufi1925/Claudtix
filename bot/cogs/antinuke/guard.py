"""Hands the Discord events to the Anti-Nuke engine. Rules live in utils/antinuke_*.py."""
import logging

from discord.ext import commands

from utils.antinuke_engine import Engine

log = logging.getLogger(__name__)


class AntiNukeGuard(commands.Cog):
    def __init__(self, bot):
        self.bot = bot
        self.engine = Engine(bot)

    def cog_unload(self):
        self.engine.stop()

    @commands.Cog.listener()
    async def on_audit_log_entry_create(self, entry):
        await self.engine.entry(entry)

    @commands.Cog.listener()
    async def on_guild_channel_delete(self, channel):
        await self.engine.deleted_channel(channel)

    @commands.Cog.listener()
    async def on_guild_role_delete(self, role):
        await self.engine.deleted_role(role)

    @commands.Cog.listener()
    async def on_message(self, message):
        if message.mention_everyone:
            await self.engine.message(message)


async def setup(bot):
    await bot.add_cog(AntiNukeGuard(bot))
