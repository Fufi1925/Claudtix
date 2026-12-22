"""One public Components V2 introduction after the guild join guard succeeds."""
import asyncio
import logging
from pathlib import Path

import discord
from utils import links
from utils.emoji import HANDSHAKE, PC

USE_EXTENDED_WELCOME = True
CLASSIC_MEDIA = ("join-welcome.gif", "join-support.gif")
MEDIA = CLASSIC_MEDIA + ("join-contact.gif",) if USE_EXTENDED_WELCOME else CLASSIC_MEDIA
ASSETS = Path(__file__).resolve().parents[1] / "assets"
log = logging.getLogger(__name__)


def destinations(guild):
    """Use cached audience sizes when practical. Never enumerate via Discord."""
    me = guild.me
    if not me:
        return []
    choices = []
    for channel in guild.text_channels:
        if channel.is_nsfw() or channel.is_news():
            continue
        perms = channel.permissions_for(me)
        public = channel.permissions_for(guild.default_role)
        if perms.view_channel and perms.send_messages and public.view_channel:
            choices.append((channel, perms, public))
    count = guild.chunked and len(choices) * len(guild.members) <= 50000

    def rank(choice):
        channel, perms, public = choice
        audience = sum(not user.bot for user in channel.members) if count else 0
        return (audience, public.send_messages, channel == guild.system_channel,
                channel.name.casefold() in {'general', 'chat', 'allgemein', 'general-chat'},
                perms.attach_files, -channel.position)

    return [c for c, _, _ in sorted(choices, key=rank, reverse=True)]


def classic_introduction(guild_id, images):
    view = discord.ui.LayoutView(timeout=None)
    view._cloudtix_guild_id = guild_id
    card = discord.ui.Container(accent_colour=None)
    def banner(index, description):
        if images:
            gallery = discord.ui.MediaGallery()
            gallery.add_item(media='attachment://' + MEDIA[index], description=description)
            card.add_item(gallery)

    banner(0, "CloudTIX modules orbit the cloud logo. Tickets, moderation and voice tools in one bot.")
    card.add_item(discord.ui.TextDisplay(
        "## Thanks for adding CloudTIX!\n"
        "Manage tickets, welcome members and moderate chat from one dashboard.\n\n"
        "Type `>help` to explore commands. Server managers can open the dashboard "
        "to choose your modules and set up your first ticket panel."))
    card.add_item(discord.ui.ActionRow(discord.ui.Button(
        label="Open dashboard", emoji=PC, url=links.guild_dashboard_url(guild_id))))
    card.add_item(discord.ui.Separator())
    banner(1, "Example ticket dashboard with an animated activity chart.")
    card.add_item(discord.ui.TextDisplay(
        "**CloudTIX Support**\nJoin our support server for setup help or to report a problem."))
    card.add_item(discord.ui.ActionRow(discord.ui.Button(
        label="Join support server", emoji=HANDSHAKE,
        url=links.support_url() or "https://discord.gg/F3TedBAVZT")))
    view.add_item(card)
    return view


def introduction(guild_id, images):
    if not USE_EXTENDED_WELCOME:
        return classic_introduction(guild_id, images)

    from utils import emoji
    site = links.dashboard_url()
    view = discord.ui.LayoutView(timeout=None)
    view._cloudtix_guild_id = guild_id

    def banner(index, description):
        if images:
            gallery = discord.ui.MediaGallery()
            gallery.add_item(media="attachment://" + MEDIA[index], description=description)
            card.add_item(gallery)

    def link(label, key, url):
        return discord.ui.Button(label=label, url=url, emoji=emoji.EMOJIS.get("help_" + key) or None)

    card = discord.ui.Container(accent_colour=None)
    card.add_item(discord.ui.TextDisplay(
        "## Thanks for adding CloudTIX!\n"
        "I can welcome new members, help moderators keep chat safe and give your team "
        "a place to handle support requests."))
    banner(0, "CloudTIX tools for tickets, moderation and voice channels.")
    card.add_item(discord.ui.TextDisplay(
        "**New here?**\n"
        "Type `>help` to browse commands by category. Try `/ping` to check my connection "
        "or `/stats` to see how long I’ve been online."))
    card.add_item(discord.ui.ActionRow(
        link("Browse commands", "book", site + "/commands")))
    view.add_item(card)

    card = discord.ui.Container(accent_colour=None)
    card.add_item(discord.ui.TextDisplay(
        "## Set up your server\n"
        "If you manage this server, open the dashboard and choose the tools you need. "
        "For tickets, start by choosing a support role and a channel for your ticket panel."))
    banner(1, "Example ticket dashboard showing open, active and resolved requests.")
    card.add_item(discord.ui.ActionRow(
        link("Open dashboard", "dashboard", links.guild_dashboard_url(guild_id)),
        link("Read the docs", "info", site + "/docs")))
    view.add_item(card)

    card = discord.ui.Container(accent_colour=None)
    banner(2, "CloudTIX Support")
    card.add_item(discord.ui.TextDisplay(
        "**Questions about CloudTIX?**\n"
        "Join our support server for setup help or to report a bug. "
        "If a feature stops responding, check the service status first."))
    card.add_item(discord.ui.ActionRow(
        link("Join support server", "headphone", links.support_url() or "https://discord.gg/F3TedBAVZT"),
        link("Service status", "statistics", site + "/status")))
    view.add_item(card)
    return view


async def send_welcome(guild):
    for channel in await asyncio.to_thread(destinations, guild):
        permissions = channel.permissions_for(guild.me)
        if not (permissions.view_channel and permissions.send_messages
                and channel.permissions_for(guild.default_role).view_channel):
            continue
        images = permissions.attach_files and all((ASSETS / name).is_file() for name in MEDIA)
        for include in ([True, False] if images else [False]):
            files = []
            try:
                if include:
                    for name in MEDIA:
                        files.append(discord.File(ASSETS / name))
                await channel.send(view=introduction(guild.id, include), files=files,
                                   allowed_mentions=discord.AllowedMentions.none())
                return
            except discord.NotFound:
                break
            except discord.Forbidden:
                if not include:
                    break
            except discord.HTTPException as error:
                if not include or (error.code not in {400001, 40005} and error.status != 413):
                    raise  # Never repeat a delivery with uncertain outcome.
            finally:
                for file in files:
                    file.close()
    log.info("No eligible public channel for CloudTIX introduction")
