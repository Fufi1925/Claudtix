"""Hands new and edited messages to the AutoMod engine. Rules live in utils/automod_*.py."""
from discord.ext import commands

from utils.automod_engine import Engine


class AutoModGuard(commands.Cog):
    def __init__(self, bot):
        self.bot = bot
        self.engine = Engine(bot)

    def cog_unload(self):
        self.engine.stop()

    @commands.Cog.listener()
    async def on_message(self, message):
        await self.engine.message(message)

    @commands.Cog.listener()
    async def on_message_edit(self, before, after):
        # Discord also reports a link preview as an edit. Only new words count.
        if before.content != after.content:
            await self.engine.message(after, edited=True)


async def setup(bot):
    await bot.add_cog(AutoModGuard(bot))
