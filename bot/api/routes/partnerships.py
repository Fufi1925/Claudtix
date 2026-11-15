"""Server-to-server partnership workflow, restricted to actual Discord managers."""
from utils import guild_owner
import asyncio
import re

import discord
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field
from api.dependencies import get_bot
from utils import guild_locale, partnership_delivery as delivery, partnership_store as store

router = APIRouter()
ID = re.compile(r"^[1-9][0-9]{16,19}$")
INVITE = re.compile(r"^https://(?:discord\.gg/|discord\.com/invite/)([A-Za-z0-9_-]{2,100})/?$", re.I)
ERRORS = {
    "not_found": ("Anfrage nicht gefunden.", "Request not found."),
    "self_request": ("Du kannst deinem eigenen Server keine Anfrage senden.", "You cannot request your own server."),
    "module_disabled": ("Das Partnerschaftsmodul ist deaktiviert.", "The partnership module is disabled."),
    "target_unavailable": ("Der Zielserver nimmt keine Anfragen an oder ist nicht verfügbar.", "The target server is not available or is not accepting requests."),
    "invite_required": ("Speichere zuerst einen gültigen Einladungslink für deinen Server.", "Save a valid invite for your server first."),
    "already_exists": ("Es besteht bereits eine Anfrage oder Partnerschaft zwischen diesen Servern.", "These servers already have an open request or partnership."),
    "pair_cooldown": ("Nach einer beendeten oder abgelehnten Anfrage ist eine neue Anfrage nach 24 Stunden möglich.", "Wait 24 hours after a closed request before requesting this server again."),
    "rate_limit": ("Pro Server sind höchstens zehn neue Anfragen pro Stunde möglich.", "Each server may send at most ten new requests per hour."),
    "stale_state": ("Diese Aktion ist nicht mehr verfügbar. Aktualisiere die Übersicht.", "This action is no longer available. Refresh the overview."),
}


def text(gid, de, en):
    return de if guild_locale.language(gid) == "de" else en


async def authorize(bot, guild_id, request):
    raw = request.headers.get("x-firewall-actor", "")
    if not ID.fullmatch(raw) or int(raw) > 2**63-1:
        raise HTTPException(401, "Not signed in.")
    guild = delivery.guild(bot, guild_id)
    if not guild:
        raise HTTPException(404, text(guild_id, "Server nicht verfügbar.", "Server unavailable."))
    user_id = int(raw)
    if guild_owner.is_owner(guild, user_id):
        return guild, user_id
    member = guild.get_member(user_id)
    if member is None:
        try:
            async with asyncio.timeout(5):
                member = await guild.fetch_member(user_id)
        except (discord.HTTPException, TimeoutError):
            raise HTTPException(403, text(guild_id, "Du benötigst die Discord-Berechtigung „Server verwalten“.", "Manage Server permission is required.")) from None
    if member.bot or not member.guild_permissions.manage_guild:
        raise HTTPException(403, text(guild_id, "Du benötigst die Discord-Berechtigung „Server verwalten“.", "Manage Server permission is required."))
    return guild, user_id


def conflict(gid, error):
    code = str(error)
    raise HTTPException(404 if code == "not_found" else 409, text(gid, *ERRORS.get(code, ERRORS["stale_state"]))) from None


class Settings(BaseModel):
    model_config = ConfigDict(extra="forbid")
    enabled: bool = False
    receive_requests: bool = False
    invite_url: str = Field(default="", max_length=250)
    description: str = Field(default="", max_length=1000)
    channel_id: str | None = None
    actor: str | None = None  # BFF adds its trusted session identity to bodies.


class NewRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    target_id: str = Field(pattern=r"^[1-9][0-9]{16,19}$")
    message: str = Field(default="", max_length=1000)
    actor: str | None = None


class Action(BaseModel):
    model_config = ConfigDict(extra="forbid")
    channel_id: str | None = None
    actor: str | None = None


def channel(guild, channel_id):
    if not channel_id:
        return None
    if not ID.fullmatch(channel_id):
        raise HTTPException(400, text(guild.id, "Ungültiger Kanal.", "Invalid channel."))
    found = guild.get_channel(int(channel_id))
    if not isinstance(found, discord.TextChannel) or not found.permissions_for(guild.me).send_messages or not found.permissions_for(guild.me).view_channel:
        raise HTTPException(400, text(guild.id, "Wähle einen Textkanal, in dem der Bot Nachrichten senden darf.", "Select a text channel where the bot may send messages."))
    return str(found.id)


async def invite(guild, bot, value):
    if not value:
        return ""
    match = INVITE.fullmatch(value.strip())
    if not match:
        raise HTTPException(400, text(guild.id, "Verwende einen HTTPS-Einladungslink von discord.gg oder discord.com/invite.", "Use an HTTPS discord.gg or discord.com/invite link."))
    try:
        async with asyncio.timeout(5):
            found = await bot.fetch_invite(match[1])
        if not found.guild or found.guild.id != guild.id:
            raise ValueError
    except (discord.HTTPException, TimeoutError, ValueError):
        raise HTTPException(400, text(guild.id, "Der Einladungslink ist ungültig, abgelaufen oder gehört zu einem anderen Server.", "The invite is invalid, expired or belongs to another server.")) from None
    return "https://discord.gg/" + match[1]


@router.get("/{guild_id}")
async def overview(guild_id: int, request: Request, offset: int = Query(0, ge=0, le=100000), bot=Depends(get_bot)):
    guild, _ = await authorize(bot, guild_id, request)
    result = await store.overview(guild_id, offset=offset)
    result["channels"] = [{"id": str(c.id), "name": c.name} for c in guild.text_channels if c.permissions_for(guild.me).send_messages and c.permissions_for(guild.me).view_channel]
    result["guild_id"] = str(guild_id)
    return result


@router.put("/{guild_id}")
async def save(guild_id: int, data: Settings, request: Request, bot=Depends(get_bot)):
    guild, actor = await authorize(bot, guild_id, request)
    value = data.model_dump(exclude={"actor"})
    value["channel_id"] = channel(guild, data.channel_id)
    value["invite_url"] = await invite(guild, bot, data.invite_url)
    if data.receive_requests and not value["invite_url"]:
        raise HTTPException(400, text(guild_id, *ERRORS["invite_required"]))
    return await store.save_settings(guild_id, value, actor)


@router.post("/{guild_id}/requests")
async def create(guild_id: int, data: NewRequest, request: Request, background: BackgroundTasks, bot=Depends(get_bot)):
    guild, actor = await authorize(bot, guild_id, request)
    if str(guild_id) == data.target_id:
        conflict(guild_id, store.Conflict("self_request"))
    target = delivery.guild(bot, data.target_id)
    if not target:
        conflict(guild_id, store.Conflict("target_unavailable"))
    own = await store.settings(guild_id)
    await invite(guild, bot, own["invite_url"])
    try:
        row = await store.create(guild, target, actor, data.message.strip())
    except store.Conflict as error:
        conflict(guild_id, error)
    background.add_task(delivery.deliver, bot, row["id"])
    return row


@router.post("/{guild_id}/requests/{request_id}/{action}")
async def change(guild_id: int, request_id: str, action: str, data: Action, request: Request, background: BackgroundTasks, bot=Depends(get_bot)):
    guild, actor = await authorize(bot, guild_id, request)
    if action not in {"accept", "reject", "confirm", "cancel", "end"}:
        raise HTTPException(404, text(guild_id, "Unbekannte Aktion.", "Unknown action."))
    if action in {"accept", "confirm"}:
        own = await store.settings(guild_id)
        if not own["invite_url"]:
            conflict(guild_id, store.Conflict("invite_required"))
        await invite(guild, bot, own["invite_url"])
    selected = channel(guild, data.channel_id) if action == "accept" else None
    try:
        row = await store.transition(guild_id, request_id, action, actor, channel_id=selected)
    except store.Conflict as error:
        conflict(guild_id, error)
    background.add_task(delivery.deliver, bot, row["id"])
    return row
