"""Roles after verification always come from the main bot, on every server."""
from __future__ import annotations

import os

import discord

from utils import bot_bridge, bot_duties, custom_bots


class RolesDenied(discord.Forbidden):
    """Discord or the role order does not allow the change."""

    def __init__(self, text="The main bot cannot manage this role."):
        Exception.__init__(self, text)
        self.text, self.status, self.code, self.response = text, 403, 0, None


def actor(guild):
    """The member whose role position decides about verification roles."""
    main_id = os.getenv("CUSTOM_BOT_MAIN_ID", "")
    if custom_bots.WORKER and main_id.isdigit():
        return guild.get_member(int(main_id))
    return getattr(guild, "me", None)


async def apply(member, *, add=(), remove=(), reason=""):
    """Run on the bot's event loop."""
    add, remove = [role for role in add if role], [role for role in remove if role]
    if not add and not remove:
        return
    if not custom_bots.WORKER:
        with bot_duties.scope(bot_duties.VERIFY_ROLE):
            if add:
                await member.add_roles(*add, reason=reason)
            if remove:
                await member.remove_roles(*remove, reason=reason)
        return
    try:
        await bot_bridge.ask_main("verification_roles", user_id=str(member.id), reason=reason,
                                  add=[str(role.id) for role in add], remove=[str(role.id) for role in remove])
    except bot_bridge.BridgeError as error:
        raise RolesDenied() from error


async def apply_for_custom_bot(bot, guild_id, *, user_id, add, remove, reason):
    """The main bot's side. Only ever acts on the server of the asking bot."""
    with bot_duties.scope(bot_duties.VERIFY_ROLE):
        guild = bot.get_guild(int(guild_id))
        if guild is None or guild.me is None:
            raise bot_bridge.BridgeError("main_bot_missing")
        wanted = {"add": [guild.get_role(int(item)) for item in add], "remove": [guild.get_role(int(item)) for item in remove]}
        for role in wanted["add"] + wanted["remove"]:
            if role is None or role.managed or role.is_default() or role >= guild.me.top_role:
                raise bot_bridge.BridgeError("role_denied")
        try:
            member = guild.get_member(int(user_id)) or await guild.fetch_member(int(user_id))
            await apply(member, reason=str(reason)[:400], **wanted)
        except discord.HTTPException as error:
            raise bot_bridge.BridgeError("role_denied") from error
    return True
