"""Team directory editor, draft preview and Components-v2 publication."""

from utils.discord_choices import ordered_channels, ordered_roles
import asyncio
import re
import discord
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from api.dependencies import get_bot, run_on_bot_loop
from utils import feature_audit, guild_modules
from utils import teamlist_store as store
from utils import teamlist_render as renderer
from utils import teamlist_media as media

router = APIRouter()


def _roles_of(guild):
    return [{"id": str(role.id), "name": role.name,
        "color": role.colour.value,
        "colour": f"#{role.colour.value:06x}" if role.colour.value else "#99aab5",
        "members": sum(not member.bot for member in renderer._members_of(guild, role))}
        for role in ordered_roles(guild)
        if not role.is_default() and not role.managed]


def _channels_of(guild):
    if guild.me is None:
        return []
    return [{"id": str(channel.id), "name": channel.name}
        for channel in ordered_channels(guild, "text_channels")
        if channel.permissions_for(guild.me).administrator or
        (channel.permissions_for(guild.me).view_channel and channel.permissions_for(guild.me).send_messages)]


async def _state(guild, db):
    config = await store.get_config(db, guild.id)
    groups = renderer.fill_groups(guild, await store.get_groups(db, guild.id), config)
    role_ids = {str(role.id) for role in guild.roles}
    for group in groups:
        group["role_exists"] = group["role_id"] in role_ids
    refs = await store.message_refs(db, guild.id)
    intents = getattr(getattr(guild, "_state", None), "intents", None)
    return {"config": config, "groups": groups, "roles": _roles_of(guild), "channels": _channels_of(guild),
        "image": await store.image_metadata(db, guild.id),
        "message_count": sum(not ref["delete_pending"] for ref in refs),
        "can_show_status": bool(intents and intents.presences), "styles": list(store.STYLES),
        "defaults": {**store.DEFAULTS, "sections": store.default_sections()},
        "limits": {"max_groups": store.MAX_GROUPS, "max_sections": store.MAX_SECTIONS,
            "max_title": store.MAX_TITLE, "max_text": store.MAX_TEXT, "max_message": store.MAX_MESSAGE, "max_pages": store.MAX_PAGES, "max_image_bytes": media.MAX_BYTES}}


def _draft(data, config, groups, guild):
    config = store.validate_config(data.get("config", data), config)
    if config.get("channel_id") and not isinstance(guild.get_channel(int(config["channel_id"])), discord.TextChannel):
        raise ValueError("Bitte einen vorhandenen Textkanal auswählen.")
    if "groups" in data:
        groups = store.validate_groups(data["groups"], config, guild)
    else:
        groups = renderer.fill_groups(guild, groups, config)
        keys = {section["id"] for section in config["sections"]}
        if any(group["section_key"] not in keys for group in groups):
            raise ValueError("Bitte jede Rolle einer vorhandenen Team-Ebene zuordnen.")
    return config, groups


async def _handle(bot, guild_id, action, data=None, delete_message=True):
    data = data or {}
    guild = bot.get_guild(guild_id)
    if guild is None:
        raise HTTPException(404, "Der Bot ist nicht auf diesem Server.")
    async with renderer.guild_lock(guild_id), store.connection() as db:
        config = await store.get_config(db, guild_id)
        groups = await store.get_groups(db, guild_id)
        try:
            if action == "remove":
                if delete_message:
                    warnings = await renderer.cleanup_messages(bot, guild, db, all_messages=True)
                    if warnings:
                        raise HTTPException(502, warnings[0])
                else:
                    for ref in await store.message_refs(db, guild_id):
                        await store.forget_message(db, guild_id, ref["message_id"])
                await store.clear(db, guild_id)
                await feature_audit.log_action("teamlist_delete", guild_id=guild_id)
                return {"status": "success"}
            if action == "get":
                return await _state(guild, db)
            if action == "groups":
                groups = store.validate_groups(data.get("groups"), config, guild)
                await store.save_groups(db, guild_id, groups)
                await store.save_config(db, guild_id, {})
                if config.get("enabled"):
                    renderer.schedule(bot, guild_id)
                return {"status": "success", **await _state(guild, db)}
            config, groups = _draft(data, config, groups, guild)
            if action in {"preview", "publish"}:
                await renderer.ensure_members(guild)
                document, pages = renderer.build_pages(guild, config, groups)
            if action == "preview":
                return {"document": document, "pages": pages,
                    "text": "\n\n".join("\n\n".join(page["blocks"]) for page in pages),
                    "length": sum(sum(map(len, page["blocks"])) for page in pages),
                    "max_length": store.MAX_MESSAGE, "too_long": False,
                    "total": document["total"], "duplicates": document["duplicates"], "page_count": len(pages)}
            if action in {"save", "publish"}:
                if action == "publish" and not guild_modules.is_enabled(guild_id, "teamlist"):
                    raise HTTPException(403, "Das Teamlisten-Modul ist deaktiviert.")
                if action == "publish" and not groups:
                    raise HTTPException(400, "Bitte zuerst mindestens eine Teamrolle hinzufügen.")
                if action == "publish" and not config.get("channel_id"):
                    raise HTTPException(400, "Bitte einen vorhandenen Textkanal auswählen.")
                upload = await asyncio.to_thread(media.decode_upload, data["image_upload"]) if "image_upload" in data else None
                if config.get("show_image") and config.get("image_source") == "upload" and not (upload or ("image_upload" not in data and config.get("image_key"))):
                    raise ValueError("Bitte zuerst ein eigenes Bild oder GIF auswählen.")
                if config.get("show_image") and config.get("image_source") == "url" and not config.get("image_url"):
                    raise ValueError("Bitte einen direkten Bildlink eintragen.")
                await store.save_config(db, guild_id, config)
                await store.save_groups(db, guild_id, groups)
                if "image_upload" in data:
                    await store.set_image(db, guild_id, upload)
                config = await store.get_config(db, guild_id)
                warnings = []
                if action == "publish":
                    result = await renderer.publish(bot, guild, config, groups, db)
                    if not result["ok"]:
                        raise HTTPException(502, result["reason"])
                    warnings = result.get("warnings", [])
                elif config.get("enabled") and config.get("channel_id"):
                    renderer.schedule(bot, guild_id)
                await feature_audit.log_action("teamlist_" + action, guild_id=guild_id,
                    actor=str(data.get("actor", "")), detail=f"{len(groups)} roles, {len(config['sections'])} levels")
                return {"status": "success", "warnings": warnings, **await _state(guild, db)}
        except ValueError as exc:
            raise HTTPException(400, str(exc))


@router.get("/{guild_id}")
async def get_all(guild_id: int, bot=Depends(get_bot)):
    return await run_on_bot_loop(_handle(bot, guild_id, "get"))


@router.patch("/{guild_id}")
async def patch_config(guild_id: int, data: dict, bot=Depends(get_bot)):
    return await run_on_bot_loop(_handle(bot, guild_id, "save", data))


@router.put("/{guild_id}/groups")
async def put_groups(guild_id: int, data: dict, bot=Depends(get_bot)):
    return await run_on_bot_loop(_handle(bot, guild_id, "groups", data))


@router.get("/{guild_id}/preview")
async def preview(guild_id: int, bot=Depends(get_bot)):
    return await run_on_bot_loop(_handle(bot, guild_id, "preview"))


@router.post("/{guild_id}/preview")
async def draft_preview(guild_id: int, data: dict, bot=Depends(get_bot)):
    return await run_on_bot_loop(_handle(bot, guild_id, "preview", data))


@router.post("/{guild_id}/publish")
async def publish(guild_id: int, data: dict, bot=Depends(get_bot)):
    return await run_on_bot_loop(_handle(bot, guild_id, "publish", data))


@router.delete("/{guild_id}")
async def remove(guild_id: int, delete_message: bool = True, bot=Depends(get_bot)):
    return await run_on_bot_loop(_handle(bot, guild_id, "remove", delete_message=delete_message))


@router.get("/{guild_id}/image/{digest}")
async def image(guild_id: int, digest: str, bot=Depends(get_bot)):
    async def read():
        if bot.get_guild(guild_id) is None or not re.fullmatch(r"[a-f0-9]{64}", digest):
            raise HTTPException(404, "Bild nicht gefunden.")
        async with store.connection() as db:
            artwork = await store.get_image(db, guild_id, digest)
        if artwork is None:
            raise HTTPException(404, "Bild nicht gefunden.")
        return Response(artwork["data"], media_type=artwork["mime"], headers={
            "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"})
    return await run_on_bot_loop(read())
