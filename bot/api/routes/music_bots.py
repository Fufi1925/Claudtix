"""Only verified dashboard owners may submit music-bot credentials."""
from __future__ import annotations

import asyncio
import json

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request

from api.dependencies import get_bot
from api.routes.custom_bots import _admin
from utils import music_bots as store, feature_audit
from utils import custom_bots as credentials

router = APIRouter()


def fail(status, code):
    raise HTTPException(status, code)


async def body(request):
    # No Pydantic secret field: its validation input must never echo a token.
    raw = bytearray()
    async for chunk in request.stream():
        raw.extend(chunk)
        if len(raw) > 2048:
            fail(413, "payload_too_large")
    try:
        value = json.loads(raw)
    except (ValueError, UnicodeError):
        fail(400, "invalid_request")
    if not isinstance(value, dict):
        fail(400, "invalid_request")
    return value


async def validate_token(token, main_id):
    if not isinstance(token, str) or not 30 <= len(token) <= 256 or any(c.isspace() for c in token):
        fail(400, "invalid_token")
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.get("https://discord.com/api/v10/users/@me", headers={"Authorization": "Bot " + token})
        if response.status_code == 401:
            fail(400, "invalid_token")
        if response.status_code == 429:
            fail(429, "validation_rate_limited")
        if response.status_code != 200:
            fail(502, "discord_unavailable")
        user = response.json()
    except (httpx.HTTPError, ValueError):
        fail(502, "discord_unavailable")
    if not isinstance(user, dict) or not user.get("bot") or not credentials.SNOWFLAKE.fullmatch(str(user.get("id", ""))):
        fail(400, "bot_token_required")
    if str(user["id"]) == str(main_id):
        fail(400, "main_bot_identity")
    return str(user["id"]), str(user.get("username") or "Music bot")[:80]


@router.get("/admin/music-bots")
async def listing(request: Request, bot=Depends(get_bot)):
    _admin(request)
    manager = getattr(bot, "music_bots", None)
    entries = await asyncio.to_thread(store.rows)
    return {"limit": store.LIMIT, "prefix": store.PREFIX, "manager_ready": bool(manager and manager.leader),
            "hosting": credentials.hosting_configuration(),
            "entries": [{**store.public(row), **(manager.public_state(row) if manager else {"status": "restart_required"})} for row in entries]}


@router.post("/admin/music-bots")
async def connect(request: Request, bot=Depends(get_bot)):
    actor = _admin(request)
    data = await body(request)
    manager = getattr(bot, "music_bots", None)
    if manager is None or not manager.leader:
        fail(503, "restart_required")
    if not credentials.hosting_configuration()["hosting_configured"]:
        fail(503, "encryption_unavailable")
    if len(await asyncio.to_thread(store.rows)) >= store.LIMIT:
        fail(409, "limit_reached")
    application_id, name = await validate_token(data.get("token"), bot.user.id)
    try:
        result = await asyncio.to_thread(store.add, application_id, name, data["token"], actor)
    except store.Conflict as error:
        fail(409, str(error))
    manager.wake.set()
    await feature_audit.log_action("music_bot_add", actor=actor, detail="Application " + application_id)
    return {**result, "status": "starting"}


@router.patch("/admin/music-bots/{application_id}")
async def change(application_id: str, request: Request, bot=Depends(get_bot)):
    actor = _admin(request)
    data = await body(request)
    if not isinstance(data.get("enabled"), bool):
        fail(400, "invalid_request")
    if not await asyncio.to_thread(store.update, application_id, data["enabled"]):
        fail(404, "not_found")
    manager = getattr(bot, "music_bots", None)
    if manager:
        manager.wake.set()
    await feature_audit.log_action("music_bot_update", actor=actor, detail="Application " + application_id)
    return {"ok": True}


@router.delete("/admin/music-bots/{application_id}")
async def disconnect(application_id: str, request: Request, bot=Depends(get_bot)):
    actor = _admin(request)
    await asyncio.to_thread(store.remove, application_id)
    manager = getattr(bot, "music_bots", None)
    if manager:
        manager.wake.set()
    await feature_audit.log_action("music_bot_remove", actor=actor, detail="Application " + application_id)
    return {"ok": True}
