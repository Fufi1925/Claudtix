"""Anti-Nuke for the dashboard. Rules and checks live in utils/antinuke_service.py.

The separate paths for one exception, one area and one limit are older than
version 2. They stay until every dashboard sends a single change.
"""
from __future__ import annotations

import asyncio
from typing import TYPE_CHECKING

from fastapi import APIRouter, Depends, HTTPException

from api.dependencies import get_bot
from utils import antinuke_service as service, antinuke_store as store, feature_audit, nuke_alert

if TYPE_CHECKING:
    from core.universitybot import universitybot

router = APIRouter()
DB_PATH = store.DB_PATH
ACTIONS = store.AREAS


def _guild(bot, guild_id: int):
    guild = bot.get_guild(guild_id)
    if guild is None:
        raise HTTPException(404, "Der Bot ist nicht auf diesem Server oder noch nicht bereit.")
    return guild


async def _change(bot, guild_id: int, actor, patch: dict) -> dict:
    guild = _guild(bot, guild_id)
    try:
        await service.update(bot, guild, actor, patch)
    except store.AntinukeError as error:
        raise HTTPException(403 if error.code in ("not_allowed", "owner_only") else 503 if error.code == "not_loaded" else 400,
                            str(error) if service.guild_locale.language(guild_id) == "de" else error.en) from error
    return {"result": "Gespeichert.", "config": await service.overview(bot, guild, actor)}


@router.get("/{guild_id}", summary="Anti-nuke settings, incidents and checks")
async def get_antinuke(guild_id: int, actor: str = "", bot: "universitybot" = Depends(get_bot)):
    return await service.overview(bot, _guild(bot, guild_id), actor)


@router.patch("/{guild_id}", summary="Change anti-nuke")
async def patch_antinuke(guild_id: int, data: dict, bot: "universitybot" = Depends(get_bot)):
    """One change with any number of fields. Everything or nothing is saved."""
    patch = {key: value for key, value in data.items() if key != "actor"}
    if "status" in patch:
        patch["enabled"] = patch.pop("status")
    if not patch:
        raise HTTPException(400, "Keine Änderung gesendet.")
    return await _change(bot, guild_id, data.get("actor"), patch)


@router.put("/{guild_id}/whitelist/{user_id}", summary="Set one entry's actions")
async def put_whitelist(guild_id: int, user_id: int, data: dict, bot: "universitybot" = Depends(get_bot)):
    actions = data.get("actions")
    if not isinstance(actions, dict):
        raise HTTPException(400, "„actions“ muss ein Objekt sein.")
    unknown = set(actions) - set(ACTIONS)
    if unknown:
        raise HTTPException(400, "Unbekannte Aktion: " + ", ".join(sorted(unknown)))
    return await _change(bot, guild_id, data.get("actor"), {"exceptions": {str(user_id): [key for key, allowed in actions.items() if allowed is True]}})


@router.delete("/{guild_id}/whitelist/{user_id}", summary="Remove an entry")
async def delete_whitelist(guild_id: int, user_id: int, actor: str = "", bot: "universitybot" = Depends(get_bot)):
    if user_id not in (await asyncio.to_thread(store.load, guild_id))["exceptions"]:
        raise HTTPException(404, "Dieser Eintrag existiert nicht.")
    return await _change(bot, guild_id, actor, {"exceptions": {str(user_id): None}})


@router.patch("/{guild_id}/modules", summary="Switch one area")
async def patch_module(guild_id: int, data: dict, bot: "universitybot" = Depends(get_bot)):
    return await _change(bot, guild_id, data.get("actor"), {"areas": {str(data.get("action") or ""): {"enabled": data.get("enabled")}}})


@router.patch("/{guild_id}/thresholds", summary="Change one limit")
async def patch_threshold(guild_id: int, data: dict, bot: "universitybot" = Depends(get_bot)):
    change = {"limit": data.get("limit") if data.get("advanced") is True else None, "window": data.get("window_seconds")}
    return await _change(bot, guild_id, data.get("actor"), {"areas": {str(data.get("action") or ""): change}})


@router.patch("/{guild_id}/alerts", summary="Change where reports go")
async def patch_alerts(guild_id: int, data: dict, bot: "universitybot" = Depends(get_bot)):
    guild, actor = _guild(bot, guild_id), data.get("actor")
    try:
        await service.update_alerts(guild, actor, {key: value for key, value in data.items() if key != "actor"})
    except store.AntinukeError as error:
        raise HTTPException(403 if error.code == "not_allowed" else 400, str(error) if service.guild_locale.language(guild_id) == "de" else error.en) from error
    return {"result": "Gespeichert.", "config": await service.overview(bot, guild, actor)}


@router.post("/{guild_id}/test", summary="Send a test report")
async def test_alert(guild_id: int, bot: "universitybot" = Depends(get_bot)):
    channel = await nuke_alert.send_test(_guild(bot, guild_id))
    if channel is None:
        raise HTTPException(400, service.PROBLEMS["no_channel"][0 if service.guild_locale.language(guild_id) == "de" else 1])
    return {"result": f"#{channel.name}", "channel": channel.name}


# ══════════════════════════════════════════════════════════════════════
#  Vertraute Bots -- global, nur fuer Admins
# ══════════════════════════════════════════════════════════════════════


@router.get("/trusted/list", summary="Die vertrauten Bots")
async def list_trusted(bot: "universitybot" = Depends(get_bot)):
    """Alle Bots, die der Anti-Nuke nie angreift.

    Die Liste gilt fuer **alle** Server. Server-Inhaber sehen sie im
    eigenen Anti-Nuke-Reiter, aendern kann sie nur das Team -- sonst
    traegt jeder seinen Zweitbot ein und der Schutz ist ausgehebelt.
    """
    from utils import trusted_bots

    return {
        "bots": trusted_bots.list_all(bot),
        "builtin_count": len(trusted_bots.ALWAYS),
        "env_name": trusted_bots.TRUSTED_ENV,
    }


@router.post("/trusted", summary="Einen Bot eintragen")
async def add_trusted(data: dict, bot: "universitybot" = Depends(get_bot)):
    from utils import trusted_bots

    ergebnis = trusted_bots.add(
        data.get("bot_id"),
        note=str(data.get("note") or ""),
        actor=str(data.get("actor") or ""),
    )

    if not ergebnis["ok"]:
        meldungen = {
            "invalid_id": "Das ist keine gültige Discord-ID — nur Ziffern.",
            "builtin": "Dieser Bot steht fest auf der Liste und ist "
                       "immer geschützt.",
            "exists": "Dieser Bot steht schon auf der Liste.",
        }
        raise HTTPException(
            status_code=400,
            detail=meldungen.get(ergebnis["error"], "Das hat nicht geklappt."),
        )

    await feature_audit.log_action(
        "trusted_bot_added",
        actor=str(data.get("actor", "dashboard")),
        detail=str(ergebnis["bot_id"]),
    )
    return {"result": "Der Bot wird vom Anti-Nuke nicht mehr angegriffen.",
            "bots": trusted_bots.list_all(bot)}


@router.delete("/trusted/{bot_id}", summary="Einen Bot austragen")
async def remove_trusted(
    bot_id: str, actor: str = "", bot: "universitybot" = Depends(get_bot)
):
    from utils import trusted_bots

    ergebnis = trusted_bots.remove(bot_id)

    if not ergebnis["ok"]:
        meldungen = {
            "invalid_id": "Das ist keine gültige Discord-ID.",
            "builtin": "Dieser Bot lässt sich nicht entfernen — ohne ihn "
                       "würde der Anti-Nuke den eigenen Rettungsbot bannen.",
            "from_env": f"Dieser Bot steht in der Variablen "
                        f"{trusted_bots.TRUSTED_ENV} und lässt sich nur dort "
                        "entfernen.",
            "unknown": "Dieser Bot steht nicht auf der Liste.",
        }
        # `builtin` und `from_env` sind keine Fehler des Aufrufers,
        # sondern Auskuenfte -- trotzdem 400: die Aktion ist nicht
        # ausgefuehrt worden, und ein 200 wuerde das Gegenteil sagen.
        raise HTTPException(
            status_code=400,
            detail=meldungen.get(ergebnis["error"], "Das hat nicht geklappt."),
        )

    await feature_audit.log_action(
        "trusted_bot_removed", actor=actor or "dashboard",
        detail=str(ergebnis["bot_id"]),
    )
    return {"result": "Der Bot ist nicht mehr geschützt.",
            "bots": trusted_bots.list_all(bot)}
