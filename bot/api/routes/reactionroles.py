"""Role panels for the dashboard. The rules live in utils/reaction_role_service.py."""
from __future__ import annotations

import asyncio
from typing import TYPE_CHECKING

from fastapi import APIRouter, Depends, HTTPException

from api.dependencies import get_bot
from api.routes.extras import _actor, _guild_or_404
from utils import feature_audit, reaction_role_service as service, reaction_role_store as store

if TYPE_CHECKING:
    from core.universitybot import universitybot

router = APIRouter()
_STATUS = {"missing": 404, "message_gone": 404, "starting": 503, "hidden": 403}


def _refuse(error: store.PanelError) -> HTTPException:
    return HTTPException(_STATUS.get(error.code, 400), str(error))


async def _done(bot, guild, text: str, **extra) -> dict:
    return {"status": "success", "result": text, "config": await service.overview(bot, guild), **extra}


async def _note(action: str, data: dict, guild_id: int, detail: str = "") -> None:
    await feature_audit.log_action(action, actor=str(data.get("actor") or "dashboard"), guild_id=guild_id, detail=detail)


@router.get("/{guild_id}/reactionroles", summary="Role panels with roles, problems and links")
async def get_panels(guild_id: int, bot: "universitybot" = Depends(get_bot)):
    try:
        return await service.overview(bot, _guild_or_404(bot, guild_id))
    except store.PanelError as error:
        raise _refuse(error) from None


@router.get("/{guild_id}/reactionroles/messages", summary="Latest messages of a channel to choose from")
async def get_messages(guild_id: int, channel_id: str, actor: str = "", bot: "universitybot" = Depends(get_bot)):
    guild = _guild_or_404(bot, guild_id)
    member = _actor(guild, {"actor": actor})
    if member is None:
        raise HTTPException(403, "Nachrichten siehst du nur als Mitglied dieses Servers.")
    try:
        return {"messages": await service.recent_messages(guild, member, channel_id)}
    except store.PanelError as error:
        raise _refuse(error) from None


@router.post("/{guild_id}/reactionroles", summary="Create a panel and post it")
async def create_panel(guild_id: int, data: dict, bot: "universitybot" = Depends(get_bot)):
    guild = _guild_or_404(bot, guild_id)
    try:
        if data.get("message_link"):
            channel_id, message_id = service.parse_link(guild, data["message_link"])
            data = {**data, "channel_id": str(channel_id), "message_id": str(message_id)}
        panel = await service.engine(bot).save(guild, _actor(guild, data), data)
    except store.PanelError as error:
        raise _refuse(error) from None
    await _note("reactionrole_add", data, guild_id, f"{panel['kind']} · {len(panel['roles'])}")
    return await _done(bot, guild, "Panel erstellt.", panel_id=panel["panel_id"])


@router.patch("/{guild_id}/reactionroles", summary="Settings for the whole server")
async def patch_settings(guild_id: int, data: dict, bot: "universitybot" = Depends(get_bot)):
    guild = _guild_or_404(bot, guild_id)
    if type(data.get("dm_enabled")) is not bool:
        raise HTTPException(400, "Sende An oder Aus.")
    await asyncio.to_thread(store.set_dm, guild_id, data["dm_enabled"])
    await _note("reactionrole_settings", data, guild_id)
    return await _done(bot, guild, "Gespeichert.")


@router.post("/{guild_id}/reactionroles/verify", summary="Look at every message in Discord and repair reactions")
async def verify_panels(guild_id: int, data: dict | None = None, bot: "universitybot" = Depends(get_bot)):
    guild = _guild_or_404(bot, guild_id)
    try:
        report = await service.engine(bot).check(guild)
    except store.PanelError as error:
        raise _refuse(error) from None
    return await _done(bot, guild, "Geprüft.", **report)


@router.patch("/{guild_id}/reactionroles/{panel_id}", summary="Change a panel. Only the sent fields change")
async def patch_panel(guild_id: int, panel_id: str, data: dict, bot: "universitybot" = Depends(get_bot)):
    guild = _guild_or_404(bot, guild_id)
    try:
        await service.engine(bot).save(guild, _actor(guild, data), data, panel_id)
    except store.PanelError as error:
        raise _refuse(error) from None
    await _note("reactionrole_edit", data, guild_id, ", ".join(sorted(set(data) - {"actor"})))
    return await _done(bot, guild, "Gespeichert.", panel_id=panel_id)


@router.post("/{guild_id}/reactionroles/{panel_id}/resend", summary="Send the panel message again")
async def resend_panel(guild_id: int, panel_id: str, data: dict | None = None, bot: "universitybot" = Depends(get_bot)):
    guild = _guild_or_404(bot, guild_id)
    try:
        await service.engine(bot).resend(guild, panel_id)
    except store.PanelError as error:
        raise _refuse(error) from None
    await _note("reactionrole_resend", data or {}, guild_id)
    return await _done(bot, guild, "Panel neu gesendet.")


@router.delete("/{guild_id}/reactionroles/{panel_id}", summary="Delete a panel. Members keep their roles")
async def delete_panel(guild_id: int, panel_id: str, actor: str = "", bot: "universitybot" = Depends(get_bot)):
    guild = _guild_or_404(bot, guild_id)
    try:
        await service.engine(bot).delete(guild, panel_id)
    except store.PanelError as error:
        raise _refuse(error) from None
    await _note("reactionrole_remove", {"actor": actor}, guild_id)
    return await _done(bot, guild, "Panel gelöscht.")
