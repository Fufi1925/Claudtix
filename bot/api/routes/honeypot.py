"""Honeypot settings, numbers and actions for the dashboard.

Everything that touches Discord runs on the bot's own event loop. The rules are
in utils/honeypot_service.py, shared with the connected AI.
"""
from __future__ import annotations

from typing import TYPE_CHECKING

from fastapi import APIRouter, Depends, HTTPException

from api.db_manager import db_manager
from api.dependencies import get_bot, run_on_bot_loop
from utils import feature_audit, honeypot as store, honeypot_service as service
from utils.discord_choices import ordered_channels

if TYPE_CHECKING:
    from core.universitybot import universitybot

router = APIRouter()


async def _db():
    connection = await db_manager.get_connection(store.DB_PATH)
    await store.ensure_schema(connection)
    return connection


@router.get("/live-stats", summary="Public aggregate Honeypot statistics")
async def live_stats(bot: "universitybot" = Depends(get_bot)):
    # No guild IDs, member IDs or configuration are exposed.
    return await store.live_statistics(await _db(), total_servers=len(bot.guilds))


def _guild_or_404(bot, guild_id: int):
    guild = bot.get_guild(guild_id)
    if guild is None:
        raise HTTPException(status_code=404, detail="Der Bot ist nicht auf diesem Server.")
    return guild


async def _run(work):
    try:
        return await run_on_bot_loop(work)
    except service.HoneypotError as problem:
        # 409 lets the dashboard ask for a confirmation instead of failing.
        raise HTTPException(status_code=409 if problem.code in service.CONFIRMABLE else 400, detail=problem.de) from problem


def _channels(guild) -> list[dict]:
    """Text channels with the answer whether the bot can work there."""
    me, result = guild.me, []
    for channel in ordered_channels(guild, "text_channels"):
        access = channel.permissions_for(me) if me else None
        result.append({"id": str(channel.id), "name": channel.name,
                       "category": channel.category.name if channel.category else None,
                       "can_send": bool(access and access.view_channel and access.send_messages)})
    return result


def _person(guild, user_id: int, name: str | None = None) -> dict:
    member = guild.get_member(user_id)
    return {"id": str(user_id), "name": member.display_name if member else name,
            "avatar": member.display_avatar.url if member else None}


async def _answer(guild, settings: dict) -> dict:
    db = await _db()
    channel = guild.get_channel(settings["channel_id"]) if settings["channel_id"] else None
    language = service.language(guild)
    text = lambda key: str(settings[key]) if settings[key] else None  # noqa: E731 - IDs exceed JavaScript numbers
    return {
        "guild_id": str(guild.id),
        **{key: settings[key] for key in ("enabled", "kicks", "action", "timeout_minutes", "delete_days", "protect_staff",
                                          "notify_member", "notice_title", "notice_text", "updated_at")},
        **{key: text(key) for key in ("channel_id", "message_id", "custom_channel_id", "log_channel_id", "ping_role_id")},
        "whitelist_roles": [str(role) for role in settings["whitelist_roles"]],
        "whitelist_users": [str(user) for user in settings["whitelist_users"]],
        "exempt_members": [_person(guild, user) for user in settings["whitelist_users"]],
        "channel_name": channel.name if channel else None,
        "channel_missing": bool(settings["channel_id"]) and channel is None,
        "channels": _channels(guild),
        "issues": service.issues(guild, settings),
        "language": language,
        "default_notices": {action: service.default_notice(action, language) for action in store.ACTIONS},
        "defaults": {"channel_name": store.DEFAULT_CHANNEL_NAME, **store.DEFAULTS},
        "limits": {"title": store.MAX_TITLE, "text": store.MAX_TEXT, "delete_days": store.MAX_DELETE_DAYS,
                   "timeout_minutes": store.MAX_TIMEOUT_MINUTES, "exceptions": store.MAX_ROLES},
        "stats": await store.guild_statistics(db, guild.id),
        "events": [{**event, "id": event["id"], "user_id": str(event["user_id"]),
                    "person": _person(guild, event["user_id"], event["name"])} for event in await store.events(db, guild.id)],
        "event_days": store.EVENT_DAYS,
    }


async def _log(action: str, data: dict, guild, detail: str = "") -> None:
    await feature_audit.log_action(action, actor=str(data.get("actor", "dashboard")), guild_id=guild.id, detail=detail)


@router.get("/{guild_id}", summary="Honeypot settings, checks, numbers and latest incidents")
async def get_settings(guild_id: int, bot: "universitybot" = Depends(get_bot)):
    guild = _guild_or_404(bot, guild_id)
    return await _answer(guild, await store.get(await _db(), guild_id))


@router.patch("/{guild_id}", summary="Change the honeypot settings")
async def patch_settings(guild_id: int, data: dict, bot: "universitybot" = Depends(get_bot)):
    guild = _guild_or_404(bot, guild_id)
    changes = {key: value for key, value in data.items() if key in service.EDITABLE}
    settings = await _run(service.update(bot, guild, changes, confirmed=data.get("confirm") is True))
    await _log("honeypot_updated", data, guild, ", ".join(sorted(changes)))
    return await _answer(guild, settings)


@router.post("/{guild_id}/toggle", summary="Turn the honeypot on or off")
async def toggle(guild_id: int, data: dict, bot: "universitybot" = Depends(get_bot)):
    guild = _guild_or_404(bot, guild_id)
    enabled = data.get("enabled") is True
    settings = await _run(service.switch(bot, guild, enabled, confirmed=data.get("confirm") is True))
    await _log("honeypot_enabled" if enabled else "honeypot_disabled", data, guild, f"Kanal {settings['channel_id']}")
    return await _answer(guild, settings)


@router.post("/{guild_id}/resend", summary="Send the warning again")
async def resend(guild_id: int, data: dict | None = None, bot: "universitybot" = Depends(get_bot)):
    guild = _guild_or_404(bot, guild_id)
    settings = await _run(service.renew(bot, guild))
    await _log("honeypot_resent", data or {}, guild)
    return await _answer(guild, settings)


@router.post("/{guild_id}/reset", summary="Back to the default message or all default settings")
async def reset(guild_id: int, data: dict, bot: "universitybot" = Depends(get_bot)):
    guild = _guild_or_404(bot, guild_id)
    settings = await _run(service.reset(bot, guild, str(data.get("scope") or "")))
    await _log("honeypot_reset", data, guild, str(data.get("scope")))
    return await _answer(guild, settings)
