"""Private prefix-only voice unlock. Unauthorised messages have no side effects."""
import logging
import re

import discord

from utils.owner_commands import is_owner_actor

COMMAND = "voice-all-unlock"
_TRIGGER = re.compile(r"^(?:\S{0,64}\s*|<@!?\d+>\s*)voice-all-unlock(?:\s.*)?$", re.IGNORECASE)
_locks = {}
_PERMISSIONS = ("view_channel", "connect", "speak", "use_voice_activation",
                "use_soundboard", "use_external_sounds", "request_to_speak")


def is_command(content):
    return bool(_TRIGGER.fullmatch((content or "").strip()))


async def handle_message(message, bot):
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
        await message.add_reaction("✅")
    except (discord.HTTPException, discord.ClientException):
        logging.getLogger(__name__).warning("Owner voice unlock incomplete: guild=%s user=%s; bot channel permissions required",
                                            message.guild.id, message.author.id)
    finally:
        _locks.pop(key, None)
    return True
