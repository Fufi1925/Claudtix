"""Ends an exception from Anti-Nuke in the chat."""
import asyncio

import discord
from discord.ext import commands

from cogs.commands.anti_wl import change
from utils import antinuke_store as store
from utils.protection_commands import say, setup_command


class Unwhitelist(commands.Cog):
    def __init__(self, bot):
        self.bot = bot

    @commands.hybrid_command(name="unwhitelist", aliases=["unwl"], help="Ends the Anti-Nuke exception of a member", with_app_command=False)
    @setup_command()
    async def unwhitelist(self, ctx, member: discord.User = None):
        if member is None:
            await say(ctx, "info", ("Ausnahme entfernen", "Remove an exception"), (f"Nenne die Person: `{ctx.prefix}unwhitelist @Person`", f"Name the person: `{ctx.prefix}unwhitelist @person`"), page="antinuke")
            return
        if member.id not in (await asyncio.to_thread(store.load, ctx.guild.id))["exceptions"]:
            await say(ctx, "info", ("Keine Ausnahme vorhanden", "No exception found"), (f"Für {member.mention} gilt Anti-Nuke bereits.", f"Anti-Nuke already applies to {member.mention}."))
            return
        if await change(self, ctx, {"exceptions": {str(member.id): None}}):
            await say(ctx, "done", ("Ausnahme entfernt", "Exception removed"), (f"Anti-Nuke gilt wieder für {member.mention}.", f"Anti-Nuke applies to {member.mention} again."))
