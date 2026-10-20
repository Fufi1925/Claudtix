"""Task settings. Browser access is authorized by the dashboard BFF."""
import re
import hashlib
import json
from uuid import UUID
import discord
from typing import Annotated
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from api.dependencies import get_bot, limiter
from utils import todo_store, todo_cards, feature_audit, guild_modules

router = APIRouter()
Snowflake = Annotated[str, Field(min_length=15, max_length=22, pattern=r"^\d{15,22}$")]


class Mapping(BaseModel):
    creator_role_id: Snowflake
    department_role_ids: list[Snowflake] = Field(default_factory=list, max_length=25)


class TodoSettings(BaseModel):
    channel_id: Snowflake | None = None
    color: str = "#9CACE1"
    delete_completed: bool = False
    delete_delay_minutes: int = Field(default=0, ge=0, le=10080)
    card: dict | None = None
    custom_embed: bool = False
    title: str = Field(default="Neue Aufgabe", min_length=1, max_length=200)
    description: str = Field(default="{task}", min_length=1, max_length=2000)
    mappings: list[Mapping] = Field(default_factory=list, max_length=25)


@router.get("/{guild_id}")
async def get_settings(guild_id: int, bot=Depends(get_bot)):
    if not bot.get_guild(guild_id):
        raise HTTPException(404, "Server nicht gefunden.")
    return {**await todo_store.settings(guild_id), "enabled": await guild_modules.get_enabled(guild_id, "todo")}


@router.put("/{guild_id}")
async def put_settings(guild_id: int, data: TodoSettings, bot=Depends(get_bot)):
    guild = bot.get_guild(guild_id)
    if not guild:
        raise HTTPException(404, "Server nicht gefunden.")
    if data.color != "none" and not re.fullmatch(r"#[0-9a-fA-F]{6}", data.color):
        raise HTTPException(400, "Bitte eine gültige Embed-Farbe auswählen.")
    if data.channel_id:
        if not re.fullmatch(r"\d{15,22}", data.channel_id):
            raise HTTPException(400, "Ungültige Kanal-ID.")
        channel = guild.get_channel(int(data.channel_id))
        import discord
        if not isinstance(channel, discord.TextChannel):
            raise HTTPException(400, "Wähle einen Textkanal dieses Servers.")
        permissions = channel.permissions_for(guild.me) if guild.me else None
        if not permissions or not (permissions.view_channel and permissions.send_messages and permissions.embed_links):
            raise HTTPException(400, "CloudTIX benötigt im Kanal: Kanal ansehen, Nachrichten senden und Links einbetten.")
    seen = set()
    for mapping in data.mappings:
        if mapping.creator_role_id in seen or not mapping.department_role_ids:
            raise HTTPException(400, "Jede Ersteller-Rolle nur einmal zuordnen und mindestens eine Abteilung auswählen.")
        seen.add(mapping.creator_role_id)
        if len(set(mapping.department_role_ids)) != len(mapping.department_role_ids):
            raise HTTPException(400, "Eine Abteilung wurde mehrfach ausgewählt.")
        for role_id in [mapping.creator_role_id, *mapping.department_role_ids]:
            role = guild.get_role(int(role_id)) if re.fullmatch(r"\d{15,22}", role_id) else None
            if not role or role.is_default() or role.managed:
                raise HTTPException(400, "Wähle gültige, frei verwaltbare Rollen dieses Servers.")
    try:
        todo_cards.validate(data.card)
    except (ValueError, TypeError, AttributeError, KeyError) as exc:
        raise HTTPException(400, str(exc) if isinstance(exc, ValueError) else "Ungültige Aufgabenkarte.")
    if data.custom_embed and data.card is None and "{task}" not in data.description:
        raise HTTPException(400, "Die eigene Aufgabenkarte muss {task} enthalten.")
    values = data.model_dump() if hasattr(data, "model_dump") else data.dict()
    await todo_store.save(guild_id, values)
    await feature_audit.log_action("todo_settings_changed", guild_id=guild_id)
    return {**values, "enabled": await guild_modules.get_enabled(guild_id, "todo")}


class SendTask(BaseModel):
    request_id: UUID
    department_id: Snowflake
    expected_channel_id: Snowflake
    title: str = Field(default="Neue Aufgabe", min_length=1, max_length=200)
    task: str = Field(min_length=1, max_length=1500)


@router.post("/{guild_id}/send")
@limiter.limit("12/minute", key_func=lambda request: "todo:" + (request.headers.get("X-Firewall-Actor") or (request.client.host if request.client else "unknown")))
async def send_task(guild_id: int, data: SendTask, request: Request, bot=Depends(get_bot)):
    from utils import todo_publish
    guild = bot.get_guild(guild_id)
    if not guild or not bot.get_cog("Todo"):
        raise HTTPException(503, "Das To-do-System ist noch nicht bereit.")
    actor = request.headers.get("X-Firewall-Actor", "")
    if not re.fullmatch(r"\d{15,22}", actor):
        raise HTTPException(401, "Melde dich zuerst im Dashboard an.")
    try:
        member = await guild.fetch_member(int(actor))
    except discord.NotFound:
        raise HTTPException(403, "Zum Senden musst du Mitglied dieses Servers sein.")
    except discord.HTTPException:
        raise HTTPException(503, "Deine Serverrollen konnten gerade nicht geprüft werden.")
    values = {"department_id": data.department_id, "channel_id": data.expected_channel_id, "title": data.title, "task": data.task}
    fingerprint = hashlib.sha256(json.dumps(values, sort_keys=True).encode()).hexdigest()
    fresh, job = await todo_store.begin_send(data.request_id, actor, guild_id, fingerprint)
    if not fresh:
        if job["fingerprint"] != fingerprint:
            raise HTTPException(409, "Diese Sende-ID gehört zu einem anderen Entwurf.")
        if job["status"] == "success":
            return {"status": "success", "message_id": job["message_id"], "channel_id": job["channel_id"], "url": f"https://discord.com/channels/{guild_id}/{job['channel_id']}/{job['message_id']}"}
        if job["status"] == "failed":
            raise HTTPException(400, "Dieser Sendeversuch wurde abgelehnt. Starte einen neuen Versuch.")
        raise HTTPException(409, "Die Zustellung läuft noch oder konnte nicht sicher bestätigt werden. Prüfe den Kanal, bevor du einen neuen Entwurf sendest.")
    try:
        message = await todo_publish.publish(guild, member, guild.get_role(int(data.department_id)), data.task.strip(), data.title.strip() or "Neue Aufgabe", data.expected_channel_id)
    except ValueError as exc:
        await todo_store.finish_send(data.request_id, actor, guild_id, "failed")
        raise HTTPException(400, str(exc))
    except Exception:
        # Keep the claimed request: its remote delivery could be uncertain.
        raise HTTPException(503, "Die Zustellung konnte nicht sicher bestätigt werden. Prüfe zuerst den To-do-Kanal.")
    await todo_store.finish_send(data.request_id, actor, guild_id, "success", message)
    await feature_audit.log_action("todo_published", actor=actor, guild_id=guild_id, detail=str(message.id))
    return {"status": "success", "message_id": str(message.id), "channel_id": str(message.channel.id), "url": message.jump_url}
