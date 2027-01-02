"""Statistic channels for the dashboard. The rules live in utils/server_stats_service.py."""

from __future__ import annotations

from typing import TYPE_CHECKING

from fastapi import APIRouter, Depends, HTTPException

from api.dependencies import get_bot, run_on_bot_loop
from utils import server_stats_service as service

if TYPE_CHECKING:
    from core.universitybot import universitybot

router = APIRouter()


def _guild_or_404(bot, guild_id: int):
    guild = bot.get_guild(guild_id)
    if guild is None:
        raise HTTPException(404, "Der Bot ist nicht auf diesem Server.")
    return guild


async def _run(work):
    try:
        return await run_on_bot_loop(work)
    except service.StatsError as error:
        raise HTTPException(error.status, error.de) from error


@router.get("/{guild_id}", summary="Statistics, places, settings and checks")
async def get_settings(guild_id: int, actor: str = "", bot: "universitybot" = Depends(get_bot)):
    return await _run(service.overview(bot, _guild_or_404(bot, guild_id), actor))


@router.patch("/{guild_id}", summary="Change statistics, their order or the settings")
async def patch_settings(guild_id: int, data: dict, bot: "universitybot" = Depends(get_bot)):
    guild, actor = _guild_or_404(bot, guild_id), str(data.get("actor") or "")

    async def work():
        outcome = await service.change(bot, guild, data, actor)
        answer = await service.overview(bot, guild, actor)
        if outcome.get("unmoved"):
            answer["warning"] = "Einige Statistikkanäle konnten nicht verschoben werden. Prüfe die Bot-Rechte und speichere die Kategorie erneut oder verschiebe sie in Discord."
        return {**answer, "created_id": outcome.get("created_id")}
    return await _run(work())


@router.post("/{guild_id}/preview", summary="Count for a draft, without saving it")
async def preview(guild_id: int, data: dict, bot: "universitybot" = Depends(get_bot)):
    guild = _guild_or_404(bot, guild_id)

    async def work():
        return {"value": service.preview(guild, data.get("counter"))}
    return await _run(work())


@router.post("/{guild_id}/refresh", summary="Look at every statistic channel again")
async def refresh(guild_id: int, data: dict | None = None, bot: "universitybot" = Depends(get_bot)):
    guild, actor = _guild_or_404(bot, guild_id), str((data or {}).get("actor") or "")
    cog = bot.get_cog("ServerStats")
    if cog is None:
        raise HTTPException(503, "Das Server-Stats-Modul ist noch nicht bereit.")

    async def work():
        await cog.refresh_now(guild)
        return await service.overview(bot, guild, actor)
    return await _run(work())
