"""Guild-scoped configuration for Discord Check."""
import discord
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field

from api.dependencies import get_bot, run_on_bot_loop
from api.routes.claudex import actor
from utils import bot_permissions, discord_control_store as store, guild_modules
from utils.nickname_service import tr

router = APIRouter()
ID_PATTERN = r"^[1-9][0-9]{16,19}$"
CHANNEL_PERMISSIONS = ("view_channel", "send_messages", "read_message_history", "add_reactions")


class Settings(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    enabled: bool = False
    channel_id: str | None = Field(default=None, pattern=ID_PATTERN)
    team_role_ids: list[str] = Field(default_factory=list, max_length=5)
    sticky_title: str = Field(default="", max_length=80)
    sticky_text: str = Field(default="", max_length=500)
    review_title: str = Field(default="", max_length=80)
    review_text: str = Field(default="", max_length=500)
    reaction_emoji_id: str | None = Field(default=None, pattern=ID_PATTERN)
    actor: str | None = None


async def perform(bot, gid, user, incoming=None):
    guild = bot.get_guild(gid)
    feature = bot.get_cog("DiscordControl")
    if not guild or not feature or not feature.owned(gid):
        raise HTTPException(404, "Discord Check unavailable for this server.")

    def error(de, en):
        raise HTTPException(400, tr(gid, de, en))

    def eligible(channel):
        return isinstance(channel, discord.TextChannel) and bot_permissions.allows(
            guild, *CHANNEL_PERMISSIONS, channel=channel,
        )

    warning = ""
    if incoming:
        roles = {str(role.id): role for role in guild.roles if not role.is_default()}
        if len(set(incoming.team_role_ids)) != len(incoming.team_role_ids) or any(
            rid not in roles for rid in incoming.team_role_ids
        ):
            error("Wähle vorhandene Teamrollen dieses Servers.", "Choose existing review roles from this server.")
        target = guild.get_channel(int(incoming.channel_id)) if incoming.channel_id else None
        if incoming.channel_id and not eligible(target):
            error("Wähle einen Textkanal, in dem der Bot lesen, senden und reagieren darf.",
                  "Choose a text channel where the bot can read, send messages, and react.")
        if incoming.reaction_emoji_id:
            emoji = guild.get_emoji(int(incoming.reaction_emoji_id))
            if not emoji or not emoji.is_usable():
                error("Wähle ein verfügbares Server-Emoji.", "Choose an available server emoji.")
        if incoming.enabled:
            if not target or not incoming.team_role_ids:
                error("Wähle einen Textkanal und mindestens eine Teamrolle.", "Choose a text channel and at least one review role.")
            if not getattr(bot.intents, "message_content", False) or not guild_modules.is_enabled(gid, "discord-control"):
                error("Die Discord-Kontrolle oder der Zugriff auf Nachrichteninhalte ist deaktiviert.",
                      "Discord Check or access to message content is disabled.")
            for rid in incoming.team_role_ids:
                role = roles[rid]
                if not target.permissions_for(role).view_channel or not (
                    role.mentionable or target.permissions_for(guild.me).mention_everyone
                ):
                    error("Die Teamrollen brauchen Zugriff auf den Kanal und müssen dort vom Bot erwähnbar sein.",
                          "Review roles need access to the channel and the bot must be able to mention them.")
        config = incoming.model_dump(exclude={"actor"})
        for key in ("sticky_title", "sticky_text", "review_title", "review_text"):
            config[key] = config[key].strip()
        if not await feature.configure(guild, config):
            warning = tr(gid, "Einstellungen gespeichert. Die Sticky-Nachricht wird erneut versucht.",
                         "Settings saved. The sticky message will be retried.")
        from utils.rp_store import audit
        await audit(gid, user, "discord_control_settings")

    config, _, _ = await store.settings(gid)
    return {
        "settings": config, "warning": warning,
        "channels": [{"id": str(c.id), "name": c.name} for c in guild.text_channels if eligible(c)],
        "roles": [{"id": str(r.id), "name": r.name} for r in reversed(guild.roles) if not r.is_default()],
        "emojis": [{"id": str(e.id), "name": e.name} for e in guild.emojis if e.is_usable()],
    }


@router.get("/{guild_id}")
async def overview(guild_id: int, request: Request, bot=Depends(get_bot)):
    return await run_on_bot_loop(perform(bot, guild_id, actor(request)))


@router.put("/{guild_id}")
async def save(guild_id: int, data: Settings, request: Request, bot=Depends(get_bot)):
    return await run_on_bot_loop(perform(bot, guild_id, actor(request), data), timeout=22)
