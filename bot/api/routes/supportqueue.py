"""Support queue settings, private audio imports and runtime diagnostics."""
from __future__ import annotations

import json
from utils.discord_choices import ordered_channels, ordered_roles

from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

import discord
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import FileResponse

from api.db_manager import db_manager
from api.dependencies import get_bot, run_on_bot_loop
from utils import feature_audit, guild_modules, custom_bots, bot_permissions
from utils import support_audio as audio
from utils import support_queue as store

router = APIRouter()


async def _db():
    connection = await db_manager.get_connection(store.DB_PATH)
    await store.ensure_schema(connection)
    return connection


async def _guild_or_404(bot, guild_id: int):
    # A stale synchronous ownership cache fails closed. Refresh it before
    # looking up the guild, instead of reporting a transient false 404.
    try:
        owned = await custom_bots.owns_async(guild_id, getattr(bot.user, "id", None))
    except (RuntimeError, TimeoutError):
        raise HTTPException(503, "Serverzuordnung vorübergehend nicht verfügbar. Bitte erneut versuchen.") from None
    if not owned:
        raise HTTPException(404, "Der Bot ist nicht auf diesem Server.")
    guild = bot.get_guild(guild_id)
    if guild is None:
        raise HTTPException(
            status_code=404, detail="Der Bot ist nicht auf diesem Server."
        )
    return guild


def _voice_channels(guild) -> list[dict]:
    """Alle Sprachkanaele -- mit der Frage, ob der Bot hinein darf."""

    eintraege = []
    me = getattr(guild, "me", None)
    for channel in ordered_channels(guild, "voice_channels"):
        can_join = False
        can_speak = False
        if me is not None:
            try:
                can_join = bot_permissions.allows(guild, "connect", "view_channel", channel=channel)
                can_speak = bot_permissions.allows(guild, "speak", channel=channel)
            except Exception:  # noqa: BLE001
                pass

        eintraege.append({
            "id": str(channel.id),
            "name": channel.name,
            "category": (
                channel.category.name if channel.category is not None else None
            ),
            "can_join": can_join,
            "can_speak": can_speak,
        })

    return eintraege


def _text_channels(guild) -> list[dict]:
    """Textkanaele -- mit der Frage, ob der Bot dort schreiben darf.

    Ein Meldekanal ohne Schreibrecht ist der haeufigste Grund dafuer,
    dass das Team nichts mitbekommt, und man sieht es der Einstellung
    nicht an.
    """
    eintraege = []
    me = getattr(guild, "me", None)
    for channel in ordered_channels(guild, "text_channels"):
        darf = False
        if me is not None:
            try:
                darf = bot_permissions.allows(guild, "view_channel", "send_messages", "read_message_history", "attach_files", channel=channel)
            except Exception:  # noqa: BLE001
                pass
        eintraege.append({
            "id": str(channel.id),
            "name": channel.name,
            "can_send": darf,
        })
    return eintraege


def _roles(guild) -> list[dict]:
    eintraege = []
    for role in ordered_roles(guild):
        if getattr(role, "is_default", lambda: False)():
            continue
        eintraege.append({
            "id": str(role.id),
            "name": role.name,
            "position": getattr(role, "position", 0),
            "managed": role.managed,
        })
    eintraege.sort(key=lambda e: -e["position"])
    return eintraege


async def _antwort(bot, guild, record, actor):
    waiting = []
    for uid, since in store.waiting(guild.id).items():
        member = guild.get_member(uid)
        waiting.append({"user_id": str(uid), "name": getattr(member, "display_name", str(uid)), "since": since})
    cog = bot.get_cog("SupportQueue")
    status = cog.diagnostics(guild.id) if cog else {"state": "error", "detail": "Warteraum-Modul ist nicht geladen.", "dependencies_ready": False}
    result = {k: record[k] for k in ("enabled", "schedule_enabled", "timezone", "opening_hours", "volume", "updated_at", "language",
                                    "room_name", "channel_prefix", "duty_only", "notes_enabled", "use_existing_channels", "show_banner")}
    result.update({k: str(record[k]) if record[k] else None for k in ("channel_id", "notify_channel_id", "staff_role_id", "ping_role_id", "support_category_id")})
    return {**result, "notification_error": cog.cases.errors.get(guild.id) if cog else None,
            "guild_id": str(guild.id), "bot_administrator": bot_permissions.administrator(guild), "voice_channels": _voice_channels(guild),
            "text_channels": _text_channels(guild), "roles": _roles(guild),
            "categories": [{"id": str(c.id), "name": c.name} for c in ordered_channels(guild, "categories")],
            "shifts_enabled": guild_modules.is_enabled(guild.id, "shifts"),
            "banner_customizable": store.banner_customizable(guild.id),
            "banner_effective": store.banner_enabled(record),
            "waiting": sorted(waiting, key=lambda p: p["since"]), "opening": store.opening_state(record),
            "runtime": status, "module_enabled": guild_modules.is_enabled(guild.id, "supportqueue"),
            "premium": audio.premium(guild.id, actor, configure=True),
            "audio": {kind: audio.info(guild.id, record, kind) for kind in ("open", "closed")}}


@router.get("/{guild_id}")
async def get_settings(guild_id: int, actor: str = "", bot=Depends(get_bot)):
    return await _antwort(bot, await _guild_or_404(bot, guild_id), await store.get(await _db(), guild_id), actor)


_settings_locks = {}


@router.post("/{guild_id}")
async def save_settings(guild_id: int, data: dict, actor: str = "", bot=Depends(get_bot), expected_digest: str | None = None):
    import asyncio
    async with _settings_locks.setdefault(guild_id, asyncio.Lock()):
        if expected_digest is not None:
            from utils.configuration_review import current_config, digest
            if digest(await current_config(await _guild_or_404(bot,guild_id),"supportqueue")) != expected_digest:
                raise HTTPException(409,"Settings changed after review. Refresh the package.")
        return await _save_settings(guild_id,data,actor,bot)


async def _save_settings(guild_id: int, data: dict, actor: str, bot):
    guild = await _guild_or_404(bot, guild_id)
    db = await _db()
    record = await store.get(db, guild_id)
    fields = {}
    if "language" in data:
        if data["language"] not in ("en", "de"):
            raise HTTPException(400, "Choose English or German.")
        fields["language"] = data["language"]
    for key in ("enabled", "schedule_enabled", "duty_only", "notes_enabled", "use_existing_channels", "show_banner"):
        if key in data:
            if not isinstance(data[key], bool):
                raise HTTPException(400, "An/Aus muss ein boolescher Wert sein.")
            fields[key] = data[key]
    if fields.get("show_banner", record["show_banner"]) != record["show_banner"] and not store.banner_customizable(guild_id):
        raise HTTPException(403, "Das Support-Banner kann nur auf einem Premium-Server geändert werden.")
    for key in ("channel_id", "notify_channel_id", "staff_role_id", "ping_role_id", "support_category_id"):
        if key not in data:
            continue
        value = data[key]
        if value in (None, "", "0"):
            fields[key] = None
            continue
        if not str(value).isdigit() or len(str(value)) > 20:
            raise HTTPException(400, "Ungültige Discord-ID.")
        obj = guild.get_role(int(value)) if key in ("staff_role_id", "ping_role_id") else guild.get_channel(int(value))
        if obj is None:
            raise HTTPException(400, "Kanal oder Rolle wurde auf diesem Server nicht gefunden.")
        if key == "channel_id" and not isinstance(obj, discord.VoiceChannel):
            raise HTTPException(400, "Wähle einen normalen Sprachkanal als Warteraum.")
        if key == "notify_channel_id" and not isinstance(obj, discord.TextChannel):
            raise HTTPException(400, "Der Meldekanal muss ein Textkanal sein.")
        if key == "support_category_id" and not isinstance(obj, discord.CategoryChannel):
            raise HTTPException(400, "Wähle eine gültige Support-Kategorie.")
        if key == "ping_role_id" and (obj.is_default() or obj.managed):
            raise HTTPException(400, "Wähle eine normale Rolle für Benachrichtigungen.")
        fields[key] = int(value)
    for key, limit in (("room_name", 100), ("channel_prefix", 50)):
        if key in data:
            value = data[key]
            if not isinstance(value, str) or len(value) > limit or any(ord(c) < 32 for c in value):
                raise HTTPException(400, "Ungültiger Raumname oder Kanalpräfix.")
            if key == "room_name" and not value.strip():
                raise HTTPException(400, "Bitte einen Raumnamen eingeben.")
            fields[key] = value.strip() if key == "room_name" else value
    try:
        if "timezone" in data:
            if not isinstance(data["timezone"], str) or len(data["timezone"]) > 80:
                raise ValueError("Ungültige Zeitzone.")
            ZoneInfo(data["timezone"])
            fields["timezone"] = data["timezone"]
        if "opening_hours" in data:
            fields["opening_hours"] = store.validate_hours(data["opening_hours"])
        if "volume" in data:
            value = data["volume"]
            if type(value) is not int or not 0 <= value <= 100:
                raise ValueError("Die Lautstärke muss zwischen 0 und 100 liegen.")
            fields["volume"] = value
    except (ValueError, TypeError, ZoneInfoNotFoundError) as exc:
        raise HTTPException(400, str(exc) if not isinstance(exc, ZoneInfoNotFoundError) else "Unbekannte Zeitzone.") from None
    merged = record | fields
    if merged["enabled"] and not merged["channel_id"]:
        raise HTTPException(400, "Wähle zuerst einen Warteraum-Kanal.")
    if merged["enabled"]:
        channel = guild.get_channel(merged["channel_id"])
        if not isinstance(channel, discord.VoiceChannel):
            raise HTTPException(400, "Der Warteraum-Kanal existiert nicht mehr.")
        if not bot_permissions.allows(guild, "view_channel", "connect", "speak", channel=channel):
            raise HTTPException(400, "Der Bot benötigt Kanal ansehen, Verbinden und Sprechen im Warteraum.")
    if merged.get("notify_channel_id"):
        target = guild.get_channel(merged["notify_channel_id"])
        if not isinstance(target, discord.TextChannel):
            raise HTTPException(400, "Der Benachrichtigungskanal existiert nicht mehr.")
        if not bot_permissions.allows(guild, "view_channel", "send_messages", "read_message_history", "attach_files", channel=target):
            raise HTTPException(400, "Der Bot benötigt Kanal ansehen, Nachrichten senden, Nachrichtenverlauf lesen und Dateien anhängen im Benachrichtigungskanal.")
        if merged["notes_enabled"] and not bot_permissions.allows(guild, "create_public_threads", "send_messages_in_threads", channel=target):
            raise HTTPException(400, "Für Support-Notizen benötigt der Bot Öffentliche Threads erstellen und Nachrichten in Threads senden.")
        role = guild.get_role(merged.get("ping_role_id"))
        can_mention_roles = bot_permissions.allows(guild, "mention_everyone", channel=target)
        if not merged["duty_only"] and role and not role.mentionable and not can_mention_roles:
            raise HTTPException(400, "Die Ping-Rolle muss erwähnbar sein oder der Bot benötigt Rollen erwähnen im Benachrichtigungskanal.")
        if not merged["duty_only"] and not can_mention_roles:
            from utils import operations_store
            async with operations_store.connection() as planning_db:
                topics = await operations_store.items(planning_db,guild_id,"topic")
            for topic in topics:
                topic_role = guild.get_role(int(topic["data"]["role_id"]))
                if topic["data"]["active"] and topic_role and not topic_role.mentionable:
                    raise HTTPException(400,"Aktive Fachgebietsrollen müssen erwähnbar sein oder der Bot benötigt Rollen erwähnen im Benachrichtigungskanal.")
    if merged["notes_enabled"] and not merged.get("notify_channel_id"):
        raise HTTPException(400, "Für Support-Notizen zuerst einen Benachrichtigungskanal wählen.")
    if not merged["use_existing_channels"]:
        category = guild.get_channel(merged.get("support_category_id"))
        if not isinstance(category, discord.CategoryChannel):
            raise HTTPException(400, "Für automatische Supportkanäle eine Kategorie auswählen.")
        if not bot_permissions.allows(guild, "view_channel", "manage_channels", "manage_roles", "connect", "move_members", channel=category):
            raise HTTPException(400, "Für automatische Supportkanäle benötigt der Bot Kanal ansehen, Kanäle verwalten, Berechtigungen verwalten, Verbinden und Mitglieder verschieben in der Kategorie.")
    record = await store.save(db, guild_id, **fields)
    async def refresh():
        await guild_modules.set_enabled(guild_id, "supportqueue", record["enabled"])
        cog = bot.get_cog("SupportQueue")
        if cog:
            cog.schedule_refresh(guild_id)
    await run_on_bot_loop(refresh())
    await feature_audit.log_action("supportqueue_updated", actor=actor or "dashboard", detail=f"guild {guild_id}")
    return await _antwort(bot, guild, record, actor)


@router.post("/{guild_id}/reconnect")
async def reconnect(guild_id: int, actor: str = "", bot=Depends(get_bot)):
    await _guild_or_404(bot, guild_id)
    cog = bot.get_cog("SupportQueue")
    if not cog:
        raise HTTPException(503, "Warteraum-Modul ist nicht geladen.")
    return await run_on_bot_loop(cog.refresh(guild_id, reconnect=True))


@router.post("/{guild_id}/audio/{kind}")
async def import_audio(guild_id: int, kind: str, request: Request, actor: str = "", bot=Depends(get_bot)):
    await _guild_or_404(bot, guild_id)
    if not audio.premium(guild_id, actor, configure=True):
        raise HTTPException(403, "Eigene Audiodateien sind für Premium verfügbar.")
    chunks = bytearray()
    async for chunk in request.stream():
        chunks.extend(chunk)
        if len(chunks) > 12 * 1024 * 1024:
            raise HTTPException(413, "Die Datei darf höchstens 8 MiB groß sein.")
    try:
        data = json.loads(chunks)
        if not isinstance(data, dict):
            raise ValueError()
        result = audio.start_import(guild_id, kind, data, actor)
    except PermissionError as exc:
        raise HTTPException(403, str(exc)) from None
    except (ValueError, TypeError) as exc:
        raise HTTPException(400, str(exc) or "Ungültiger Audioimport.") from None
    await feature_audit.log_action("supportqueue_audio_import", actor=actor, detail=f"guild {guild_id}; track {kind}")
    return result


@router.get("/{guild_id}/audio-jobs/{job_id}")
async def audio_job(guild_id: int, job_id: str, bot=Depends(get_bot)):
    await _guild_or_404(bot, guild_id)
    job = audio.JOBS.get(job_id)
    if not job or job["guild_id"] != guild_id:
        raise HTTPException(404, "Dieser Import ist abgelaufen oder der Server wurde neu gestartet.")
    return {key: job[key] for key in ("id", "status", "error") if key in job}


@router.delete("/{guild_id}/audio/{kind}")
async def reset_audio(guild_id: int, kind: str, actor: str = "", bot=Depends(get_bot)):
    guild = await _guild_or_404(bot, guild_id)
    if kind not in audio.KINDS:
        raise HTTPException(404, "Unbekannte Audiospur.")
    if any(j["guild_id"] == guild_id and j["status"] in {"queued", "processing"} for j in audio.JOBS.values()):
        raise HTTPException(409, "Bitte zuerst den laufenden Audioimport abschließen lassen.")
    db = await _db()
    record = await store.get(db, guild_id)
    path = audio.custom_path(guild_id, record.get(f"audio_{kind}"))
    record = await store.save(db, guild_id, **{f"audio_{kind}": {}})
    if path:
        path.unlink(missing_ok=True)
    await feature_audit.log_action("supportqueue_audio_reset", actor=actor, detail=f"guild {guild_id}; track {kind}")
    return await _antwort(bot, guild, record, actor)


@router.get("/{guild_id}/audio/{kind}")
async def preview_audio(guild_id: int, kind: str, actor: str = "", bot=Depends(get_bot)):
    await _guild_or_404(bot, guild_id)
    if kind not in audio.KINDS:
        raise HTTPException(404, "Unbekannte Audiospur.")
    if not audio.premium(guild_id, actor, configure=True):
        raise HTTPException(403, "Eigene Audiodateien sind für Premium verfügbar.")
    record = await store.get(await _db(), guild_id)
    path = audio.custom_path(guild_id, record.get(f"audio_{kind}"))
    if not path or not path.is_file():
        raise HTTPException(404, "Keine eigene Audiodatei hinterlegt.")
    return FileResponse(path, media_type="audio/ogg", headers={"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"})
