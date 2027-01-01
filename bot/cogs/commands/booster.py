"""Server boosts: thank the member, hand out reward roles, keep a history.

The rules live in utils/boost_service.py. This cog connects them to Discord
events and commands; the dashboard uses the same settings.
"""
from __future__ import annotations

import asyncio
import logging
import time

import discord
from discord.ext import commands, tasks

from utils import boost_service as service, community_cards as cards
from utils.cv2 import CV2
from utils.emoji import CROSS, NITRO_BOOST, TICK, TIMER
from utils.Tools import blacklist_check, ignore_check

log = logging.getLogger(__name__)
NO_MENTIONS = discord.AllowedMentions.none()
BOOST_MESSAGES = frozenset({
    discord.MessageType.premium_guild_subscription, discord.MessageType.premium_guild_tier_1,
    discord.MessageType.premium_guild_tier_2, discord.MessageType.premium_guild_tier_3,
})
VARIABLES = "\n".join(("Send your boost message in this channel now.", "", "**Available Variables:**",
                       " ".join(f"`{token}`" for token in service.TOKENS), "", "*You have 60 seconds to respond*"))


def _admin(seconds: int = 2):
    """The same rules for every command of this module."""
    def wrap(command):
        for check in (commands.has_permissions(administrator=True), commands.guild_only(),
                      commands.cooldown(1, seconds, commands.BucketType.member), ignore_check(), blacklist_check()):
            command = check(command)
        return command
    return wrap


class Booster(commands.Cog):
    def __init__(self, bot):
        self.bot = bot

    async def cog_load(self):
        self.tidy.start()

    def cog_unload(self):
        self.tidy.cancel()

    @tasks.loop(hours=24)
    async def tidy(self):
        try:
            await asyncio.to_thread(service.purge)
        except Exception as error:
            log.warning("Boost history clean-up will retry (%s)", type(error).__name__)

    # ── Discord events ──────────────────────────────────────────────

    @commands.Cog.listener()
    async def on_member_update(self, before, after):
        if before.premium_since == after.premium_since:
            return
        if after.premium_since:
            await service.boosted(after, since=int(after.premium_since.timestamp()))
        else:
            await service.ended(after, int(before.premium_since.timestamp()))

    @commands.Cog.listener()
    async def on_message(self, message):
        """The only sign of a second boost by the same person."""
        if message.type not in BOOST_MESSAGES or message.guild is None:
            return
        member = message.guild.get_member(message.author.id)
        if member:
            amount = int(message.content) if message.content.isdigit() and len(message.content) < 3 else 1
            await service.boosted(member, message_id=message.id, amount=max(1, amount))

    # ── commands ────────────────────────────────────────────────────

    async def _load(self, ctx):
        return await asyncio.to_thread(service.load, ctx.guild.id)

    async def _say(self, ctx, title, text):
        await ctx.send(view=CV2(title, text), allowed_mentions=NO_MENTIONS)

    async def _save(self, ctx, success, **patch):
        try:
            await asyncio.to_thread(service.save, ctx.guild.id, patch)
        except cards.CardError as problem:
            return await self._say(ctx, "Error", f"{CROSS} {problem}")
        await self._say(ctx, "Success", f"{TICK} {success}")

    @commands.group(name="boost", aliases=["bst"], invoke_without_command=True, help="Boost message configuration commands")
    @_admin(5)
    async def _boost(self, ctx):
        await ctx.send_help(ctx.command)

    @_boost.command(name="thumbnail", help="Set boost message thumbnail")
    @_admin()
    async def _boost_thumbnail(self, ctx, thumbnail_url: str):
        await self._save(ctx, "Successfully updated the boost thumbnail URL.", thumbnail=thumbnail_url)

    @_boost.command(name="image", help="Set boost message image")
    @_admin()
    async def _boost_image(self, ctx, *, image_url: str):
        await self._save(ctx, "Successfully updated the boost image URL.", image=image_url)

    @_boost.command(name="autodel", help="Set auto-delete timer for boost messages (0 to disable)")
    @_admin()
    async def _boost_autodel(self, ctx, seconds: int):
        await self._save(ctx, f"Successfully set auto-delete timer to {seconds} seconds." if seconds
                         else "Auto-delete has been disabled.", autodel=seconds)

    @_boost.command(name="message", help="Set boost message content")
    @_admin()
    async def _boost_message(self, ctx):
        await self._say(ctx, f"{TICK} Boost Message Setup", VARIABLES)
        try:
            answer = await self.bot.wait_for(
                "message", check=lambda m: m.author == ctx.author and m.channel == ctx.channel, timeout=60.0)
        except asyncio.TimeoutError:
            return await self._say(ctx, "Timeout", f"{TIMER} Timeout! Please try again.")
        await self._save(ctx, "Successfully updated the boost message.", message=answer.content)

    @_boost.command(name="embed", help="Toggle embed formatting for boost messages")
    @_admin()
    async def _boost_embed(self, ctx):
        value = not (await self._load(ctx))["card"]["embed"]
        await self._save(ctx, f"Embed formatting has been **{'enabled' if value else 'disabled'}**.", embed=value)

    @_boost.command(name="ping", help="Toggle pinging the booster")
    @_admin()
    async def _boost_ping(self, ctx):
        value = not (await self._load(ctx))["card"]["ping"]
        await self._save(ctx, f"Booster pinging has been **{'enabled' if value else 'disabled'}**.", ping=value)

    @_boost.group(name="channel", help="Manage boost notification channels", invoke_without_command=True)
    @_admin()
    async def _boost_channel(self, ctx):
        await ctx.send_help(ctx.command)

    @_boost_channel.command(name="add", help="Add a boost notification channel")
    @_admin()
    async def _boost_channel_add(self, ctx, channel: discord.TextChannel):
        channels = (await self._load(ctx))["channels"]
        if str(channel.id) in channels:
            return await self._say(ctx, "Error", f"{CROSS} This channel is already in the boost channels list.")
        await self._save(ctx, f"Successfully added {channel.mention} to boost channels list.", channels=[*channels, str(channel.id)])

    @_boost_channel.command(name="remove", help="Remove a boost notification channel")
    @_admin()
    async def _boost_channel_remove(self, ctx, channel: discord.TextChannel):
        channels = (await self._load(ctx))["channels"]
        if not channels:
            return await self._say(ctx, "Error", f"{CROSS} No boost channels are currently set up.")
        if str(channel.id) not in channels:
            return await self._say(ctx, "Error", f"{CROSS} This channel is not in the boost channels list.")
        await self._save(ctx, f"Successfully removed {channel.mention} from boost channels list.",
                         channels=[c for c in channels if c != str(channel.id)])

    @_boost.command(name="test", help="Test how the boost message will look")
    @_admin(10)
    async def _boost_test(self, ctx):
        config = await self._load(ctx)
        if not config["channels"]:
            return await self._say(ctx, "Error", f"{CROSS} Please set up a boost channel first using `boost channel add #channel`.")
        image = await asyncio.to_thread(service.banner_file, ctx.guild.id)
        status, error, sent = await service.announce(ctx.guild, ctx.author, config, image, channels=config["channels"][:1], notify=False)
        if status == "sent":
            return await self._say(ctx, "Success", f"{TICK} {sent.jump_url}")
        await self._say(ctx, "Error", f"{CROSS} " + (
            "The configured boost channel no longer exists." if error == "channel_missing"
            else "I don't have permission to send messages in the boost channel."))

    @_boost.command(name="config", help="View current boost configuration")
    @_admin()
    async def _boost_config(self, ctx):
        config = await self._load(ctx)
        if not config["channels"]:
            return await self._say(ctx, "Error", f"{CROSS} Please set up a boost channel first using `boost channel add #channel`.")
        card = config["card"]
        text = (card["message"] or service.defaults(ctx.guild.id)["message"]).replace("```", "'''")
        state = lambda value: f"{TICK} Enabled" if value else f"{CROSS} Disabled"
        await self._say(ctx, f"{NITRO_BOOST} Boost Configuration for {ctx.guild.name}", (
            "**Channels**\n" + "\n".join(f"<#{c}>" for c in config["channels"]) + f"\n\n**Message**\n```{text[:1500]}```\n"
            f"**Embed:** {state(card['embed'])}\n**Ping:** {state(card['ping'])}\n"
            f"**Auto-delete:** {str(card['autodel']) + 's' if card['autodel'] else 'Disabled'}"))

    @_boost.command(name="reset", help="Reset boost configuration")
    @_admin(5)
    async def _boost_reset(self, ctx):
        if not (await self._load(ctx))["channels"]:
            return await self._say(ctx, "Error", f"{CROSS} No boost configuration found to reset.")
        await self._save(ctx, "Successfully reset all boost configuration.", **cards.CARD, channels=[],
                         banner={"mode": "cloudtix", "remove": True})

    @commands.group(name="boostrole", invoke_without_command=True, help="Manage boost roles")
    @_admin(5)
    async def _boostrole(self, ctx):
        await ctx.send_help(ctx.command)

    @_boostrole.command(name="config", help="View boost role configuration")
    @_admin(5)
    async def _boostrole_config(self, ctx):
        roles = (await self._load(ctx))["roles"]
        await self._say(ctx, f"Boost Roles - {ctx.guild.name}",
                        "\n".join(f"<@&{r}>" for r in roles) if roles else "No boost roles configured.")

    @_boostrole.command(name="add", help="Add a boost role")
    @_admin()
    async def _boostrole_add(self, ctx, role: discord.Role):
        roles = (await self._load(ctx))["roles"]
        if str(role.id) in roles:
            return await self._say(ctx, "Error", f"{CROSS} {role.mention} is already a boost role.")
        problem = service.reward_problem(ctx.guild, role) or service.grant_problem(ctx.guild, ctx.author, role)
        if problem:
            return await self._say(ctx, "Error", f"{CROSS} {service.reward_text(problem, role.name)}")
        await self._save(ctx, f"{role.mention} has been added as a boost role.", roles=[*roles, str(role.id)])
        service.sync_roles(ctx.guild)

    @_boostrole.command(name="remove", help="Remove a boost role")
    @_admin()
    async def _boostrole_remove(self, ctx, role: discord.Role):
        roles = (await self._load(ctx))["roles"]
        if str(role.id) not in roles:
            return await self._say(ctx, "Error", f"{CROSS} {role.mention} is not a boost role.")
        await self._save(ctx, f"{role.mention} has been removed from boost roles.", roles=[r for r in roles if r != str(role.id)])

    @_boostrole.command(name="reset", help="Reset boost role configuration")
    @_admin()
    async def _boostrole_reset(self, ctx):
        if not (await self._load(ctx))["roles"]:
            return await self._say(ctx, "Error", f"{CROSS} No boost roles are currently configured.")
        await self._save(ctx, "Successfully cleared all boost roles.", roles=[])


async def setup(bot):
    await bot.add_cog(Booster(bot))
