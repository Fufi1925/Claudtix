"""Social notifications: settings for the dashboard and the way in for push messages.

``router`` is mounted under /extras and belongs to one server. ``inbox`` is
mounted under /social. Only the website calls it, with a signed assertion; the
signature of the platform itself is checked in utils/social_platforms.py.
"""
from __future__ import annotations

import asyncio
import base64
import binascii
from typing import TYPE_CHECKING

from fastapi import APIRouter, Depends, HTTPException

from api.dependencies import get_bot
from api.routes.extras import _actor, _guild_or_404, _test_allowed, _test_result
from utils import community_cards as cards, feature_audit, social_platforms as platforms, social_service as service, social_store as store

if TYPE_CHECKING:
    from core.universitybot import universitybot

router, inbox = APIRouter(), APIRouter()
STATUS = {"missing": 404, "not_found": 404, "not_found_id": 404, "starting": 503, "unavailable": 503, "rate_limited": 503, "not_configured": 409}


def _refuse(error: Exception) -> HTTPException:
    return HTTPException(STATUS.get(getattr(error, "code", ""), 400), str(error))


def _check_channel(guild, value, saved=()) -> int:
    if not str(value or "").isdigit():
        raise HTTPException(400, "Wähle zuerst einen Kanal.")
    if str(value) not in saved and cards.channel_problem(guild, value) in ("channel_missing", "channel_hidden"):
        raise HTTPException(400, "Den Kanal gibt es nicht oder der Bot sieht ihn nicht.")
    return int(value)


def check_targets(guild, member, data: dict, before: dict | None = None) -> None:
    """New channels and roles have to exist, and nobody reaches more people than in Discord itself."""
    events = before["config"]["events"] if before else {}
    saved = {str(before["channel_id"])} | {event["channel"] for event in events.values()} if before else set()
    for event in (data.get("events") or {}).values() if isinstance(data.get("events"), dict) else ():
        if isinstance(event, dict) and event.get("channel"):
            _check_channel(guild, event["channel"], saved)
    role_id = str((data.get("card") or {}).get("ping_role") or "") if isinstance(data.get("card"), dict) else ""
    if role_id.isdigit() and role_id != (before["config"]["card"]["ping_role"] if before else None):
        role = guild.get_role(int(role_id))
        if role is None:
            raise HTTPException(400, "Die erwähnte Rolle gibt es nicht mehr.")
        if member is not None and not role.mentionable and not member.guild_permissions.mention_everyone:
            raise HTTPException(403, "Du darfst diese Rolle in Discord nicht erwähnen.")


async def _sub(guild_id: int, sub_id: int) -> dict:
    found = await asyncio.to_thread(store.get_sub, guild_id, sub_id, platforms.kinds_of)
    if found is None:
        raise HTTPException(404, "Diesen Eintrag gibt es nicht mehr.")
    return found


async def _done(bot, guild, text: str, **extra) -> dict:
    return {"status": "success", "result": text, "config": await service.overview(bot, guild), **extra}


@router.get("/{guild_id}/notify", summary="Platforms, creators and sent notifications")
async def get_notify(guild_id: int, bot: "universitybot" = Depends(get_bot)):
    return await service.overview(bot, _guild_or_404(bot, guild_id))


@router.post("/{guild_id}/notify", summary="Follow a creator")
async def add_creator(guild_id: int, data: dict, bot: "universitybot" = Depends(get_bot)):
    guild = _guild_or_404(bot, guild_id)
    channel = _check_channel(guild, data.get("channel_id"))
    patch = {key: data[key] for key in ("events", "card") if isinstance(data.get(key), dict)}
    if str(data.get("role_id") or "").isdigit():
        patch["card"] = {**patch.get("card", {}), "ping_role": str(data["role_id"])}
    check_targets(guild, _actor(guild, data), patch)
    try:
        sub, new = await service.add(bot, guild, str(data.get("platform") or "youtube"), str(data.get("name") or ""), channel, patch)
    except (store.SocialError, cards.CardError) as error:
        raise _refuse(error) from None
    await feature_audit.log_action("notify_added", actor=str(data.get("actor", "dashboard")), guild_id=guild_id,
                                   detail=f"{sub['source']['platform']}: {sub['source']['title']}")
    return await _done(bot, guild, "Gespeichert.", id=str(sub["id"]), new=new)


@router.post("/{guild_id}/notify/link", summary="Create the link a TikTok creator signs in with")
async def tiktok_link(guild_id: int, data: dict, bot: "universitybot" = Depends(get_bot)):
    guild = _guild_or_404(bot, guild_id)
    channel = _check_channel(guild, data.get("channel_id"))
    _test_allowed("notify-link", guild_id)
    try:
        return {"status": "success", **await service.connect_link(bot, guild, str(data.get("actor") or ""), channel)}
    except store.SocialError as error:
        raise _refuse(error) from None


@router.patch("/{guild_id}/notify/{sub_id}", summary="Change one creator")
async def patch_creator(guild_id: int, sub_id: int, data: dict, bot: "universitybot" = Depends(get_bot)):
    guild, before = _guild_or_404(bot, guild_id), await _sub(guild_id, sub_id)
    if "channel_id" in data:
        _check_channel(guild, data["channel_id"], {str(before["channel_id"])})
    check_targets(guild, _actor(guild, data), data, before)
    try:
        after = await asyncio.to_thread(store.change, guild_id, sub_id, data, platforms.kinds_of)
    except (store.SocialError, cards.CardError) as error:
        raise _refuse(error) from None
    worker = service.engine(bot)
    if worker:
        worker.soon([after["source_id"]])
    await feature_audit.log_action("notify_saved", actor=str(data.get("actor", "dashboard")), guild_id=guild_id,
                                   detail=f"{before['source']['title']}: " + ", ".join(sorted(set(data) - {"actor"})))
    return await _done(bot, guild, "Zurückgesetzt." if data.get("reset") is True else "Gespeichert.")


@router.delete("/{guild_id}/notify/{sub_id}", summary="Stop following a creator")
async def delete_creator(guild_id: int, sub_id: int, actor: str = "", bot: "universitybot" = Depends(get_bot)):
    guild = _guild_or_404(bot, guild_id)
    gone = await service.remove(bot, guild_id, sub_id)
    if gone is None:
        raise HTTPException(404, "Diesen Eintrag gibt es nicht mehr.")
    await feature_audit.log_action("notify_removed", actor=actor or "dashboard", guild_id=guild_id, detail=f"{gone['platform']}: {gone['title']}")
    return await _done(bot, guild, "Entfernt.")


@router.post("/{guild_id}/notify/{sub_id}/test", summary="Send the message as a test")
async def test_creator(guild_id: int, sub_id: int, data: dict, bot: "universitybot" = Depends(get_bot)):
    guild, sub = _guild_or_404(bot, guild_id), await _sub(guild_id, sub_id)
    draft = data.get("draft") if isinstance(data.get("draft"), dict) else {}
    _test_allowed("notify", guild_id)
    try:
        return _test_result(*await service.send_test(bot, guild, sub, draft, str(data.get("kind") or "")))
    except (store.SocialError, cards.CardError) as error:
        raise _refuse(error) from None


@router.post("/{guild_id}/notify/retry/{delivery_id}", summary="Send a failed notification again")
async def retry_delivery(guild_id: int, delivery_id: int, data: dict | None = None, bot: "universitybot" = Depends(get_bot)):
    guild = _guild_or_404(bot, guild_id)
    if not await asyncio.to_thread(store.again, guild_id, delivery_id):
        raise HTTPException(404, "Diese Meldung lässt sich nicht erneut senden.")
    worker = service.engine(bot)
    if worker:
        worker.wake.set()
    await feature_audit.log_action("notify_retry", actor=str((data or {}).get("actor", "dashboard")), guild_id=guild_id, detail=str(delivery_id))
    return await _done(bot, guild, "Die Meldung wird gleich noch einmal gesendet.")


# ── From the website ────────────────────────────────────────────────


@inbox.post("/push/{platform}", summary="Push message of a platform")
async def push(platform: str, data: dict, bot: "universitybot" = Depends(get_bot)):
    try:
        body = base64.b64decode(str(data.get("body") or ""), validate=True)
        worker = service.need_engine(bot)
    except (binascii.Error, ValueError):
        raise HTTPException(503 if service.engine(bot) is None else 400, "Invalid push message") from None
    texts = {name: {str(key).lower(): str(value)[:2000] for key, value in data[name].items()} if isinstance(data.get(name), dict) else {} for name in ("query", "headers")}
    status, text = await worker.push(platform, "GET" if data.get("method") == "GET" else "POST", texts["query"], texts["headers"], body)
    return {"status": status, "text": text}


@inbox.post("/connected", summary="A TikTok creator finished signing in")
async def connected(data: dict, bot: "universitybot" = Depends(get_bot)):
    try:
        return await service.connected(bot, str(data.get("state") or "")[:200], str(data.get("code") or "")[:2000])
    except store.SocialError as error:
        raise _refuse(error) from None
