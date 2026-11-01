"""Private prefix commands for the two reference-based partnership messages."""

import logging
import os
import discord
from discord.ext import commands, tasks

from utils import guild_locale
from utils.partnership_messages import USER_IDS, build_card


def permitted(ctx):
    from utils.owner_commands import is_owner_actor
    return (is_owner_actor(ctx.author) or ctx.author.id in USER_IDS) and not ctx.author.bot


class Partnership(commands.Cog):
    def __init__(self, bot):
        self.bot = bot

    async def cog_load(self):
        # The primary bot alone runs the cross-server notification outbox.
        if os.getenv("CUSTOM_BOT_GUILD_ID", "0") in {"", "0"}:
            self.notifications.start()

    def cog_unload(self):
        self.notifications.cancel()

    @tasks.loop(seconds=15)
    async def notifications(self):
        from utils import partnership_delivery, partnership_store
        try:
            for request_id in await partnership_store.pending_deliveries():
                await partnership_delivery.deliver(self.bot, request_id)
        except Exception:
            logging.getLogger(__name__).exception("Partnership notification outbox unavailable")

    @notifications.before_loop
    async def notifications_ready(self):
        await self.bot.wait_until_ready()

    async def post(self, ctx, kind):
        if not permitted(ctx):
            raise commands.CheckFailure("Private partnership command")
        if ctx.guild is None:
            raise commands.NoPrivateMessage()
        view, path, filename = build_card(kind, guild_locale.language(ctx.guild.id))
        banner = discord.File(path, filename=filename)
        try:
            return await ctx.send(
                view=view, file=banner, allowed_mentions=discord.AllowedMentions.none()
            )
        finally:
            banner.close()

    @commands.command(name="partnerschaft-main", hidden=True)
    @commands.guild_only()
    @commands.check(permitted)
    @commands.cooldown(1, 5, commands.BucketType.channel)
    async def partnership_main(self, ctx):
        await self.post(ctx, "benefits")

    @commands.command(name="partnerschaft", hidden=True)
    @commands.guild_only()
    @commands.check(permitted)
    @commands.cooldown(1, 5, commands.BucketType.channel)
    async def partnership(self, ctx):
        await self.post(ctx, "introduction")
