"""AutoMod for the dashboard. Rules and checks live in utils/automod_service.py."""
from __future__ import annotations

from typing import TYPE_CHECKING

from fastapi import APIRouter, Depends, HTTPException

from api.dependencies import get_bot
from utils import automod_service as service, automod_store as store, guild_locale

if TYPE_CHECKING:
    from core.universitybot import universitybot

router = APIRouter()


def _guild(bot, guild_id: int):
    guild = bot.get_guild(guild_id)
    if guild is None:
        raise HTTPException(404, "Der Bot ist nicht auf diesem Server oder noch nicht bereit.")
    return guild


@router.get("/{guild_id}", summary="Automod settings, incidents and checks")
async def get_automod(guild_id: int, bot: "universitybot" = Depends(get_bot)):
    return await service.overview(bot, _guild(bot, guild_id))


@router.patch("/{guild_id}", summary="Change automod")
async def patch_automod(guild_id: int, data: dict, bot: "universitybot" = Depends(get_bot)):
    """One change with any number of fields. Everything or nothing is saved."""
    guild = _guild(bot, guild_id)
    patch = {key: value for key, value in data.items() if key != "actor"}
    if not patch:
        raise HTTPException(400, "Keine Änderung gesendet.")
    try:
        await service.update(bot, guild, data.get("actor"), patch)
    except store.AutomodError as error:
        raise HTTPException(503 if error.code == "not_loaded" else 400, error.de if guild_locale.language(guild_id) == "de" else error.en) from error
    config = await service.overview(bot, guild)
    return {"status": "success", "result": "Gespeichert.", "warnings": config["warnings"], "config": config}


@router.post("/{guild_id}/reset", summary="Switch automod off, or restore its defaults")
async def reset_automod(guild_id: int, data: dict | None = None, bot: "universitybot" = Depends(get_bot)):
    """Switch, log channel, exceptions and history stay. ``keep_rules`` false restores the recommended rules."""
    data = data if isinstance(data, dict) else {}
    patch: dict = {"enabled": False}
    if data.get("keep_rules", True) is not True:
        patch = {"rules": {key: {"enabled": spec["recommended"], "punishment": "mute", "threshold": spec["limit"][0], "duration": spec["duration"],
                                 **({"window": spec["window"]} if spec["window"] else {})} for key, spec in store.RULES.items()}}
    return await patch_automod(guild_id, {**patch, "actor": data.get("actor")}, bot)
