"""Single-guild personal voice control for an explicitly configured CloudTIX owner.

Safe-by-default: no routes are usable unless PERSONAL_VOICE_GUILD_ID and
PERSONAL_VOICE_OWNER_ID are present and the owner is in OWNER_IDS.
Only the existing bot and its event loop are used. No second Discord login.
"""
from __future__ import annotations

import asyncio
import os
import re
import time
from typing import Literal

import discord
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field

from api.dependencies import get_bot, run_on_bot_loop
from utils import guild_modules

router = APIRouter()
# A lightweight in-memory observation for this one owner-approved guild.
# Discord does not provide the original channel join timestamp. This must not
# be presented as an exact join time, especially after a bot restart.
_OBSERVED: dict[tuple[int, int], tuple[int, int]] = {}
_SOUND_CATALOG: dict[int, tuple[float, list]] = {}
_SOUND_LOCK = asyncio.Lock()
_LAST_SOUND_AT: dict[int, float] = {}
_SOUND_CACHE_SECONDS = 120.0
_SOUND_COOLDOWN_SECONDS = 3.5


def _milliseconds() -> int:
    return time.time_ns() // 1_000_000


async def _voice_changed(member, before, after):
    """Update ongoing observations when someone joins, moves or leaves."""
    if member.bot or str(member.guild.id) != os.getenv("PERSONAL_VOICE_GUILD_ID", "").strip():
        return
    if before.channel == after.channel:
        return
    key = (member.guild.id, member.id)
    if isinstance(after.channel, discord.VoiceChannel):
        _OBSERVED[key] = (after.channel.id, _milliseconds())
    else:
        _OBSERVED.pop(key, None)


def _track_guild(guild: discord.Guild, bot) -> None:
    if not getattr(bot, "_personal_voice_observer_registered", False):
        bot.add_listener(_voice_changed, "on_voice_state_update")
        bot._personal_voice_observer_registered = True
    seen: set[tuple[int, int]] = set()
    now = _milliseconds()
    me = guild.me
    for channel in guild.voice_channels:
        if me is None or not channel.permissions_for(me).view_channel:
            continue
        for member in channel.members:
            if member.bot:
                continue
            key = guild.id, member.id
            seen.add(key)
            current = _OBSERVED.get(key)
            if current is None or current[0] != channel.id:
                _OBSERVED[key] = (channel.id, now)
    for key in tuple(_OBSERVED):
        if key[0] == guild.id and key not in seen:
            _OBSERVED.pop(key, None)


def _observed_start(guild_id: int, member: discord.Member, channel_id: int, bot) -> tuple[int | None, str]:
    # The existing Voice Stats tracker is the preferred source when the
    # server explicitly opted in. It starts observing on the voice event.
    if guild_modules.is_enabled(guild_id, "voice-stats"):
        cog = bot.get_cog("VoiceStats")
        if cog is not None:
            current = cog.active.get(guild_id, {}).get(member.id)
            if current and current[0] == channel_id:
                return current[1], "voice_stats"
    current = _OBSERVED.get((guild_id, member.id))
    if current and current[0] == channel_id:
        return current[1], "observed"
    return None, "unknown"


_SNOWFLAKE = re.compile(r"^[1-9][0-9]{16,19}$")


class VoiceAction(BaseModel):
    model_config = ConfigDict(extra="forbid")
    action: Literal["move", "mute", "unmute", "deafen", "undeafen", "disconnect"]
    channel_id: str | None = Field(default=None, pattern=r"^[1-9][0-9]{16,19}$")


class SoundPlayback(BaseModel):
    model_config = ConfigDict(extra="forbid")
    channel_id: str = Field(pattern=r"^[1-9][0-9]{16,19}$")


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


def _member(member: discord.Member, guild_id: int, channel_id: int, bot) -> dict:
    voice = member.voice
    joined, source = _observed_start(guild_id, member, channel_id, bot)
    return {
        "joined_at_ms": joined,
        "duration_source": source,
        "id": str(member.id),
        "name": member.display_name,
        "username": member.name,
        "avatar": str(member.display_avatar.url),
        "muted": bool(voice and (voice.mute or voice.self_mute)),
        "server_muted": bool(voice and voice.mute),
        "server_deafened": bool(voice and voice.deaf),
        "self_muted": bool(voice and voice.self_mute),
        "self_deafened": bool(voice and voice.self_deaf),
        "deafened": bool(voice and (voice.deaf or voice.self_deaf)),
        "bot": member.bot,
    }


def _snapshot(guild: discord.Guild, bot) -> dict:
    _track_guild(guild, bot)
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
            "bitrate_kbps": channel.bitrate // 1000,
            "user_limit": channel.user_limit,
            "members": [_member(member, guild.id, channel.id, bot) for member in channel.members],
        })
    return {"guild": {"id": str(guild.id), "name": guild.name}, "channels": channels, "observed_at_ms": _milliseconds()}


@router.get("/{guild_id}")
async def personal_voice_snapshot(
    guild_id: int, request: Request, bot=Depends(get_bot)
):
    async def read():
        return _snapshot(_scope(request, bot, guild_id), bot)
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


def _sound_info(sound, source: str) -> dict:
    emoji = getattr(sound, "emoji", None)
    if isinstance(emoji, str):
        emoji_name, emoji_id = emoji, None
    else:
        emoji_name = getattr(emoji, "name", None)
        emoji_id = getattr(emoji, "id", None)
    return {
        "id": str(sound.id),
        "name": str(sound.name),
        "emoji_name": emoji_name if isinstance(emoji_name, str) else None,
        "emoji_id": str(emoji_id) if emoji_id else None,
        "source": source,
    }


async def _sound_catalog(bot, guild, *, refresh: bool = False):
    """Fetch only own-guild and Discord default sounds, cache to avoid REST spam.

    Other guilds' sounds are intentionally excluded: authorization on this
    personal dashboard must not become a cross-guild soundboard browser.
    """
    now = time.monotonic()
    cached = _SOUND_CATALOG.get(guild.id)
    if not refresh and cached and now - cached[0] < _SOUND_CACHE_SECONDS:
        return cached[1]
    try:
        local = await guild.fetch_soundboard_sounds()
    except discord.HTTPException:
        raise HTTPException(502, "CloudTIX kann die Server-Sounds gerade nicht laden.") from None
    try:
        default = await bot.fetch_soundboard_default_sounds()
    except discord.HTTPException:
        default = []
    sounds = [(sound, "server") for sound in local if getattr(sound, "available", True)]
    sounds += [(sound, "default") for sound in default if getattr(sound, "available", True)]
    sounds.sort(key=lambda pair: (pair[1] != "server", str(pair[0].name).casefold()))
    _SOUND_CATALOG[guild.id] = (time.monotonic(), sounds)
    return sounds


@router.get("/{guild_id}/sounds")
async def personal_voice_sounds(
    guild_id: int, request: Request, refresh: bool = False, bot=Depends(get_bot)
):
    async def read():
        guild = _scope(request, bot, guild_id)
        sounds = await _sound_catalog(bot, guild, refresh=refresh)
        voice = guild.voice_client
        connected = bool(voice and voice.is_connected())
        return {
            "sounds": [_sound_info(sound, source) for sound, source in sounds],
            "bot_channel_id": str(voice.channel.id) if connected and voice.channel else None,
        }
    return await run_on_bot_loop(read(), timeout=12)


@router.post("/{guild_id}/sounds/{sound_id}/play")
async def personal_voice_play_sound(
    guild_id: int, sound_id: int, payload: SoundPlayback,
    request: Request, bot=Depends(get_bot)
):
    async def play():
        guild = _scope(request, bot, guild_id)
        target = guild.get_channel(int(payload.channel_id))
        if not isinstance(target, discord.VoiceChannel):
            raise HTTPException(404, "Sprachkanal nicht gefunden.")
        me = guild.me
        if me is None:
            raise HTTPException(503, "CloudTIX ist noch nicht bereit.")
        perms = target.permissions_for(me)
        if not all((perms.view_channel, perms.connect, perms.speak, perms.use_soundboard)):
            raise HTTPException(403, "CloudTIX benötigt Kanalzugriff, Verbinden, Sprechen und Soundboard verwenden.")
        async with _SOUND_LOCK:
            if time.monotonic() - _LAST_SOUND_AT.get(guild.id, 0) < _SOUND_COOLDOWN_SECONDS:
                raise HTTPException(429, "Soundboard: Bitte kurz bis zum nächsten Sound warten.")
            sounds = await _sound_catalog(bot, guild)
            sound = next((entry for entry, _ in sounds if entry.id == sound_id), None)
            if sound is None:
                raise HTTPException(404, "Dieser Sound ist nicht mehr verfügbar.")
            voice = guild.voice_client
            if voice is not None:
                if not voice.is_connected():
                    raise HTTPException(409, "CloudTIX verbindet sich gerade oder die Sprachverbindung ist gestört.")
                if not voice.channel or voice.channel.id != target.id:
                    raise HTTPException(
                        409,
                        "CloudTIX ist bereits in einem anderen Talk. Wähle diesen Talk, damit laufende Musik nicht unterbrochen wird.",
                    )
            else:
                try:
                    # Only join when the bot is idle. Never move or replace a
                    # running music player / voice client without consent.
                    await target.connect(timeout=12, reconnect=False, self_deaf=False, self_mute=False)
                except (discord.ClientException, asyncio.TimeoutError):
                    raise HTTPException(503, "CloudTIX konnte dem Sprachkanal nicht beitreten.") from None
            voice_state = me.voice
            if voice_state and any((
                voice_state.mute, voice_state.self_mute,
                voice_state.deaf, voice_state.self_deaf,
                voice_state.suppress,
            )):
                raise HTTPException(403, "CloudTIX ist im Sprachkanal stumm oder taub geschaltet.")
            try:
                # Official Discord Soundboard API; no file streaming, no
                # external sound URL, and no user account token.
                await target.send_sound(sound)
            except discord.Forbidden:
                raise HTTPException(403, "Discord verweigert CloudTIX das Soundboard.") from None
            except discord.HTTPException:
                raise HTTPException(502, "Discord konnte den Sound nicht abspielen.") from None
            _LAST_SOUND_AT[guild.id] = time.monotonic()
            return {"ok": True, "sound_id": str(sound.id), "bot_channel_id": str(target.id)}
    return await run_on_bot_loop(play(), timeout=25)
