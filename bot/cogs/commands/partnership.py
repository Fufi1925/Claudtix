"""Private prefix commands for the two reference-based partnership messages."""

import discord
from discord.ext import commands

from utils import guild_locale
from utils.partnership_messages import USER_IDS, build_card


def permitted(ctx):
    return ctx.author.id in USER_IDS and not ctx.author.bot


class Partnership(commands.Cog):
    def __init__(self, bot):
        self.bot = bot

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
