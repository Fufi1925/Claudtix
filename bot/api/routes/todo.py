"""Task settings. Browser access is authorized by the dashboard BFF."""
import re
from typing import Annotated
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from api.dependencies import get_bot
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
    if not re.fullmatch(r"#[0-9a-fA-F]{6}", data.color):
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
