"""Public free Nicknames panels, independent of the Premium RP assistant."""
import asyncio
import logging
from discord.ext import commands,tasks
from utils import nickname_service as service,nickname_store as store

LOG=logging.getLogger(__name__)


class Nicknames(commands.Cog):
    def __init__(self,bot):self.bot=bot

    async def cog_load(self):
        self.bot.add_dynamic_items(service.EnterButton,service.ListButton)
        self.maintain.start()

    def cog_unload(self):
        self.maintain.cancel()
        self.bot.remove_dynamic_items(service.EnterButton,service.ListButton)

    @commands.Cog.listener()
    async def on_member_remove(self,member):
        from utils.custom_bots import owns
        if owns(member.guild.id,getattr(self.bot.user,'id',None)):await store.remove(member.guild.id,member.id)

    @commands.Cog.listener()
    async def on_user_update(self,before,after):
        if before.name!=after.name:await store.changed_username(after.id,after.name)

    @tasks.loop(seconds=5)
    async def maintain(self):
        if not self.bot.is_ready():return
        try:await service.tick(self.bot)
        except asyncio.CancelledError:raise
        except Exception as error:LOG.warning('Nicknames maintenance: %s',type(error).__name__)

    @maintain.before_loop
    async def before_maintain(self):await self.bot.wait_until_ready()
