"""Admin grants and owner-managed, write-only hosted credentials."""
from __future__ import annotations

import asyncio
import sqlite3
import time

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field

from api.dependencies import get_bot
from utils import custom_bots as store, dashboard_roles, feature_audit, guild_owner
from utils.custom_bot_runtime import validate_token

router = APIRouter()


def _actor(request):
    actor = request.headers.get("x-firewall-actor", "")
    if not store.SNOWFLAKE.fullmatch(actor):
        raise HTTPException(403, "An authenticated dashboard identity is required.")
    return actor


def _admin(request):
    actor = _actor(request)
    if not dashboard_roles.is_owner(actor):
        raise HTTPException(403, "Only dashboard administrators can manage Custom Bot grants.")
    return actor


def _grant(guild_id, request, *, strict=True):
    actor = _actor(request)
    row = store.get(guild_id)
    # A transferred owner may manage an existing grant for this server.
    # Assignment never provisions a paid grant or changes its billing account.
    assignment = guild_owner.record(guild_id)
    assigned = assignment.get("actor") != "member-left" and str(assignment.get("user_id", "")) == actor
    if not row or (row["user_id"] != actor and not assigned):
        if not strict:
            return None
        raise HTTPException(403, "Your account and this server must both be whitelisted for Custom Bot.")
    return row


async def _remove(guild_id, row, bot, *, revoke=False):
    manager = getattr(bot, "custom_bots", None)
    if manager is None or manager.leader is None:
        raise HTTPException(503, "Bot handover in progress. Try again shortly.")

    async def perform():
        current = store.get(guild_id)
        if not current:
            return
        if current["user_id"] != row["user_id"] or current["revision"] != row["revision"]:
            raise HTTPException(409, "The grant changed. Reload this page.")
        # Invalidate the desired revision before yielding to process shutdown.
        with store.connection() as db:
            db.execute("UPDATE custom_bots SET token_encrypted=NULL,revision=revision+1 WHERE guild_id=?", (guild_id,))
        if manager and guild_id in manager.workers:
            await manager.workers.pop(guild_id).close()
        if manager:
            manager.retry.pop(guild_id, None)
            await manager.restore(guild_id, row["application_id"])
        else:
            store.set_runtime(guild_id, status="main", detail="The main bot is active.")
        if revoke:
            with store.connection() as db:
                db.execute("DELETE FROM custom_bots WHERE guild_id=?", (guild_id,))
        store.invalidate()

    if manager:
        async with manager.lock:
            await perform()
    else:
        await perform()


class Grant(BaseModel):
    model_config = ConfigDict(extra="ignore")
    user_id: str = Field(pattern=r"^[1-9][0-9]{16,19}$")
    guild_id: str = Field(pattern=r"^[1-9][0-9]{16,19}$")


class Credential(BaseModel):
    model_config = ConfigDict(extra="ignore")
    # Length/format errors are raised manually without FastAPI echoing the
    # submitted secret in validation details and browser console logs.
    token: str = Field(repr=False)
    application_id: str = Field(pattern=r"^[1-9][0-9]{16,19}$")


def _status(row):
    result = store.public(row)
    if row:
        result.update(store.hosting_configuration())
    return result


@router.get("/admin/custom-bots")
async def admin_list(request: Request):
    _admin(request)
    return {"entries": [store.public(row) for row in store.rows()]}


@router.post("/admin/custom-bots")
async def admin_grant(data: Grant, request: Request, bot=Depends(get_bot)):
    actor = _admin(request)
    if bot._connection._get_guild(int(data.guild_id)) is None:
        raise HTTPException(400, "The main bot must be in the whitelisted server.")
    existing = store.get(data.guild_id)
    if existing and existing["user_id"] != data.user_id:
        raise HTTPException(409, "Revoke the existing grant before assigning this server to another user.")
    with store.connection() as db:
        db.execute("INSERT INTO custom_bots(guild_id,user_id,granted_by,updated_at) VALUES (?,?,?,?) ON CONFLICT(guild_id) DO NOTHING",
                   (data.guild_id, data.user_id, actor, time.time()))
    await feature_audit.log_action("custom_bot_grant", actor=actor, guild_id=data.guild_id, detail="Whitelisted account " + data.user_id)
    return store.public(store.get(data.guild_id))


@router.delete("/admin/custom-bots/{guild_id}")
async def admin_revoke(guild_id: str, request: Request, bot=Depends(get_bot)):
    actor = _admin(request)
    row = store.get(guild_id)
    if not row:
        return {"ok": True}
    await _remove(guild_id, row, bot, revoke=True)
    await feature_audit.log_action("custom_bot_revoke", actor=actor, guild_id=guild_id)
    return {"ok": True}


@router.get("/custom-bot/{guild_id}")
async def get_status(guild_id: str, request: Request):
    return _status(_grant(guild_id, request, strict=False))


@router.post("/custom-bot/{guild_id}")
async def connect(guild_id: str, data: Credential, request: Request, bot=Depends(get_bot)):
    row = _grant(guild_id, request)
    if row["token_encrypted"]:
        raise HTTPException(409, "Remove the existing token before connecting another bot.")
    try:
        encrypted = store.encrypt(data.token)
    except ValueError as exc:
        raise HTTPException(503, str(exc)) from None
    manager = getattr(bot, "custom_bots", None)
    if manager is None or manager.leader is None or not bot.is_ready():
        raise HTTPException(503, "The main bot is still starting. Try again shortly.")
    try:
        async with asyncio.timeout(60):
            user = await validate_token(data.token, guild_id, bot.user.id, data.application_id)
    except TimeoutError:
        raise HTTPException(504, "Discord validation took too long. Please try again.") from None
    try:
        with store.connection() as db:
            # Recheck the grant after network I/O to prevent revoked/stale writes.
            if db.execute("SELECT 1 FROM music_bots WHERE application_id=?", (str(user["id"]),)).fetchone():
                raise HTTPException(409, "This application is already used by a music bot.")
            updated = db.execute("UPDATE custom_bots SET token_encrypted=?,application_id=?,bot_name=?,revision=revision+1,status='starting',installation_stage=1,error_code='',retry_at=0,panel_report='{}',detail='Connecting the custom bot.',updated_at=? WHERE guild_id=? AND user_id=? AND revision=? AND token_encrypted IS NULL",
                (encrypted, str(user["id"]), str(user["username"]), time.time(), guild_id, row["user_id"], row["revision"]))
            if updated.rowcount != 1:
                raise HTTPException(409, "The grant changed. Reload this page.")
            db.execute("INSERT OR IGNORE INTO custom_bot_identities VALUES (?,?)", (guild_id, str(user["id"])))
    except sqlite3.IntegrityError:
        raise HTTPException(409, "This bot is already assigned to a different server.") from None
    manager.retry.pop(guild_id, None)
    await feature_audit.log_action("custom_bot_connect", actor=row["user_id"], guild_id=guild_id, detail="Application " + str(user["id"]))
    return _status(store.get(guild_id))


@router.delete("/custom-bot/{guild_id}")
async def disconnect(guild_id: str, request: Request, bot=Depends(get_bot)):
    row = _grant(guild_id, request)
    await _remove(guild_id, row, bot)
    await feature_audit.log_action("custom_bot_disconnect", actor=row["user_id"], guild_id=guild_id)
    return _status(store.get(guild_id))


@router.patch("/custom-bot/{guild_id}")
async def retry_installation(guild_id: str, request: Request, bot=Depends(get_bot)):
    row = _grant(guild_id, request)
    manager = getattr(bot, "custom_bots", None)
    if manager is None or manager.leader is None or not bot.is_ready():
        raise HTTPException(503, "The main bot is still starting. Try again shortly.")
    async with manager.lock:
        current = _grant(guild_id, request)
        if current["revision"] != row["revision"]:
            raise HTTPException(409, "The grant changed. Reload this page.")
        if guild_id in manager.workers:
            raise HTTPException(503, "Bot handover in progress. Try again shortly.")
        if not current["token_encrypted"] or current["status"] != "error":
            raise HTTPException(409, "Only a failed installation can be restarted.")
        if current["error_code"] == "rate_limited" and current["retry_at"] > time.time():
            raise HTTPException(429, "Discord has requested a pause. Wait for the next automatic attempt.")
        # Keep the encrypted token; begin a new, independently fenced attempt.
        with store.connection() as db:
            db.execute("UPDATE custom_bots SET revision=revision+1,runtime_id=NULL,active_bot_id=NULL,lease_until=0,status='starting',installation_stage=1,error_code='',retry_at=0,detail='Connecting the custom bot.',updated_at=? WHERE guild_id=?",
                       (time.time(), guild_id))
        manager.retry.pop(guild_id, None)
        store.invalidate()
    await feature_audit.log_action("custom_bot_retry", actor=row["user_id"], guild_id=guild_id)
    return _status(store.get(guild_id))


@router.get("/custom-bot-runtime")
async def runtime(bot=Depends(get_bot)):
    if not store.WORKER:
        raise HTTPException(404, "Not found.")
    guild = bot._connection._get_guild(store.WORKER_GUILD)
    return {"ready": bool(bot.is_ready() and guild and "cogs" in bot.extensions and getattr(bot, "custom_bot_prepared", False)),
            "error": "features_unavailable" if bot.is_ready() and "cogs" not in bot.extensions else None,
            "progress_at": getattr(bot, "custom_bot_handover_progress", 0),
            "bot_id": str(bot.user.id) if bot.user else None}
