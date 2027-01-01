# ╔══════════════════════════════════════════════════════════════════╗
# ║   Seven features that had no dashboard                           ║
# ╚══════════════════════════════════════════════════════════════════╝

"""
Booster, sticky messages, nightmode, jail, counting, notify.

All seven already worked over chat commands; none had a dashboard, so
most servers never found them. Two carried real bugs that only show up
once a second server uses them — see utils/extras_store.py.

Every write tells the owning cog to reload, because several of them keep
their state in memory and would otherwise ignore the dashboard until the
next restart.
"""

from __future__ import annotations

from utils.discord_choices import ordered_channels

import asyncio
import re
import time
from typing import TYPE_CHECKING

import discord
from fastapi import APIRouter, Depends, HTTPException, Request, Response

from api.db_manager import db_manager
from api.dependencies import get_bot, run_on_bot_loop
from utils import boost_service as boosts, community_cards as cards, invite_service as invites
from utils import extras_store as store
from utils import feature_audit, guild_modules, jail_service as jail, jail_store
from utils import sticky_messages as sticky_store
from utils.panels import from_embed

if TYPE_CHECKING:
    from core.universitybot import universitybot

router = APIRouter()


def _guild_or_404(bot, guild_id: int):
    guild = bot.get_guild(guild_id)
    if guild is None:
        raise HTTPException(status_code=404, detail="Der Bot ist nicht auf diesem Server.")
    return guild


async def _reload(bot, cog_name: str, guild_id: int) -> None:
    """Several of these cogs cache their state; nudge them."""
    cog = bot.get_cog(cog_name)
    if cog is not None and hasattr(cog, "refresh"):
        try:
            await cog.refresh(guild_id)
        except Exception:
            pass


def _role_problem(guild, role) -> str | None:
    if role is None:
        return "Die Rolle gibt es nicht mehr."
    me = guild.me
    if me is None:
        return None
    if not me.guild_permissions.manage_roles:
        return "Dem Bot fehlt „Rollen verwalten“."
    if role.managed:
        return f"@{role.name} gehört einer Integration und kann nicht vergeben werden."
    if role >= me.top_role:
        return (
            f"@{role.name} steht über der Bot-Rolle — er könnte sie niemandem "
            "geben. Schieb die Bot-Rolle darüber."
        )
    return None


def _channel_info(guild, channel_id):
    channel = guild.get_channel(int(channel_id)) if guild and channel_id else None
    return {
        "id": str(channel_id) if channel_id else None,
        "name": channel.name if channel else None,
        "missing": channel is None and bool(channel_id),
    }


def _role_info(guild, role_id):
    role = guild.get_role(int(role_id)) if guild and role_id else None
    return {
        "id": str(role_id) if role_id else None,
        "name": role.name if role else None,
        "colour": role.color.value if role else None,
        "missing": role is None and bool(role_id),
    }


# ══════════════════════════════════════════════════════════════════════
#  Booster
# ══════════════════════════════════════════════════════════════════════


def _actor(guild, data: dict):
    """The signed-in person. The website's server sets this id, never the browser."""
    value = str(data.get("actor") or "")
    return guild.get_member(int(value)) if value.isdigit() else None


def _check_targets(guild, data: dict, channels, saved) -> None:
    """New targets must exist here. Deleted ones that were already saved may stay until replaced."""
    for channel_id in channels:
        if str(channel_id) not in saved and cards.channel_problem(guild, channel_id) in ("channel_missing", "channel_hidden"):
            raise HTTPException(400, "Den Kanal gibt es nicht oder der Bot sieht ihn nicht.")
    role = str(data.get("ping_role") or "")
    if role.isdigit() and guild.get_role(int(role)) is None:
        raise HTTPException(400, "Die erwähnte Rolle gibt es nicht mehr.")


_last_test: dict[tuple[str, int], float] = {}


def _test_allowed(kind: str, guild_id: int) -> None:
    now = time.monotonic()
    if now - _last_test.get((kind, guild_id), -60) < 5:
        raise HTTPException(429, "Bitte warte ein paar Sekunden bis zur nächsten Testnachricht.")
    _last_test[kind, guild_id] = now


_SEND_ERRORS = {
    "channel_missing": (404, "Den Kanal gibt es nicht mehr."),
    "channel_hidden": (403, "Der Bot sieht diesen Kanal nicht."),
    "channel_silent": (403, "Der Bot darf in diesem Kanal nicht schreiben."),
    "forbidden": (403, "Der Bot darf in diesem Kanal nicht schreiben."),
}


def _test_result(status, error, sent) -> dict:
    if status == "sent":
        return {"status": "success", "result": "Testnachricht gesendet.", "url": sent.jump_url}
    raise HTTPException(*_SEND_ERRORS.get(error, (502, "Discord hat die Nachricht abgelehnt. Prüfe Text und Bilder.")))


def _banner_response(image, digest: str) -> Response:
    if not image or image["digest"] != digest:
        raise HTTPException(404, "Kein Bild gespeichert.")
    return Response(image["data"], media_type=image["mime"], headers={
        "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox"})


async def _preview_image(load_file, config, upload):
    if upload:
        return upload
    return await asyncio.to_thread(load_file) if config["banner"]["mode"] == "custom" else None


@router.get("/{guild_id}/booster", summary="Boost settings, boosters and history")
async def get_booster(guild_id: int, bot: "universitybot" = Depends(get_bot)):
    return await boosts.overview(_guild_or_404(bot, guild_id))


@router.patch("/{guild_id}/booster", summary="Change the boost settings")
async def patch_booster(guild_id: int, data: dict, bot: "universitybot" = Depends(get_bot)):
    guild = _guild_or_404(bot, guild_id)
    actor, before = _actor(guild, data), await asyncio.to_thread(boosts.load, guild_id)
    if isinstance(data.get("channels"), list):
        _check_targets(guild, data, [c for c in data["channels"] if str(c).isdigit()], before["channels"])
    added = [int(r) for r in data.get("roles") or [] if str(r).isdigit() and str(r) not in before["roles"]]
    for role_id in added:
        # Refuse a role the bot could never hand out, rather than failing
        # silently every time somebody boosts.
        role = guild.get_role(role_id)
        problem = boosts.reward_problem(guild, role) or boosts.grant_problem(guild, actor, role)
        if problem:
            raise HTTPException(400, boosts.reward_text(problem, getattr(role, "name", "")))
    try:
        await asyncio.to_thread(boosts.save, guild_id, data)
    except cards.CardError as error:
        raise HTTPException(400, str(error)) from None
    if added and guild_modules.is_enabled(guild_id, "booster"):
        boosts.sync_roles(guild)
    await feature_audit.log_action("booster_saved", actor=str(data.get("actor", "dashboard")), guild_id=guild_id,
                                   detail=", ".join(sorted(set(data) - {"actor"})))
    return {"status": "success", "result": "Gespeichert.", "config": await boosts.overview(guild)}


@router.post("/{guild_id}/booster/test", summary="Send the boost message as a test")
async def test_booster(guild_id: int, data: dict, bot: "universitybot" = Depends(get_bot)):
    guild = _guild_or_404(bot, guild_id)
    try:
        draft = data.get("draft") if isinstance(data.get("draft"), dict) else {}
        config, upload, _ = boosts.merge(await asyncio.to_thread(boosts.load, guild_id), draft)
    except cards.CardError as error:
        raise HTTPException(400, str(error)) from None
    channel = str(data.get("channel_id") or next(iter(config["channels"]), ""))
    if not channel.isdigit():
        raise HTTPException(400, "Wähle zuerst einen Kanal.")
    _test_allowed("booster", guild_id)
    image = await _preview_image(lambda: boosts.banner_file(guild_id), config, upload)
    return _test_result(*await boosts.announce(guild, _actor(guild, data) or guild.me, config, image, channels=[channel], notify=False))


@router.get("/{guild_id}/booster/banner/{digest}", summary="The server's own boost banner")
async def booster_banner(guild_id: int, digest: str, bot: "universitybot" = Depends(get_bot)):
    _guild_or_404(bot, guild_id)
    return _banner_response(await asyncio.to_thread(boosts.banner_file, guild_id), digest)


# ══════════════════════════════════════════════════════════════════════
#  Invite log
# ══════════════════════════════════════════════════════════════════════


@router.get("/{guild_id}/invite-log", summary="Invite log settings, joins and counters")
async def get_invite_log(guild_id: int, bot: "universitybot" = Depends(get_bot)):
    return await invites.overview(_guild_or_404(bot, guild_id))


@router.patch("/{guild_id}/invite-log", summary="Change the invite log")
async def patch_invite_log(guild_id: int, data: dict, bot: "universitybot" = Depends(get_bot)):
    guild = _guild_or_404(bot, guild_id)
    before = await asyncio.to_thread(invites.load, guild_id)
    target = str(data.get("channel_id") or "")
    _check_targets(guild, data, [target] if target.isdigit() else [], [before["channel_id"]])
    try:
        await asyncio.to_thread(invites.save, guild_id, data)
    except cards.CardError as error:
        raise HTTPException(400, str(error)) from None
    await feature_audit.log_action("invite_log_saved", actor=str(data.get("actor", "dashboard")), guild_id=guild_id,
                                   detail=", ".join(sorted(set(data) - {"actor"})))
    return {"status": "success", "result": "Gespeichert.", "config": await invites.overview(guild)}


@router.post("/{guild_id}/invite-log/test", summary="Send the invite log message as a test")
async def test_invite_log(guild_id: int, data: dict, bot: "universitybot" = Depends(get_bot)):
    guild = _guild_or_404(bot, guild_id)
    try:
        draft = data.get("draft") if isinstance(data.get("draft"), dict) else {}
        config, upload, _ = invites.merge(await asyncio.to_thread(invites.load, guild_id), draft)
    except cards.CardError as error:
        raise HTTPException(400, str(error)) from None
    if not config["channel_id"]:
        raise HTTPException(400, "Wähle zuerst einen Kanal.")
    _test_allowed("invite-log", guild_id)
    member = _actor(guild, data) or guild.me
    image = await _preview_image(lambda: invites.banner_file(guild_id), config, upload)
    return _test_result(*await invites.announce(member, await invites.example(guild, member), config, image,
                                                leave=data.get("leave") is True, notify=False))


@router.get("/{guild_id}/invite-log/banner/{digest}", summary="The server's own invite banner")
async def invite_banner(guild_id: int, digest: str, bot: "universitybot" = Depends(get_bot)):
    _guild_or_404(bot, guild_id)
    return _banner_response(await asyncio.to_thread(invites.banner_file, guild_id), digest)


# ══════════════════════════════════════════════════════════════════════
#  Sticky messages
# ══════════════════════════════════════════════════════════════════════


@router.get("/{guild_id}/sticky", summary="Sticky messages and effective channel permissions")
async def get_sticky(guild_id: int, bot: "universitybot" = Depends(get_bot)):
    async def load():
        guild = _guild_or_404(bot, guild_id)
        cog = bot.get_cog("StickyMessageListener")
        entries = []
        for row in await sticky_store.list_entries(guild_id):
            channel = guild.get_channel(row["channel_id"])
            payload = sticky_store.payload_of(row)
            entries.append({
                **{key: row[key] for key in ("enabled", "delay_seconds", "auto_delete_after", "ignore_bots", "ignore_commands", "trigger_count")},
                "channel_id": str(row["channel_id"]), "channel_name": channel.name if channel else None,
                "missing": channel is None, "message": payload.get("content", ""), "payload": payload,
                "last_message_id": str(row["last_message_id"]) if row["last_message_id"] else None,
                "error": cog.errors.get(row["channel_id"], "") if cog else "",
                **(sticky_store.permissions_for(channel, guild.me, payload) if channel else {"can_post": False, "administrator": False, "missing_permissions": []}),
            })
        return {"guild_id": str(guild_id), "entries": entries, "module_enabled": guild_modules.is_enabled(guild_id, "sticky"),
                "bot_administrator": bool(guild.me and guild.me.guild_permissions.administrator),
                "channels": [{"id": str(c.id), "name": c.name, **sticky_store.permissions_for(c, guild.me)} for c in ordered_channels(guild, "text_channels")]}
    return await run_on_bot_loop(load())


def _sticky_listener(bot):
    cog = bot.get_cog("StickyMessageListener")
    if cog is None:
        raise HTTPException(status_code=503, detail="Das Sticky-System ist noch nicht bereit. Bitte erneut versuchen.")
    return cog


@router.post("/{guild_id}/sticky", summary="Save and publish a custom Sticky")
async def set_sticky(guild_id: int, data: dict, bot: "universitybot" = Depends(get_bot)):
    channel_id = str(data.get("channel_id") or "")
    if not channel_id.isdigit():
        raise HTTPException(status_code=400, detail="Bitte einen Kanal auswählen.")
    try:
        payload = sticky_store.normalize_payload(data.get("payload") or {"kind": "text", "content": data.get("message", "")})
        settings = {}
        for key, default in (("enabled", True), ("ignore_bots", True), ("ignore_commands", True)):
            value = data.get(key, default)
            if not isinstance(value, bool):
                raise ValueError("Ungültige Sticky-Einstellung.")
            settings[key] = value
        for key, default, lower, upper in (("delay_seconds", 2, 1, 300), ("trigger_count", 1, 1, 100), ("auto_delete_after", 0, 0, 86400)):
            value = data.get(key, default)
            if type(value) is not int or not lower <= value <= upper:
                raise ValueError("Bitte die markierten Zahlenwerte prüfen.")
            settings[key] = value
    except (ValueError, TypeError) as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    async def save():
        guild = _guild_or_404(bot, guild_id)
        channel = guild.get_channel(int(channel_id))
        if not isinstance(channel, discord.TextChannel):
            raise HTTPException(status_code=404, detail="Bitte einen vorhandenen Textkanal auswählen.")
        previous = await sticky_store.get(guild_id, channel.id)
        if previous:
            for key in settings:
                if key not in data and previous.get(key) is not None:
                    settings[key] = bool(previous[key]) if key in {"enabled", "ignore_bots", "ignore_commands"} else previous[key]
        permissions = sticky_store.permissions_for(channel, guild.me, payload)
        if settings["enabled"] and permissions["missing_permissions"]:
            raise HTTPException(status_code=403, detail="Fehlende Kanalrechte: " + ", ".join(permissions["missing_permissions"]))
        result = await _sticky_listener(bot).configure(guild, channel, payload, settings)
        await feature_audit.log_action("sticky_set", actor=str(data.get("actor", "dashboard")), guild_id=guild_id, detail=f"#{channel.name}; {payload['kind']}")
        return {"status": "success", "result": "Sticky-Nachricht gespeichert.", **result}
    return await run_on_bot_loop(save())


@router.post("/{guild_id}/sticky/{channel_id}/publish", summary="Refresh the existing Sticky copy")
async def publish_sticky(guild_id: int, channel_id: int, bot: "universitybot" = Depends(get_bot)):
    async def publish():
        guild = _guild_or_404(bot, guild_id)
        channel = guild.get_channel(channel_id)
        if not isinstance(channel, discord.TextChannel):
            raise HTTPException(status_code=404, detail="Den Kanal gibt es nicht mehr.")
        try:
            message = await _sticky_listener(bot).publish(guild, channel)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))
        except discord.HTTPException:
            raise HTTPException(status_code=502, detail="Discord konnte die Sticky-Nachricht nicht aktualisieren.")
        return {"status": "success", "url": message.jump_url}
    return await run_on_bot_loop(publish())


@router.delete("/{guild_id}/sticky/{channel_id}", summary="Remove a Sticky and its current copy")
async def delete_sticky(guild_id: int, channel_id: int, actor: str = "", bot: "universitybot" = Depends(get_bot)):
    async def remove():
        guild = _guild_or_404(bot, guild_id)
        last_id, warning = await _sticky_listener(bot).remove(guild_id, channel_id, guild.get_channel(channel_id))
        if last_id is None:
            raise HTTPException(status_code=404, detail="Dort war keine Sticky-Nachricht.")
        await feature_audit.log_action("sticky_remove", actor=actor or "dashboard", guild_id=guild_id, detail=str(channel_id))
        return {"status": "success", "warning": warning}
    return await run_on_bot_loop(remove())


# ══════════════════════════════════════════════════════════════════════
#  Nightmode
# ══════════════════════════════════════════════════════════════════════


@router.get("/{guild_id}/nightmode", summary="Nightmode schedule")
async def get_nightmode(guild_id: int, bot: "universitybot" = Depends(get_bot)):
    db = await db_manager.get_connection(store.NIGHTMODE_DB)
    await store.nightmode_ensure(db)
    guild = bot.get_guild(guild_id)
    settings = await store.nightmode_get(db, guild_id)

    return {
        "guild_id": str(guild_id),
        **settings,
        "enabled": bool(settings["enabled"]),
        "active": bool(settings["active"]),
        "channels": [str(c) for c in settings["channels"]],
        "channels_info": [_channel_info(guild, c) for c in settings["channels"]],
        "can_manage": bool(
            guild and guild.me and guild.me.guild_permissions.manage_channels
        ),
    }


@router.patch("/{guild_id}/nightmode", summary="Change the nightmode schedule")
async def patch_nightmode(
    guild_id: int, data: dict, bot: "universitybot" = Depends(get_bot)
):
    guild = _guild_or_404(bot, guild_id)

    if data.get("enabled"):
        me = guild.me
        if me is not None and not me.guild_permissions.manage_channels:
            raise HTTPException(
                status_code=400,
                detail="Dem Bot fehlt „Kanäle verwalten“ — er könnte nichts "
                       "schließen oder öffnen.",
            )
        channels = data.get("channels", [])
        if not channels:
            db = await db_manager.get_connection(store.NIGHTMODE_DB)
            await store.nightmode_ensure(db)
            channels = (await store.nightmode_get(db, guild_id))["channels"]
        if not channels:
            raise HTTPException(
                status_code=400,
                detail="Wähle zuerst die Kanäle aus, die nachts zugehen sollen.",
            )

    db = await db_manager.get_connection(store.NIGHTMODE_DB)
    await store.nightmode_ensure(db)
    settings = await store.nightmode_save(db, guild_id, data)
    await _reload(bot, "Nightmode", guild_id)

    await feature_audit.log_action(
        "nightmode_saved", actor=str(data.get("actor", "dashboard")),
        guild_id=guild_id,
        detail=f"{settings['start_hour']}–{settings['end_hour']} Uhr",
    )
    return {"status": "success", "result": "Gespeichert.", "settings": settings}


@router.post("/{guild_id}/nightmode/toggle", summary="Open or close right now")
async def toggle_nightmode(
    guild_id: int, data: dict, bot: "universitybot" = Depends(get_bot)
):
    """Close or open the channels immediately, ignoring the schedule."""
    guild = _guild_or_404(bot, guild_id)
    db = await db_manager.get_connection(store.NIGHTMODE_DB)
    await store.nightmode_ensure(db)
    settings = await store.nightmode_get(db, guild_id)

    close = bool(data.get("close"))
    changed = 0
    failed = []

    for channel_id in settings["channels"]:
        channel = guild.get_channel(channel_id)
        if channel is None:
            continue
        try:
            overwrite = channel.overwrites_for(guild.default_role)
            overwrite.send_messages = False if close else None
            await channel.set_permissions(
                guild.default_role, overwrite=overwrite,
                reason="Nachtmodus" if close else "Nachtmodus beendet",
            )
            changed += 1
        except Exception:
            failed.append(channel.name)

    await store.nightmode_save(db, guild_id, {"active": 1 if close else 0})

    note = f" ({len(failed)} fehlgeschlagen)" if failed else ""
    return {
        "status": "success",
        "result": (
            f"{changed} Kanäle geschlossen{note}." if close
            else f"{changed} Kanäle wieder geöffnet{note}."
        ),
        "failed": failed,
    }


# ══════════════════════════════════════════════════════════════════════
#  Jail
# ══════════════════════════════════════════════════════════════════════


async def _jail(work):
    """Discord objects belong to the bot's own event loop, also when reading errors."""
    try:
        return await run_on_bot_loop(work)
    except jail.JailError as problem:
        raise HTTPException(status_code=400, detail=problem.de) from problem


def _jail_person(guild, user_id):
    member = guild.get_member(user_id) if guild and user_id else None
    return {
        "id": str(user_id),
        "name": member.display_name if member else None,
        "avatar": member.display_avatar.url if member else None,
    } if user_id else None


def _jail_actor(request: Request, guild, data: dict):
    claim = getattr(request.state, "trusted_actor", None) or {}
    actor_id = str(claim.get("actor") or data.get("actor") or "")
    if not actor_id.isdigit():
        raise HTTPException(status_code=403, detail="Melde dich an, um diese Aktion auszuführen.")
    # Someone who manages the server without being a member has no rank on it.
    return guild.get_member(int(actor_id)) or discord.Object(int(actor_id))


@router.get("/{guild_id}/jail", summary="Jail settings, members inside and history")
async def get_jail(guild_id: int, bot: "universitybot" = Depends(get_bot)):
    guild = bot.get_guild(guild_id)
    now = int(time.time())
    month = now - 30 * 86400
    settings, entries, past, starts = await asyncio.gather(
        asyncio.to_thread(jail_store.settings, guild_id),
        asyncio.to_thread(jail_store.inmates, guild_id),
        asyncio.to_thread(jail_store.history, guild_id),
        asyncio.to_thread(jail_store.starts_since, guild_id, month),
    )

    def role(role_id):
        found = guild.get_role(role_id) if guild else None
        return {"id": str(role_id), "name": found.name if found else None, "missing": found is None,
                "colour": found.color.value if found else 0}

    inmates = []
    for entry in entries:
        person = _jail_person(guild, entry["user_id"])
        inmates.append({
            "user_id": person["id"], "name": person["name"], "avatar": person["avatar"], "left": person["name"] is None,
            "moderator": _jail_person(guild, entry["mod_id"]), "reason": entry["reason"],
            "started_at": entry["started_at"], "ends_at": entry["ends_at"],
            "roles": [role(role_id) for role_id in entry["roles"]],
        })

    health = {"role": "not_configured", "channel": "not_configured", "manage_roles": False, "manage_channels": False}
    opened, protected = [], 0
    if guild and guild.me:
        permissions = guild.me.guild_permissions
        health = {"role": jail.role_problem(guild, settings["jail_role"]),
                  "channel": jail.channel_problem(guild, settings["jail_channel"]),
                  "manage_roles": permissions.manage_roles, "manage_channels": permissions.manage_channels}
        if settings["jail_role"] and guild.get_role(settings["jail_role"]):
            opened = jail.open_channels(guild, settings)
            protected = sum(not isinstance(channel, discord.CategoryChannel) and channel.id != settings["jail_channel"]
                            for channel in guild.channels) - len(opened)

    return {
        "guild_id": str(guild_id),
        # Older websites and bots exchange this answer, so the page checks the number.
        "version": 2,
        "server_time": now,
        "jail_role": _role_info(guild, settings["jail_role"]),
        "jail_channel": _channel_info(guild, settings["jail_channel"]),
        "mod_role": _role_info(guild, settings["mod_role"]),
        "log_channel": _channel_info(guild, settings["log_channel"]),
        "notify_member": settings["notify_member"],
        "notify_channel": settings["notify_channel"],
        "inmates": inmates,
        "history": [{**row, "user_id": str(row["user_id"]), "mod_id": None, "released_by": None,
                     "person": _jail_person(guild, row["user_id"]), "moderator": _jail_person(guild, row["mod_id"]),
                     "releaser": _jail_person(guild, row["released_by"])} for row in past],
        "history_days": jail_store.HISTORY_DAYS,
        "stats": {"month": len(starts), "week": [
            sum(now - (day + 1) * 86400 < start <= now - day * 86400 for start in starts) for day in range(6, -1, -1)]},
        "health": health,
        "channels": {"open": [{"id": str(channel.id), "name": channel.name} for channel in opened[:50]],
                     "open_total": len(opened), "protected": protected},
        "job": jail.jobs.get(guild_id),
        "configured": health["role"] is None and health["channel"] is None,
    }


@router.patch("/{guild_id}/jail", summary="Change the jail settings")
async def patch_jail(guild_id: int, data: dict, bot: "universitybot" = Depends(get_bot)):
    guild = _guild_or_404(bot, guild_id)
    updates = {key: data[key] for key in jail_store.ROLE_KEYS + jail_store.CHANNEL_KEYS + jail_store.SWITCHES if key in data}

    if str(updates.get("jail_role") or "").isdigit():
        problem = jail.role_problem(guild, int(updates["jail_role"]))
        if problem:
            raise HTTPException(status_code=400, detail=jail.JailError(problem).de)
    if str(updates.get("jail_channel") or "").isdigit() and guild.get_channel(int(updates["jail_channel"])) is None:
        raise HTTPException(status_code=400, detail=jail.JailError("channel_missing").de)

    await asyncio.to_thread(jail_store.save_settings, guild_id, updates)
    await _jail(jail.load_settings(guild_id))
    return {"status": "success", "result": "Gespeichert."}


@router.post("/{guild_id}/jail/setup", summary="Create the jail role and channel, hide all others")
async def setup_jail(guild_id: int, data: dict, bot: "universitybot" = Depends(get_bot)):
    job = await _jail(jail.setup(_guild_or_404(bot, guild_id)))
    if job["running"]:
        result = "CloudTIX sperrt die Kanäle. Das dauert einen Moment."
    elif job["failed"]:
        result = "Jail ist eingerichtet. Einige Kanäle konnte der Bot nicht sperren."
    else:
        result = "Jail ist eingerichtet."
    return {"status": "success", "result": result, "job": job}


@router.post("/{guild_id}/jail/members", summary="Put a member in jail")
async def jail_member(guild_id: int, data: dict, request: Request, bot: "universitybot" = Depends(get_bot)):
    guild = _guild_or_404(bot, guild_id)
    user_id, minutes = str(data.get("user_id") or ""), data.get("minutes")
    if not re.fullmatch(r"[1-9][0-9]{14,20}", user_id):
        raise HTTPException(status_code=400, detail="Wähle ein Mitglied aus.")
    if minutes is not None and (isinstance(minutes, bool) or not isinstance(minutes, int)):
        raise HTTPException(status_code=400, detail=jail.JailError("duration").de)
    result = await _jail(jail.imprison(
        guild, int(user_id), actor=_jail_actor(request, guild, data), reason=str(data.get("reason") or ""),
        seconds=minutes * 60 if minutes is not None else None))
    return {"status": "success", "open_channels": len(result["open_channels"]),
            "result": "Die Jail-Zeit wurde geändert." if result["changed"] else "Das Mitglied ist im Jail."}


@router.post("/{guild_id}/jail/release", summary="Release a member and give the roles back")
async def release_member(guild_id: int, data: dict, request: Request, bot: "universitybot" = Depends(get_bot)):
    guild = _guild_or_404(bot, guild_id)
    user_id = str(data.get("user_id") or "")
    if not re.fullmatch(r"[1-9][0-9]{14,20}", user_id):
        raise HTTPException(status_code=400, detail="Wähle ein Mitglied aus.")
    result = await _jail(jail.release(guild, int(user_id), actor=_jail_actor(request, guild, data)))
    if not result["present"]:
        message = "Der Eintrag wurde beendet. Die Person ist nicht mehr auf dem Server."
    elif result["blocked"]:
        message = "Das Mitglied ist frei. Einige Rollen stehen über der Bot-Rolle und fehlen noch."
    else:
        message = "Das Mitglied ist frei und hat seine Rollen zurück."
    return {"status": "success", "result": message, "restored": len(result["restored"]), "blocked": len(result["blocked"])}


# ══════════════════════════════════════════════════════════════════════
#  Counting
# ══════════════════════════════════════════════════════════════════════


@router.get("/{guild_id}/counting", summary="Counting game")
async def get_counting(guild_id: int, bot: "universitybot" = Depends(get_bot)):
    guild = bot.get_guild(guild_id)
    settings = store.counting_get(guild_id)
    last = (
        guild.get_member(int(settings["last_user"]))
        if guild and settings.get("last_user") else None
    )

    # Permission warnings: without these the game half-works and it is
    # not obvious why. Reported per channel because that is where the
    # overwrites bite.
    warnings: list[str] = []
    channel = (
        guild.get_channel(int(settings["channel"]))
        if guild and settings.get("channel") else None
    )
    if guild and settings.get("channel") and channel is None:
        warnings.append("Den eingestellten Kanal gibt es nicht mehr.")
    elif channel is not None and guild.me is not None:
        perms = channel.permissions_for(guild.me)
        if not perms.view_channel:
            warnings.append(f"Der Bot sieht #{channel.name} nicht.")
        if not perms.send_messages:
            warnings.append(f"Der Bot darf in #{channel.name} nicht schreiben.")
        if not perms.manage_messages:
            warnings.append(
                "Ohne „Nachrichten verwalten“ bleiben falsche Zahlen stehen."
            )
        if not perms.add_reactions:
            warnings.append(
                "Ohne „Reaktionen hinzufügen“ gibt es keinen Haken bei richtigen Zahlen."
            )
    if settings.get("enabled") and not settings.get("channel"):
        warnings.append("Zählen ist an, aber es ist kein Kanal gesetzt.")

    return {
        "guild_id": str(guild_id),
        **settings,
        # Snowflakes as strings: JSON numbers lose the last digits.
        "channel": str(settings["channel"]) if settings["channel"] else None,
        "channel_info": _channel_info(guild, settings["channel"]),
        "last_user": str(settings["last_user"]) if settings["last_user"] else None,
        "last_user_name": last.display_name if last else None,
        "last_user_avatar": last.display_avatar.url if last else None,
        "next_number": int(settings["current"]) + 1,
        "warnings": warnings,
    }


@router.patch("/{guild_id}/counting", summary="Change the counting game")
async def patch_counting(
    guild_id: int, data: dict, bot: "universitybot" = Depends(get_bot)
):
    guild = _guild_or_404(bot, guild_id)
    current = store.counting_get(guild_id)

    if data.get("enabled"):
        channel_id = data.get("channel") or current["channel"]
        if not channel_id:
            raise HTTPException(
                status_code=400, detail="Wähle zuerst einen Kanal fürs Zählen."
            )
        channel = guild.get_channel(int(channel_id))
        if channel is None:
            raise HTTPException(status_code=404, detail="Den Kanal gibt es nicht mehr.")
        if guild.me is not None:
            perms = channel.permissions_for(guild.me)
            if not perms.send_messages:
                raise HTTPException(
                    status_code=400,
                    detail=f"Der Bot darf in #{channel.name} nicht schreiben.",
                )

    if "current" in data:
        try:
            value = int(data["current"])
        except (TypeError, ValueError):
            raise HTTPException(status_code=400, detail="Der Stand muss eine Zahl sein.")
        if value < 0:
            raise HTTPException(status_code=400, detail="Der Stand kann nicht negativ sein.")
        # Setting the counter by hand clears the last counter too,
        # otherwise "alternate" can lock out the person who last typed.
        data = {**data, "current": value, "last_user": None}

    settings = store.counting_save(guild_id, data)
    # The cog reads the file per message, but the reload hook stays so a
    # cog that does cache is still told.
    await _reload(bot, "Counting", guild_id)

    await feature_audit.log_action(
        "counting_saved", actor=str(data.get("actor", "dashboard")),
        guild_id=guild_id, detail=", ".join(sorted(k for k in data if k != "actor")),
    )
    return {"status": "success", "result": "Gespeichert.", "settings": settings}


@router.post("/{guild_id}/counting/reset", summary="Back to zero")
async def reset_counting(
    guild_id: int, data: dict | None = None,
    bot: "universitybot" = Depends(get_bot),
):
    keep_record = True
    if isinstance(data, dict):
        keep_record = bool(data.get("keep_record", True))

    updates: dict = {"current": 0, "last_user": None}
    if not keep_record:
        updates["high_score"] = 0

    settings = store.counting_save(guild_id, updates)
    await _reload(bot, "Counting", guild_id)
    return {
        "status": "success",
        "result": (
            "Zurückgesetzt. Der Rekord bleibt stehen."
            if keep_record else "Zurückgesetzt, Rekord gelöscht."
        ),
        "high_score": settings["high_score"],
    }


@router.post("/{guild_id}/counting/announce", summary="Post the counting rules")
async def announce_counting(
    guild_id: int, data: dict | None = None,
    bot: "universitybot" = Depends(get_bot),
):
    """
    Drop a rules card into the counting channel.

    Uses the cog's own renderer so the dashboard cannot drift away from
    what the bot posts during the game.
    """
    guild = _guild_or_404(bot, guild_id)
    settings = store.counting_get(guild_id)

    if not settings.get("channel"):
        raise HTTPException(status_code=400, detail="Es ist kein Kanal gesetzt.")
    channel = guild.get_channel(int(settings["channel"]))
    if channel is None:
        raise HTTPException(status_code=404, detail="Den Kanal gibt es nicht mehr.")

    cog = bot.get_cog("Counting")
    if cog is None or not hasattr(cog, "purge_and_announce"):
        raise HTTPException(status_code=503, detail="Das Zähl-Modul ist nicht geladen.")

    me = guild.me
    perms = channel.permissions_for(me) if me else None
    if perms and not perms.manage_messages:
        raise HTTPException(
            status_code=403,
            detail=(
                f"Der Bot braucht in #{channel.name} das Recht "
                "„Nachrichten verwalten“, um den Kanal leeren zu können."
            ),
        )

    try:
        report = await cog.restart_game(channel, settings)
    except discord.Forbidden:
        raise HTTPException(
            status_code=403, detail=f"Der Bot darf in #{channel.name} nicht schreiben."
        )
    except discord.HTTPException as exc:
        raise HTTPException(status_code=502, detail=f"Discord lehnte ab: {exc}")

    result = (
        f"#{channel.name} geleert ({report['deleted']} Nachrichten), "
        "Regeln gepostet, Zähler steht auf 0."
    )
    if not report.get("complete"):
        result += (
            " Es blieben Nachrichten übrig — vermutlich hat Discord "
            "gebremst. Einfach noch einmal ausführen."
        )

    return {"status": "success", "result": result}


# ══════════════════════════════════════════════════════════════════════
#  Notify
# ══════════════════════════════════════════════════════════════════════


# ══════════════════════════════════════════════════════════════════════
#  YouTube notifications
# ══════════════════════════════════════════════════════════════════════
#
# You give it a channel name; it watches for uploads (Shorts included)
# and for the channel going live.
#
# This replaces a feature that could do neither. The old one watched the
# Discord streaming status of members: it never saw an upload, only
# worked for people who were on the server, and its listener queried
# without a guild filter, so every server got the first server's role
# and channel.
#
# Twitch is not here on purpose. Its API returns 401 for everything
# without a registered client id and secret (verified), so a Twitch box
# without those would be a control that does nothing.


async def _yt_session():
    import aiohttp

    return aiohttp.ClientSession()


def _yt_entry(guild, sub: dict) -> dict:
    channel = guild.get_channel(sub["post_channel"]) if guild else None
    role = (
        guild.get_role(sub["role_id"]) if guild and sub["role_id"] else None
    )
    return {
        # Snowflakes and the UC id travel as strings: a JSON number
        # loses the last digits of a snowflake in the browser.
        "channel_id": sub["channel_id"],
        "handle": sub["handle"],
        "title": sub["title"] or sub["handle"],
        "url": f"https://www.youtube.com/channel/{sub['channel_id']}",
        "post_channel": str(sub["post_channel"]),
        "post_channel_name": getattr(channel, "name", None),
        "post_channel_missing": channel is None,
        "role_id": str(sub["role_id"]) if sub["role_id"] else None,
        "role_name": getattr(role, "name", None),
        "role_missing": role is None and bool(sub["role_id"]),
        "on_upload": sub["on_upload"],
        "on_live": sub["on_live"],
    }


def _yt_warnings(guild, entries: list[dict]) -> list[str]:
    problems: list[str] = []
    if guild is None:
        return problems

    me = getattr(guild, "me", None)
    for entry in entries:
        name = entry["title"]
        if entry["post_channel_missing"]:
            problems.append(f"Der Kanal für „{name}“ existiert nicht mehr.")
            continue
        if entry["role_missing"]:
            problems.append(f"Die Ping-Rolle für „{name}“ existiert nicht mehr.")

        channel = guild.get_channel(int(entry["post_channel"]))
        if channel is None or me is None:
            continue
        perms = channel.permissions_for(me)
        if not perms.send_messages:
            problems.append(
                f"Der Bot darf in #{channel.name} nicht schreiben — "
                f"„{name}“ läuft ins Leere."
            )
        elif not perms.embed_links:
            problems.append(
                f"Ohne „Links einbetten“ in #{channel.name} bleibt die "
                f"Meldung für „{name}“ leer."
            )

        if not entry["on_upload"] and not entry["on_live"]:
            problems.append(
                f"Bei „{name}“ sind beide Schalter aus — da kommt nie etwas."
            )

    return problems


@router.get("/{guild_id}/notify", summary="YouTube subscriptions")
async def get_notify(guild_id: int, bot: "universitybot" = Depends(get_bot)):
    db = await db_manager.get_connection(store.NOTIFY_DB)
    await store.yt_ensure(db)
    guild = bot.get_guild(guild_id)

    subs = await store.yt_list(db, guild_id)
    entries = [_yt_entry(guild, sub) for sub in subs]

    return {
        "guild_id": str(guild_id),
        "entries": entries,
        "max": store.YT_MAX_PER_GUILD,
        "slots_left": max(0, store.YT_MAX_PER_GUILD - len(entries)),
        "warnings": _yt_warnings(guild, entries),
    }


@router.post("/{guild_id}/notify", summary="Subscribe to a YouTube channel")
async def set_notify(
    guild_id: int, data: dict, bot: "universitybot" = Depends(get_bot)
):
    from utils import youtube_watch as yt

    guild = _guild_or_404(bot, guild_id)

    typed = str(data.get("name") or "").strip()
    if not typed:
        raise HTTPException(status_code=400, detail="Bitte einen YouTube-Kanal angeben.")

    post_channel = str(data.get("channel_id") or "")
    if not post_channel.isdigit():
        raise HTTPException(status_code=400, detail="Bitte einen Kanal auswählen.")
    channel = guild.get_channel(int(post_channel))
    if channel is None:
        raise HTTPException(status_code=404, detail="Den Kanal gibt es nicht mehr.")

    role_id = str(data.get("role_id") or "")
    if role_id and not role_id.isdigit():
        raise HTTPException(status_code=400, detail="Die Rolle ist ungültig.")
    if role_id and guild.get_role(int(role_id)) is None:
        raise HTTPException(status_code=404, detail="Die Rolle gibt es nicht mehr.")

    on_upload = bool(data.get("on_upload", True))
    on_live = bool(data.get("on_live", True))
    if not on_upload and not on_live:
        raise HTTPException(
            status_code=400,
            detail="Mindestens eines von beiden muss an sein, sonst passiert nie etwas.",
        )

    db = await db_manager.get_connection(store.NOTIFY_DB)
    await store.yt_ensure(db)

    existing = {s["channel_id"] for s in await store.yt_list(db, guild_id)}

    session = await _yt_session()
    try:
        try:
            found = await yt.resolve(session, typed)
        except yt.LookupError_ as err:
            raise HTTPException(status_code=404, detail=str(err))

        # The limit is checked against the resolved id, so re-adding a
        # channel that is already there counts as an edit, not as a new
        # one taking up a slot.
        if found.id not in existing and len(existing) >= store.YT_MAX_PER_GUILD:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Höchstens {store.YT_MAX_PER_GUILD} Kanäle pro Server. "
                    "Entferne erst einen."
                ),
            )

        # Seeded with what is newest right now, otherwise subscribing
        # would immediately announce the channel's last upload as new.
        videos = await yt.latest_videos(session, found.id)
        live = await yt.live_now(session, found.id)
    finally:
        await session.close()

    await store.yt_add(
        db, guild_id,
        channel_id=found.id, handle=found.handle, title=found.title,
        post_channel=int(post_channel),
        role_id=int(role_id) if role_id else None,
        on_upload=on_upload, on_live=on_live,
        last_video=videos[0].id if videos else None,
        last_live=live.id if live else None,
    )

    return {
        "status": "success",
        "result": f"„{found.title}“ wird jetzt beobachtet.",
        "channel_id": found.id,
        "title": found.title,
    }


@router.patch(
    "/{guild_id}/notify/{channel_id}", summary="Change a subscription"
)
async def patch_notify(
    guild_id: int, channel_id: str, data: dict,
    bot: "universitybot" = Depends(get_bot),
):
    """Partial: only the keys actually sent are written."""
    guild = _guild_or_404(bot, guild_id)

    db = await db_manager.get_connection(store.NOTIFY_DB)
    await store.yt_ensure(db)

    values: dict = {}

    if "channel_id" in data:
        post = str(data["channel_id"] or "")
        if not post.isdigit():
            raise HTTPException(status_code=400, detail="Bitte einen Kanal auswählen.")
        if guild.get_channel(int(post)) is None:
            raise HTTPException(status_code=404, detail="Den Kanal gibt es nicht mehr.")
        values["post_channel"] = int(post)

    if "role_id" in data:
        role = str(data["role_id"] or "")
        if role and not role.isdigit():
            raise HTTPException(status_code=400, detail="Die Rolle ist ungültig.")
        if role and guild.get_role(int(role)) is None:
            raise HTTPException(status_code=404, detail="Die Rolle gibt es nicht mehr.")
        values["role_id"] = int(role) if role else None

    for flag in ("on_upload", "on_live"):
        if flag in data:
            values[flag] = bool(data[flag])

    current = next(
        (s for s in await store.yt_list(db, guild_id)
         if s["channel_id"] == channel_id),
        None,
    )
    if current is None:
        raise HTTPException(status_code=404, detail="Dieses Abo gibt es nicht.")

    merged_upload = values.get("on_upload", current["on_upload"])
    merged_live = values.get("on_live", current["on_live"])
    if not merged_upload and not merged_live:
        raise HTTPException(
            status_code=400,
            detail="Mindestens eines von beiden muss an sein, sonst passiert nie etwas.",
        )

    if not await store.yt_update(db, guild_id, channel_id, values):
        raise HTTPException(status_code=400, detail="Nichts zu ändern.")

    return {"status": "success", "result": "Gespeichert."}


@router.post(
    "/{guild_id}/notify/{channel_id}/test", summary="Post a test announcement"
)
async def test_notify(
    guild_id: int, channel_id: str, bot: "universitybot" = Depends(get_bot)
):
    """
    Post the announcement as it would really look.

    Otherwise the only way to find out whether this works is to wait for
    an upload and hope -- and the failure modes (no permission, deleted
    channel) are silent.
    """
    guild = _guild_or_404(bot, guild_id)

    db = await db_manager.get_connection(store.NOTIFY_DB)
    await store.yt_ensure(db)

    sub = next(
        (s for s in await store.yt_list(db, guild_id)
         if s["channel_id"] == channel_id),
        None,
    )
    if sub is None:
        raise HTTPException(status_code=404, detail="Dieses Abo gibt es nicht.")

    channel = guild.get_channel(sub["post_channel"])
    if channel is None:
        raise HTTPException(status_code=400, detail="Den Kanal gibt es nicht mehr.")

    role = guild.get_role(sub["role_id"]) if sub["role_id"] else None

    # Checked before sending, not only caught after. discord.py raises
    # Forbidden when the API refuses, but the permission is knowable up
    # front -- and relying on the exception meant a mocked-out send
    # reported success while the real one could never have gone through.
    me = getattr(guild, "me", None)
    if me is not None:
        perms = channel.permissions_for(me)
        if not perms.send_messages:
            raise HTTPException(
                status_code=400,
                detail=f"Der Bot darf in #{channel.name} nicht schreiben.",
            )
        if not perms.embed_links:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Ohne „Links einbetten“ in #{channel.name} bliebe die "
                    "Meldung leer."
                ),
            )

    import discord

    embed = discord.Embed(
        title=f"Neues Video von {sub['title'] or sub['handle']}",
        description="So sieht die Meldung aus. Diese hier kam aus dem Dashboard.",
        colour=0xFF0000,
    )

    try:
        await channel.send(
            view=from_embed(embed),
            # A test must not ping -- that is the point of it being a test.
            allowed_mentions=discord.AllowedMentions.none(),
        )
    except discord.Forbidden:
        raise HTTPException(
            status_code=400,
            detail=f"Der Bot darf in #{channel.name} nicht schreiben.",
        )
    except discord.HTTPException as err:
        raise HTTPException(status_code=400, detail=f"Discord lehnte ab: {err}")

    return {
        "status": "success",
        "result": (
            f"Testmeldung in #{channel.name} gepostet"
            + (f" — ohne Ping an @{role.name}." if role else ".")
        ),
    }


@router.delete("/{guild_id}/notify/{channel_id}", summary="Unsubscribe")
async def delete_notify(
    guild_id: int, channel_id: str, bot: "universitybot" = Depends(get_bot)
):
    db = await db_manager.get_connection(store.NOTIFY_DB)
    await store.yt_ensure(db)

    if not await store.yt_remove(db, guild_id, channel_id):
        raise HTTPException(status_code=404, detail="Dieses Abo gibt es nicht.")
    return {"status": "success", "result": "Abo entfernt."}

# NOTE: birthdays were removed from the bot entirely.
