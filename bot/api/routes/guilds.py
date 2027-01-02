

# ║            © 2026 CloudTIX Devs — All Rights Reserved              ║

from utils.discord_choices import ordered_roles
import asyncio
from fastapi import APIRouter, Depends, HTTPException, Request
from api.dependencies import get_bot, limiter, run_on_bot_loop
from api.db_manager import db_manager
from api.read_flights import ReadFlights
from api.patch_utils import merge_partial, model_updates, changed_fields
from api.schemas import (
    GuildSummary, GuildDetails, PrefixConfig,

    TicketConfig, TicketEmbed,
    TicketCategory, PrefixUpdate,
    TicketUpdate,
    DiscordChannel, DiscordRole, WelcomeConfig, WelcomeEmbedData, WelcomeUpdate,

    TrackingConfig, TrackingUpdate,
    AutoReactConfig, AutoReactUpdate, AutoReactTrigger,
    InviteStat, InvitesLeaderboard
)
from typing import TYPE_CHECKING, List, Optional
from pydantic import BaseModel
from utils import guild_modules
import aiosqlite
import json
import os

if TYPE_CHECKING:
    from core.universitybot import universitybot

router = APIRouter()
_picker_reads = ReadFlights()

class GuildSetupUpdate(BaseModel):
    language: str
    prefix: str

class GuildSetupProgress(BaseModel):
    step: Optional[str] = None
    skip: Optional[str] = None
    unskip: Optional[str] = None
    finished: Optional[bool] = None

@router.get("/{guild_id}/setup")
async def get_guild_setup(guild_id: int, actor: str = ""):
    from utils import guild_locale
    return await asyncio.to_thread(guild_locale.settings, guild_id, actor or 0)

@router.post("/{guild_id}/setup/seen")
async def visit_guild_setup(guild_id: int, actor: str = ""):
    from utils import guild_locale
    try:
        await asyncio.to_thread(guild_locale.mark_seen, guild_id, actor)
    except ValueError as error:
        raise HTTPException(400, detail=str(error))
    return {"status": "success"}

@router.patch("/{guild_id}/setup/progress", summary="Remember where the server setup stopped")
async def update_guild_setup_progress(guild_id: int, data: GuildSetupProgress):
    from utils import guild_locale
    try:
        return await asyncio.to_thread(guild_locale.save_progress, guild_id, **data.model_dump())
    except ValueError as error:
        raise HTTPException(400, detail=str(error))

@router.put("/{guild_id}/setup")
async def update_guild_setup(guild_id: int, data: GuildSetupUpdate, actor: str = "", bot=Depends(get_bot)):
    from utils import guild_locale
    try:
        previous = guild_locale.language(guild_id)
        result = await asyncio.to_thread(guild_locale.save, guild_id, actor, data.language, data.prefix)
    except ValueError as error:
        raise HTTPException(400, detail=str(error))
    if previous != data.language:
        from utils.guild_delivery import refresh_existing
        refresh_existing(bot, guild_id)
    return result

def _member_count(guild) -> int:
    """
    Best available member count for a guild.

    `guild.member_count` is populated from the gateway, but it can be None
    before the member chunk for that guild has arrived. Falling back to the
    cached member list (and then to approximate_member_count) keeps the
    dashboard from showing 0 or a dash right after a restart.
    """
    if guild is None:
        return 0
    count = getattr(guild, "member_count", None)
    if count:
        return int(count)
    cached = len(getattr(guild, "members", ()) or ())
    if cached:
        return cached
    return int(getattr(guild, "approximate_member_count", 0) or 0)

@router.get("/", response_model=List[GuildSummary], summary="List all guilds", description="Returns a summary of all guilds the bot is currently in.")
async def list_guilds(bot: "universitybot" = Depends(get_bot)):
    """
    Lists detailed information about all guilds the bot is currently in.
    """
    guilds_list = []

    guilds = getattr(getattr(bot, "_connection", None), "guilds", None)
    if guilds is None:
        guilds = bot.guilds
    guilds = list(guilds)
    from utils import premium_membership
    ids = tuple(guild.id for guild in guilds)
    premium = await _picker_reads.run(
        ids, lambda: asyncio.to_thread(premium_membership.guild_statuses, ids)
    ) if ids else {}
    for guild in guilds:
        state = premium[guild.id]
        guilds_list.append(GuildSummary(
            id=str(guild.id),
            name=guild.name,
            icon_url=str(guild.icon.url) if guild.icon else None,
            banner=getattr(getattr(guild, "banner", None), "key", None),
            owner_id=str(guild.owner_id),
            member_count=_member_count(guild),
            premium=bool(state.get("runtime")),
            premium_frozen=bool(state.get("frozen")),
        ))
    return guilds_list

@router.get("/{guild_id}", response_model=GuildDetails, summary="Get guild details", description="Returns detailed metrics and metadata for a specific Discord guild.")
async def get_guild_details(guild_id: int, bot: "universitybot" = Depends(get_bot)):
    """
    Returns detailed info for a specific guild by its ID.
    """
    guild = bot.get_guild(guild_id)
    if not guild:
        raise HTTPException(status_code=404, detail="Guild not found")

    return GuildDetails(
        id=str(guild.id),
        name=guild.name,
        icon=str(guild.icon.url) if guild.icon else None,
        owner_id=str(guild.owner_id),
        member_count=_member_count(guild),
        role_count=len(guild.roles),
        channel_count=len(guild.channels)
    )

class GuildModuleUpdate(BaseModel):
    enabled: bool

@router.get("/{guild_id}/modules", summary="Get all dashboard module states")
async def get_guild_module_states(
    guild_id: int,
    bot: "universitybot" = Depends(get_bot),
):
    if not bot.get_guild(guild_id):
        raise HTTPException(status_code=404, detail="Guild not found")
    return {"guild_id": str(guild_id), "modules": await guild_modules.get_states(guild_id)}

@router.get("/{guild_id}/modules/{module}", summary="Get a dashboard module state")
async def get_guild_module_state(
    guild_id: int,
    module: str,
    request: Request,
    bot: "universitybot" = Depends(get_bot),
):
    if not bot.get_guild(guild_id):
        raise HTTPException(status_code=404, detail="Guild not found")
    if module == "rp-assistant":
        from api.routes.rp_assistant import access
        await access(bot, guild_id, request, locked=True)
    try:
        enabled = await guild_modules.get_enabled(guild_id, module)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return {"guild_id": str(guild_id), "module": module, "enabled": enabled}

@router.patch("/{guild_id}/modules/{module}", summary="Enable or disable a dashboard module")
async def update_guild_module_state(
    guild_id: int,
    module: str,
    data: GuildModuleUpdate,
    request: Request,
    bot: "universitybot" = Depends(get_bot),
):
    if not bot.get_guild(guild_id):
        raise HTTPException(status_code=404, detail="Guild not found")
    if module == "rp-assistant":
        from api.routes.rp_assistant import access
        await access(bot, guild_id, request, locked=not data.enabled)
    try:
        guild_modules.validate_key(module)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    try:
        if module == "voice-stats":
            from api.routes.voice_stats import authorized_guild

            async def configure_voice_stats():
                guild = await authorized_guild(bot, guild_id, request)
                cog = bot.get_cog("VoiceStats")
                if cog is None:
                    raise HTTPException(503, "Voice Stats startet gerade.")
                return await cog.configure(guild, data.enabled)

            enabled = await run_on_bot_loop(configure_voice_stats())
            return {"guild_id": str(guild_id), "module": module, "enabled": enabled}
        if module == "honeypot":
            from api.routes.honeypot import toggle
            result = await toggle(guild_id, {"enabled": data.enabled}, bot=bot)
            return {"guild_id": str(guild_id), "module": module, "enabled": result["enabled"]}
        if module in ("antinuke", "automod"):
            # Settings and switch belong together, and turning a protection off has its own rules.
            from api.routes import antinuke, automod
            change = (antinuke.patch_antinuke if module == "antinuke" else automod.patch_automod)
            result = await change(guild_id, {"enabled": data.enabled, "actor": request.query_params.get("actor")}, bot)
            return {"guild_id": str(guild_id), "module": module, "enabled": result["config"]["enabled"]}
        enabled = await guild_modules.set_enabled(guild_id, module, data.enabled)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"guild_id": str(guild_id), "module": module, "enabled": enabled}

@router.get("/{guild_id}/prefix", response_model=PrefixConfig, summary="Get guild prefix", description="Retrieves the custom prefix configured for the guild.")
async def get_guild_prefix(guild_id: int):
    """
    Retrieves the custom prefix for a specific guild.
    """
    db = await db_manager.get_connection('db/prefix.db')
    cursor = await db.execute("SELECT prefix FROM prefixes WHERE guild_id = ?", (guild_id,))
    row = await cursor.fetchone()
    from utils import bot_settings
    prefix = row[0] if row else bot_settings.get("default_prefix", ">")
    return PrefixConfig(guild_id=guild_id, prefix=prefix)

@router.post("/{guild_id}/prefix", summary="Update guild prefix", description="Updates or resets the custom command prefix for the specified guild.")
async def update_guild_prefix(guild_id: int, data: PrefixUpdate):
    """
    Updates the custom prefix for a specific guild.
    """
    if not data.prefix or len(data.prefix) > 10:
        raise HTTPException(status_code=400, detail="Invalid prefix. Must be 1-10 characters.")

    db = await db_manager.get_connection('db/prefix.db')
    await db.execute(
        "INSERT OR REPLACE INTO prefixes (guild_id, prefix) VALUES (?, ?)",
        (guild_id, data.prefix)
    )
    await db.commit()

    from utils.Tools import invalidate_prefix_cache
    invalidate_prefix_cache(guild_id)

    return {"status": "success", "guild_id": guild_id, "new_prefix": data.prefix}

@router.get("/{guild_id}/tickets", response_model=TicketConfig, summary="Get Ticket config", description="Retrieves the support ticket system setup, categories, and staff roles.")
async def get_guild_tickets(guild_id: int):
    """
    Retrieves the ticket system configuration for a specific guild.
    """
    db = await db_manager.get_connection('db/ticket.db')

    cursor = await db.execute(
        "SELECT panel_channel_id, panel_message_id, logging_channel_id, panel_type, embed_title, embed_description, embed_color, embed_image_url, embed_thumbnail_url, closed_category_id FROM guild_configs WHERE guild_id = ?",
        (guild_id,)
    )
    config_row = await cursor.fetchone()

    cursor = await db.execute(
        "SELECT name, emoji, notified_roles, button_style, discord_category_id FROM ticket_categories WHERE guild_id = ?",
        (guild_id,)
    )
    categories_rows = await cursor.fetchall()
    categories = []
    staff_roles = set()
    for row in categories_rows:
        if row["notified_roles"]:
            roles = [int(r.strip()) for r in row["notified_roles"].split(",") if r.strip()]
            category_roles = roles
            for r in roles:
                staff_roles.add(r)
        else:
            category_roles = []

        categories.append(TicketCategory(
            name=row["name"],
            emoji=row["emoji"],
            staff_roles=category_roles,
            button_style=row["button_style"],
            discord_category_id=row["discord_category_id"]
        ))

    cursor = await db.execute(
        "SELECT COUNT(*) FROM open_tickets WHERE guild_id = ?",
        (guild_id,)
    )
    count_row = await cursor.fetchone()
    open_ticket_count = count_row[0] if count_row else 0

    return TicketConfig(
        guild_id=str(guild_id),
        panel_channel=str(config_row["panel_channel_id"]) if config_row and config_row["panel_channel_id"] else None,
        panel_message=str(config_row["panel_message_id"]) if config_row and config_row["panel_message_id"] else None,
        logging_channel=str(config_row["logging_channel_id"]) if config_row and config_row["logging_channel_id"] else None,
        closed_category=str(config_row["closed_category_id"]) if config_row and config_row["closed_category_id"] else None,
        panel_type=config_row["panel_type"] if config_row else "button",
        embed=TicketEmbed(
            title=config_row["embed_title"] if config_row else "Support Department",
            description=config_row["embed_description"] if config_row else "Open a ticket below to talk to our staff.",
            color=config_row["embed_color"] if config_row else None,
            image_url=config_row["embed_image_url"] if config_row else None,
            thumbnail_url=config_row["embed_thumbnail_url"] if config_row else None
        ),
        categories=categories,
        staff_roles=[str(role_id) for role_id in staff_roles],
        open_ticket_count=open_ticket_count
    )

@router.patch("/{guild_id}/tickets", summary="Update Ticket config", description="Updates the ticket system configuration, including categories and embed details.")
async def patch_guild_tickets(guild_id: int, data: TicketUpdate):
    """
    Updates the ticket system configuration for a specific guild.
    """
    db = await db_manager.get_connection('db/ticket.db')

    cursor = await db.execute("SELECT guild_id FROM guild_configs WHERE guild_id = ?", (guild_id,))
    if not await cursor.fetchone():
        await db.execute("INSERT INTO guild_configs (guild_id) VALUES (?)", (guild_id,))

    if data.panel_channel is not None:
        await db.execute("UPDATE guild_configs SET panel_channel_id = ? WHERE guild_id = ?", (data.panel_channel, guild_id))

    if data.logging_channel is not None:
        await db.execute("UPDATE guild_configs SET logging_channel_id = ? WHERE guild_id = ?", (data.logging_channel, guild_id))

    if data.closed_category is not None:
        await db.execute("UPDATE guild_configs SET closed_category_id = ? WHERE guild_id = ?", (data.closed_category, guild_id))

    if data.panel_type is not None:
        await db.execute("UPDATE guild_configs SET panel_type = ? WHERE guild_id = ?", (data.panel_type, guild_id))

    if data.embed_title is not None:
        await db.execute("UPDATE guild_configs SET embed_title = ? WHERE guild_id = ?", (data.embed_title, guild_id))

    if data.embed_description is not None:
        await db.execute("UPDATE guild_configs SET embed_description = ? WHERE guild_id = ?", (data.embed_description, guild_id))

    if data.embed_color is not None:
        await db.execute("UPDATE guild_configs SET embed_color = ? WHERE guild_id = ?", (data.embed_color, guild_id))

    if data.embed_image_url is not None:
        await db.execute("UPDATE guild_configs SET embed_image_url = ? WHERE guild_id = ?", (data.embed_image_url, guild_id))

    if data.embed_thumbnail_url is not None:
        await db.execute("UPDATE guild_configs SET embed_thumbnail_url = ? WHERE guild_id = ?", (data.embed_thumbnail_url, guild_id))

    if data.staff_roles is not None:
        roles_str = ",".join(map(str, data.staff_roles))
        await db.execute("UPDATE guild_configs SET staff_roles = ? WHERE guild_id = ?", (roles_str, guild_id))

    if data.categories is not None:

        await db.execute("DELETE FROM ticket_categories WHERE guild_id = ?", (guild_id,))
        for cat in data.categories:
            roles_str = ",".join(map(str, cat.staff_roles))
            await db.execute(
                "INSERT INTO ticket_categories (guild_id, name, emoji, notified_roles, button_style, discord_category_id) VALUES (?, ?, ?, ?, ?, ?)",
                (guild_id, cat.name, cat.emoji, roles_str, cat.button_style, cat.discord_category_id)
            )

    await db.commit()
    return {"status": "success", "guild_id": guild_id}
    return {"status": "success", "guild_id": guild_id}

@router.get("/{guild_id}/welcome", response_model=WelcomeConfig, summary="Get Welcome config", description="Retrieves the greet/welcome messages setup.")
async def get_guild_welcome(guild_id: int):
    from utils.greeting_defaults import standard_text, standard_embed, default_card, card_data, apply_card_defaults
    import aiosqlite
    import json

    async with aiosqlite.connect("db/welcome.db") as db:
        await apply_card_defaults(db, "welcome", guild_id)
        async with db.execute("SELECT welcome_type, welcome_message, channel_id, embed_data, auto_delete_duration FROM welcome WHERE guild_id = ?", (guild_id,)) as cursor:
            row = await cursor.fetchone()

    if not row:
        return WelcomeConfig(
            guild_id=guild_id, welcome_type="embed", welcome_message=standard_text(None), embed_data=WelcomeEmbedData(**default_card()),
        )

    welcome_type, welcome_message, channel_id, embed_data, auto_delete_duration = row
    welcome_message = standard_text(welcome_message)
    embed_data = standard_embed(embed_data)

    embed_parsed = None
    if embed_data:
        try:
            embed_parsed = WelcomeEmbedData(**card_data(embed_data, text=welcome_message))
        except:
            pass

    if (welcome_type or "embed") == "embed" and embed_parsed is None:
        embed_parsed = WelcomeEmbedData(**card_data(None, text=welcome_message))
    return WelcomeConfig(
        guild_id=guild_id,
        welcome_type=welcome_type or "embed",
        welcome_message=welcome_message,

        channel_id=str(channel_id) if channel_id not in (None, 0) else None,
        embed_data=embed_parsed,
        auto_delete_duration=auto_delete_duration
    )

@router.patch("/{guild_id}/welcome", summary="Update Welcome config", description="Updates welcome/greet configuration.")
async def patch_guild_welcome(guild_id: int, data: WelcomeUpdate):
    from utils.greeting_defaults import standard_text, default_card, apply_card_defaults, CARD_DEFAULTS_VERSION
    import aiosqlite
    import json

    async with aiosqlite.connect("db/welcome.db") as db:
        await apply_card_defaults(db, "welcome", guild_id)

        async with db.execute("SELECT welcome_type, welcome_message, channel_id, embed_data, auto_delete_duration FROM welcome WHERE guild_id = ?", (guild_id,)) as cursor:
            row = await cursor.fetchone()

        if not row:
            await db.execute(
                "INSERT INTO welcome (guild_id, welcome_type, welcome_message, channel_id, embed_data, auto_delete_duration) VALUES (?, ?, ?, ?, ?, ?)",
                (guild_id, data.welcome_type or "embed", data.welcome_message or standard_text(None), data.channel_id, json.dumps(data.embed_data.dict()) if data.embed_data else json.dumps(default_card()), data.auto_delete_duration)
            )
        else:
            current = dict(zip(
                ("welcome_type", "welcome_message", "channel_id",
                 "embed_data", "auto_delete_duration"),
                row,
            ))

            updates = model_updates(data)

            if data.embed_data is not None:
                updates["embed_data"] = json.dumps(data.embed_data.dict())

            merged = merge_partial(current, updates)

            await db.execute(
                "UPDATE welcome SET welcome_type = ?, welcome_message = ?, channel_id = ?, embed_data = ?, auto_delete_duration = ? WHERE guild_id = ?",
                (
                    merged["welcome_type"],
                    merged["welcome_message"],
                    merged["channel_id"],
                    merged["embed_data"],
                    merged["auto_delete_duration"],
                    guild_id,
                ),
            )

        await db.execute("INSERT OR REPLACE INTO greeting_card_defaults (guild_id, version) VALUES (?, ?)", (guild_id, CARD_DEFAULTS_VERSION))
        await db.commit()

    return {"status": "success", "guild_id": guild_id}

@router.get("/{guild_id}/autorole", summary="Auto roles: lists, settings, problems and numbers")
async def get_guild_autorole(guild_id: int, bot: "universitybot" = Depends(get_bot)):
    from utils import autorole_service
    return await autorole_service.overview(bot, _autorole_guild(bot, guild_id))


@router.patch("/{guild_id}/autorole", summary="Change auto roles. Only the sent fields change")
async def patch_guild_autorole(guild_id: int, data: dict, bot: "universitybot" = Depends(get_bot)):
    from utils import autorole_service, autorole_store, feature_audit
    guild = _autorole_guild(bot, guild_id)
    actor = str(data.get("actor") or "")
    patch = {key: value for key, value in data.items() if key in autorole_store.GROUPS or key in autorole_store.DEFAULTS}
    try:
        await autorole_service.save(bot, guild, guild.get_member(int(actor)) if actor.isdigit() else None, patch)
    except autorole_store.AutoroleError as error:
        raise HTTPException(400, str(error)) from None
    await feature_audit.log_action("autorole_saved", actor=actor or "dashboard", guild_id=guild_id, detail=", ".join(sorted(patch)))
    return {"status": "success", "result": "Gespeichert.", "config": await autorole_service.overview(bot, guild)}


def _autorole_guild(bot, guild_id: int):
    guild = bot.get_guild(guild_id)
    if guild is None:
        raise HTTPException(status_code=404, detail="Der Bot ist nicht auf diesem Server.")
    return guild


@router.delete("/{guild_id}/welcome", summary="Delete Welcome config")
async def delete_guild_welcome(guild_id: int):
    import aiosqlite
    async with aiosqlite.connect("db/welcome.db") as db:
        await db.execute("DELETE FROM welcome WHERE guild_id = ?", (guild_id,))
        await db.commit()
    return {"status": "success"}

@router.get("/{guild_id}/tracking", response_model=TrackingConfig, summary="Get Tracking config")
async def get_guild_tracking(guild_id: int):
    from utils import invite_service
    return TrackingConfig(guild_id=guild_id, channel_id=(await asyncio.to_thread(invite_service.load, guild_id))["channel_id"])

@router.patch("/{guild_id}/tracking", summary="Update Tracking config")
async def patch_guild_tracking(guild_id: int, data: TrackingUpdate):
    from utils import invite_service
    try:
        await asyncio.to_thread(invite_service.save, guild_id, {"channel_id": data.channel_id})
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from None
    return {"status": "success"}

@router.get("/{guild_id}/channels", response_model=List[DiscordChannel], summary="Get guild channels", description="Returns a list of all channels for the specific guild.")
async def get_guild_channels(guild_id: int, bot: "universitybot" = Depends(get_bot)):
    guild = bot.get_guild(guild_id)
    if not guild:
        raise HTTPException(status_code=404, detail="Guild not found")

    from utils.discord_choices import channel_options
    return [DiscordChannel(**item) for item in channel_options(guild)]

@router.get("/{guild_id}/roles", response_model=List[DiscordRole], summary="Get guild roles", description="Returns a list of roles for the specific guild.")
async def get_guild_roles(guild_id: int, bot: "universitybot" = Depends(get_bot)):
    guild = bot.get_guild(guild_id)
    if not guild:
        raise HTTPException(status_code=404, detail="Guild not found")

    me = guild.me
    bot_top = me.top_role.position if me is not None and me.top_role else 0

    roles = []
    for role in ordered_roles(guild):

        roles.append(DiscordRole(
            id=str(role.id),
            name=role.name,
            color=role.color.value,
            position=role.position,

            permissions=str(role.permissions.value),
            managed=bool(role.managed),
            bot_top_position=bot_top,
        ))

    roles.sort(key=lambda x: x.position, reverse=True)
    return roles

@router.get("/{guild_id}/autoreact", response_model=AutoReactConfig, summary="Get AutoReact config")
async def get_guild_autoreact(guild_id: int):
    import aiosqlite
    async with aiosqlite.connect("db/autoreact.db") as db:
        await db.execute("""
            CREATE TABLE IF NOT EXISTS autoreact (
                guild_id INTEGER,
                trigger TEXT,
                emojis TEXT
            )
        """)
        await db.commit()

        async with db.execute("SELECT trigger, emojis FROM autoreact WHERE guild_id = ?", (guild_id,)) as cursor:
            rows = await cursor.fetchall()

    triggers = [AutoReactTrigger(trigger=row[0], emojis=row[1]) for row in rows]
    return AutoReactConfig(guild_id=str(guild_id), triggers=triggers)

@router.patch("/{guild_id}/autoreact", summary="Update AutoReact config")
async def patch_guild_autoreact(guild_id: int, data: AutoReactUpdate):
    db = await db_manager.get_connection("db/autoreact.db")
    await db.execute("""
        CREATE TABLE IF NOT EXISTS autoreact (
            guild_id INTEGER,
            trigger TEXT,
            emojis TEXT
        )
    """)
    await db.execute("DELETE FROM autoreact WHERE guild_id = ?", (guild_id,))
    for t in data.triggers:
        await db.execute("INSERT INTO autoreact (guild_id, trigger, emojis) VALUES (?, ?, ?)",
                         (guild_id, t.trigger, t.emojis))
    await db.commit()
    return {"status": "success"}

@router.get("/{guild_id}/invites", response_model=InvitesLeaderboard, summary="Get invite leaderboard")
async def get_guild_invites(guild_id: int):
    table_name = f"invites_{guild_id}"
    data_list = []

    db = await db_manager.get_connection("db/invite.db")

    async with db.execute("SELECT name FROM sqlite_master WHERE type='table' AND name=?", (table_name,)) as cursor:
        exists = await cursor.fetchone()

    if exists:
        try:

            async with db.execute(f"SELECT user_id, total, fake, left, rejoin FROM [{table_name}] ORDER BY total DESC LIMIT 20") as cursor:
                rows = await cursor.fetchall()
            for row in rows:
                data_list.append(InviteStat(
                    user_id=str(row[0]),
                    total=row[1] or 0,
                    fake=row[2] or 0,
                    left=row[3] or 0,
                    rejoin=row[4] or 0
                ))
        except Exception as e:
            print(f"Error fetching invites for {guild_id}: {e}")
    else:

        pass

    return InvitesLeaderboard(guild_id=str(guild_id), data=data_list)

async def _nickname_state(bot, guild_id):
    from utils import nickname_rules as nicknames
    guild = bot.get_guild(guild_id)
    if guild is None:
        raise HTTPException(404, "Der Bot ist nicht auf diesem Server.")
    async with nicknames.connection() as db:
        rules = await nicknames.rules_for(db, guild_id)
    return {"guild_id": str(guild_id), "rules": rules,
        "application": nicknames.application(guild_id), "permissions": nicknames.permissions(guild)}

@router.get("/{guild_id}/nickname", summary="Get nickname role rules and application status")
async def get_nickname_rules(guild_id: int, bot: "universitybot" = Depends(get_bot)):
    return await run_on_bot_loop(_nickname_state(bot, guild_id))

async def _save_nickname_rules(bot, guild_id, data):
    from utils import nickname_rules as nicknames
    guild = bot.get_guild(guild_id)
    if guild is None:
        raise HTTPException(404, "Der Bot ist nicht auf diesem Server.")
    try:
        rules = nicknames.validate(data.get("rules", []), guild)
    except ValueError as error:
        raise HTTPException(400, str(error)) from error
    if not nicknames.permissions(guild)["can_manage"]:
        raise HTTPException(403, "Dem Bot fehlt die Berechtigung Nicknames verwalten.")
    async with nicknames.operation_lock(guild_id):
        await nicknames.stop_apply(guild_id)
        async with nicknames.guild_lock(guild_id), nicknames.connection() as db:
            previous = await nicknames.rules_for(db, guild_id)
            await db.execute("DELETE FROM nickname_rules WHERE guild_id=?", (guild_id,))
            await db.executemany("INSERT INTO nickname_rules (guild_id,role_id,prefix,suffix,enabled) VALUES (?,?,?,?,?)", [
                (guild_id, int(rule["role_id"]), rule["prefix"], rule["suffix"], int(rule["enabled"])) for rule in rules])
            await db.commit()
        application = nicknames.start_apply(bot, guild, legacy_rules=previous)
    return {"status": "success", "rules": rules, "application": application,
        "permissions": nicknames.permissions(guild)}

@router.patch("/{guild_id}/nickname", summary="Save and apply nickname role rules")
async def update_nickname_rules(guild_id: int, data: dict, bot: "universitybot" = Depends(get_bot)):
    return await run_on_bot_loop(_save_nickname_rules(bot, guild_id, data))

@router.post("/{guild_id}/nickname/apply", summary="Reapply saved nickname rules")
async def reapply_nickname_rules(guild_id: int, bot: "universitybot" = Depends(get_bot)):
    async def apply():
        from utils import nickname_rules as nicknames
        guild = bot.get_guild(guild_id)
        if guild is None:
            raise HTTPException(404, "Der Bot ist nicht auf diesem Server.")
        if not nicknames.permissions(guild)["can_manage"]:
            raise HTTPException(403, "Dem Bot fehlt die Berechtigung Nicknames verwalten.")
        async with nicknames.operation_lock(guild_id):
            return {"application": nicknames.start_apply(bot, guild)}
    return await run_on_bot_loop(apply())

@router.post("/{guild_id}/nickname/cancel", summary="Stop nickname application without removing saved rules")
async def cancel_nickname_rules(guild_id: int, bot: "universitybot" = Depends(get_bot)):
    async def stop():
        from utils import nickname_rules as nicknames
        if bot.get_guild(guild_id) is None:
            raise HTTPException(404, "Der Bot ist nicht auf diesem Server.")
        async with nicknames.operation_lock(guild_id):
            return {"application": await nicknames.stop_apply(guild_id)}
    return await run_on_bot_loop(stop())

async def _ensure_feature_settings_table(db):
    await db.execute("""
        CREATE TABLE IF NOT EXISTS dashboard_feature_settings (
            guild_id INTEGER NOT NULL,
            scope TEXT NOT NULL,
            settings_json TEXT NOT NULL DEFAULT '{}',
            PRIMARY KEY (guild_id, scope)
        )
    """)
    await db.commit()

ADMIN_DASHBOARD_DEFAULTS = {
    "anti_raid_watch": True,
    "auto_role_audit": True,
    "permission_scan": True,
    "inactive_channel_scan": False,
    "invite_security": True,
    "webhook_monitoring": True,
    "bot_role_guard": True,
    "mass_mention_guard": True,
    "dashboard_audit_log": True,
    "channel_permission_diff": True,
    "role_hierarchy_alerts": True,
    "new_account_watch": True,
    "suspicious_name_watch": False,
    "automod_recommendations": True,
    "backup_snapshot_reminders": True,
    "staff_activity_insights": False,
    "ticket_overload_alerts": True,
    "voice_abuse_monitor": True,
    "public_webhook_alerts": True,
}

async def _get_feature_scope(guild_id: int, scope: str, defaults: dict):
    db = await db_manager.get_connection("db/settings.db")
    await _ensure_feature_settings_table(db)
    async with db.execute("SELECT settings_json FROM dashboard_feature_settings WHERE guild_id = ? AND scope = ?", (guild_id, scope)) as cursor:
        row = await cursor.fetchone()
    data = {}
    if row:
        try:
            data = json.loads(row[0] or "{}")
        except Exception:
            data = {}
    return {**defaults, **{k: bool(v) for k, v in data.items() if k in defaults}}

async def _set_feature_scope(guild_id: int, scope: str, defaults: dict, data: dict):
    db = await db_manager.get_connection("db/settings.db")
    await _ensure_feature_settings_table(db)
    current = await _get_feature_scope(guild_id, scope, defaults)
    clean = {**current, **{k: bool(v) for k, v in data.items() if k in defaults}}
    await db.execute(
        "INSERT OR REPLACE INTO dashboard_feature_settings (guild_id, scope, settings_json) VALUES (?, ?, ?)",
        (guild_id, scope, json.dumps(clean)),
    )
    await db.commit()
    return clean

@router.get("/{guild_id}/admin-dashboard", summary="Get admin dashboard feature toggles")
async def get_admin_dashboard(guild_id: int):
    return {"guild_id": str(guild_id), **await _get_feature_scope(guild_id, "admin_dashboard", ADMIN_DASHBOARD_DEFAULTS)}

@router.patch("/{guild_id}/admin-dashboard", summary="Update admin dashboard feature toggles")
async def update_admin_dashboard(guild_id: int, data: dict):
    return {"status": "success", **await _set_feature_scope(guild_id, "admin_dashboard", ADMIN_DASHBOARD_DEFAULTS, data)}

@router.get("/{guild_id}/config/export", summary="Download the full server configuration")
async def export_guild_config(
    guild_id: int,
    include_user_data: bool = False,
    bot: "universitybot" = Depends(get_bot),
):
    """
    Every setting configured for this server, as one JSON file.

    Covers all modules at once — welcome, automod, antinuke, leveling,
    tickets, verification, roles, logging and the rest. Per-user history
    (XP, warnings, tickets) is left out unless include_user_data is set,
    because it is not portable between servers.
    """
    from api.config_transfer import export_guild

    payload = await export_guild(guild_id, include_user_data=include_user_data)

    guild = bot.get_guild(guild_id)
    payload["guild_name"] = guild.name if guild else None
    payload["bot_name"] = bot.user.name if bot.user else None

    from fastapi.responses import JSONResponse

    safe_name = "".join(c for c in (guild.name if guild else str(guild_id)) if c.isalnum() or c in "-_")[:40]
    filename = f"config-{safe_name or guild_id}-{payload['exported_at']}.json"

    return JSONResponse(
        content=payload,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )

@router.post("/{guild_id}/config/preview", summary="Check an import file without applying it")
async def preview_guild_config(guild_id: int, data: dict):
    from api.config_transfer import preview_import

    payload = data.get("config") if "config" in data else data
    try:
        return await preview_import(payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

@router.post("/{guild_id}/config/import", summary="Restore a configuration file")
async def import_guild_config(guild_id: int, data: dict, bot: "universitybot" = Depends(get_bot)):
    """
    Apply an exported configuration to this server.

    The target guild id comes from the URL, so a file exported elsewhere can
    be applied here. Existing rows for the imported tables are replaced
    unless merge=true is passed.
    """
    from api.config_transfer import import_guild
    from utils import feature_audit

    payload = data.get("config") if "config" in data else data
    replace = not bool(data.get("merge", False))
    actor = str(data.get("actor", "dashboard"))

    try:
        result = await import_guild(guild_id, payload, replace=replace)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    try:
        from utils.Tools import invalidate_prefix_cache

        invalidate_prefix_cache(guild_id)
    except Exception:
        pass

    invalidate = getattr(bot, "invalidate_no_prefix_cache", None)
    if callable(invalidate):
        invalidate()

    await feature_audit.log_action(
        "config_imported",
        actor=actor,
        guild_id=guild_id,
        detail=f"{result['rows_written']} rows across {result['tables_written']} tables",
    )

    return {"status": "success", **result}

@router.delete("/{guild_id}/config", summary="Reset every setting for this server")
async def reset_guild_config(guild_id: int, actor: str = "", bot: "universitybot" = Depends(get_bot)):
    """Wipe all configuration rows for this guild. Cannot be undone."""
    import glob
    import os as _os

    from api.config_transfer import _tables_with_guild_id, GLOBAL_TABLES, USER_DATA_TABLES
    from utils import feature_audit

    removed = 0
    for db_path in glob.glob("db/*.db"):
        try:
            async with aiosqlite.connect(db_path) as db:
                tables = await _tables_with_guild_id(db)
                for table in tables:
                    if table in GLOBAL_TABLES or table in USER_DATA_TABLES:
                        continue
                    cursor = await db.execute(
                        f"DELETE FROM [{table}] WHERE guild_id = ?", (guild_id,)
                    )
                    removed += cursor.rowcount if cursor.rowcount > 0 else 0
                await db.commit()
        except Exception as exc:
            print(f"[config reset] {db_path}: {exc}")

    try:
        from utils.Tools import invalidate_prefix_cache

        invalidate_prefix_cache(guild_id)
    except Exception:
        pass

    await feature_audit.log_action(
        "config_reset", actor=actor, guild_id=guild_id, detail=f"{removed} rows deleted"
    )
    return {"status": "success", "rows_deleted": removed}

@router.get("/{guild_id}/history", summary="Taeglicher Verlauf eines Servers")
async def get_guild_history(
    guild_id: int, days: int = 30, bot: "universitybot" = Depends(get_bot)
):
    """
    Mitglieder, Beitritte, Austritte und Befehle -- ein Wert pro Tag.

    Vier Reihen aus zwei Quellen, bewusst in einer Antwort: das
    Dashboard zeichnet sie untereinander, und zwei Anfragen haetten
    bedeutet, dass die Diagramme nacheinander erscheinen.

    ``null`` heisst "an dem Tag wurde nicht gemessen", nicht "null".
    Ohne diese Unterscheidung saehe ein Tag, an dem der Bot aus war,
    aus wie ein Tag ohne einen einzigen Beitritt -- und ein Ausfall
    der Messung wie ein Einbruch der Zahl.

    Die Befehlsreihe kommt aus ``command_stats`` und kennt diese
    Unterscheidung nicht: dort gibt es nur Zeilen fuer Tage, an denen
    etwas passiert ist. Sie wird deshalb an den Tagen, an denen der
    Verlauf eine Messung hat, mit 0 aufgefuellt -- und nur dort. An
    Tagen ohne Messung bleibt auch sie ``null``.
    """
    from utils import command_stats, guild_history

    days = max(2, min(int(days or 30), 365))
    verlauf = await guild_history.series(guild_id, days)
    tage = verlauf["days"]
    gemessen = set(verlauf.get("measured") or [])

    befehle: list[int | None] = []
    try:
        stats = await command_stats.summary(guild_id, days)
        pro_tag = {str(e["day"]): int(e["uses"] or 0) for e in stats.get("daily", [])}
    except Exception:
        pro_tag = {}

    for tag in tage:
        if tag in pro_tag:
            befehle.append(pro_tag[tag])
        elif tag in gemessen:

            befehle.append(0)
        else:
            befehle.append(None)

    guild = bot.get_guild(guild_id)

    return {
        "guild_id": str(guild_id),
        "days": tage,
        "members": verlauf["members"],
        "joins": verlauf["joins"],
        "leaves": verlauf["leaves"],
        "commands": befehle,

        "member_count": _member_count(guild),

        "has_data": bool(gemessen),
    }

_module_status_pending = {}

@router.get("/{guild_id}/module-status", summary="Which modules are actually configured")
async def get_module_status(guild_id: int, bot: "universitybot" = Depends(get_bot)):

    key = (asyncio.get_running_loop(), id(bot), guild_id, os.getcwd(), os.getenv("CLOUDTIX_STORAGE_SCOPE"))
    pending = _module_status_pending.get(key)
    if pending is None:
        pending = asyncio.create_task(_get_module_status(guild_id, bot))
        _module_status_pending[key] = pending
        def completed(task):
            if _module_status_pending.get(key) is task:
                _module_status_pending.pop(key, None)
            if not task.cancelled():
                task.exception()
        pending.add_done_callback(completed)
    return await asyncio.shield(pending)

async def _get_module_status(guild_id: int, bot: "universitybot"):

    """
    Real configuration state per module, for the server overview.

    The overview used to show a fixed list where everything was always
    "active". This checks the databases so the page reflects reality.
    """
    import glob as _glob

    async def has_json_entry(path: str, condition=None) -> int:
        """Für Module, die in einer JSON-Datei liegen statt in SQLite.

        Logs und das Zählspiel speichern so. has_rows() findet dort
        nichts und meldete sie deshalb auf jedem Server als "nicht
        eingerichtet" -- auch wenn sie liefen.
        """
        import json as _json

        for candidate in (path, f"db/{path}", f"jsondb/{path}"):
            if not os.path.exists(candidate):
                continue
            try:
                with open(candidate, encoding="utf-8") as handle:
                    data = _json.load(handle) or {}
            except Exception:
                return 0
            entry = data.get(str(guild_id))
            if not entry:
                return 0
            if condition and not condition(entry):
                return 0
            return 1
        return 0

    def _has_log_channel(entry) -> bool:

        return bool((entry or {}).get("log_channels"))

    checks = [

        ("design", "Dashboard-Design", "guild_design.db", "guild_design", "", "design"),
        ("serverstats", "Server Stats", "server_stats.db", "server_stats",
         "humans_enabled = 1 OR bots_enabled = 1 OR boosts_enabled = 1 OR online_enabled = 1 OR roles_enabled = 1 OR channels_enabled = 1 "
         "OR EXISTS(SELECT 1 FROM server_stats_custom c WHERE c.guild_id = server_stats.guild_id AND c.enabled = 1)", "server-stats"),

        ("antinuke", "Anti-Nuke", "anti.db", "antinuke", "status = 1", "antinuke"),
        ("automod", "AutoMod", "automod.db", "automod", "enabled = 1", "automod"),
        ("honeypot", "Honeypot", "honeypot.db", "honeypot", "enabled = 1", "honeypot"),
        ("verification", "Verifizierung", "verification.db", "verification_config", "enabled = 1", "verification"),
        ("userpull", "User Pull", "verification.db", "verification_config", "user_pull_enabled = 1", "verification/pull"),
        ("jail", "Jail", "jail.db", "jail_settings", "jail_role IS NOT NULL AND jail_channel IS NOT NULL", "jail"),

        ("welcome", "Begrüßung", "welcome.db", "welcome", "COALESCE(channel_id, 0) != 0", "welcome"),
        ("applications", "Bewerbungen", "applications.db", "app_panels", "", "applications"),
        ("leave", "Abschied", "greet_extras.db", "greet_extras", "leave_enabled = 1", "leave"),
        ("joindm", "Beitritts-DM", "joindm.db", "joindm", "", "joindm"),
        ("autorole", "Auto-Rolle", "autorole.db", "autorole", "(bots GLOB '*[0-9]*' OR humans GLOB '*[0-9]*')", "autorole"),
        ("reactionroles", "Reaktions-Rollen", "rr.db", "reaction_panels", "", "reactionroles"),

        ("customroles", "Eigene Rollen", "customrole.db", "custom_roles", "", "customroles"),
        ("vanityroles", "Vanity-Rollen", "vanity.db", "vanity_roles", "", "vanityroles"),
        ("nickname", "Spitznamen", "nickname.db", "nickname_rules", "", "nickname"),
        ("leveling", "Level-System", "leveling.db", "leveling_settings", "enabled = 1", "leveling"),

        ("giveaways", "Giveaways", "giveaways.db", "Giveaway", "", "giveaways"),
        ("booster", "Booster", "boost.db", "boost_config", "json_array_length(config, '$.boost.channel') > 0 OR json_array_length(config, '$.boost_roles.roles') > 0", "booster"),
        ("notify", "Benachrichtigungen", "notify.db", "social_subs", "enabled = 1", "notify"),
        ("autoreact", "Auto-Reaktion", "autoreact.db", "autoreact", "", "autoreact"),
        ("autoresponder", "Autoresponder", "autoresponder.db", "autoresponses", "", "autoresponder"),
        ("customcommands", "Custom Commands", "custom_commands.db", "custom_commands", "", "custom-commands"),
        ("anonchat", "Anonymer Chat", "anonchat.db", "anon_channels", "enabled = 1", "anonchat"),

        ("music", "Musik", "music.db", "music_settings", "channel_id IS NOT NULL", "music"),

        ("j2c", "Join to Create", "j2c_data.db", "guild_setup",
         "join_channel_id IS NOT NULL", "j2c"),
        # Panels from the dashboard have their own table; the old one is only filled by the command.
        ("tickets", "Tickets", "ticket.db", "guild_configs", "", "tickets"),
        ("tickets", "Tickets", "ticket.db", "ticket_panels", "message_id IS NOT NULL", "tickets"),
        ("sticky", "Sticky-Nachricht", "stickymessages.db", "sticky_messages", "", "sticky"),
        ("tracking", "Einladungs-Log", "invite.db", "logging", "channel_id IS NOT NULL", "tracking"),
        ("noprefix", "Ohne Präfix", "np.db", "np_roles", "", "noprefix"),

        ("todo", "To-do", "todo.db", "todo_settings", "", "todo"),
        ("teamlist", "Teamliste", "teamlist.db", "teamlist", "enabled = 1", "teamlist"),
        ("teamupdate", "Team-Update", "team_update.db", "team_settings", "enabled = 1", "teamupdate"),
        ("supportqueue", "Support-Warteraum", "support_queue.db", "support_queue", "enabled = 1", "supportqueue"),
    ]

    json_checks = [
        ("logging", "Logs", "logging_config.json", _has_log_channel, "logging"),
        ("counting", "Zählspiel", "counting.json",
         lambda e: bool(e.get("enabled")) and bool(e.get("channel")), "counting"),
    ]

    from utils.dashboard_reads import module_counts
    from utils import todo_store

    async def read_prefix():
        try:
            from utils.Tools import getConfig
            return (await getConfig(guild_id)).get("prefix", ">")
        except Exception:
            return ">"

    counts, states, todo_settings, prefix = await asyncio.gather(
        asyncio.to_thread(module_counts, checks, guild_id),
        guild_modules.get_states(guild_id),
        todo_store.settings(guild_id),
        read_prefix(),
    )
    modules = []
    for (key, label, db_file, table, condition, path), count in zip(checks, counts):
        same = next((item for item in modules if item["key"] == key), None)
        if same:
            same.update(configured=same["configured"] or count > 0, entries=max(same["entries"], count))
            continue
        modules.append(
            {
                "key": key,
                "label": label,
                "configured": count > 0,
                "entries": count,
                "path": path,
            }
        )

    for key, label, json_file, condition, path in json_checks:
        count = await has_json_entry(json_file, condition)
        modules.append(
            {
                "key": key,
                "label": label,
                "configured": count > 0,
                "entries": count,
                "path": path,
            }
        )

    for item in modules:
        gate = "verification" if item["key"] == "userpull" else item["path"].split("/")[0]
        item["enabled"] = states.get(gate, True)
        item["configured"] = item["configured"] and item["enabled"]
        if item["key"] == "todo":
            settings = todo_settings
            item["configured"] = bool(settings["channel_id"] and settings["mappings"] and item["enabled"])

    modules.sort(key=lambda m: m["label"].lower())

    guild = bot.get_guild(guild_id)
    active = sum(1 for m in modules if m["configured"])

    return {
        "guild_id": str(guild_id),
        "prefix": prefix,
        "modules": modules,
        "active_count": active,
        "total_count": len(modules),
        "completion": round((active / len(modules)) * 100) if modules else 0,
        "guild": {
            "member_count": _member_count(guild),
            "channel_count": len(guild.channels) if guild else 0,
            "role_count": len(guild.roles) if guild else 0,
            "bot_count": sum(1 for m in guild.members if m.bot) if guild else 0,
            "boost_level": getattr(guild, "premium_tier", 0) if guild else 0,
            "boost_count": getattr(guild, "premium_subscription_count", 0) if guild else 0,
            "verification_level": str(getattr(guild.verification_level, "name", "none")) if guild else "none",
            "name": guild.name if guild else "Server",
            "category_count": len(guild.categories) if guild else 0,
            "bot_joined_at": int(guild.me.joined_at.timestamp()) if guild and guild.me and guild.me.joined_at else None,
            "created_at": int(guild.created_at.timestamp()) if guild and guild.created_at else 0,
            "owner_id": str(guild.owner_id) if guild else None,
        },
    }

async def _behaviour(bot, guild_id: int) -> dict:
    """What the bot acts on right now, read back from storage."""
    import time
    from utils import bot_settings, command_catalog, guild_locale, guild_settings

    default_prefix = bot_settings.get("default_prefix", ">")
    values = await guild_settings.load(guild_id, force=True)
    guild = bot.get_guild(guild_id)
    prefix = (await get_guild_prefix(guild_id)).prefix
    setup = await guild_settings.setup_state(guild_id, "settings")
    problems = {key: guild_settings.reference_problem(guild, key, values[key]) for key in ("mod_log_channel", "dj_role")}
    return {
        "guild_id": str(guild_id),
        "language": guild_locale.language(guild_id),
        "prefix": prefix,
        "default_prefix": default_prefix,
        "groups": list(guild_settings.SETTING_GROUPS),
        "settings": guild_settings.describe(values),
        "commands": command_catalog.command_names(bot),
        "problems": [{"key": key, "de": found[0], "en": found[1]} for key, found in problems.items() if found],
        "setup": {**setup, "configured": prefix != default_prefix or await guild_settings.has_rows(guild_id)},
        "checked_at": int(time.time()),
    }

@router.get("/{guild_id}/behaviour", summary="Per-guild behaviour settings")
async def get_guild_behaviour(guild_id: int, bot=Depends(get_bot)):
    """Settings that change how the bot acts on this server."""
    return await _behaviour(bot, guild_id)

@router.patch("/{guild_id}/behaviour", summary="Update behaviour settings")
async def patch_guild_behaviour(guild_id: int, data: dict, bot=Depends(get_bot)):
    """Change the sent settings only. null restores the default. Everything is checked before the first write."""
    from utils import bot_settings, command_catalog, feature_audit, guild_locale, guild_settings

    payload = {k: v for k, v in data.items() if k not in ("actor", "prefix")}
    german = guild_locale.language(guild_id) == "de"
    guild = bot.get_guild(guild_id)
    try:
        prefix = data.get("prefix")
        if "prefix" in data:
            prefix = bot_settings.get("default_prefix", ">") if prefix is None else prefix
            if not isinstance(prefix, str) or not 1 <= len(prefix) <= 10 or any(c.isspace() for c in prefix):
                raise guild_settings.SettingError("prefix", "Das Präfix braucht 1 bis 10 Zeichen ohne Leerzeichen.",
                                                  "The prefix needs 1 to 10 characters without spaces.")
        before = await guild_settings.load(guild_id)
        values = guild_settings.clean(payload)
        names = values.get("disabled_commands")
        if names and names != before["disabled_commands"]:
            # Commands that no longer exist may stay in the list, new ones must be real.
            known = set(command_catalog.command_names(bot)) | guild_settings.disabled_commands(guild_id)
            guild_settings.clean({"disabled_commands": names}, commands=known)
        for key in ("mod_log_channel", "dj_role"):
            if values.get(key) and values[key] != before[key]:
                problem = guild_settings.reference_problem(guild, key, values[key])
                if problem:
                    raise guild_settings.SettingError(key, *problem)
        changed = await guild_settings.set_values(guild_id, values)
    except guild_settings.SettingError as error:
        raise HTTPException(status_code=400, detail=error.de if german else error.en) from error
    if "prefix" in data and prefix != (await get_guild_prefix(guild_id)).prefix:
        await update_guild_prefix(guild_id, PrefixUpdate(prefix=prefix))
        changed["prefix"] = prefix
    if changed:
        await feature_audit.log_action(
            "guild_settings_changed",
            actor=str(data.get("actor", "dashboard")),
            guild_id=guild_id,
            detail=", ".join(f"{k}={v}" for k, v in changed.items())[:400],
        )
    return {"status": "success", "changed": changed, **await _behaviour(bot, guild_id)}

@router.patch("/{guild_id}/behaviour/setup", summary="Remember where the guided settings stopped")
async def patch_behaviour_setup(guild_id: int, data: dict):
    from utils import guild_settings
    done = data.get("done")
    if done is not None and type(done) is not bool:
        raise HTTPException(status_code=400, detail="Invalid request.")
    try:
        return await guild_settings.save_setup(guild_id, "settings", step=data.get("step"), done=done)
    except (guild_settings.SettingError, TypeError) as error:
        raise HTTPException(status_code=400, detail=error.en if isinstance(error, guild_settings.SettingError) else "Invalid request.") from error

@router.get("/{guild_id}/greet-extras", summary="Bild-Schalter und Abschied")
async def get_greet_extras(guild_id: int):
    from utils import greet_extras

    return {"guild_id": str(guild_id), **greet_extras.api_settings(await greet_extras.get(guild_id))}

@router.patch("/{guild_id}/greet-extras", summary="Bild-Schalter und Abschied speichern")
async def patch_greet_extras(guild_id: int, data: dict, actor: str = ""):
    from utils import feature_audit, greet_extras

    try:
        settings = await greet_extras.save(guild_id, data or {})
    except ValueError as exc:

        raise HTTPException(status_code=400, detail=str(exc))

    await feature_audit.log_action(
        "greet_extras_updated",
        actor=actor,
        guild_id=guild_id,
        detail=(
            f"Willkommensbild {'an' if settings['welcome_image_enabled'] else 'aus'}, "
            f"Abschied {'an' if settings['leave_enabled'] else 'aus'}"
        ),
    )
    return {"status": "success", **greet_extras.api_settings(settings)}

@router.get("/{guild_id}/activity", summary="Recorded server actions and command usage")
async def get_guild_activity(guild_id: int, days: int = 30):
    from datetime import datetime, timezone
    from utils import command_stats, guild_history, feature_audit

    days = days if days in (7, 30, 90) else 30
    dates = guild_history.tage_zurueck(days)
    daily = {day: 0 for day in dates}
    stats = await command_stats.summary(guild_id, days)
    commands = stats.get("commands", [])
    for entry in stats.get("daily", []):
        if entry["day"] in daily:
            daily[entry["day"]] += int(entry["uses"])
    command_total = sum(daily.values())
    cutoff = int(datetime.fromisoformat(dates[0]).replace(tzinfo=timezone.utc).timestamp())

    try:
        async with aiosqlite.connect(command_stats.DB_PATH) as db:
            async with db.execute("SELECT command, SUM(uses) FROM command_usage WHERE guild_id=? AND day>=? AND day<=? GROUP BY command ORDER BY SUM(uses) DESC, command LIMIT 5", (str(guild_id), dates[0], dates[-1])) as cursor:
                commands = [{"command": name, "uses": int(uses)} for name, uses in await cursor.fetchall()]
    except Exception:
        commands = []
        stats["error"] = "Command data unavailable"
    counts = {"Panel-Aktionen": 0, "Moderation": 0, "Weitere Aktionen": 0}
    complete = "error" not in stats
    try:
        async with aiosqlite.connect(feature_audit.AUDIT_DB) as db:
            await feature_audit._ensure_tables(db)
            async with db.execute(
                "SELECT date(created_at, 'unixepoch'), action, COUNT(*) FROM admin_audit_log "
                "WHERE guild_id = ? AND created_at >= ? GROUP BY 1, 2",
                (str(guild_id), cutoff),
            ) as cursor:
                for day, action, count in await cursor.fetchall():
                    if day not in daily:
                        continue
                    daily[day] += count
                    key = "Moderation" if action in {"ban", "kick", "mute", "unmute", "warn", "purge"} else "Panel-Aktionen" if any(word in action for word in ("config", "settings", "module", "updated", "changed")) else "Weitere Aktionen"
                    counts[key] += count
    except Exception:
        complete = False
    return {
        "days": dates, "daily": [daily[day] for day in dates], "total": sum(daily.values()),
        "types": [{"label": "Befehle", "count": command_total}] + [{"label": key, "count": value} for key, value in counts.items()],
        "commands": commands[:5], "complete": complete,
    }

from fastapi import Request
from pydantic import BaseModel, Field, StrictBool

class TransferSource(BaseModel):
    source: dict
    selection: dict[str,list[str]] | None = None
    auto_ai: StrictBool = False
    mapping: dict[str,str] = Field(default_factory=dict)

class TransferCreate(BaseModel):
    selection: dict[str,list[str]]
    include_user_data: StrictBool = False
    with_code: StrictBool = False
    request_id: str | None = Field(default=None,min_length=16,max_length=64)
    label: str = Field(default='Server-Konfiguration',max_length=100)

def _transfer_actor(request):
    claim=getattr(request.state,'trusted_actor',None) or {}
    actor=str(claim.get('actor') or '')
    if claim.get('service')!='bff' or not actor.isdigit():raise HTTPException(403,'Eine bestätigte Dashboard-Sitzung ist erforderlich.')
    return actor

def _transfer_guild(bot,guild_id):
    guild=bot.get_guild(guild_id)
    if guild is None:raise HTTPException(404,'Der Bot ist nicht auf diesem Server.')
    return guild

def _transfer_error(exc):
    from utils.config_exports import TransferError
    if isinstance(exc,TransferError):return HTTPException(exc.status,str(exc))
    return HTTPException(400,'Die Datei oder Auswahl ist ungültig.')

@router.get('/{guild_id}/config/transfer/catalog')
async def transfer_catalog(guild_id:int,request:Request,include_user_data:bool=False,bot=Depends(get_bot)):
    _transfer_actor(request)
    from utils import config_exports as files
    _transfer_guild(bot,guild_id)
    groups=await files.catalog_for_guild(guild_id,include_user_data)
    return {'groups':groups,'include_user_data':include_user_data}

@router.get('/{guild_id}/config/transfer/library')
async def transfer_library(guild_id:int,request:Request,bot=Depends(get_bot)):
    _transfer_actor(request);_transfer_guild(bot,guild_id)
    from utils import config_exports as files
    return {'files':await asyncio.to_thread(files.listing,guild_id)}

@router.post('/{guild_id}/config/transfer/create')
async def transfer_create(guild_id:int,request:Request,data:TransferCreate,bot=Depends(get_bot)):
    actor=_transfer_actor(request)
    from utils import config_exports as files
    try:
        payload=files.select(await files.collect(_transfer_guild(bot,guild_id), data.include_user_data, selection=data.selection), data.selection)
        result=await asyncio.to_thread(files.create,guild_id,actor,payload,data.label,data.with_code,data.request_id)
    except (ValueError,TypeError) as exc:raise _transfer_error(exc)
    return result

@router.get('/{guild_id}/config/transfer/files/{identifier}')
async def transfer_download(guild_id:int,identifier:str,request:Request,bot=Depends(get_bot)):
    _transfer_actor(request);_transfer_guild(bot,guild_id)
    from utils import config_exports as files
    from fastapi.responses import JSONResponse
    try:row=await asyncio.to_thread(files.load,identifier,guild_id=guild_id)
    except ValueError as exc:raise _transfer_error(exc)
    return JSONResponse(files.envelope(row),headers={'Content-Disposition':f'attachment; filename="cloudtix-{row["id"][:12]}.json"','Cache-Control':'no-store'})

@router.delete('/{guild_id}/config/transfer/files/{identifier}')
async def transfer_delete(guild_id:int,identifier:str,request:Request,bot=Depends(get_bot)):
    _transfer_actor(request);_transfer_guild(bot,guild_id)
    from utils import config_exports as files
    try:return await asyncio.to_thread(files.revoke,guild_id,identifier)
    except ValueError as exc:raise _transfer_error(exc)

@router.post('/{guild_id}/config/transfer/resolve')
async def transfer_resolve(guild_id:int,request:Request,data:TransferSource,bot=Depends(get_bot)):
    _transfer_actor(request);_transfer_guild(bot,guild_id)
    from utils import config_exports as files
    try:row=await files.read_source(data.source,_transfer_guild(bot,guild_id))
    except (ValueError,TypeError) as exc:raise _transfer_error(exc)
    return {'file':files.info(row),'groups':files.catalog(json.loads(row['payload'])),'legacy':bool(row.get('legacy'))}

@router.post('/{guild_id}/config/transfer/plan')
async def transfer_plan(guild_id:int,request:Request,data:TransferSource,bot=Depends(get_bot)):
    _transfer_actor(request)
    from utils import config_exports as files
    try:
        row=await files.read_source(data.source,_transfer_guild(bot,guild_id))
        payload=files.select(json.loads(row['payload']),data.selection)
        result=await files.mapping_plan(payload,_transfer_guild(bot,guild_id),data.auto_ai)
    except (ValueError,TypeError) as exc:raise _transfer_error(exc)
    return result

@router.post('/{guild_id}/config/transfer/apply')
async def transfer_apply(guild_id:int,request:Request,data:TransferSource,bot=Depends(get_bot)):
    actor=_transfer_actor(request)
    from utils import config_exports as files, feature_audit
    try:

        row=await files.read_source(data.source,_transfer_guild(bot,guild_id))
        payload=files.apply_mapping(files.select(json.loads(row['payload']),data.selection),_transfer_guild(bot,guild_id),data.mapping)
        result=await files.import_selected(guild_id,row['id'],payload)
    except (ValueError,TypeError) as exc:raise _transfer_error(exc)
    from api.dependencies import run_on_bot_loop
    async def refresh():
        from utils import guild_locale,guild_modules
        await asyncio.to_thread(guild_locale.initialize)
        await guild_modules.load()
        try:
            from utils.Tools import invalidate_prefix_cache
            invalidate_prefix_cache(guild_id)
        except ImportError:pass
        invalidate=getattr(bot,'invalidate_no_prefix_cache',None)
        if callable(invalidate):invalidate()
    try:await run_on_bot_loop(refresh())
    except Exception:result['errors'].append('Einige Laufzeit-Caches konnten nicht aktualisiert werden. Bitte den Hauptbot neu starten.')
    await feature_audit.log_action('config_selected_imported',actor=actor,guild_id=guild_id,detail=f"rows={result['rows_written']}; failed_databases={len(result['errors'])}")
    return result
