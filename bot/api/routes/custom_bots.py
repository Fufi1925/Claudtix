"""Owner grants and the setup of custom bots.

The pages only change what is wanted: granted, token, enabled, revoked. The
supervisor in ``utils.custom_bot_runtime`` starts, switches and restores.
"""
from __future__ import annotations

import asyncio
import sqlite3
import time

import aiosqlite
import discord
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field

from api.dependencies import get_bot, run_on_bot_loop
from utils import custom_bot_checks as checks, custom_bots as store, dashboard_roles, feature_audit, guild_owner

router = APIRouter()
GUILD = r"^[1-9][0-9]{16,19}$"


def _actor(request):
    actor = request.headers.get("x-firewall-actor", "")
    if not store.SNOWFLAKE.fullmatch(actor):
        raise HTTPException(403, "An authenticated dashboard identity is required.")
    return actor


def _admin(request):
    actor = _actor(request)
    if not dashboard_roles.is_owner(actor):
        raise HTTPException(403, "Only bot owners can manage Custom Bot grants.")
    return actor


def _guild(bot, guild_id):
    """The main bot's own view, also while the custom bot handles the server."""
    if not store.SNOWFLAKE.fullmatch(guild_id):
        raise HTTPException(404, "Not found.")
    return bot._connection._get_guild(int(guild_id))


async def _manager(request, guild_id, bot):
    """Manage Server on exactly this server, checked again for every action."""
    actor = _actor(request)
    guild = _guild(bot, guild_id)
    member = guild.get_member(int(actor)) if guild else None
    if guild is not None and member is None:
        try:
            member = await run_on_bot_loop(guild.fetch_member(int(actor)))
        except discord.HTTPException:
            member = None
    permissions = getattr(member, "guild_permissions", None)
    allowed = guild is not None and (
        guild_owner.is_owner(guild, actor) or bool(permissions and (permissions.administrator or permissions.manage_guild))
        or dashboard_roles.is_owner(actor))
    if not allowed:
        raise HTTPException(403, "Manage Server permission is required on this server.")
    return actor


def _granted(guild_id):
    row = store.get(guild_id)
    if not row or row["revoked"]:
        raise HTTPException(403, "Custom Bot is not enabled for this server.")
    return row


def _running(bot):
    manager = getattr(bot, "custom_bots", None)
    if manager is None or manager.leader is None or not bot.is_ready():
        raise HTTPException(503, "The main bot is still starting. Try again shortly.")
    return manager


def _change(guild_id, revision, assignments, values=()):
    """Write only when nobody else changed this server in the meantime."""
    with store.connection() as db:
        updated = db.execute(f"UPDATE custom_bots SET {assignments},revision=revision+1,updated_at=? WHERE guild_id=? AND revision=? AND revoked=0",
                             (*values, time.time(), guild_id, revision))
        if updated.rowcount != 1:
            raise HTTPException(409, "The setup changed. Reload this page.")


def _problem(error):
    """The dashboard translates these codes. Discord's answer is never passed on."""
    return HTTPException(error.status, {"code": error.code})


async def _verify_settings(guild_id):
    from utils import verify_store
    async with aiosqlite.connect(verify_store.DB_PATH, timeout=15) as db:
        return await verify_store.get_settings(db, int(guild_id))


def _card(guild):
    if guild is None:
        return None
    return {"id": str(guild.id), "name": guild.name, "icon": str(guild.icon.url) if guild.icon else None,
            "members": guild.member_count or 0}


def _status(row, bot):
    result = store.public(row)
    if not result["allowed"]:
        return result
    guild = bot._connection._get_guild(int(row["guild_id"]))
    main = getattr(guild, "me", None) or bot.user
    result.update(store.hosting_configuration(), server=_card(guild),
                  main_bot={"name": getattr(main, "display_name", None) or "CloudTIX",
                            "avatar": str(main.display_avatar.url) if main else ""})
    if row["application_id"]:
        result["invite_url"] = checks.invite_url(row["application_id"], row["guild_id"])
        result["on_server"] = bool(guild and guild.get_member(int(row["application_id"])))
    return result


class Grant(BaseModel):
    model_config = ConfigDict(extra="ignore")
    guild_id: str = Field(pattern=GUILD)


class Credential(BaseModel):
    model_config = ConfigDict(extra="ignore")
    # Length and format are checked by hand: a validation error would echo the
    # submitted secret into the response and the browser console.
    token: str = Field(repr=False)


# ── Owner ─────────────────────────────────────────────────────────────


@router.get("/admin/custom-bots")
async def admin_list(request: Request, bot=Depends(get_bot)):
    _admin(request)
    rows = await asyncio.to_thread(store.rows)
    entries = [{**store.public(row), "allowed": not row["revoked"], "guild_id": row["guild_id"], "bot_name": row["bot_name"],
                "server": _card(bot._connection._get_guild(int(row["guild_id"])))} for row in rows]
    return {"entries": entries, "api": 2, **store.hosting_configuration()}


@router.get("/admin/custom-bots/servers")
async def admin_servers(request: Request, query: str = "", bot=Depends(get_bot)):
    """Find a server the main bot is on, by name or ID."""
    _admin(request)
    wanted = query.strip().casefold()[:100]
    if not wanted:
        return {"servers": []}
    granted = {row["guild_id"] for row in await asyncio.to_thread(store.rows) if not row["revoked"]}
    found = [guild for guild in bot._connection.guilds if wanted in guild.name.casefold() or wanted in str(guild.id)]
    found.sort(key=lambda guild: (str(guild.id) != wanted, not guild.name.casefold().startswith(wanted), guild.name.casefold()))
    return {"servers": [{**_card(guild), "granted": str(guild.id) in granted} for guild in found[:12]], "total": len(found)}


@router.post("/admin/custom-bots")
async def admin_grant(data: Grant, request: Request, bot=Depends(get_bot)):
    actor = _admin(request)
    if _guild(bot, data.guild_id) is None:
        raise HTTPException(400, {"code": "main_bot_missing"})

    def grant():
        with store.connection() as db:
            row = db.execute("SELECT revoked FROM custom_bots WHERE guild_id=?", (data.guild_id,)).fetchone()
            if row and row[0]:
                raise HTTPException(409, {"code": "still_returning"})
            db.execute("INSERT INTO custom_bots(guild_id,user_id,granted_by,granted_at,updated_at) VALUES (?,'',?,?,?) ON CONFLICT(guild_id) DO NOTHING",
                       (data.guild_id, actor, time.time(), time.time()))
    await asyncio.to_thread(grant)
    await feature_audit.log_action("custom_bot_grant", actor=actor, guild_id=data.guild_id, detail="granted")
    return _status(store.get(data.guild_id), bot)


@router.delete("/admin/custom-bots/{guild_id}")
async def admin_revoke(guild_id: str, request: Request, bot=Depends(get_bot)):
    actor = _admin(request)
    row = store.get(guild_id)
    if not row:
        return {"ok": True}
    if not row["revoked"]:
        # The supervisor hands the server back first and then deletes the row.
        _change(guild_id, row["revision"], "revoked=1,enabled=0,token_encrypted=NULL")
        manager = getattr(bot, "custom_bots", None)
        if manager:
            manager.wake(guild_id)
        await feature_audit.log_action("custom_bot_revoke", actor=actor, guild_id=guild_id)
    return {"ok": True}


# ── Server admins ─────────────────────────────────────────────────────


@router.get("/custom-bot/{guild_id}")
async def get_status(guild_id: str, request: Request, bot=Depends(get_bot)):
    _actor(request)
    if _guild(bot, guild_id) is None:
        return store.public(None)
    try:
        await _manager(request, guild_id, bot)
    except HTTPException:
        return store.public(None)  # Team members without Manage Server see no setup.
    return _status(await asyncio.to_thread(store.get, guild_id), bot)


@router.post("/custom-bot/{guild_id}/token")
async def save_token(guild_id: str, data: Credential, request: Request, bot=Depends(get_bot)):
    """First token or a new one. A rejected token changes nothing."""
    actor = await _manager(request, guild_id, bot)
    row = _granted(guild_id)
    manager = _running(bot)
    try:
        async with asyncio.timeout(11):
            user = await checks.identify(data.token, bot.user.id)
        encrypted = await asyncio.to_thread(store.encrypt, data.token)
    except checks.CheckError as error:
        raise _problem(error) from None
    except TimeoutError:
        raise HTTPException(504, {"code": "discord_unavailable"}) from None
    except ValueError:
        raise HTTPException(503, {"code": "encryption_error"}) from None
    other_bot = bool(row["application_id"]) and row["application_id"] != user["id"]
    if row["enabled"]:
        # A running server only changes to a bot that can take over right now.
        try:
            async with asyncio.timeout(11):
                _, results = await checks.check_custom_bot(data.token, guild_id, bot.user.id)
        except checks.CheckError as error:
            raise _problem(error) from None
        except TimeoutError:
            raise HTTPException(504, {"code": "discord_unavailable"}) from None
        if not checks.passed(results):
            raise HTTPException(409, {"code": "new_bot_not_ready", "checks": results, "name": user["name"],
                                      "invite_url": checks.invite_url(user["id"], guild_id)})

    def save():
        with store.connection() as db:
            if db.execute("SELECT 1 FROM music_bots WHERE application_id=?", (user["id"],)).fetchone():
                raise HTTPException(409, {"code": "used_by_music_bot"})
            if db.execute("SELECT 1 FROM custom_bots WHERE application_id=? AND guild_id<>?", (user["id"], guild_id)).fetchone():
                raise HTTPException(409, {"code": "used_by_other_server"})
        try:
            _change(guild_id, row["revision"], "token_encrypted=?,application_id=?,bot_name=?,bot_avatar=?,user_id=?,error_code='',retry_at=0,error_origin='',status=CASE WHEN enabled=1 THEN 'starting' ELSE 'main' END",
                    (encrypted, user["id"], user["name"], user["avatar"], actor))
        except sqlite3.IntegrityError:
            raise HTTPException(409, {"code": "used_by_other_server"}) from None
        with store.connection() as db:
            db.execute("INSERT OR IGNORE INTO custom_bot_identities VALUES (?,?)", (guild_id, user["id"]))
    await asyncio.to_thread(save)
    manager.wake(guild_id)
    await feature_audit.log_action("custom_bot_token", actor=actor, guild_id=guild_id,
                                   detail=("changed:" if other_bot else "connected:") + user["id"])
    return _status(store.get(guild_id), bot)


async def _check(guild_id, row, bot):
    guild = _guild(bot, guild_id)
    results = checks.check_main_bot(guild, await _verify_settings(guild_id))
    if not row["token_encrypted"]:
        return None, [{"key": "token", "state": "blocked"}] + results
    try:
        token = await asyncio.to_thread(store.decrypt, row["token_encrypted"])
    except (ValueError, RuntimeError):
        raise HTTPException(503, {"code": "encryption_error"}) from None
    try:
        async with asyncio.timeout(11):
            user, custom = await checks.check_custom_bot(token, guild_id, bot.user.id, checks.managed_roles(guild, row["application_id"]))
    except checks.CheckError as error:
        if error.code != "invalid_token":
            raise _problem(error) from None
        return None, [{"key": "token", "state": "blocked"}] + results
    except TimeoutError:
        raise HTTPException(504, {"code": "discord_unavailable"}) from None
    return user, custom + results


@router.post("/custom-bot/{guild_id}/check")
async def check(guild_id: str, request: Request, bot=Depends(get_bot)):
    """Ask Discord again. Saves nothing except a new name or picture."""
    await _manager(request, guild_id, bot)
    row = _granted(guild_id)
    user, results = await _check(guild_id, row, bot)
    if user and (user["name"], user["avatar"]) != (row["bot_name"], row["bot_avatar"]):
        def rename():
            with store.connection() as db:
                db.execute("UPDATE custom_bots SET bot_name=?,bot_avatar=? WHERE guild_id=? AND application_id=?",
                           (user["name"], user["avatar"], guild_id, user["id"]))
        await asyncio.to_thread(rename)
    return {**_status(store.get(guild_id), bot), "checks": results, "passed": checks.passed(results)}


@router.post("/custom-bot/{guild_id}/activate")
async def activate(guild_id: str, request: Request, bot=Depends(get_bot)):
    """Also the retry after an error. The main bot works until the switch succeeds."""
    actor = await _manager(request, guild_id, bot)
    row = _granted(guild_id)
    manager = _running(bot)
    if store.phase(row) in ("active", "starting"):
        return _status(row, bot)
    if row["active_bot_id"]:
        raise HTTPException(409, {"code": "still_returning"})
    if row["error_code"] == "rate_limited" and row["retry_at"] > time.time():
        raise HTTPException(429, {"code": "rate_limited"})
    _, results = await _check(guild_id, row, bot)
    if not checks.passed(results):
        raise HTTPException(409, {"code": "not_ready", "checks": results})
    await asyncio.to_thread(_change, guild_id, row["revision"],
                            "enabled=1,runtime_id=NULL,status='starting',installation_stage=1,error_code='',error_origin='',retry_at=0,panel_report='{}',activated_at=?", (time.time(),))
    manager.wake(guild_id)
    await feature_audit.log_action("custom_bot_activate", actor=actor, guild_id=guild_id, detail="application:" + str(row["application_id"]))
    return {**_status(store.get(guild_id), bot), "checks": results, "passed": True}


@router.post("/custom-bot/{guild_id}/deactivate")
async def deactivate(guild_id: str, request: Request, bot=Depends(get_bot)):
    """The main bot takes over again. The token stays for a later activation."""
    actor = await _manager(request, guild_id, bot)
    row = _granted(guild_id)
    manager = _running(bot)
    if row["enabled"]:
        await asyncio.to_thread(_change, guild_id, row["revision"], "enabled=0")
        manager.wake(guild_id)
        await feature_audit.log_action("custom_bot_deactivate", actor=actor, guild_id=guild_id)
    return _status(store.get(guild_id), bot)


@router.delete("/custom-bot/{guild_id}")
async def disconnect(guild_id: str, request: Request, bot=Depends(get_bot)):
    """Delete the token. The grant stays."""
    actor = await _manager(request, guild_id, bot)
    row = _granted(guild_id)
    manager = _running(bot)
    # A restore still needs the application ID to find the custom bot's panels;
    # custom_bot_identities keeps it.
    await asyncio.to_thread(_change, guild_id, row["revision"],
                            "enabled=0,token_encrypted=NULL,application_id=NULL,bot_name=NULL,bot_avatar='',user_id='',error_code='',retry_at=0")
    manager.wake(guild_id)
    await feature_audit.log_action("custom_bot_disconnect", actor=actor, guild_id=guild_id)
    return _status(store.get(guild_id), bot)


@router.get("/custom-bot-runtime")
async def runtime(bot=Depends(get_bot)):
    if not store.WORKER:
        raise HTTPException(404, "Not found.")
    guild = bot._connection._get_guild(store.WORKER_GUILD)
    loaded = "cogs" in bot.extensions
    connected = bool(bot.is_ready() and guild and loaded)
    return {"ready": connected and bot.custom_bot_active.is_set(), "standby": connected,
            "error": "features_unavailable" if bot.is_ready() and not loaded else None,
            "progress_at": getattr(bot, "custom_bot_handover_progress", 0),
            "bot_id": str(bot.user.id) if bot.user else None}
