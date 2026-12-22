"""One public Components V2 introduction after the guild join guard succeeds."""
import asyncio
import logging
from pathlib import Path

import discord
from utils import links
from utils.emoji import HANDSHAKE, PC

MEDIA = ("join-welcome.gif", "join-support.gif")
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


def introduction(guild_id, images):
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
