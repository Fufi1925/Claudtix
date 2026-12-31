# ╔══════════════════════════════════════════════════════════════════╗
# ║                                                                  ║
# ║   ░█▀▀░█▀█░█▀▄░█▀▀░█░█   ░█▀▄░█▀▀░█░█░█▀▀                     ║
# ║   ░█░░░█░█░█░█░█▀▀░▄▀▄   ░█░█░█▀▀░▀▄▀░▀▀█                     ║
# ║   ░▀▀▀░▀▀▀░▀▀░░▀▀▀░▀░▀   ░▀▀░░▀▀▀░░▀░░▀▀▀                     ║
# ║                                                                  ║
# ║            © 2026 CloudTIX Devs — All Rights Reserved              ║
# ║                                                                  ║
# ║   discord  ──  https://discord.gg/F3TedBAVZT                      ║
# ║   website  ──  https://cloudtix.vercel.app                              ║
# ║   github   ──  https://github.com/Fufi1925/Claudtix                    ║
# ║                                                                  ║
# ╚══════════════════════════════════════════════════════════════════╝

from fastapi import APIRouter, Depends, HTTPException, Request
from api.metrics import latency_milliseconds
from api.dependencies import get_bot, run_on_bot_loop
from api.schemas import BotInfo, BotStatus
from typing import TYPE_CHECKING
import os
import logging
import sqlite3
import time
import asyncio
from utils.config import *


if TYPE_CHECKING:
    from core.universitybot import universitybot

from api.read_flights import ReadFlights

router = APIRouter()
_security_reads = ReadFlights()

def _fleet_guilds(bot):
    guilds = getattr(getattr(bot, "_connection", None), "guilds", None)
    return guilds if guilds is not None else bot.guilds

_premium_preview_cache: tuple[float, dict] | None = None


@router.get("/premium-preview", summary="Aggregate data for the Premium link preview")
async def get_premium_preview(bot: "universitybot" = Depends(get_bot)):
    """Only public counts, application ID, support URL and branding emojis."""
    if not bot.is_ready():
        raise HTTPException(status_code=503, detail="Bot is not ready yet.")
    async def snapshot():
        global _premium_preview_cache
        if not bot.is_ready():
            raise HTTPException(status_code=503, detail="Bot is not ready yet.")
        if _premium_preview_cache and _premium_preview_cache[0] > time.monotonic():
            return _premium_preview_cache[1]

        from utils.application_emojis import load_collection
        from utils.command_stats import total_uses
        from utils.links import support_url

        application_id = bot.application_id or (bot.user.id if bot.user else None)
        collection = load_collection(application_id)
        try:
            uses = await total_uses(strict=True)
        except Exception:
            logging.getLogger(__name__).warning(
                "Premium preview command statistics unavailable", exc_info=True
            )
            uses = None
        data = {
            "guilds": len(_fleet_guilds(bot)),
            "users": sum(g.member_count or 0 for g in _fleet_guilds(bot)),
            "command_uses": uses,
            "application_id": str(application_id) if application_id else None,
            "support_url": support_url(),
            "emojis": {
                key: collection.get(f"neutral_{key}", "")
                for key in (
                    "servers", "members", "statistics", "settings", "plus", "discord",
                    "book", "edit", "gift", "lock", "mail"
                )
            },
        }
        _premium_preview_cache = (time.monotonic() + 60, data)
        return data

    # Command counters and their lock belong to the Discord event loop.
    return await run_on_bot_loop(snapshot())

@router.get("/cloudtix-emojis", summary="Public CloudTIX application emoji catalog")
async def get_cloudtix_emojis(bot: "universitybot" = Depends(get_bot)):
    from utils.application_emojis import catalog
    application_id = bot.application_id or (bot.user.id if bot.user else None)
    return catalog(application_id)

_status_report_cache: tuple[float, dict] | None = None


@router.get("/status-report", summary="Aggregate metrics for the independent status monitor")
async def get_status_report(bot=Depends(get_bot)):
    """API-key protected, counts only; no administrative actor impersonation."""
    if not bot.is_ready():
        raise HTTPException(503, "Bot is not ready yet.")

    async def snapshot():
        global _status_report_cache
        if _status_report_cache and _status_report_cache[0] > time.monotonic():
            return _status_report_cache[1]
        from utils.status_report import overview
        value = await overview(bot)
        _status_report_cache = (time.monotonic() + 30, value)
        return value

    return await run_on_bot_loop(snapshot())


@router.get("/status", response_model=BotStatus, summary="Get bot status", description="Returns real-time health metrics, latency, and scale information.")
async def get_status(bot: "universitybot" = Depends(get_bot)):
    """
    Returns the live status of the bot.
    """
    return BotStatus(
        user=str(bot.user),
        id=str(bot.user.id) if bot.user else None,
        latency=latency_milliseconds(bot.latency),
        guild_count=len(_fleet_guilds(bot)),
        user_count=sum(g.member_count or 0 for g in _fleet_guilds(bot)),
        shards=bot.shard_count
    )

@router.get("/info", response_model=BotInfo, summary="Get bot info", description="Returns general information about the bot including command count and user reach.")
async def get_bot_info(bot: "universitybot" = Depends(get_bot)):
    """
    Get general information about the Discord bot.
    """
    latency = latency_milliseconds(bot.latency, 2)
    return BotInfo(
        name=bot.user.name if bot.user else BRAND_NAME,
        id=str(bot.user.id) if bot.user else None,
        guilds=len(_fleet_guilds(bot)),
        users=sum(g.member_count or 0 for g in _fleet_guilds(bot)),
        commands=len(bot.commands),
        latency=f"{latency}ms" if latency is not None else "Nicht verfügbar"
    )


# ══════════════════════════════════════════════════════════════════════
#  Public profiles for the team page
# ══════════════════════════════════════════════════════════════════════
#
# The team page is public and wants each member's real Discord name and
# avatar. Those cannot be built from an id alone -- the CDN path needs
# the avatar hash, so cdn.discordapp.com/avatars/<id>/<hash>.png is the
# only form that works and a guessed one 404s. Only the bot can look the
# hash up, hence this route.
#
# Deliberately narrow: it takes ids the page already hard-codes and
# returns the two fields Discord shows to anybody who can see the user.
# No email, no guilds, no permissions -- this endpoint is reachable
# without a session, so it must not become a user lookup service.

# A short cache. The page is public, so this must not turn into one
# Discord request per visitor, and a display name changing a few minutes
# late is nobody's problem.
_profile_cache: dict[str, tuple[float, dict]] = {}
_PROFILE_TTL = 900.0


@router.get("/numbers", summary="Zahlen fuer die oeffentliche Startseite")
async def get_numbers(bot: "universitybot" = Depends(get_bot)):
    """
    Was der Bot wirklich kann -- fuer die Startseite.

    Warum eine eigene Route und nicht ``/info``: dessen ``commands``
    zaehlt ``bot.commands``, also nur die oberste Ebene. ``>ticket
    add`` und ``>ticket remove`` fallen dort unter einen einzigen
    Eintrag, und die Slash-Befehle fehlen ganz. Auf der Startseite
    stand deshalb eine von Hand gepflegte Zahl -- die war beim
    naechsten neuen Befehl falsch und hat es niemandem gesagt.

    Ohne Anmeldung erreichbar. Sie verraet nichts, was nicht ohnehin
    in jeder Hilfe des Bots steht.
    """
    from discord import app_commands

    # Prefix-Befehle, Untergruppen eingeschlossen.
    prefix = sum(1 for c in bot.walk_commands() if not c.hidden)

    # Slash-Befehle, ebenfalls mit Untergruppen.
    slash = 0

    def zaehle(befehl):
        nonlocal slash
        if isinstance(befehl, app_commands.Group):
            for kind in befehl.commands:
                zaehle(kind)
        else:
            slash += 1

    baum = getattr(bot, "tree", None)
    if baum is not None:
        try:
            for befehl in baum.get_commands():
                zaehle(befehl)
        except Exception:  # pragma: no cover - defensiv
            slash = 0

    return {
        "guilds": len(_fleet_guilds(bot)),
        "users": sum(g.member_count or 0 for g in _fleet_guilds(bot)),
        # Module = geladene Cogs.
        "modules": len(bot.cogs),
        "prefix_commands": prefix,
        "slash_commands": slash,
        "commands": prefix + slash,
        "latency_ms": latency_milliseconds(bot.latency, 1),
    }


@router.get("/growth", summary="Public growth counters and recorded history")
async def get_public_growth(bot=Depends(get_bot)):
    from utils import public_growth
    if not bot.is_ready():
        raise HTTPException(503, "Die Wachstumsdaten werden gerade vorbereitet.")
    return await public_growth.overview(bot)


@router.get("/featured-servers", summary="Public servers selected for the homepage")
def get_featured_servers(bot: "universitybot" = Depends(get_bot)):
    """Only returns the public card fields of explicitly selected guilds."""
    try:
        with sqlite3.connect("db/admin_config.db") as db:
            db.execute(
                "CREATE TABLE IF NOT EXISTS homepage_servers ("
                " guild_id TEXT PRIMARY KEY, position INTEGER NOT NULL)"
            )
            rows = db.execute(
                "SELECT guild_id FROM homepage_servers ORDER BY position, guild_id"
            ).fetchall()
    except sqlite3.Error:
        rows = []

    servers = []
    for (guild_id,) in rows:
        guild = bot.get_guild(int(guild_id)) if str(guild_id).isdigit() else None
        if guild is None:
            continue
        servers.append({
            "guild_id": str(guild.id),
            "name": guild.name,
            "icon": str(guild.icon.url) if guild.icon else None,
            "members": guild.member_count or 0,
        })
    return {"servers": servers}


@router.get("/visitor-map", summary="Anonyme Homepage-Aufrufe nach Land")
@router.post("/visitor-map", summary="Anonyme Homepage-Aufrufe nach Land")
async def homepage_visitor_map(request: Request):
    """Öffentliche, echte Kartenstatistik ohne IP- oder Geräte-Speicherung.

    POST zählt genau einen Homepage-Ladevorgang. Das Land stammt ausschließlich
    aus dem vom BFF weitergereichten Hosting-Header. Der Browser kann keinen
    Ländernamen im Body vorgeben. GET liefert nur aggregierte Länderzahlen.
    """
    from utils import homepage_visitors

    if request.method == "POST":
        import asyncio

        ip = request.headers.get("x-firewall-client-ip", "").strip()
        # Dieselbe IP innerhalb von zehn Minuten weder zählen noch erneut an
        # den Geo-Dienst senden. Danach ist ein neuer Homepage-Aufruf erlaubt.
        if ip and not homepage_visitors.recently_seen(ip):
            country = request.headers.get("x-firewall-country", "").strip().upper()
            if not country:
                country = await asyncio.to_thread(homepage_visitors.lookup_country, ip)
            homepage_visitors.record(ip, country)
    return homepage_visitors.summary()


@router.get("/account/{user_id}", summary="Eigene kontoübergreifende Bot-Statistik")
async def get_account(user_id: int, bot: "universitybot" = Depends(get_bot)):
    """Leveling-Werte und gemessener Verlauf über alle Server hinweg.

    Die API liefert nur Bot-Daten. Discord-Profil, Serverrechte und Premium
    ergänzt die Website aus ihren jeweils maßgeblichen Quellen. Im BFF wird
    die angefragte ID fest an die eingeloggte Sitzung gebunden.
    """
    from api.db_manager import db_manager
    from utils import leveling_store

    db = await db_manager.get_connection(leveling_store.DB_PATH)
    summary = await leveling_store.account_summary(db, user_id)
    activity = await leveling_store.account_activity(db, user_id, 30)

    # Namen kommen aus Discords aktuellem Cache, nicht aus einer zweiten
    # Datenbank. Ist der Server nicht mehr erreichbar, bleibt die ID sichtbar.
    for key in ("active_guild", "best_progress"):
        item = activity.get(key)
        if not item:
            continue
        guild = bot.get_guild(int(item["guild_id"]))
        item["guild_name"] = guild.name if guild else None

    return {**summary, "activity": activity}


@router.post("/account/{user_id}/session", summary="Aktuelle Kontoanmeldung merken")
async def record_account_session(user_id: int, request: Request):
    from utils import account_security

    raw_issued = request.headers.get('x-account-session-issued-at', '')
    issued = int(raw_issued) if raw_issued.isdigit() and len(raw_issued) <= 16 else 0
    return await asyncio.to_thread(account_security.record_session, str(user_id), request.headers.get("user-agent", ""),
        issued_at_ms=issued, entry_path=request.headers.get('x-account-entry-path', ''))


@router.get("/account/{user_id}/security", summary="Eigene Sitzungen und Sicherheit")
async def get_account_security(user_id: int, request: Request):
    from utils import account_security, dashboard_access

    current_device, _ = account_security.describe_device(
        request.headers.get("user-agent", "")
    )
    login = await dashboard_access.get_login(str(user_id))
    sessions = await asyncio.to_thread(account_security.sessions_for,str(user_id))
    current_session = next(
        (item for item in sessions if item.get("device") == current_device), None
    )
    return {
        "current_device": current_device,
        "current_login": int((current_session or {}).get("created_at") or 0),
        "current_time": int(time.time()),
        "last_login": int((login or {}).get("last_seen") or 0),
        "first_login": int((login or {}).get("first_seen") or 0),
        "login_count": int((login or {}).get("login_count") or 0),
        "unusual": bool(sessions and sessions[0].get("unusual")),
        "sessions": sessions,
        "permissions": [
            {"scope": "identify", "label": "Discord-Identität", "detail": "Name, ID und Profilbild lesen"},
            {"scope": "guilds", "label": "Discord-Serverliste", "detail": "Server und deine Verwaltungsrechte lesen"},
        ],
        "not_granted": ["E-Mail-Adresse", "Nachrichten lesen", "Discord-Passwort"],
    }


@router.get("/account/{user_id}/support", summary="Eigene offene Support-Tickets")
async def get_account_support(user_id: int, bot: "universitybot" = Depends(get_bot)):
    tickets = []
    path = "db/ticket.db"
    if os.path.exists(path):
        try:
            with sqlite3.connect(path, timeout=10) as conn:
                conn.row_factory = sqlite3.Row
                exists = conn.execute(
                    "SELECT 1 FROM sqlite_master WHERE type='table' AND name='open_tickets'"
                ).fetchone()
                rows = conn.execute(
                    "SELECT channel_id,ticket_number,guild_id,created_at,is_locked,is_claimed,claimed_by_id "
                    "FROM open_tickets WHERE creator_id=? AND closed_at IS NULL ORDER BY created_at DESC LIMIT 50",
                    (int(user_id),),
                ).fetchall() if exists else []
            for row in rows:
                guild = bot.get_guild(int(row["guild_id"]))
                channel = guild.get_channel(int(row["channel_id"])) if guild else None
                tickets.append({
                    "channel_id": str(row["channel_id"]),
                    "ticket_number": int(row["ticket_number"] or 0),
                    "guild_id": str(row["guild_id"]),
                    "guild_name": guild.name if guild else None,
                    "channel_name": getattr(channel, "name", None),
                    "created_at": row["created_at"],
                    "locked": bool(row["is_locked"]),
                    "claimed": bool(row["is_claimed"]),
                    "url": f"https://discord.com/channels/{row['guild_id']}/{row['channel_id']}",
                })
        except sqlite3.Error:
            tickets = []
    return {"tickets": tickets, "support_invite": "https://discord.gg/F3TedBAVZT"}


@router.get("/account/{user_id}/preferences", summary="Persönliche Einstellungen")
async def get_account_preferences(user_id: int):
    from utils import account_preferences
    return await asyncio.to_thread(account_preferences.get, str(user_id))


@router.patch("/account/{user_id}/preferences", summary="Persönliche Einstellungen speichern")
async def save_account_preferences(user_id: int, data: dict):
    from utils import account_preferences
    try:
        return await asyncio.to_thread(account_preferences.save, str(user_id), data or {})
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.get("/account/{user_id}/companion", summary="Eigene Cloudy-Einstellungen")
async def get_account_companion(user_id: int, request: Request):
    _companion_actor(request, user_id)
    from utils import account_preferences
    return await asyncio.to_thread(account_preferences.get_companion, str(user_id))


@router.patch("/account/{user_id}/companion", summary="Cloudy und Einführung speichern")
async def save_account_companion(user_id: int, data: dict, request: Request):
    _companion_actor(request, user_id)
    from utils import account_preferences
    try:
        return await asyncio.to_thread(account_preferences.save_companion, str(user_id), data)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from None


def _companion_actor(request: Request, user_id: int) -> None:
    if request.headers.get("x-firewall-actor", "") != str(user_id):
        raise HTTPException(status_code=403, detail="Nur das eigene Cloudy-Konto ist verfügbar.")


@router.get("/account/{user_id}/companion/outfits", summary="Eigene Cloudy-Outfits laden")
async def get_cloudy_outfits(user_id: int, request: Request):
    _companion_actor(request, user_id)
    from utils import account_preferences
    return await asyncio.to_thread(account_preferences.get_outfits, str(user_id))


@router.patch("/account/{user_id}/companion/outfits", summary="Ein eigenes Cloudy-Outfit ändern")
async def update_cloudy_outfits(user_id: int, data: dict, request: Request):
    _companion_actor(request, user_id)
    from utils import account_preferences
    try:
        return await asyncio.to_thread(account_preferences.update_outfits, str(user_id), data)
    except account_preferences.OutfitConflict:
        raise HTTPException(status_code=409, detail="Dieses Outfit hat sich geändert.") from None
    except account_preferences.GalleryFull as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from None
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from None


@router.get("/account/{user_id}/companion/chat")
async def get_cloudy_chat(user_id: int, request: Request):
    _companion_actor(request, user_id)
    from utils import cloudy_chat
    return cloudy_chat.history(str(user_id))


@router.delete("/account/{user_id}/companion/chat")
async def clear_cloudy_chat(user_id: int, request: Request):
    _companion_actor(request, user_id)
    from utils import cloudy_chat
    cloudy_chat.clear(str(user_id))
    return {"cleared": True}


@router.post("/account/{user_id}/companion/chat")
async def send_cloudy_chat(user_id: int, data: dict, request: Request):
    _companion_actor(request, user_id)
    from utils import cloudy_chat
    import re
    message = data.get("message")
    request_id = data.get("request_id")
    destinations = data.get("destinations", [])
    if (not isinstance(message, str) or not message.strip() or len(message) > 2000
            or not isinstance(request_id, str) or not re.fullmatch(r"[a-zA-Z0-9-]{16,50}", request_id)
            or not isinstance(data.get("language", "de"), str) or data.get("language", "de") not in {"de", "en"}
            or not isinstance(data.get("area", "dashboard"), str) or len(data.get("area", "dashboard")) > 40
            or not isinstance(destinations, list) or len(destinations) > 180
            or any(not isinstance(key, str) or len(key) > 40 for key in destinations)):
        raise HTTPException(status_code=400, detail="Ungültige Cloudy-Nachricht.")
    try:
        return await cloudy_chat.answer(str(user_id), data)
    except cloudy_chat.ChatBusy:
        raise HTTPException(status_code=429, detail="Cloudy braucht eine kurze Pause. Versuche es später erneut.") from None
    except cloudy_chat.ChatUnavailable:
        raise HTTPException(status_code=503, detail="Cloudy kann gerade nicht antworten. Bitte versuche es erneut.") from None
    except ValueError:
        raise HTTPException(status_code=400, detail="Ungültige Cloudy-Nachricht.") from None


@router.post("/account/{user_id}/revoke", summary="Alle Dashboard-Sitzungen widerrufen")
async def revoke_account_sessions(user_id: int):
    from utils import account_security

    return {"revoked_before_ms": await asyncio.to_thread(account_security.revoke_all,str(user_id))}


@router.get("/account/{user_id}/session-valid", summary="JWT-Widerruf prüfen")
async def account_session_valid(user_id: int, issued_at_ms: int = 0):
    from utils import account_security, dashboard_settings

    personal,global_cutoff=await asyncio.gather(
        _security_reads.run(('personal', user_id), lambda: asyncio.to_thread(account_security.revoked_before, str(user_id))),
        _security_reads.run('global', lambda: asyncio.to_thread(dashboard_settings.revoked_before)))
    revoked=max(personal,global_cutoff)
    return {
        "valid": not revoked or int(issued_at_ms or 0) > revoked,
        "revoked_before_ms": revoked,
    }


@router.get("/profiles", summary="Public Discord profiles by id")
async def get_profiles(ids: str, bot: "universitybot" = Depends(get_bot)):
    """
    Name and avatar for a handful of user ids, for the public team page.

    `ids` is a comma-separated list. Capped, because this is reachable
    without a session and an uncapped loop here is a way to make the bot
    hammer Discord on someone else's behalf.
    """
    import time as _time

    wanted = [part.strip() for part in ids.split(",") if part.strip().isdigit()]
    if not wanted:
        raise HTTPException(status_code=400, detail="Keine gültigen IDs.")
    if len(wanted) > 10:
        raise HTTPException(status_code=400, detail="Höchstens 10 IDs.")

    now = _time.time()
    out: dict[str, dict] = {}

    for user_id in wanted:
        cached = _profile_cache.get(user_id)
        if cached and cached[0] > now:
            out[user_id] = cached[1]
            continue

        # get_user first: it is free when the user shares a guild with
        # the bot, which the team members do.
        user = bot.get_user(int(user_id))
        if user is None:
            try:
                user = await bot.fetch_user(int(user_id))
            except Exception:
                # Unknown id, or Discord said no. The page falls back to
                # initials rather than showing a broken image.
                out[user_id] = {"id": user_id, "name": None, "avatar": None}
                continue

        profile = {
            "id": user_id,
            "name": getattr(user, "global_name", None) or user.name,
            "avatar": user.display_avatar.replace(size=128).url,
        }
        _profile_cache[user_id] = (now + _PROFILE_TTL, profile)
        out[user_id] = profile

    return {"profiles": out}
