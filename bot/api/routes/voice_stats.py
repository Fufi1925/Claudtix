"""Dashboard access to observed voice activity."""
from __future__ import annotations

import asyncio
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response

from api.dependencies import get_bot, run_on_bot_loop
from utils import guild_modules, guild_owner, voice_stats_store as store

router = APIRouter()
SNOWFLAKE = r"^[1-9][0-9]{16,19}$"


async def authorized_guild(bot, guild_id: int, request: Request):
    claim = getattr(request.state, "trusted_actor", None)
    if not claim or claim.get("service") != "bff":
        raise HTTPException(401, "Bitte melde dich im Dashboard an.")
    guild = bot.get_guild(guild_id)
    if guild is None:
        raise HTTPException(404, "Der Bot ist nicht auf diesem Server.")
    actor = int(claim["actor"])
    if guild.owner_id == actor:
        return guild
    member = guild.get_member(actor)
    if member and not member.bot:
        if member.guild_permissions.administrator:
            return guild
        await asyncio.to_thread(guild_owner.initialize)
        if guild_owner.is_assigned(guild, actor):
            return guild
    raise HTTPException(403, "Voice Stats ist für Serverinhaber und Administratoren verfügbar.")


def time_window(period, from_ms, to_ms, now):
    if period != "custom":
        return now - store.PERIODS[period], now
    if (from_ms is None or to_ms is None or from_ms >= min(now, to_ms)
            or to_ms - from_ms > store.RETENTION + store.HOUR or to_ms <= now - store.RETENTION):
        raise HTTPException(422, "Wähle einen vergangenen Zeitraum von höchstens 366 Tagen.")
    return max(from_ms, now - store.RETENTION), min(to_ms, now)


def member_label(member, fallback: str):
    if member is None:
        return {"name": "Ehemaliges Mitglied", "username": "", "id": fallback}
    return {"name": member.display_name, "username": member.name, "id": fallback}


@router.get("/{guild_id}")
async def get_stats(
    guild_id: int,
    request: Request,
    response: Response,
    period: Literal["day", "week", "month", "year", "custom"] = "week",
    from_ms: int | None = Query(None, ge=0),
    to_ms: int | None = Query(None, ge=0),
    user_id: str | None = Query(None, pattern=SNOWFLAKE),
    channel_id: str | None = Query(None, pattern=SNOWFLAKE),
    search: str = Query("", max_length=80),
    page: int = Query(1, ge=1),
    bot=Depends(get_bot),
):
    async def read():
        from cogs.events.voice_stats import now_ms

        guild = await authorized_guild(bot, guild_id, request)
        cog = bot.get_cog("VoiceStats")
        if cog is None:
            raise HTTPException(503, "Voice Stats startet gerade.")
        user = int(user_id) if user_id else None
        channel = int(channel_id) if channel_id else None
        # SQLite INTEGER uses signed 64-bit values.
        if any(value is not None and value >= 2**63 for value in (user, channel)):
            raise HTTPException(422, "Ungültige Discord-ID.")
        member = guild.get_member(user) if user is not None else None
        if member is not None and member.bot:
            raise HTTPException(404, "Für dieses Mitglied gibt es keine Voice Stats.")

        async with cog.lock:
            if not await guild_modules.get_enabled(guild_id, "voice-stats"):
                raise HTTPException(409, "Voice Stats ist auf diesem Server ausgeschaltet.")
            await cog.initialize()
            now = now_ms()
            start, end = time_window(period, from_ms, to_ms, now)
            snapshot = cog.snapshot(guild_id, now, user, channel)
            live_count = sum(1 for cid, _ in cog.active.get(guild_id, {}).values()
                             if channel is None or cid == channel)
        result = await asyncio.to_thread(store.summarize, guild_id, start, end, now, snapshot, user, channel)

        if user is not None and not result["session_count"]:
            # Current members can have an empty filtered period. An arbitrary
            # ID outside this guild must never resolve to a Discord account.
            if member is None:
                raise HTTPException(404, "Für dieses Mitglied gibt es im Zeitraum keine Voice Stats.")
        channel_labels = {str(item.id): item.name for item in (*guild.voice_channels, *guild.stage_channels)}
        for row in result["channels"]:
            row["name"] = channel_labels.get(row["id"])
        for row in result["recent"]:
            row["channel_name"] = channel_labels.get(row["channel_id"])

        search_term = search.strip().casefold()
        members = []
        for row in result.pop("members"):
            cached = guild.get_member(int(row["id"]))
            label = member_label(cached, row["id"])
            if not search_term or any(search_term in value.casefold() for value in label.values()):
                members.append({**row, **label, "missing": cached is None})
        offset = (page - 1) * 15
        result.update({
            "members": members[offset:offset + 15],
            "member_count": len(members),
            "live_count": live_count,
            "tracking_channels": [{"id": cid, "name": name} for cid, name in channel_labels.items()
                                  if guild.afk_channel is None or cid != str(guild.afk_channel.id)],
            "member": {**member_label(member, user_id), "missing": member is None} if user_id else None,
        })
        return result

    response.headers["Cache-Control"] = "private, no-store"
    return await run_on_bot_loop(read())
