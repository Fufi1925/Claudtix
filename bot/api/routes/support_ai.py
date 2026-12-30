"""Dashboard der Beta Ticket-KI. Ausserhalb des Support-Servers antwortet jede Route mit 404."""
from __future__ import annotations

import asyncio
import json
import time

import discord
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import Response
from pydantic import BaseModel, ConfigDict, Field

from api.dependencies import get_bot, run_on_bot_loop
from api.routes.claudex import actor as signed_actor
from utils import dashboard_authority, dashboard_roles, feature_audit, support_ai_context as context_info, support_ai_engine as engine
from utils import support_ai_guides as guides, support_ai_knowledge as knowledge, support_ai_store as store, support_ai_views as views
from utils.official_server import is_official

router = APIRouter()
_testing: dict[str, float] = {}


class Changes(BaseModel):
    model_config = ConfigDict(extra="forbid")
    settings: dict
    actor: str | None = None


class Turn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    role: str = Field(pattern="^(user|assistant)$")
    text: str = Field(max_length=2000)


class Trial(BaseModel):
    model_config = ConfigDict(extra="forbid")
    message: str = Field(min_length=1, max_length=2000)
    history: list[Turn] = Field(default_factory=list, max_length=12)
    actor: str | None = None


class Version(BaseModel):
    model_config = ConfigDict(extra="forbid")
    version: str = Field(default="", max_length=40)
    actor: str | None = None


class Refresh(BaseModel):
    model_config = ConfigDict(extra="forbid")
    server_id: str | None = Field(default=None, max_length=20)
    actor: str | None = None


async def guard(bot, guild_id: int, request: Request, *, manage: bool = False):
    """Server, Signatur und Rechte werden hier unabhaengig von der Website geprueft."""
    if not is_official(guild_id):
        raise HTTPException(404, "Diesen Bereich gibt es auf diesem Server nicht.")
    user = signed_actor(request)
    guild = bot.get_guild(guild_id)
    if guild is None:
        raise HTTPException(503, "Der Bot ist gerade nicht mit dem Support-Server verbunden.")
    if dashboard_authority.is_owner(bot, user) or dashboard_authority.guild_authority(bot, user, guild_id) or dashboard_roles.has_permission(user, "tickets.manage", str(guild_id)):
        return guild, user, True
    member, cog = guild.get_member(int(user)), bot.get_cog("Ticket System")
    if not manage and member and cog:
        rows = await asyncio.to_thread(cog.db.fetchall, "SELECT category_id FROM ticket_categories WHERE guild_id=?", (guild_id,))
        from cogs.commands.ticket_workflow import is_staff
        for row in rows:
            if await asyncio.to_thread(is_staff, cog, member, row["category_id"]):
                return guild, user, False
    raise HTTPException(403, "Nur berechtigte Teammitglieder dürfen die Beta Ticket-KI öffnen.")


async def categories(bot, guild_id):
    cog = bot.get_cog("Ticket System")
    if cog is None:
        return []
    rows = await asyncio.to_thread(cog.db.fetchall, "SELECT category_id,name FROM ticket_categories WHERE guild_id=? ORDER BY category_id", (guild_id,))
    return [{"id": row["category_id"], "name": row["name"]} for row in rows]


def private_channels(guild):
    return [{"id": str(channel.id), "name": channel.name} for channel in guild.text_channels
            if not channel.permissions_for(guild.default_role).view_channel and channel.permissions_for(guild.me).send_messages]


async def overview(bot, guild, manager):
    settings = await store.settings(fresh=True)
    versions = await asyncio.to_thread(knowledge.versions)
    active = next((row for row in versions if row["version"] == settings["knowledge_version"]), versions[0] if versions else None)
    provider = engine.provider_state()
    problems = []
    if not provider["configured"]:
        problems.append("key")
    elif not provider["available"]:
        problems.append("paused")
    if not active:
        problems.append("knowledge")
    if bot.get_cog("Ticket System") is None or bot.get_cog("Support AI") is None:
        problems.append("tickets")
    state = "off" if not settings["enabled"] else "problem" if problems else "on"
    return {"can_manage": manager, "settings": {key: value for key, value in settings.items() if key != "knowledge_version"}, "limits": store.LIMITS, "status": {"state": state, "problems": problems, **provider},
            "knowledge": {"active": active, "versions": versions, "pinned": bool(settings["knowledge_version"] and active and active["version"] == settings["knowledge_version"] and active["position"])},
            "statistics": await store.statistics(), "categories": await categories(bot, guild.id), "channels": private_channels(guild) if manager else [],
            "guides": {"available": len(guides.current()), "stale": len(guides.library()) - len(guides.current())}}


@router.get("/{guild_id}")
async def get_overview(guild_id: int, request: Request, bot=Depends(get_bot)):
    async def read():
        guild, _, manager = await guard(bot, guild_id, request)
        return await overview(bot, guild, manager)
    return await run_on_bot_loop(read())


@router.get("/{guild_id}/access")
async def get_access(guild_id: int, request: Request, bot=Depends(get_bot)):
    async def read():
        _, _, manager = await guard(bot, guild_id, request)
        return {"allowed": True, "can_manage": manager}
    return await run_on_bot_loop(read())


@router.put("/{guild_id}")
async def save_settings(guild_id: int, data: Changes, request: Request, bot=Depends(get_bot)):
    async def write():
        guild, user, _ = await guard(bot, guild_id, request, manage=True)
        try:
            changes = store.clean(data.settings)
        except ValueError:
            raise HTTPException(400, "Eine Einstellung hat keinen gültigen Wert.") from None
        if changes.get("enabled") and not engine.provider_state()["configured"]:
            raise HTTPException(409, "Der KI-Zugang der Ticket-KI ist auf dem Bot-Server nicht eingerichtet.")
        if changes.get("info_channel_id") and changes["info_channel_id"] not in {item["id"] for item in private_channels(guild)}:
            raise HTTPException(400, "Wähle einen Textkanal, den @everyone nicht sieht und in dem CloudTIX schreiben darf.")
        if changes.get("category_ids"):
            known = {item["id"] for item in await categories(bot, guild_id)}
            changes["category_ids"] = [item for item in changes["category_ids"] if item in known]
        await store.save(changes, user)
        await feature_audit.log_action("support_ai_settings", actor=user, guild_id=guild_id, detail=", ".join(sorted(changes)))
        if changes.get("enabled"):
            await asyncio.to_thread(knowledge.load, (await store.settings())["knowledge_version"])
        return await overview(bot, guild, True)
    return await run_on_bot_loop(write())


@router.post("/{guild_id}/knowledge")
async def choose_version(guild_id: int, data: Version, request: Request, bot=Depends(get_bot)):
    async def write():
        guild, user, _ = await guard(bot, guild_id, request, manage=True)
        versions = await asyncio.to_thread(knowledge.versions)
        row = next((item for item in versions if item["version"] == data.version), None)
        if data.version and row is None:
            raise HTTPException(404, "Diese Wissensversion ist nicht mehr vorhanden.")
        # Die neueste Version folgt kuenftigen Updates, eine aeltere bleibt festgehalten.
        await store.save({"knowledge_version": data.version if row and row["position"] else ""}, user)
        await asyncio.to_thread(knowledge.load, data.version)
        engine._cache.clear()
        await feature_audit.log_action("support_ai_knowledge", actor=user, guild_id=guild_id, detail=data.version or "aktuell")
        return await overview(bot, guild, True)
    return await run_on_bot_loop(write())


@router.post("/{guild_id}/test")
async def trial(guild_id: int, data: Trial, request: Request, bot=Depends(get_bot)):
    async def run():
        _, user, _ = await guard(bot, guild_id, request)
        now = time.monotonic()
        if _testing.get(user, 0) > now:
            raise HTTPException(429, "Warte kurz, bevor du die nächste Testfrage stellst.")
        _testing[user] = now + 3
        for key in [key for key, until in _testing.items() if until < now]:
            _testing.pop(key, None)
        settings = await store.settings()
        try:
            async with asyncio.timeout(100):
                reply = await engine.respond(data.message, history=[engine.Turn(turn.role, turn.text) for turn in data.history], version=settings["knowledge_version"], use_guides=settings["send_guides"])
        except engine.Unavailable as error:
            raise HTTPException(503, "Der KI-Zugang antwortet gerade nicht. Im Ticket würde jetzt das Team gerufen. Code: " + error.code) from None
        except TimeoutError:
            raise HTTPException(504, "Die Antwort hat zu lange gedauert.") from None
        return {"action": reply.action, "text": reply.text, "language": reply.language, "guides": [{"id": ident, "caption": guides.caption(ident)} for ident in reply.guides], "sources": reply.sources,
                "confidence": reply.confidence, "cached": reply.cached, "model": reply.used_model, "milliseconds": reply.milliseconds, "reason": engine.REASONS.get(reply.reason, "")}
    return await run_on_bot_loop(run())


@router.get("/{guild_id}/guides/{ident}")
async def guide_image(guild_id: int, ident: str, request: Request, bot=Depends(get_bot)):
    await run_on_bot_loop(guard(bot, guild_id, request))
    try:
        _, data, _ = await asyncio.to_thread(guides.render, ident)
    except ValueError:
        raise HTTPException(404, "Dieses Bild gibt es nicht mehr.") from None
    return Response(data, media_type="image/png", headers={"Cache-Control": "private, max-age=300", "X-Content-Type-Options": "nosniff"})


@router.get("/{guild_id}/tickets")
async def ticket_list(guild_id: int, request: Request, bot=Depends(get_bot)):
    async def read():
        guild, _, _ = await guard(bot, guild_id, request)
        rows = await store.listing()
        for row in rows:
            channel = guild.get_channel(int(row["channel_id"]))
            row["channel_name"] = channel.name if channel else ""
            row["user"] = context_info.person(guild, int(row["creator_id"]))["name"]
            row["reason"] = engine.REASONS.get(row["reason"], "")
            row.pop("creator_id")
        return {"tickets": rows}
    return await run_on_bot_loop(read())


async def conversation(bot, guild, state):
    """Verlauf live aus Discord; er wird nirgends zwischengespeichert."""
    channel = guild.get_channel(int(state["channel_id"]))
    rows = []
    if channel is None:
        return rows, False
    try:
        async with asyncio.timeout(10):
            async for item in channel.history(limit=60, oldest_first=False):
                text, own = views.message_text(item)
                if not text.strip() and not item.attachments:
                    continue
                role = "user" if item.author.id == int(state["creator_id"]) else "ai" if own else "bot" if item.author.bot else "team"
                rows.append({"id": str(item.id), "role": role, "author": item.author.display_name, "text": text[:2000], "attachments": len(item.attachments), "at": int(item.created_at.timestamp())})
    except (discord.HTTPException, TimeoutError):
        return rows[::-1], False
    return rows[::-1], True


async def detail(bot, guild, channel_id, *, refresh=None):
    state = await store.ticket(channel_id)
    if state is None:
        raise HTTPException(404, "Dieses Ticket ist nicht mehr gespeichert.")
    cog = bot.get_cog("Support AI")
    if refresh is not None and cog:
        servers = {item["id"] for item in context_info.servers(bot, int(state["creator_id"]))}
        if refresh.server_id and refresh.server_id not in servers:
            raise HTTPException(400, "Diesen Server verwaltet die Person nicht.")
        await cog.refresh_snapshot(guild, state, server_id=refresh.server_id if refresh.server_id is not None else state["server_id"], deep=True)
        state = await store.ticket(channel_id)
    rows, complete = await conversation(bot, guild, state)
    report = json.loads(state["escalation"] or "{}")
    channel = guild.get_channel(int(channel_id))
    return {"ticket": {key: state[key] for key in ("channel_id", "ticket_number", "category", "language", "status", "opened_at", "updated_at", "answers", "rating", "closed_at", "summary", "snapshot_at")}
            | {"channel_name": channel.name if channel else "", "url": channel.jump_url if channel else ""},
            "snapshot": json.loads(state["snapshot"]) if state["snapshot"] else None, "escalation": report or None, "messages": rows, "messages_complete": complete}


@router.get("/{guild_id}/tickets/{channel_id}")
async def ticket_detail(guild_id: int, channel_id: int, request: Request, bot=Depends(get_bot)):
    async def read():
        guild, _, _ = await guard(bot, guild_id, request)
        return await detail(bot, guild, channel_id)
    return await run_on_bot_loop(read())


@router.post("/{guild_id}/tickets/{channel_id}/refresh")
async def ticket_refresh(guild_id: int, channel_id: int, data: Refresh, request: Request, bot=Depends(get_bot)):
    async def run():
        guild, _, _ = await guard(bot, guild_id, request)
        return await detail(bot, guild, channel_id, refresh=data)
    return await run_on_bot_loop(run())


@router.post("/{guild_id}/tickets/{channel_id}/resume")
async def ticket_resume(guild_id: int, channel_id: int, request: Request, bot=Depends(get_bot)):
    """Das Team gibt das Gespraech ausdruecklich an die KI zurueck."""
    async def run():
        guild, user, _ = await guard(bot, guild_id, request)
        if not await store.update(channel_id, status="active", asked_at=0, warned_at=0, only_status=("human", "escalated")):
            raise HTTPException(409, "Die KI ist in diesem Ticket bereits aktiv oder das Ticket ist geschlossen.")
        await feature_audit.log_action("support_ai_resume", actor=user, guild_id=guild_id, detail=str(channel_id))
        return await detail(bot, guild, channel_id)
    return await run_on_bot_loop(run())
