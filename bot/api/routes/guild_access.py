"""Per-server dashboard access through Discord roles or individual members.

Server managers may delegate access to the dashboard without granting the
Discord permission "Manage Server". A grant never creates global access: it is
valid only for this guild and only while the person is still a member.
"""

from __future__ import annotations

import time
import logging
from typing import TYPE_CHECKING

import aiosqlite
import discord
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from api.dependencies import get_bot, run_on_bot_loop
from utils import db_open, feature_audit

if TYPE_CHECKING:
    from core.universitybot import universitybot

router = APIRouter()
DB_PATH = "db/guild_dashboard_access.db"


class OwnershipChange(BaseModel):
    user_id: str
    expected_version: int = Field(ge=0, strict=True)


def _ownership_actor(request):
    from utils.dashboard_roles import configured_owner_ids
    claim = getattr(request.state, 'trusted_actor', None) or {}
    actor = str(claim.get('actor') or '')
    if claim.get('service') != 'bff' or actor not in configured_owner_ids():
        raise HTTPException(403, 'Nur konfigurierte Owner-IDs dürfen die Zuständigkeit verwalten.')
    return actor


def _ownership_state(bot, guild):
    from utils import guild_owner
    def person(user_id):
        member = guild.get_member(user_id) or bot.get_user(user_id)
        return {'id': str(user_id), 'name': str(member) if member else str(user_id),
                'avatar': str(member.display_avatar.url) if member else None}
    saved = guild_owner.record(guild.id)
    return {'guild_id': str(guild.id), 'guild_name': guild.name,
            'discord_owner': person(int(guild.owner_id)), 'owner': person(guild_owner.owner_id(guild)),
            'version': int(saved.get('version', 0)), 'updated_at': saved.get('updated_at')}


@router.get('/{guild_id}/ownership', summary='Owner-only CloudTIX server ownership')
async def get_ownership(guild_id: int, request: Request, bot=Depends(get_bot)):
    _ownership_actor(request)
    from utils import guild_owner
    async def read():
        import asyncio
        await asyncio.to_thread(guild_owner.initialize)
        return _ownership_state(bot, _guild(bot, guild_id))
    return await run_on_bot_loop(read())


@router.post('/{guild_id}/ownership', summary='Assign a CloudTIX server owner')
async def transfer_ownership(guild_id: int, request: Request, data: OwnershipChange, bot=Depends(get_bot)):
    actor = _ownership_actor(request)
    if not data.user_id.isdigit() or not 17 <= len(data.user_id) <= 20:
        raise HTTPException(400, 'Ungültige Discord-Nutzer-ID.')
    from utils import guild_owner
    async def transfer():
        import asyncio
        guild = _guild(bot, guild_id)
        try:
            member = await guild.fetch_member(int(data.user_id))
        except discord.NotFound:
            raise HTTPException(400, 'Der neue Inhaber muss Mitglied dieses Servers sein.')
        except discord.HTTPException:
            raise HTTPException(503, 'Die Mitgliedschaft konnte bei Discord nicht geprüft werden.')
        if member.bot:
            raise HTTPException(400, 'Ein Bot kann diese Zuständigkeit nicht erhalten.')
        from utils import dashboard_access, feature_gates
        await dashboard_access.load()
        if dashboard_access.is_banned(str(member.id)) or member.id in feature_gates._blacklist_users:
            raise HTTPException(400, 'Dieses Konto ist gesperrt. Die Sperre muss zuerst aufgehoben werden.')
        try:
            changed = await asyncio.to_thread(guild_owner.assign, guild.id, guild.owner_id,
                                             member.id, actor, data.expected_version)
        except guild_owner.StaleOwnership as exc:
            raise HTTPException(409, str(exc))
        dm_sent = None
        if changed:
            from utils import nuke_alert
            nuke_alert._last_dm.pop(guild.id, None)
            try:
                await guild_owner.notify_transfer(member, guild)
                dm_sent = True
            except Exception as exc:
                logging.getLogger(__name__).warning("Ownership confirmation DM failed guild=%s error=%s", guild.id, type(exc).__name__)
                dm_sent = False
        return {**_ownership_state(bot, guild), 'changed': changed, 'dm_sent': dm_sent}
    return await run_on_bot_loop(transfer())


class GrantRole(BaseModel):
    role_id: str
    actor: str = "dashboard"


class GrantUser(BaseModel):
    user_id: str
    actor: str = "dashboard"


async def _db() -> aiosqlite.Connection:
    db = await db_open.connect(DB_PATH)
    await db.execute(
        "CREATE TABLE IF NOT EXISTS dashboard_access_roles ("
        "guild_id INTEGER NOT NULL, role_id INTEGER NOT NULL, "
        "added_by TEXT DEFAULT '', added_at INTEGER DEFAULT 0, "
        "PRIMARY KEY (guild_id, role_id))"
    )
    await db.execute(
        "CREATE TABLE IF NOT EXISTS dashboard_access_users ("
        "guild_id INTEGER NOT NULL, user_id INTEGER NOT NULL, "
        "added_by TEXT DEFAULT '', added_at INTEGER DEFAULT 0, "
        "PRIMARY KEY (guild_id, user_id))"
    )
    await db.commit()
    return db


def _guild(bot, guild_id: int):
    guild = bot.get_guild(guild_id)
    if guild is None:
        raise HTTPException(status_code=404, detail="Server nicht gefunden.")
    return guild


async def _member(guild, user_id: int):
    member = guild.get_member(user_id)
    if member is None:
        try:
            member = await run_on_bot_loop(guild.fetch_member(user_id))
        except Exception:
            member = None
    return member


async def _grants(guild_id: int) -> tuple[list[aiosqlite.Row], list[aiosqlite.Row]]:
    db = await _db()
    db.row_factory = aiosqlite.Row
    try:
        roles = await (await db.execute(
            "SELECT * FROM dashboard_access_roles WHERE guild_id = ? ORDER BY added_at",
            (guild_id,),
        )).fetchall()
        users = await (await db.execute(
            "SELECT * FROM dashboard_access_users WHERE guild_id = ? ORDER BY added_at",
            (guild_id,),
        )).fetchall()
        return roles, users
    finally:
        await db.close()


@router.get("/{guild_id}", summary="List delegated dashboard access")
async def list_access(guild_id: int, bot: "universitybot" = Depends(get_bot)):
    guild = _guild(bot, guild_id)
    role_rows, user_rows = await _grants(guild_id)

    role_entries = []
    for row in role_rows:
        role = guild.get_role(int(row["role_id"]))
        role_entries.append({
            "role_id": str(row["role_id"]),
            "name": role.name if role else "Gelöschte Rolle",
            "color": role.color.value if role else 0,
            "member_count": len(role.members) if role else 0,
            "missing": role is None,
            "added_by": row["added_by"],
            "added_at": row["added_at"],
        })

    user_entries = []
    for row in user_rows:
        member = guild.get_member(int(row["user_id"]))
        user = member or bot.get_user(int(row["user_id"]))
        user_entries.append({
            "user_id": str(row["user_id"]),
            "username": str(user) if user else "Unbekannter Nutzer",
            "display_name": getattr(user, "display_name", None),
            "avatar": str(user.display_avatar.url) if user else None,
            "member": member is not None,
            "added_by": row["added_by"],
            "added_at": row["added_at"],
        })

    return {"roles": role_entries, "users": user_entries}


@router.post("/{guild_id}/roles", summary="Grant dashboard access to a role")
async def add_role(guild_id: int, data: GrantRole, bot: "universitybot" = Depends(get_bot)):
    guild = _guild(bot, guild_id)
    if not data.role_id.isdigit():
        raise HTTPException(status_code=400, detail="Ungültige Rollen-ID.")
    role = guild.get_role(int(data.role_id))
    if role is None:
        raise HTTPException(status_code=404, detail="Rolle nicht gefunden.")
    if role.is_default():
        raise HTTPException(status_code=400, detail="@everyone darf keinen Dashboard-Zugang erhalten.")
    if role.managed:
        raise HTTPException(status_code=400, detail="Verwaltete Bot- und Integrationsrollen sind nicht erlaubt.")

    db = await _db()
    try:
        await db.execute(
            "INSERT OR REPLACE INTO dashboard_access_roles "
            "(guild_id, role_id, added_by, added_at) VALUES (?, ?, ?, ?)",
            (guild_id, role.id, data.actor, int(time.time())),
        )
        await db.commit()
    finally:
        await db.close()
    await feature_audit.log_action(
        "dashboard_access_role_added", actor=data.actor,
        guild_id=guild_id, detail=f"role {role.id} ({role.name})",
    )
    return {"status": "success", "role_id": str(role.id), "name": role.name}


@router.delete("/{guild_id}/roles/{role_id}", summary="Revoke role dashboard access")
async def remove_role(guild_id: int, role_id: int, actor: str = "dashboard"):
    db = await _db()
    try:
        cursor = await db.execute(
            "DELETE FROM dashboard_access_roles WHERE guild_id = ? AND role_id = ?",
            (guild_id, role_id),
        )
        await db.commit()
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Diese Rolle hat keinen Dashboard-Zugang.")
    finally:
        await db.close()
    await feature_audit.log_action(
        "dashboard_access_role_removed", actor=actor,
        guild_id=guild_id, detail=f"role {role_id}",
    )
    return {"status": "success"}


@router.post("/{guild_id}/users", summary="Grant dashboard access to one member")
async def add_user(guild_id: int, data: GrantUser, bot: "universitybot" = Depends(get_bot)):
    guild = _guild(bot, guild_id)
    if not data.user_id.isdigit():
        raise HTTPException(status_code=400, detail="Ungültige Nutzer-ID.")
    member = await _member(guild, int(data.user_id))
    if member is None:
        raise HTTPException(status_code=404, detail="Der Nutzer ist kein Mitglied dieses Servers.")
    if member.bot:
        raise HTTPException(status_code=400, detail="Bots können das Dashboard nicht verwenden.")

    db = await _db()
    try:
        await db.execute(
            "INSERT OR REPLACE INTO dashboard_access_users "
            "(guild_id, user_id, added_by, added_at) VALUES (?, ?, ?, ?)",
            (guild_id, member.id, data.actor, int(time.time())),
        )
        await db.commit()
    finally:
        await db.close()
    await feature_audit.log_action(
        "dashboard_access_user_added", actor=data.actor,
        guild_id=guild_id, detail=f"user {member.id} ({member})",
    )
    return {"status": "success", "user_id": str(member.id)}


@router.delete("/{guild_id}/users/{user_id}", summary="Revoke member dashboard access")
async def remove_user(guild_id: int, user_id: int, actor: str = "dashboard"):
    db = await _db()
    try:
        cursor = await db.execute(
            "DELETE FROM dashboard_access_users WHERE guild_id = ? AND user_id = ?",
            (guild_id, user_id),
        )
        await db.commit()
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Dieser Nutzer hat keinen direkten Zugang.")
    finally:
        await db.close()
    await feature_audit.log_action(
        "dashboard_access_user_removed", actor=actor,
        guild_id=guild_id, detail=f"user {user_id}",
    )
    return {"status": "success"}


@router.get("/{guild_id}/check/{user_id}", summary="Check a delegated grant")
async def check_access(guild_id: int, user_id: int, bot: "universitybot" = Depends(get_bot)):
    guild = _guild(bot, guild_id)
    member = await _member(guild, user_id)
    if member is None or member.bot:
        return {"allowed": False, "source": None}
    from utils import guild_owner
    import asyncio
    await asyncio.to_thread(guild_owner.initialize)
    if guild_owner.is_assigned(guild, user_id):
        return {'allowed': True, 'source': 'cloudtix_owner'}

    db = await _db()
    try:
        direct = await (await db.execute(
            "SELECT 1 FROM dashboard_access_users WHERE guild_id = ? AND user_id = ?",
            (guild_id, user_id),
        )).fetchone()
        if direct:
            return {"allowed": True, "source": "user"}
        role_ids = {role.id for role in member.roles}
        placeholders = ",".join("?" for _ in role_ids)
        if role_ids:
            row = await (await db.execute(
                f"SELECT role_id FROM dashboard_access_roles WHERE guild_id = ? "
                f"AND role_id IN ({placeholders}) LIMIT 1",
                (guild_id, *role_ids),
            )).fetchone()
            if row:
                return {"allowed": True, "source": "role", "role_id": str(row[0])}
        return {"allowed": False, "source": None}
    finally:
        await db.close()


@router.get("/user/{user_id}/guilds", summary="Guilds reachable through delegated grants")
async def user_guilds(user_id: int, bot: "universitybot" = Depends(get_bot)):
    from utils import guild_owner
    import asyncio
    await asyncio.to_thread(guild_owner.initialize)
    # One database snapshot for the whole fleet. Opening a connection for every
    # guild made the server picker needlessly slow on larger installations.
    db = await _db()
    try:
        direct_guilds = {
            int(row[0]) for row in await (await db.execute(
                "SELECT guild_id FROM dashboard_access_users WHERE user_id = ?",
                (user_id,),
            )).fetchall()
        }
        role_rows = await (await db.execute(
            "SELECT guild_id, role_id FROM dashboard_access_roles"
        )).fetchall()
    finally:
        await db.close()
    allowed_roles: dict[int, set[int]] = {}
    for guild_id, role_id in role_rows:
        allowed_roles.setdefault(int(guild_id), set()).add(int(role_id))

    entries = []
    for guild in bot.guilds:
        member = guild.get_member(user_id)
        if member is None and guild_owner.is_assigned(guild, user_id):
            member = await _member(guild, user_id)
        if member is None or member.bot:
            continue
        direct = guild.id in direct_guilds
        role_match = bool(
            {role.id for role in member.roles} & allowed_roles.get(guild.id, set())
        )
        assigned = guild_owner.is_assigned(guild, user_id)
        if direct or role_match or assigned:
            entries.append({
                "id": str(guild.id), "name": guild.name,
                "icon": str(guild.icon.key) if guild.icon else None,
                "owner": guild_owner.is_owner(guild, user_id),
                "member_count": guild.member_count,
                "source": "cloudtix_owner" if assigned else "user" if direct else "role",
            })
    return {"guilds": entries}
