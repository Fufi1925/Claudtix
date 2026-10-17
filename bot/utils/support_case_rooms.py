"""Existing support rooms or private, case-owned voice channels."""
from __future__ import annotations

import discord

from utils import support_cases as db


class RoomError(Exception):
    def __init__(self, de, en):
        self.de, self.en = de, en


async def target_room(guild, case, settings, supporter, person, transfer):
    """Create at most one owned room; existing channels are never renamed/deleted."""
    owned_case = bool(case.get("owned_voice_channel_id") and case.get("voice_channel_id") == case["owned_voice_channel_id"])
    use_existing = not owned_case if transfer else settings["use_existing_channels"]
    if use_existing:
        channel = supporter.voice.channel
        category_id = settings.get("support_category_id")
        if category_id and channel.category_id != category_id:
            raise RoomError("Betritt einen Sprachkanal in der gewählten Support-Kategorie.",
                            "Join a voice channel in the selected support category.")
        return channel, False
    channel = guild.get_channel(case.get("owned_voice_channel_id"))
    if channel is None and case.get("owned_voice_channel_id"):
        try:
            channel = await guild.fetch_channel(case["owned_voice_channel_id"])
        except discord.NotFound:
            channel = None
    if channel is not None and not isinstance(channel, discord.VoiceChannel):
        raise RoomError("Der gespeicherte Supportkanal ist ungültig.", "The saved support channel is invalid.")
    if channel is None:
        category = guild.get_channel(settings.get("support_category_id"))
        if not isinstance(category, discord.CategoryChannel):
            raise RoomError("Die Support-Kategorie wurde nicht gefunden.", "The support category was not found.")
        if not category.permissions_for(guild.me).manage_channels:
            raise RoomError("Dem Bot fehlt Kanäle verwalten in der Support-Kategorie.",
                            "The bot needs Manage Channels in the support category.")
        # A transfer from an existing room must not silently strand its participants.
        if transfer:
            raise RoomError("Dieser Fall nutzt bereits einen vorhandenen Kanal. Zum Übertragen den Modus Vorhandene Kanäle verwenden aktivieren.",
                            "This case already uses an existing channel. Enable Use existing channels to transfer it.")
        overwrites = {
            guild.default_role: discord.PermissionOverwrite(view_channel=False, connect=False),
            guild.me: discord.PermissionOverwrite(view_channel=True, connect=True, speak=True, move_members=True, manage_channels=True, manage_roles=True),
            person: discord.PermissionOverwrite(view_channel=True, connect=True, speak=True),
            supporter: discord.PermissionOverwrite(view_channel=True, connect=True, speak=True),
        }
        role = guild.get_role(settings.get("staff_role_id"))
        if role and not role.is_default():
            overwrites[role] = discord.PermissionOverwrite(view_channel=True, connect=True, speak=True)
        name = f"{settings['channel_prefix']}{settings['room_name']} · {case['id'][-4:]}"[:100]
        channel = await category.create_voice_channel(name, overwrites=overwrites,
                                                     reason=f"CloudTIX support case {case['id']}")
        await db.update(case["id"], owned_voice_channel_id=channel.id)
    else:
        perms = channel.permissions_for(supporter)
        if not (perms.view_channel and perms.connect):
            await channel.set_permissions(supporter, view_channel=True, connect=True, speak=True,
                                          reason=f"CloudTIX support case {case['id']}")
    return channel, True


async def move_participants(guild, case, settings, supporter, person, transfer):
    target, owned = await target_room(guild, case, settings, supporter, person, transfer)
    perms = target.permissions_for(guild.me)
    if not (perms.view_channel and perms.connect and perms.move_members):
        raise RoomError("Dem Bot fehlen Kanalzugriff, Verbinden oder Mitglieder verschieben.",
                        "The bot needs channel access, Connect and Move Members.")
    if not supporter.voice or not person.voice:
        raise RoomError("Beide Teilnehmer müssen weiterhin mit einem Sprachkanal verbunden sein.",
                        "Both participants must still be connected to a voice channel.")
    original = supporter.voice.channel
    moved_supporter = False
    try:
        if owned and original != target:
            await supporter.move_to(target, reason=f"CloudTIX support case {case['id']}")
            moved_supporter = True
        if not transfer or person.voice.channel != target:
            await person.move_to(target, reason=f"CloudTIX support case {case['id']}")
    except discord.HTTPException:
        if moved_supporter:
            try:
                await supporter.move_to(original, reason="CloudTIX support assignment rollback")
            except discord.HTTPException:
                pass
        raise
    return target
