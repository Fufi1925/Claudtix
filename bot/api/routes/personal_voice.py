"""Single-guild personal voice control for an explicitly configured CloudTIX owner.

Safe-by-default: no routes are usable unless PERSONAL_VOICE_GUILD_ID and
PERSONAL_VOICE_OWNER_ID are present and the owner is in OWNER_IDS.
Only the existing bot and its event loop are used. No second Discord login.
"""
from __future__ import annotations

import os
import re
from typing import Literal

import discord
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field

from api.dependencies import get_bot, run_on_bot_loop

router = APIRouter()
_SNOWFLAKE = re.compile(r"^[1-9][0-9]{16,19}$")


class VoiceAction(BaseModel):
    model_config = ConfigDict(extra="forbid")
    action: Literal["move", "mute", "unmute", "deafen", "undeafen", "disconnect"]
    channel_id: str | None = Field(default=None, pattern=r"^[1-9][0-9]{16,19}$")


def _scope(request: Request, bot, guild_id: int) -> discord.Guild:
    target = os.getenv("PERSONAL_VOICE_GUILD_ID", "").strip()
    owner = os.getenv("PERSONAL_VOICE_OWNER_ID", "").strip()
    owner_list = {
        value.strip() for value in os.getenv("OWNER_IDS", "").split(",")
        if value.strip()
    }
    if not _SNOWFLAKE.fullmatch(target) or not _SNOWFLAKE.fullmatch(owner) or owner not in owner_list:
        raise HTTPException(503, "Privates Voice-Dashboard ist nicht freigeschaltet.")
    claim = getattr(request.state, "trusted_actor", None)
    if not isinstance(claim, dict) or claim.get("service") != "bff" or str(claim.get("actor")) != owner:
        raise HTTPException(403, "Nicht autorisiert.")
    if str(guild_id) != target:
        raise HTTPException(404, "Server nicht gefunden.")
    guild = bot.get_guild(guild_id)
    if guild is None or guild.unavailable:
        raise HTTPException(503, "CloudTIX ist auf diesem Server gerade nicht bereit.")
    return guild


def _member(member: discord.Member) -> dict:
    voice = member.voice
    return {
        "id": str(member.id),
        "name": member.display_name,
        "username": member.name,
        "avatar": str(member.display_avatar.url),
        "muted": bool(voice and (voice.mute or voice.self_mute)),
        "server_muted": bool(voice and voice.mute),
        "server_deafened": bool(voice and voice.deaf),
        "deafened": bool(voice and (voice.deaf or voice.self_deaf)),
        "bot": member.bot,
    }


def _snapshot(guild: discord.Guild) -> dict:
    me = guild.me
    if me is None:
        raise HTTPException(503, "Bot noch nicht bereit.")
    channels = []
    for channel in sorted(
        guild.voice_channels,
        key=lambda c: (
            c.category.position if c.category else -1,
            c.position,
            c.id,
        )
    ):
        if not channel.permissions_for(me).view_channel:
            continue
        channels.append({
            "id": str(channel.id),
            "name": channel.name,
            "category": channel.category.name if channel.category else None,
            "members": [_member(member) for member in channel.members],
        })
    return {"guild": {"id": str(guild.id), "name": guild.name}, "channels": channels}


@router.get("/{guild_id}")
async def personal_voice_snapshot(
    guild_id: int, request: Request, bot=Depends(get_bot)
):
    async def read():
        return _snapshot(_scope(request, bot, guild_id))
    return await run_on_bot_loop(read(), timeout=12)


@router.post("/{guild_id}/members/{member_id}")
async def personal_voice_action(
    guild_id: int, member_id: int, action: VoiceAction,
    request: Request, bot=Depends(get_bot)
):
    async def perform():
        guild = _scope(request, bot, guild_id)
        member = guild.get_member(member_id)
        if member is None or member.voice is None or member.voice.channel is None:
            raise HTTPException(404, "Mitglied ist nicht in einem Sprachkanal.")
        if member.bot:
            raise HTTPException(403, "Bots werden zum Schutz laufender Funktionen nicht verschoben, stumm- oder taubgeschaltet.")
        me = guild.me
        if me is None:
            raise HTTPException(503, "Bot noch nicht bereit.")
        source = member.voice.channel
        if not source.permissions_for(me).view_channel:
            raise HTTPException(403, "CloudTIX kann den Sprachkanal nicht sehen.")
        try:
            if action.action == "move":
                if not me.guild_permissions.move_members:
                    raise HTTPException(403, "CloudTIX benötigt Mitglieder verschieben.")
                destination = guild.get_channel(int(action.channel_id)) if action.channel_id else None
                if not isinstance(destination, discord.VoiceChannel):
                    raise HTTPException(404, "Ziel-Sprachkanal nicht gefunden.")
                permissions = destination.permissions_for(me)
                if not permissions.view_channel or not permissions.connect:
                    raise HTTPException(403, "CloudTIX hat keinen Zugang zum Zielkanal.")
                if source.id == destination.id:
                    return {"ok": True, "action": "move", "member_id": str(member.id), "unchanged": True}
                await member.move_to(destination, reason="CloudTIX Personal Voice Dashboard")
            elif action.action == "disconnect":
                if not me.guild_permissions.move_members:
                    raise HTTPException(403, "CloudTIX benötigt Mitglieder verschieben.")
                await member.move_to(None, reason="CloudTIX Personal Voice Dashboard")
            elif action.action in {"mute", "unmute"}:
                if not me.guild_permissions.mute_members:
                    raise HTTPException(403, "CloudTIX benötigt Mitglieder stummschalten.")
                await member.edit(
                    mute=(action.action == "mute"),
                    reason="CloudTIX Personal Voice Dashboard",
                )
            elif action.action in {"deafen", "undeafen"}:
                if not me.guild_permissions.deafen_members:
                    raise HTTPException(403, "CloudTIX benötigt Mitglieder taubschalten.")
                await member.edit(
                    deafen=(action.action == "deafen"),
                    reason="CloudTIX Personal Voice Dashboard",
                )
        except discord.Forbidden:
            raise HTTPException(403, "Discord verweigert CloudTIX diese Aktion.") from None
        except discord.HTTPException:
            raise HTTPException(502, "Discord konnte die Aktion nicht durchführen.") from None
        return {"ok": True, "action": action.action, "member_id": str(member.id)}
    return await run_on_bot_loop(perform(), timeout=15)
