"""Capture real public growth even when nobody opens the website."""
from discord.ext import commands, tasks
from utils import public_growth
import logging

class Growth(commands.Cog):
    def __init__(self,bot): self.bot = bot
    async def cog_load(self): self.capture.start()
    async def cog_unload(self): self.capture.cancel()
    @tasks.loop(hours=1)
    async def capture(self):
        from utils.custom_bots import WORKER
        if WORKER: return
        try: await public_growth.overview(self.bot)
        except Exception: logging.getLogger(__name__).warning("Growth snapshot could not be saved.")
    @capture.before_loop
    async def ready(self): await self.bot.wait_until_ready()

async def setup(bot): await bot.add_cog(Growth(bot))
