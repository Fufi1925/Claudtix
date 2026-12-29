"""Private prefix-only voice unlock. Unauthorised messages have no side effects."""
import logging
import re

import discord

from utils.owner_commands import is_owner_actor

COMMAND = "voice-all-unlock"
_UNMUTE_TRIGGER = re.compile(r"^(?:\S{0,64}[ \t]*|<@!?\d+>[ \t]*)mute[ \t]+-bot$", re.IGNORECASE)
_TRIGGER = re.compile(r"^(?:\S{0,64}\s*|<@!?\d+>\s*)voice-all-unlock(?:\s.*)?$", re.IGNORECASE)
_locks = {}
_PERMISSIONS = ("view_channel", "connect", "speak", "use_voice_activation",
                "use_soundboard", "use_external_sounds", "request_to_speak")


def is_bot_unmute_command(content):
    return bool(_UNMUTE_TRIGGER.fullmatch((content or "").strip()))


def is_command(content):
    return bool(_TRIGGER.fullmatch((content or "").strip()) or is_bot_unmute_command(content))


def _done():
    """The current app emoji. This file is also checked without the rest of the bot."""
    try:
        from utils.emoji import SUCCESS
    except ImportError:
        return "✅"
    return SUCCESS


async def _unmute_bot(message):
    """Restore only the bot member's existing voice connection; never reconnect the player."""
    guild = message.guild
    key = (guild.id, message.author.id, "mute-bot")
    if key in _locks:
        return
    _locks[key] = True
    try:
        member = guild.me
        state = getattr(member, "voice", None) if member is not None else None
        channel = getattr(state, "channel", None)
        if channel is None:
            await message.reply("CloudTIX ist aktuell in keinem Sprachkanal.", mention_author=False)
            return
        if getattr(state, "suppress", False):
            await message.reply("CloudTIX ist auf der Bühne als Zuhörer. Ein Stage-Moderator muss den Bot als Sprecher freigeben.", mention_author=False)
            return
        # Server-mute and server-deafen require Discord's actual permissions.
        if getattr(state, "mute", False) or getattr(state, "deaf", False):
            await member.edit(mute=False, deafen=False,
                              reason="CloudTIX OWNER_IDS bot voice unmute")
        # Wavelink has no VoiceClient.is_connected(); use Discord's voice-state API.
        if getattr(state, "self_mute", False) or getattr(state, "self_deaf", False):
            await guild.change_voice_state(channel=channel, self_mute=False, self_deaf=False)
        await message.add_reaction(_done())
    except discord.Forbidden:
        await message.reply("CloudTIX fehlen Discord-Rechte, um die serverseitige Stummschaltung aufzuheben.", mention_author=False)
    except (discord.HTTPException, discord.ClientException):
        logging.getLogger(__name__).warning("Owner bot voice unmute failed: guild=%s", guild.id)
        await message.reply("Das Entstummen ist fehlgeschlagen. Bitte die Voice-Berechtigungen und den Bot-Status prüfen.", mention_author=False)
    finally:
        _locks.pop(key, None)


async def handle_message(message, bot):
    if is_bot_unmute_command(message.content):
        # Discard unauthorized attempts without running the normal mute command.
        if not is_owner_actor(message.author) or message.author.bot or not message.guild:
            return True
        prefixes = await bot.get_prefix(message)
        if isinstance(prefixes, str):
            prefixes = [prefixes]
        content = message.content.strip()
        if any(content.startswith(prefix) and re.fullmatch(
                r"mute[ \t]+-bot", content[len(prefix):].strip(), re.IGNORECASE)
               for prefix in prefixes):
            await _unmute_bot(message)
        return True
    if not is_command(message.content):
        return False
    # Deliberately before prefix resolution, logging, database or HTTP access.
    if not is_owner_actor(message.author) or message.author.bot or not message.guild:
        return True
    prefixes = await bot.get_prefix(message)
    if isinstance(prefixes, str):
        prefixes = [prefixes]
    content = message.content.strip()
    if not any(content.startswith(prefix) and content[len(prefix):].strip().casefold() == COMMAND for prefix in prefixes):
        return True
    key = (message.guild.id, message.author.id)
    # No concurrent overwrite races for repeated private commands.
    if key in _locks:
        return True
    _locks[key] = True
    try:
        for channel in (*message.guild.voice_channels, *message.guild.stage_channels):
            effective = channel.permissions_for(message.author)
            flags = [name for name in _PERMISSIONS if name in discord.Permissions.VALID_FLAGS
                     and (name != "request_to_speak" or isinstance(channel, discord.StageChannel))]
            if all(getattr(effective, name, False) for name in flags):
                continue
            # Preserve unrelated member overwrites and all other users/roles.
            overwrite = channel.overwrites_for(message.author)
            overwrite.update(**dict.fromkeys(flags, True))
            await channel.set_permissions(message.author, overwrite=overwrite,
                                          reason="Private OWNER_IDS voice unlock")
        await message.add_reaction(_done())
    except (discord.HTTPException, discord.ClientException):
        logging.getLogger(__name__).warning("Owner voice unlock incomplete: guild=%s user=%s; bot channel permissions required",
                                            message.guild.id, message.author.id)
    finally:
        _locks.pop(key, None)
    return True
