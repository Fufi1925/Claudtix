"""Slash/prefix entry points for the same chat used in the AI channel."""
import discord
from discord.ext import commands
from utils import ai_chat as service


class AIChat(commands.Cog):
    def __init__(self,bot):
        self.bot=bot

    @staticmethod
    def locale(ctx):
        return ctx.interaction.locale if ctx.interaction else ctx.guild.preferred_locale if ctx.guild else "en"

    @commands.hybrid_command(name="chat",description="Chat with CloudTIX using your own conversation history")
    @commands.guild_only()
    async def chat(self,ctx:commands.Context,*,text:str):
        await ctx.defer()
        try:
            answer=await service.answer(ctx.guild.id,ctx.author.id,ctx.channel.id,text)
            for start in range(0,len(answer),1900):
                await ctx.send(answer[start:start+1900],allowed_mentions=discord.AllowedMentions.none())
        except service.ChatError as error:
            await ctx.send(service.error_text(error,self.locale(ctx)),ephemeral=True,allowed_mentions=discord.AllowedMentions.none())

    @commands.hybrid_command(name="chat-clear",description="Delete your saved AI chat history on this server")
    @commands.guild_only()
    async def clear(self,ctx:commands.Context):
        await ctx.defer(ephemeral=True)
        try:
            await service.clear(ctx.guild.id,ctx.author.id)
            await ctx.send("Your saved chat history on this server has been deleted.",ephemeral=True)
        except service.ChatError as error:
            await ctx.send(service.error_text(error,self.locale(ctx)),ephemeral=True)

    @commands.hybrid_command(name="chat-channel",description="Enable or disable automatic AI replies in a channel")
    @commands.guild_only()
    @commands.has_guild_permissions(manage_channels=True)
    async def channel(self,ctx:commands.Context,channel:discord.TextChannel|None=None,enabled:bool=True):
        await ctx.defer(ephemeral=True)
        target=channel or ctx.channel
        if not isinstance(target,discord.TextChannel):
            return await ctx.send("Please select a text channel.",ephemeral=True)
        me=ctx.guild.me
        permissions=target.permissions_for(me) if me else None
        if enabled and (permissions is None or not permissions.view_channel or not permissions.send_messages):
            return await ctx.send("The bot needs View Channel and Send Messages in that channel.",ephemeral=True)
        await service.configure_channel(ctx.guild.id,target.id if enabled else None,enabled)
        await ctx.send(f"AI channel {'enabled: '+target.mention if enabled else 'disabled'}. Each user has their own history and a 10-second cooldown.",ephemeral=True,allowed_mentions=discord.AllowedMentions.none())

    async def cog_command_error(self,ctx,error):
        if isinstance(error,commands.CheckFailure):
            await ctx.send("Use this command on a server. Changing the AI channel requires Manage Channels.",ephemeral=True)
        else:
            await ctx.send("Could not complete the AI command. Please try again later.",ephemeral=True)
