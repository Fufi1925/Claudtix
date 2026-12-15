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
_SOUND_CATALOG: dict[tuple[int, str], tuple[float, list]] = {}
_SOUND_LOCK = asyncio.Lock()
_LAST_SOUND_AT: dict[int, float] = {}
_SOUND_CACHE_SECONDS = 120.0
_SOUND_COOLDOWN_SECONDS = 3.5
# Discord exposes voice channel statuses via ephemeral Gateway events.
_VOICE_STATUSES: dict[tuple[int, int], str | None] = {}
_STATUS_REQUESTED_AT: dict[int, float] = {}


async def _on_voice_status_gateway(payload):
    if not isinstance(payload, dict):
        return
    name, data = payload.get("t"), payload.get("d")
    if not isinstance(data, dict):
        return
    allowed = os.getenv("PERSONAL_VOICE_GUILD_ID", "").strip()
    if not allowed or str(data.get("guild_id", "")) != allowed:
        return
    if name == "CHANNEL_INFO":
        items = data.get("channels", [])
    elif name == "VOICE_CHANNEL_STATUS_UPDATE":
        items = [data]
    else:
        return
    if not isinstance(items, list):
        return
    for item in items:
        if not isinstance(item, dict) or "status" not in item:
            continue
        try:
            key = (int(allowed), int(item["id"]))
        except (ValueError, TypeError, KeyError):
            continue
        value = item["status"]
        _VOICE_STATUSES[key] = value if isinstance(value, str) else None


async def _request_voice_statuses(guild, bot):
    # One gateway request per 30 seconds, not one per dashboard poll.
    now = time.monotonic()
    if now - _STATUS_REQUESTED_AT.get(guild.id, 0) < 30:
        return
    try:
        websocket = bot._get_websocket(guild_id=guild.id)
        await websocket.send_as_json({
            "op": 43, "d": {"guild_id": str(guild.id), "fields": ["status"]}
        })
    except (AttributeError, RuntimeError, ConnectionError, OSError):
        return
    _STATUS_REQUESTED_AT[guild.id] = now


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
        bot.add_listener(_on_voice_status_gateway, "on_socket_response")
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


class VoiceChannelSettings(BaseModel):
    model_config = ConfigDict(extra="forbid")
    action: Literal["set_limit", "set_status", "clear_status"]
    user_limit: int | None = Field(default=None, ge=0, le=99)
    status: str | None = Field(default=None, max_length=500)


class SoundPlayback(BaseModel):
    model_config = ConfigDict(extra="forbid")
    channel_id: str = Field(pattern=r"^[1-9][0-9]{16,19}$")
    source_guild_id: str | None = Field(
        default=None, pattern=r"^(default|[1-9][0-9]{16,19})$"
    )


class VoiceChannelCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=1, max_length=60)
    user_limit: int = Field(default=0, ge=0, le=99)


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
            "status": _VOICE_STATUSES.get((guild.id, channel.id)),
            "status_known": (guild.id, channel.id) in _VOICE_STATUSES,
            "members": [_member(member, guild.id, channel.id, bot) for member in channel.members],
        })
    return {"guild": {"id": str(guild.id), "name": guild.name}, "channels": channels, "observed_at_ms": _milliseconds()}


@router.get("/{guild_id}")
async def personal_voice_snapshot(
    guild_id: int, request: Request, bot=Depends(get_bot)
):
    async def read():
        guild = _scope(request, bot, guild_id)
        _track_guild(guild, bot)  # Attach event listener before requesting channel status.
        await _request_voice_statuses(guild, bot)
        return _snapshot(guild, bot)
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


def _source_guild(bot, target_guild: discord.Guild, source_guild_id: str | None):
    if source_guild_id is None or source_guild_id == "default":
        return target_guild
    if not _SNOWFLAKE.fullmatch(source_guild_id):
        raise HTTPException(422, "Ungültiger Quellserver.")
    source = bot.get_guild(int(source_guild_id))
    if source is None or source.unavailable:
        raise HTTPException(404, "Soundboard-Server nicht verfügbar.")
    return source


def _bot_voice_channel(guild: discord.Guild):
    """Get the live Discord channel with discord.py or a Wavelink player.

    CloudTIX music uses ManagedVoicePlayer (Wavelink), whose public
    connection property is `connected`, NOT VoiceClient.is_connected().
    Prefer the bot's authoritative Discord voice state; do not make a
    temporary music-player reconnect for a soundboard request.
    """
    me_state = getattr(getattr(guild, "me", None), "voice", None)
    live_channel = getattr(me_state, "channel", None)
    if live_channel is not None:
        return live_channel

    player = getattr(guild, "voice_client", None)
    if player is None:
        return None
    status = getattr(player, "connected", None)
    if status is not None and not callable(status) and bool(status):
        return getattr(player, "channel", None)
    checker = getattr(player, "is_connected", None)
    if callable(checker) and checker():
        return getattr(player, "channel", None)
    return None


def _sound_sources(bot, guild: discord.Guild) -> list[dict]:
    sources = [{"id": "default", "name": "Discord-Standardsounds"}]
    sources.append({"id": str(guild.id), "name": guild.name})
    for other in sorted(
        (g for g in bot.guilds if g.id != guild.id and not g.unavailable),
        key=lambda g: (g.name.casefold(), g.id),
    ):
        sources.append({"id": str(other.id), "name": other.name})
    return sources


async def _sound_catalog(
    bot, guild, *, source_guild_id: str | None = None, refresh: bool = False
):
    """Fetch one selected source at a time; do not hammer 130 guilds on a single page load.

    Only guilds where this bot is an actual member can be queried, and
    playback is always restricted to the configured target guild.
    """
    source = _source_guild(bot, guild, source_guild_id)
    key = (guild.id, source_guild_id or "combined")
    now = time.monotonic()
    cached = _SOUND_CATALOG.get(key)
    if not refresh and cached and now - cached[0] < _SOUND_CACHE_SECONDS:
        return cached[1]
    if source_guild_id == "default":
        try:
            sounds = [
                (sound, "default")
                for sound in await bot.fetch_soundboard_default_sounds()
                if getattr(sound, "available", True)
            ]
        except discord.HTTPException:
            raise HTTPException(502, "Discord-Standardsounds sind gerade nicht erreichbar.") from None
    else:
        try:
            sounds = [
                (sound, "server" if source.id == guild.id else "external")
                for sound in await source.fetch_soundboard_sounds()
                if getattr(sound, "available", True)
            ]
        except discord.HTTPException:
            raise HTTPException(502, "Die Sounds dieses Servers konnten nicht geladen werden.") from None
        if source_guild_id is None:
            # Backward compatibility: old clients saw own-server + default.
            try:
                sounds += [
                    (sound, "default")
                    for sound in await bot.fetch_soundboard_default_sounds()
                    if getattr(sound, "available", True)
                ]
            except discord.HTTPException:
                pass
    sounds.sort(key=lambda pair: (pair[1] == "default", str(pair[0].name).casefold()))
    _SOUND_CATALOG[key] = (time.monotonic(), sounds)
    return sounds


@router.get("/{guild_id}/sources")
async def personal_voice_sound_sources(
    guild_id: int, request: Request, bot=Depends(get_bot)
):
    """List accessible bot guilds independently from the sound-fetch endpoint.

    One inaccessible soundboard must not prevent selection of another server.
    """
    async def read():
        guild = _scope(request, bot, guild_id)
        channel = _bot_voice_channel(guild)
        return {
            "sources": _sound_sources(bot, guild),
            "bot_channel_id": str(channel.id) if channel else None,
        }
    return await run_on_bot_loop(read(), timeout=12)


async def _all_sound_page(bot, guild, *, cursor: int = 0, refresh: bool = False) -> dict:
    """Load a bounded page of bot-accessible soundboards, never 130 at once.

    Every result carries its true source guild so favorites and playback remain
    exact even when two guilds contain the same sound name or sound ID.
    Permission failures on one server do not discard the successful servers.
    """
    sources = _sound_sources(bot, guild)
    page_size = 8
    selected = sources[cursor:cursor + page_size]
    gate = asyncio.Semaphore(4)

    async def one(source: dict) -> tuple[list[dict], bool]:
        async with gate:
            try:
                sounds = await asyncio.wait_for(
                    _sound_catalog(
                        bot, guild, source_guild_id=str(source["id"]), refresh=refresh
                    ),
                    timeout=4.0,
                )
                found = []
                for sound, kind in sounds:
                    item = _sound_info(sound, kind)
                    item["source_guild_id"] = str(source["id"])
                    item["source_name"] = source["name"]
                    found.append(item)
                return found, False
            except (HTTPException, asyncio.TimeoutError):
                return [], True

    results = await asyncio.gather(*(one(source) for source in selected))
    next_cursor = cursor + len(selected)
    return {
        "sounds": [sound for items, _failed in results for sound in items],
        "next_cursor": str(next_cursor) if next_cursor < len(sources) else None,
        "scanned_sources": next_cursor,
        "total_sources": len(sources),
        "unavailable_sources": sum(1 for _items, failed in results if failed),
    }


@router.get("/{guild_id}/sounds")
async def personal_voice_sounds(
    guild_id: int, request: Request, refresh: bool = False,
    source_guild_id: str | None = None, cursor: int = 0,
    bot=Depends(get_bot)
):
    if cursor < 0 or cursor > 5000:
        raise HTTPException(422, "Ungültiger Soundboard-Cursor.")

    async def read():
        guild = _scope(request, bot, guild_id)
        channel = _bot_voice_channel(guild)
        if source_guild_id == "all":
            page = await _all_sound_page(bot, guild, cursor=cursor, refresh=refresh)
            return {
                **page,
                "bot_channel_id": str(channel.id) if channel else None,
            }
        if cursor:
            raise HTTPException(422, "Cursor nur für alle Server erlaubt.")
        sounds = await _sound_catalog(bot, guild, source_guild_id=source_guild_id, refresh=refresh)
        actual_source = source_guild_id or str(guild.id)
        source_name = (
            "Discord-Standardsounds" if actual_source == "default"
            else _source_guild(bot, guild, actual_source).name
        )
        items = []
        for sound, kind in sounds:
            item = _sound_info(sound, kind)
            item["source_guild_id"] = actual_source if kind != "default" else "default"
            item["source_name"] = source_name if kind != "default" else "Discord-Standardsounds"
            items.append(item)
        return {
            "sounds": items,
            "sources": _sound_sources(bot, guild),
            "bot_channel_id": str(channel.id) if channel else None,
        }
    return await run_on_bot_loop(read(), timeout=12)


@router.post("/{guild_id}/channels/{channel_id}/settings")
async def personal_voice_channel_settings(
    guild_id: int, channel_id: int, payload: VoiceChannelSettings,
    request: Request, bot=Depends(get_bot)
):
    async def perform():
        guild = _scope(request, bot, guild_id)
        channel = guild.get_channel(channel_id)
        if not isinstance(channel, discord.VoiceChannel):
            raise HTTPException(404, "Sprachkanal nicht gefunden.")
        me = guild.me
        if me is None:
            raise HTTPException(503, "CloudTIX ist noch nicht bereit.")
        perms = channel.permissions_for(me)
        # Administrator already includes the channel management permissions.
        if not (perms.administrator or perms.manage_channels):
            raise HTTPException(403, "CloudTIX benötigt Administrator oder Kanäle verwalten.")
        if payload.action == "set_limit":
            if payload.user_limit is None:
                raise HTTPException(422, "Teilnehmerlimit fehlt.")
            changes = {"user_limit": payload.user_limit}
        elif payload.action == "set_status":
            value = (payload.status or "").strip()
            if not value or len(value) > 500:
                raise HTTPException(422, "Status muss 1 bis 500 Zeichen enthalten.")
            changes = {"status": value}
        else:
            changes = {"status": None}
        if payload.action != "set_limit" and not (
            perms.administrator or getattr(perms, "set_voice_channel_status", False)
        ):
            raise HTTPException(403, "CloudTIX benötigt Administrator oder Kanalstatus festlegen.")
        try:
            await channel.edit(**changes, reason="CloudTIX Personal Voice Dashboard")
        except discord.Forbidden:
            raise HTTPException(403, "Discord verweigert CloudTIX diese Kanaländerung.") from None
        except discord.HTTPException:
            raise HTTPException(502, "Discord konnte den Sprachkanal nicht ändern.") from None
        if payload.action != "set_limit":
            _VOICE_STATUSES[(guild.id, channel.id)] = changes["status"]
        return {"ok": True, "channel_id": str(channel.id),
                "action": payload.action, "user_limit": changes.get("user_limit", channel.user_limit),
                "status": _VOICE_STATUSES.get((guild.id, channel.id))}
    return await run_on_bot_loop(perform(), timeout=15)


@router.post("/{guild_id}/channels")
async def personal_voice_create_channel(
    guild_id: int, payload: VoiceChannelCreate,
    request: Request, bot=Depends(get_bot)
):
    async def create():
        guild = _scope(request, bot, guild_id)
        me = guild.me
        if me is None:
            raise HTTPException(503, "CloudTIX ist noch nicht bereit.")
        if not me.guild_permissions.manage_channels:
            raise HTTPException(403, "CloudTIX benötigt Kanäle verwalten.")
        name = payload.name.strip()
        if not name or len(name) > 60:
            raise HTTPException(422, "Ungültiger Kanalname.")
        try:
            channel = await guild.create_voice_channel(
                name=name, user_limit=payload.user_limit,
                reason="CloudTIX Personal Voice Dashboard",
            )
        except discord.Forbidden:
            raise HTTPException(403, "Discord verweigert das Erstellen dieses Sprachkanals.") from None
        except discord.HTTPException:
            raise HTTPException(502, "Discord konnte den Sprachkanal nicht erstellen.") from None
        return {"ok": True, "channel": {"id": str(channel.id), "name": channel.name}}
    return await run_on_bot_loop(create(), timeout=15)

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
        source = _source_guild(bot, guild, payload.source_guild_id)
        if payload.source_guild_id not in (None, "default") and source.id != guild.id:
            if not getattr(perms, "use_external_sounds", False):
                raise HTTPException(403, "CloudTIX benötigt Externe Sounds verwenden.")
        async with _SOUND_LOCK:
            if time.monotonic() - _LAST_SOUND_AT.get(guild.id, 0) < _SOUND_COOLDOWN_SECONDS:
                raise HTTPException(429, "Soundboard: Bitte kurz bis zum nächsten Sound warten.")
            sounds = await _sound_catalog(
                bot, guild, source_guild_id=payload.source_guild_id
            )
            sound = next((entry for entry, _ in sounds if entry.id == sound_id), None)
            if sound is None:
                raise HTTPException(404, "Dieser Sound ist nicht mehr verfügbar.")
            voice = guild.voice_client
            connected_channel = _bot_voice_channel(guild)
            if voice is not None or connected_channel is not None:
                if connected_channel is None:
                    raise HTTPException(409, "CloudTIX verbindet sich gerade oder die Sprachverbindung ist gestört.")
                if connected_channel.id != target.id:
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


# Dedicated private Voice Dashboard access store. The installed database runtime
# maps this DATA_DIR path to its own authoritative PostgreSQL image.
import hashlib as _access_hashlib
import hmac as _access_hmac
import json as _access_json
import sqlite3 as _access_sqlite
import threading as _access_threading
from contextlib import closing as _access_closing
from pathlib import Path as _AccessPath

_ACCESS_SCHEMA_LOCK = _access_threading.Lock()
_ACCESS_SCHEMA_READY = set()
_ACCESS_HASH = re.compile(r"^[a-f0-9]{64}$")
_ACCESS_PAIR = re.compile(r"^[A-Za-z0-9_-]{43}$")
_ACCESS_PERMISSIONS = (
    "voice", "insights", "settings", "soundboard", "play_sound", "move",
    "mute", "deafen", "disconnect", "channel_limit", "channel_status",
    "create_channel", "status_icons", "talk_times", "channel_status_view",
)
_ACCESS_TTL = {"pair": 300, "oauth": 300, "confirm": 300, "session": 604800}


def _access_id(value):
    return isinstance(value, str) and _SNOWFLAKE.fullmatch(value) is not None and int(value) < 2**64


def _access_path():
    root = _AccessPath(os.environ["DATA_DIR"]) if os.environ.get("DATA_DIR") else _AccessPath("db").resolve().parent
    path = root / "db" / "voice_dashboard" / "access.db"
    path.parent.mkdir(parents=True, exist_ok=True)
    return path


def _access_open():
    path = _access_path()
    with _ACCESS_SCHEMA_LOCK:
        if path not in _ACCESS_SCHEMA_READY:
            with _access_closing(_access_sqlite.connect(str(path), timeout=5)) as db:
                with db:
                    db.execute("BEGIN IMMEDIATE")
                    db.execute("CREATE TABLE IF NOT EXISTS access_records (kind TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, expires INTEGER NOT NULL, subject TEXT NOT NULL DEFAULT '', PRIMARY KEY(kind,id))")
                    db.execute("CREATE INDEX IF NOT EXISTS access_expiry ON access_records(expires)")
                    db.execute("CREATE INDEX IF NOT EXISTS access_subject ON access_records(kind,subject)")
                    db.execute("CREATE TABLE IF NOT EXISTS access_grants (id TEXT PRIMARY KEY, data TEXT NOT NULL)")
            _ACCESS_SCHEMA_READY.add(path)
    return _access_sqlite.connect(str(path), timeout=5)


def _access_key(kind, value):
    pattern = _ACCESS_PAIR if kind == "pair" else _ACCESS_HASH
    if kind not in _ACCESS_TTL or not isinstance(value, str) or not pattern.fullmatch(value):
        raise ValueError("Invalid record")
    return kind, value


def _access_user(value):
    if not isinstance(value, dict) or not _access_id(value.get("id")):
        raise ValueError("Invalid user")
    return {"id": value["id"], "name": str(value.get("name") or "")[:100]}


def _access_pair(value):
    if not isinstance(value, dict):
        raise ValueError("Invalid pair")
    _access_key("pair", value.get("id"))
    verifier = value.get("verifier")
    if not isinstance(verifier, str) or not _ACCESS_HASH.fullmatch(verifier):
        raise ValueError("Invalid verifier")
    return {"id": value["id"], "verifier": verifier}


def _access_payload(kind, value):
    if not isinstance(value, dict):
        raise ValueError("Invalid payload")
    if kind == "session":
        return _access_user(value)
    if kind == "oauth":
        return {"pair": _access_pair(value["pair"]) if value.get("pair") is not None else None}
    if kind == "confirm":
        return {"pair": _access_pair(value.get("pair")), "user": _access_user(value.get("user"))}
    if kind == "pair":
        verifier, code = value.get("verifier"), value.get("code")
        if not all(isinstance(v, str) and _ACCESS_HASH.fullmatch(v) for v in (verifier, code)):
            raise ValueError("Invalid pair")
        return {"status": "pending", "verifier": verifier, "code": code, "attempts": 0}
    raise ValueError("Invalid kind")


def _access_permissions(value):
    value = value if isinstance(value, dict) else {}
    p = {k: value.get(k) is True for k in _ACCESS_PERMISSIONS}
    if not p["voice"]:
        for k in ("soundboard", "play_sound", "move", "mute", "deafen", "disconnect", "channel_limit", "channel_status", "create_channel"):
            p[k] = False
    if not p["soundboard"]:
        p["play_sound"] = False
    return p


def _access_dump(value):
    return _access_json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def _access_read(db, kind, id, now):
    row = db.execute("SELECT data,expires FROM access_records WHERE kind=? AND id=? AND expires>?", (kind,id,now)).fetchone()
    return (_access_json.loads(row[0]), row[1]) if row else (None, None)


def _access_operation(data, owner):
    if not isinstance(data, dict):
        raise ValueError("Invalid request")
    op = data.get("op")
    now = int(time.time())
    with _access_closing(_access_open()) as db:
        # Read-only operations do not acquire a writer lock or rewrite the image.
        if op == "session":
            _, id = _access_key("session", data.get("id"))
            row = db.execute("SELECT s.data,g.data FROM access_records s LEFT JOIN access_grants g ON g.id=s.subject WHERE s.kind='session' AND s.id=? AND s.expires>?", (id,now)).fetchone()
            if not row:
                return None
            user = _access_user(_access_json.loads(row[0]))
            if user["id"] == owner:
                return {**user, "owner": True, "permissions": {k: True for k in _ACCESS_PERMISSIONS}}
            if not row[1]:
                return None
            grant = _access_json.loads(row[1])
            return {**user, "owner": False, "permissions": _access_permissions(grant.get("permissions"))}
        if op == "grant":
            id = data.get("id")
            if not _access_id(id):
                raise ValueError("Invalid user")
            if id == owner:
                return {"owner": True, "permissions": {k: True for k in _ACCESS_PERMISSIONS}}
            row = db.execute("SELECT data FROM access_grants WHERE id=?", (id,)).fetchone()
            return {"owner": False, "permissions": _access_permissions(_access_json.loads(row[0]).get("permissions"))} if row else None
        if op == "list_grants":
            return [_access_json.loads(row[0]) for row in db.execute("SELECT data FROM access_grants ORDER BY id LIMIT 500").fetchall()]
        if op == "read":
            kind,id = _access_key(data.get("kind"), data.get("id"))
            if kind not in ("pair","confirm"):
                raise ValueError("Invalid read")
            return _access_read(db,kind,id,now)[0]

        # One transaction protects consume, approval, rate limits and revocation
        # across processes. There is no arbitrary SQL or Redis interface.
        with db:
            db.execute("BEGIN IMMEDIATE")
            if op == "put":
                kind,id = _access_key(data.get("kind"),data.get("id"))
                value = _access_payload(kind,data.get("value"))
                db.execute("DELETE FROM access_records WHERE expires<=?",(now,))
                count = db.execute("SELECT COUNT(*) FROM access_records WHERE kind=?", (kind,)).fetchone()[0]
                if count >= (5000 if kind == "session" else 2000):
                    raise ValueError("Access store capacity reached")
                subject = value["id"] if kind == "session" else ""
                db.execute("INSERT INTO access_records(kind,id,data,expires,subject) VALUES(?,?,?,?,?)",
                           (kind,id,_access_dump(value),now+_ACCESS_TTL[kind],subject))
                return True
            if op == "take":
                kind,id = _access_key(data.get("kind"),data.get("id"))
                if kind not in ("oauth","confirm"):
                    raise ValueError("Invalid consume")
                value,_ = _access_read(db,kind,id,now)
                db.execute("DELETE FROM access_records WHERE kind=? AND id=?",(kind,id))
                return value
            if op == "attempt":
                _,id = _access_key("pair",data.get("id"))
                code = data.get("code")
                if not isinstance(code,str) or not _ACCESS_HASH.fullmatch(code):
                    raise ValueError("Invalid code")
                p,_ = _access_read(db,"pair",id,now)
                if not p or p.get("status") != "pending":
                    return {"status":"expired"}
                attempts = min(6,int(p.get("attempts",0))+1)
                p["attempts"] = attempts
                db.execute("UPDATE access_records SET data=? WHERE kind='pair' AND id=?",(_access_dump(p),id))
                if attempts > 5:
                    return {"status":"limited"}
                if not _access_hmac.compare_digest(p["code"],code):
                    return {"status":"wrong"}
                return {"status":"ok","verifier":p["verifier"]}
            if op in ("finalize","consume_pair"):
                pair = _access_pair(data)
                id,verifier = pair["id"],pair["verifier"]
                p,_ = _access_read(db,"pair",id,now)
                if not p or not _access_hmac.compare_digest(p["verifier"],verifier):
                    return None
                if op == "consume_pair":
                    if p["status"] == "pending":
                        return {"status":"pending"}
                    db.execute("DELETE FROM access_records WHERE kind='pair' AND id=?",(id,))
                    return {"status":p["status"],"user":p.get("user")}
                decision = data.get("decision")
                if decision not in ("approved","denied") or p["status"] != "pending":
                    return False
                p["status"] = decision
                if decision == "approved":
                    p["user"] = _access_user(data.get("user"))
                p.pop("code",None)
                db.execute("UPDATE access_records SET data=? WHERE kind='pair' AND id=?",(_access_dump(p),id))
                return True
            if op == "delete_session":
                _,id = _access_key("session",data.get("id"))
                db.execute("DELETE FROM access_records WHERE kind='session' AND id=?",(id,))
                return True
            if op in ("save_grant","remove_grant"):
                id = data.get("id")
                if not _access_id(id) or id == owner:
                    raise ValueError("Invalid target")
                if op == "remove_grant":
                    db.execute("DELETE FROM access_grants WHERE id=?",(id,))
                    db.execute("DELETE FROM access_records WHERE kind='session' AND subject=?",(id,))
                    return True
                existing = db.execute("SELECT 1 FROM access_grants WHERE id=?",(id,)).fetchone()
                if not existing and db.execute("SELECT COUNT(*) FROM access_grants").fetchone()[0] >= 500:
                    raise ValueError("Whitelist capacity reached")
                entry = {**_access_user(data),"permissions":_access_permissions(data.get("permissions"))}
                db.execute("INSERT INTO access_grants(id,data) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data",(id,_access_dump(entry)))
                return entry
            raise ValueError("Unknown operation")


@router.post("/{guild_id}/auth-store")
def personal_voice_auth_store(guild_id: int, data: dict, request: Request, bot=Depends(get_bot)):
    # Only the existing owner-bound, signed server-to-server bridge may call
    # this route. Never trust a browser-supplied actor or user ID as authority.
    _scope(request,bot,guild_id)
    claim = getattr(request.state,"trusted_actor",None)
    if not claim or claim.get("owner") is not True:
        raise HTTPException(403,"Nicht autorisiert.")
    if len(_access_dump(data).encode("utf-8")) > 8192:
        raise HTTPException(413,"Anfrage zu groß.")
    try:
        return {"result":_access_operation(data,os.environ["PERSONAL_VOICE_OWNER_ID"].strip())}
    except ValueError:
        raise HTTPException(400,"Ungültige Speicheroperation.") from None
    except _access_sqlite.Error:
        raise HTTPException(503,"Voice-Zugriffsspeicher nicht verfügbar.") from None
