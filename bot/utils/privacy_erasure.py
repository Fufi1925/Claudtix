"""Reviewed account-erasure requests and narrowly scoped data removal.

This deliberately does not touch guild configuration, moderation/security
records, XP, message counts, voice activity or dashboard access granted by a
server owner. Those records have a separate purpose and deleting them through
an account button would damage other controllers' server configuration.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import os
import secrets
import sqlite3
import threading
import time
from typing import Any

DB_PATH = os.path.join("db", "privacy_erasure.db")
UNDO_SECONDS = 10
FUFI_ID = int(os.getenv("PRIVACY_REVIEWER_ID") or 1303627964734246944)
ANON_LABEL = "Nutzer löschte seine Daten nach Art. 17 DSGVO"


def _connect(path: str | None = None) -> sqlite3.Connection:
    path = path or DB_PATH
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    return conn


def _pepper() -> bytes:
    value = os.getenv("PRIVACY_HASH_PEPPER") or os.getenv("DASHBOARD_API_KEY") or "local-privacy-pepper"
    return value.encode("utf-8")


def subject_hash(user_id: str | int) -> str:
    return hmac.new(_pepper(), str(user_id).encode("utf-8"), hashlib.sha256).hexdigest()


_schema_key = None
_schema_lock = threading.RLock()


def ensure(*, force=False) -> None:
    global _schema_key
    key = (os.path.realpath(DB_PATH), os.getenv("DATA_DIR", ""), sqlite3.connect, _connect)
    with _schema_lock:
        if force or key != _schema_key:
            _initialize()
            _schema_key = key


def _initialize() -> None:
    with _connect() as conn:
        conn.execute("BEGIN")
        conn.execute(
            "CREATE TABLE IF NOT EXISTS erasure_requests ("
            " id TEXT PRIMARY KEY, user_id TEXT NOT NULL, username TEXT NOT NULL DEFAULT '',"
            " requested_at INTEGER NOT NULL, undo_until INTEGER NOT NULL,"
            " status TEXT NOT NULL DEFAULT 'undo', decided_by TEXT NOT NULL DEFAULT '',"
            " decided_at INTEGER NOT NULL DEFAULT 0, reason TEXT NOT NULL DEFAULT '',"
            " completed_at INTEGER NOT NULL DEFAULT 0, notified_at INTEGER NOT NULL DEFAULT 0,"
            " result_json TEXT NOT NULL DEFAULT '{}')"
        )
        columns = {row[1] for row in conn.execute("PRAGMA table_info(erasure_requests)")}
        if "notified_at" not in columns:
            conn.execute("ALTER TABLE erasure_requests ADD COLUMN notified_at INTEGER NOT NULL DEFAULT 0")
        conn.execute("CREATE INDEX IF NOT EXISTS erasure_user ON erasure_requests(user_id, requested_at DESC)")
        conn.execute(
            "CREATE TABLE IF NOT EXISTS erased_trial_subjects ("
            " subject_hash TEXT PRIMARY KEY, erased_at INTEGER NOT NULL)"
        )


def _row(row: sqlite3.Row | None) -> dict[str, Any] | None:
    if row is None:
        return None
    item = dict(row)
    try:
        item["result"] = json.loads(item.pop("result_json") or "{}")
    except (TypeError, ValueError):
        item["result"] = {}
    return item


def create_request(user_id: str, username: str) -> dict[str, Any]:
    ensure()
    uid = str(user_id).strip()
    now = int(time.time())
    with _connect() as conn:
        # Keep duplicate detection and insertion under one database lease
        # when multiple API workers submit the same account concurrently.
        conn.execute("BEGIN IMMEDIATE")
        existing = conn.execute(
            "SELECT * FROM erasure_requests WHERE user_id = ? AND status IN ('undo','pending')"
            " ORDER BY requested_at DESC LIMIT 1", (uid,),
        ).fetchone()
        if existing:
            return _row(existing) or {}
        request_id = secrets.token_urlsafe(18)
        conn.execute(
            "INSERT INTO erasure_requests(id,user_id,username,requested_at,undo_until,status)"
            " VALUES(?,?,?,?,?,'undo')",
            (request_id, uid, str(username)[:100], now, now + UNDO_SECONDS),
        )
        row = conn.execute("SELECT * FROM erasure_requests WHERE id = ?", (request_id,)).fetchone()
    return _row(row) or {}


def cancel(request_id: str, user_id: str) -> bool:
    ensure()
    now = int(time.time())
    with _connect() as conn:
        cursor = conn.execute(
            "UPDATE erasure_requests SET status='cancelled', decided_at=?"
            " WHERE id=? AND user_id=? AND status='undo' AND undo_until>=?",
            (now, request_id, str(user_id), now),
        )
        return (cursor.rowcount or 0) > 0


def mature(request_id: str) -> dict[str, Any] | None:
    ensure()
    now = int(time.time())
    with _connect() as conn:
        conn.execute(
            "UPDATE erasure_requests SET status='pending'"
            " WHERE id=? AND status='undo' AND undo_until<=?", (request_id, now),
        )
        row = conn.execute("SELECT * FROM erasure_requests WHERE id=?", (request_id,)).fetchone()
    return _row(row)


def status_for(user_id: str) -> dict[str, Any] | None:
    ensure()
    with _connect() as conn:
        row = conn.execute(
            "SELECT * FROM erasure_requests WHERE user_id IN (?,?) ORDER BY requested_at DESC LIMIT 1",
            (str(user_id), f"deleted:{subject_hash(user_id)}"),
        ).fetchone()
    if row and row["status"] == "undo" and int(row["undo_until"]) <= int(time.time()):
        return mature(str(row["id"]))
    return _row(row)


def history_for(user_id: str) -> list[dict[str, Any]]:
    """Alle eigenen Löschanträge, neuester zuerst, einschließlich Pseudonym."""
    ensure()
    uid = str(user_id)
    anon = f"deleted:{subject_hash(uid)}"
    with _connect() as conn:
        rows = conn.execute(
            "SELECT * FROM erasure_requests WHERE user_id IN (?,?)"
            " ORDER BY requested_at DESC LIMIT 100",
            (uid, anon),
        ).fetchall()
    return [_row(row) or {} for row in rows]


def _export_rows(path: str, table: str, where: str, params: tuple) -> list[dict[str, Any]]:
    """Defensiv eigene Zeilen lesen; fehlende optionale Tabellen sind leer."""
    if not os.path.exists(path):
        return []
    try:
        with _connect(path) as conn:
            if not _table_exists(conn, table):
                return []
            rows = conn.execute(f"SELECT * FROM [{table}] WHERE {where}", params).fetchall()
            return [dict(row) for row in rows]
    except Exception as err:  # noqa: BLE001
        print(f"[privacy] export {table} failed: {err}")
        return []


def _rp_export(uid):
    profiles = _export_rows("db/rp_assistant.db", "rp_profiles", "user_id=?", (uid,))
    claims = _export_rows("db/rp_assistant.db", "rp_claims", "user_id=?", (uid,))
    events = []
    seen = set()
    for profile in profiles + claims:
        for row in _export_rows("db/rp_assistant.db", "rp_events", "guild_id=? AND (actor_roblox=? OR target_roblox=?) AND at>=?",
                (profile["guild_id"], profile["roblox_id"], profile["roblox_id"], time.time()-90*86400)):
            key = (row["guild_id"], row["channel_id"], row["message_id"], row["position"])
            if key not in seen: events.append(row); seen.add(key)
    return {"profiles": profiles, "claims": claims, "events": events}


def _erase_rp(uid):
    data = _rp_export(uid)
    path = "db/rp_assistant.db"
    if not os.path.isfile(path): return 0
    count = 0
    with _connect(path) as conn:
        if not _table_exists(conn, "rp_profiles"): return 0
        for row in conn.execute("SELECT DISTINCT guild_id FROM rp_knowledge WHERE user_id=?", (uid,)).fetchall():
            conn.execute("INSERT OR REPLACE INTO rp_erased VALUES(?,?,?)", (row["guild_id"], uid, time.time()))
        for profile in data["profiles"] + data["claims"]:
            conn.execute("INSERT OR REPLACE INTO rp_erased VALUES(?,?,?)", (profile["guild_id"], uid, time.time()))
            count += conn.execute("DELETE FROM rp_events WHERE guild_id=? AND (actor_roblox=? OR target_roblox=?)",
                (profile["guild_id"], profile["roblox_id"], profile["roblox_id"])).rowcount
        for table in ("rp_profiles", "rp_claims", "rp_knowledge"):
            count += conn.execute(f"DELETE FROM {table} WHERE user_id=?", (uid,)).rowcount
        count += conn.execute("UPDATE rp_audit SET actor_id='' WHERE actor_id=?", (uid,)).rowcount
        count += conn.execute("UPDATE rp_audit SET subject_id='' WHERE subject_id=?", (uid,)).rowcount
    return count


def subject_export(user_id: str) -> dict[str, Any]:
    """Maschinenlesbare Kopie der direkt zum Konto gespeicherten Daten."""
    uid = str(user_id)
    rp_data = _rp_export(uid)
    datasets = {
        "rp_profiles": rp_data["profiles"],
        "rp_claims": rp_data["claims"],
        "rp_events": rp_data["events"],
        "rp_knowledge": _export_rows("db/rp_assistant.db", "rp_knowledge", "user_id=?", (uid,)),
        "rp_audit": _export_rows("db/rp_assistant.db", "rp_audit", "actor_id=? OR subject_id=?", (uid,uid)),
        "rp_reimport_blocks": _export_rows("db/rp_assistant.db", "rp_erased", "user_id=?", (uid,)),
        "support_cases": _export_rows("db/support_queue.db", "support_cases", "CAST(user_id AS TEXT)=? OR CAST(supporter_id AS TEXT)=?", (uid, uid)),
        "automod_events": _export_rows("db/automod.db", "automod_events", "user_id=?", (uid,)),
        "antinuke_incidents": _export_rows("db/anti.db", "nuke_incidents", "executor_id=?", (uid,)),
        "honeypot_events": _export_rows("db/honeypot.db", "honeypot_events", "user_id=?", (uid,)),
        "support_case_comments": _support_comments(uid),
        "support_case_notifications": _support_notifications(uid),
        "shift_sessions": _export_rows("db/team_operations.db", "shift_sessions", "CAST(user_id AS TEXT)=?", (uid,)),
        "shift_breaks": _export_rows("db/team_operations.db", "shift_breaks", "CAST(user_id AS TEXT)=?", (uid,)),
        "shift_week_stats": _export_rows("db/team_operations.db", "shift_week_stats", "CAST(user_id AS TEXT)=?", (uid,)),
        "shift_log_events": _export_rows("db/team_operations.db", "shift_log_events", "json_extract(data,'$.member_id')=? OR json_extract(data,'$.actor_id')=? OR json_extract(data,'$.candidate_id')=?", (uid,uid,uid)),
        "custom_bot_grants": [{key: value for key, value in row.items()
            if key in {"guild_id", "user_id", "application_id", "bot_name", "bot_avatar", "status", "updated_at", "granted_by"}}
            for row in _export_rows("db/custom_bots.db", "custom_bots", "user_id=?", (uid,))],
        "custom_command_panels": [{key: value for key, value in row.items()
            if key in {"guild_id", "channel_id", "message_id", "command_name", "owner_id", "context_json", "private", "updated_at"}}
            for row in _export_rows("db/custom_commands.db", "custom_command_panels", "CAST(owner_id AS TEXT)=?", (uid,))],
        "verification_membership_watch": _export_rows(
            "db/verification.db", "verification_membership_watch", "CAST(user_id AS TEXT)=?", (uid,)
        ),
        "cloudy_messages": _export_rows("db/account_preferences.db", "cloudy_messages", "user_id=?", (uid,)),
        "cloudy_conversations": _export_rows("db/account_preferences.db", "cloudy_conversations", "user_id=?", (uid,)),
        "discord_ai_chat": _export_rows("db/ai_chat.db", "chat_turns", "CAST(user_id AS TEXT)=?", (uid,)),
        "claudex_jobs": _export_rows("db/ai_chat.db", "claudex_jobs", "CAST(user_id AS TEXT)=?", (uid,)),
        "claudex_decisions": _export_rows("db/ai_chat.db", "claudex_requests", "decided_by=?", (uid,)),
        "claudex_requests": _export_rows("db/ai_chat.db", "claudex_requests", "requester=?", (uid,)),
        "discord_ai_limits": _export_rows("db/ai_chat.db", "chat_limits", "CAST(user_id AS TEXT)=?", (uid,)),
        "ticket_ai_coaching": _export_rows(
            "db/ticket.db", "ticket_ai_coaching", "user_id=?", (uid,)
        ),
        "support_ai_tickets": _export_rows("db/support_ai.db", "support_ai_tickets", "creator_id=?", (uid,)),
        "absence_entries": _export_rows("db/absences.db", "absence_entries", "user_id=?", (uid,)),
        "absence_special_requests": _export_rows("db/absences.db", "absence_special_requests", "user_id=? OR decided_by=?", (uid,uid)),
        "absence_audit": _export_rows("db/absences.db", "absence_audit", "user_id=? OR actor_id=?", (uid,uid)),
        "absence_chat_logs": _export_rows("db/absences.db", "absence_chat_logs", "user_id=?", (uid,)),
        "absence_notifications": _export_rows("db/absences.db", "absence_notifications", "user_id=?", (uid,)),
        "partnership_requests": _export_rows("db/partnerships.db", "partnership_requests", "created_by=?", (uid,)),
        "partnership_audit": _export_rows("db/partnerships.db", "partnership_audit", "actor_id=?", (uid,)),
        "lookup_activity": _export_rows("db/lookup_activity.db", "lookup_activity_events", "user_id=? AND at>=?", (uid, int(time.time()) - 90 * 86400)),
        "verification_history": _export_rows("db/verification.db", "verification_logs", "user_id=?", (uid,)),
        "dashboard_login": _export_rows(
            "db/admin_config.db", "dashboard_logins", "user_id=?", (uid,)
        ),
        # Changes made for this person by Cloudy, see utils/cloudy_audit.py.
        "cloudy_changes": _export_rows(
            "db/admin_config.db", "admin_audit_log", "actor=? AND action LIKE 'cloudy_change%'", (uid,)
        ),
        "account_preferences": _export_rows(
            "db/account_preferences.db", "account_preferences", "user_id=?", (uid,)
        ),
        "owner_louckup_oauth": _export_rows(
            "db/owner_louckup.db", "louckup_oauth", "user_id=? AND expires>?", (uid, int(time.time()))
        ),
        "dm_preferences": _export_rows(
            "db/dm_preferences.db", "dm_preferences", "CAST(user_id AS TEXT)=?", (uid,)
        ),
        "cookie_confirmations": _export_rows(
            "db/cookie_consent.db", "cookie_consents", "user_id=?", (uid,)
        ),
        "leveling": _export_rows(
            "db/leveling.db", "levels", "CAST(user_id AS TEXT)=?", (uid,)
        ),
        "leveling_activity": _export_rows(
            "db/leveling.db", "account_activity_daily", "CAST(user_id AS TEXT)=?", (uid,)
        ),
        "team_application": _export_rows(
            "db/web_apply.db", "web_applications", "CAST(user_id AS TEXT)=?", (uid,)
        ),
        "beta_applications": _export_rows(
            "db/beta_applications.db", "beta_applications", "user_id=?", (uid,)
        ),
        "tester_feedback": _export_rows(
            "db/tester_feedback.db", "tester_feedback", "user_id=?", (uid,)
        ),
        "autorole_queue": _export_rows("db/autorole.db", "autorole_queue", "CAST(user_id AS TEXT)=?", (uid,)),
        "vanity_holders": _export_rows("db/vanity.db", "vanity_holders", "CAST(user_id AS TEXT)=?", (uid,)),
        "vanity_events": _export_rows("db/vanity.db", "vanity_events", "CAST(user_id AS TEXT)=?", (uid,)),
        "boost_events": _export_rows("db/boost.db", "boost_events", "CAST(user_id AS TEXT)=?", (uid,)),
        "invite_joins": [row if str(row.get("member_id")) == uid else {key: row[key] for key in ("guild_id", "inviter_id", "joined_at") if key in row}
                         for row in _export_rows("db/invite.db", "invite_joins", "CAST(member_id AS TEXT)=? OR CAST(inviter_id AS TEXT)=?", (uid, uid))],
        "premium_keys": _export_rows(
            "db/premium.db", "premium_keys", "redeemed_by=?", (uid,)
        ),
        "premium_trials": _export_rows(
            "db/premium_trial.db", "premium_trials", "user_id=?", (uid,)
        ),
        "premium_trial_resets": _export_rows(
            "db/premium_trial.db", "premium_trial_resets", "user_id=?", (uid,)
        ),
        "premium_notices": _export_rows(
            "db/premium_notice.db", "premium_notice", "user_id=?", (uid,)
        ),
        "coin_wallet": _export_rows("db/premium_membership.db", "coin_wallets", "user_id=?", (uid,)),
        "coin_transactions": _export_rows("db/premium_membership.db", "coin_transactions", "user_id=?", (uid,)),
        "coin_admin_grants": _export_rows("db/premium_membership.db", "coin_admin_grants", "user_id=? OR actor_id=?", (uid, uid)),
        "coin_redemptions": _export_rows("db/premium_membership.db", "coin_redemptions", "user_id=?", (uid,)),
        "premium_boost_orders": _export_rows("db/premium_membership.db", "premium_boost_orders", "user_id=?", (uid,)),
        "premium_boost_episodes": _export_rows("db/premium_membership.db", "premium_boost_episodes", "user_id=?", (uid,)),
        "premium_boost_notices": _export_rows("db/premium_membership.db", "premium_boost_notices", "user_id=?", (uid,)),
        "premium_account": _export_rows("db/premium_membership.db", "premium_accounts", "user_id=?", (uid,)),
        "premium_slots": _export_rows("db/premium_membership.db", "premium_slots", "user_id=?", (uid,)),
        "premium_slot_cooldowns": _export_rows("db/premium_membership.db", "premium_slot_cooldowns", "user_id=?", (uid,)),
        "premium_purchase_requests": _export_rows("db/premium_membership.db", "premium_purchase_requests", "user_id=?", (uid,)),
        "dashboard_access": _export_rows(
            "db/guild_dashboard_access.db", "dashboard_access_users",
            "CAST(user_id AS TEXT)=?", (uid,)
        ),
        "tester_feedback_votes": _export_rows(
            "db/tester_feedback.db", "tester_feedback_votes", "user_id=?", (uid,)
        ),
        "tester_feedback_log": _export_rows(
            "db/tester_feedback.db", "tester_feedback_log", "author=?", (uid,)
        ),
        "erasure_requests": history_for(uid),
    }
    try:
        from utils import account_security
        datasets["account_sessions"] = account_security.sessions_for(uid, limit=account_security.HISTORY_LIMIT)
    except Exception:  # pragma: no cover - Export bleibt auch ohne optionale DB nutzbar
        datasets["account_sessions"] = []

    descriptions = [
        {"key": "support_cases", "label": "Supportfälle und Bewertungen", "count": len(datasets["support_cases"]) + len(datasets["support_case_comments"]) + len(datasets["support_case_notifications"]), "purpose": "Supportzuweisung, Fallverlauf und persönliches Feedback"},
        {"key": "shift_sessions", "label": "Schichten, Pausen und Wochenarchive", "count": len(datasets["shift_sessions"]) + len(datasets["shift_breaks"]) + len(datasets["shift_week_stats"]) + len(datasets["shift_log_events"]), "purpose": "Eigene Dienstzeiten, historische Wochenstatistiken und ausstehende Schichtprotokolle"},
        {"key": "custom_bot_grants", "label": "Custom-Bot-Freigaben", "count": len(datasets["custom_bot_grants"]), "purpose": "Eigenen Bot für den freigegebenen Server betreiben"},
        {"key": "custom_command_panels", "label": "Eigene Custom-Command-Panels", "count": len(datasets["custom_command_panels"]), "purpose": "Dauerhafte Buttons und Auswahlleisten wiederherstellen"},
        {"key": "verification_membership_watch", "label": "Laufende Verifizierungs-Blacklist-Prüfung", "count": len(datasets["verification_membership_watch"]), "purpose": "Nachprüfung und Anforderung einer neuen Verifizierung"},
        {"key": "cloudy_messages", "label": "Persönlicher Cloudy-Chat", "count": len(datasets["cloudy_messages"]), "purpose": "Seitenhilfe und persönliche Unterhaltung"},
        {"key": "cloudy_conversations", "label": "Cloudy-Gesprächsstatus", "count": len(datasets["cloudy_conversations"]), "purpose": "Gesprächstrennung und Anfragelimits"},
        {"key": "cloudy_changes", "label": "Änderungen durch Cloudy", "count": len(datasets["cloudy_changes"]), "purpose": "Nachvollziehen, was Cloudy für dich im Dashboard geändert hat"},
        {"key": "discord_ai_chat", "label": "Persönlicher Discord-KI-Chat", "count": len(datasets["discord_ai_chat"]), "purpose": "Eigener Gesprächsverlauf im Bot-Chat"},
        {"key": "discord_ai_limits", "label": "Discord-KI-Cooldown", "count": len(datasets["discord_ai_limits"]), "purpose": "Schutz vor zu vielen KI-Anfragen"},
        {"key": "ticket_ai_coaching", "label": "Persönlicher Ticket-KI-Chat", "count": len(datasets["ticket_ai_coaching"]), "purpose": "Serverwissen hinterlegen und Ticket-Antworten testen"},
        {"key": "support_ai_tickets", "label": "Support-Tickets der Beta Ticket-KI", "count": len(datasets["support_ai_tickets"]), "purpose": "Technische Support-Angaben, Zusammenfassung und Bewertung eigener Tickets auf dem CloudTIX Support-Server"},
        {"key": "lookup_activity", "label": "Lookup-Ereignisverlauf und Verifizierungen", "count": len(datasets["lookup_activity"]) + len(datasets["verification_history"]), "purpose": "Kontosupport und Herkunft aufgezeichneter Ereignisse; keine IPs oder Zugangsdaten"},
        {"key": "partnerships", "label": "Partnerschaftsaktionen", "count": len(datasets["partnership_requests"]) + len(datasets["partnership_audit"]), "purpose": "Eigene Anfragen und Entscheidungen zwischen Servern"},
        {"key": "rp_assistant", "label": "RP-Assistent", "count": sum(len(datasets[k]) for k in ("rp_profiles", "rp_claims", "rp_events", "rp_knowledge", "rp_audit", "rp_reimport_blocks")), "purpose": "Roblox-Zuordnungen, RP-Beobachtungen, Quellen und Schutz vor erneutem Einlesen"},
        {"key": "absences", "label": "Abmeldungen und Rückkehr", "count": len(datasets["absence_special_requests"]) + len(datasets["absence_entries"]) + len(datasets["absence_audit"]) + len(datasets["absence_notifications"]) + len(datasets["absence_chat_logs"]), "purpose": "Eigene Abmeldungen, Gründe und Zustellstatus der Bestätigungen"},
        {"key": "dashboard_login", "label": "Dashboard-Profil und Anmeldezeitpunkte", "count": len(datasets["dashboard_login"]), "purpose": "Anmeldung und Kontosicherheit"},
        {"key": "account_preferences", "label": "Persönliche Einstellungen", "count": len(datasets["account_preferences"]), "purpose": "Sprache, Darstellung, bevorzugte Startseite und Cloudy-Einstellungen"},
        {"key": "account_sessions", "label": "Geräte und Sitzungen", "count": len(datasets["account_sessions"]), "purpose": "Sicherheitswarnungen; keine IP-Adressen"},
        {"key": "cookie_confirmations", "label": "Cookie-Hinweisbestätigungen", "count": len(datasets["cookie_confirmations"]), "purpose": "Nachweis des angezeigten Hinweises"},
        {"key": "auto_roles", "label": "Auto-Rollen", "count": len(datasets["autorole_queue"]), "purpose": "Warteliste für Rollen nach dem Beitritt"},
        {"key": "vanity_roles", "label": "Vanity-Rollen", "count": len(datasets["vanity_holders"]) + len(datasets["vanity_events"]), "purpose": "Rolle für einen Text im Discord-Status und Verlauf der Änderungen"},
        {"key": "boost_events", "label": "Server-Boosts", "count": len(datasets["boost_events"]), "purpose": "Dankesnachricht und Verlauf im Booster-Modul"},
        {"key": "invite_joins", "label": "Beitritte und Einladungen", "count": len(datasets["invite_joins"]), "purpose": "Einladungs-Log und Zählung der Einladungen"},
        {"key": "leveling", "label": "XP, Level und Nachrichtenanzahl", "count": len(datasets["leveling"]), "purpose": "Level-System auf Discord-Servern"},
        {"key": "leveling_activity", "label": "Persönlicher Aktivitätsverlauf", "count": len(datasets["leveling_activity"]), "purpose": "7- und 30-Tage-Statistik"},
        {"key": "team_application", "label": "Team-Bewerbung", "count": len(datasets["team_application"]), "purpose": "Bearbeitung deiner Bewerbung"},
        {"key": "beta_applications", "label": "Premium-Beta-Anträge", "count": len(datasets["beta_applications"]), "purpose": "Prüfung und Verwaltung des Zugangs"},
        {"key": "tester_feedback", "label": "Tester-Feedback, Bewertungen und Verlauf", "count": len(datasets["tester_feedback"]) + len(datasets["tester_feedback_votes"]) + len(datasets["tester_feedback_log"]), "purpose": "Nachverfolgung deiner Meldungen"},
        {"key": "premium", "label": "Premium-Zuordnung, Kaufanfragen, Cooldowns und Hinweise", "count": sum(len(datasets[key]) for key in ("premium_keys", "premium_trials", "premium_trial_resets", "premium_notices", "premium_account", "premium_slots", "premium_slot_cooldowns", "premium_purchase_requests", "premium_boost_orders", "premium_boost_episodes", "premium_boost_notices")), "purpose": "Bereitstellung und Missbrauchsschutz"},
        {"key": "dashboard_access", "label": "Vom Serverinhaber erteilter Dashboard-Zugang", "count": len(datasets["dashboard_access"]), "purpose": "Zugriff auf die Verwaltung bestimmter Discord-Server"},
        {"key": "erasure_requests", "label": "Datenschutz- und Löschanträge", "count": len(datasets["erasure_requests"]), "purpose": "Bearbeitung und Nachweis deiner Anträge"},
        {"key": "guild_content", "label": "Serverinhalte, Sprachaktivität und Moderationsnachweise", "count": None, "purpose": "Vom jeweiligen Discord-Server verwaltete Inhalte; können gesetzlichen oder berechtigten Aufbewahrungsgründen unterliegen"},
        {"key": "security_records", "label": "Banns und erforderliche Sicherheitsnachweise", "count": None, "purpose": "Missbrauchsschutz und Durchsetzung der Nutzungsbedingungen"},
    ]
    return {
        "format": "CloudTIX data export",
        "exported_at": int(time.time()),
        "subject": uid,
        "inventory": descriptions,
        "data": datasets,
        "retained_exceptions": [
            "Erforderliche Moderations- und Sicherheitsnachweise",
            "Servereinstellungen anderer Verantwortlicher",
            "XP und Leveling-Daten, soweit der jeweilige Server verantwortlich ist",
        ],
    }


def pending_notifications() -> list[dict[str, Any]]:
    """Mature overdue requests and atomically claim their owner notification."""
    ensure()
    now = int(time.time())
    with _connect() as conn:
        conn.execute("UPDATE erasure_requests SET status='pending' WHERE status='undo' AND undo_until<=?", (now,))
        rows = conn.execute(
            "SELECT * FROM erasure_requests WHERE status='pending'"
            " AND (notified_at=0 OR (notified_at<0 AND notified_at>?)) ORDER BY requested_at",
            (-(now - 60),),
        ).fetchall()
        if rows:
            # A negative timestamp is a short claim. A crashed worker may be
            # reclaimed after one minute; successful DMs become positive.
            conn.executemany("UPDATE erasure_requests SET notified_at=? WHERE id=?", [(-now, row["id"]) for row in rows])
    return [_row(row) or {} for row in rows]


def finish_notification(request_id: str, success: bool) -> None:
    ensure()
    with _connect() as conn:
        conn.execute(
            "UPDATE erasure_requests SET notified_at=? WHERE id=? AND notified_at<0",
            (int(time.time()) if success else 0, request_id),
        )


def get_request(request_id: str) -> dict[str, Any] | None:
    ensure()
    with _connect() as conn:
        row = conn.execute("SELECT * FROM erasure_requests WHERE id=?", (request_id,)).fetchone()
    return _row(row)


def list_requests() -> list[dict[str, Any]]:
    ensure()
    now = int(time.time())
    with _connect() as conn:
        conn.execute("UPDATE erasure_requests SET status='pending' WHERE status='undo' AND undo_until<=?", (now,))
        rows = conn.execute("SELECT * FROM erasure_requests ORDER BY requested_at DESC LIMIT 500").fetchall()
    return [_row(row) or {} for row in rows]


def reject(request_id: str, actor: str, reason: str) -> dict[str, Any] | None:
    ensure()
    now = int(time.time())
    with _connect() as conn:
        conn.execute(
            "UPDATE erasure_requests SET status='rejected',decided_by=?,decided_at=?,reason=?"
            " WHERE id=? AND status='pending'",
            (str(actor), now, str(reason)[:500], request_id),
        )
        row = conn.execute("SELECT * FROM erasure_requests WHERE id=?", (request_id,)).fetchone()
    return _row(row)


def _table_exists(conn: sqlite3.Connection, table: str) -> bool:
    return conn.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (table,)).fetchone() is not None


def _support_comments(uid: str) -> list[dict[str, Any]]:
    result = []
    for row in _export_rows("db/support_queue.db", "support_cases", "comments LIKE ?", (f"%{uid}%",)):
        notes = [n for n in json.loads(row["comments"] or "[]") if str(n.get("author")) == uid]
        if notes:
            result.append({"case_id": row["id"], "guild_id": row["guild_id"], "comments": notes})
    return result


def _support_notifications(uid: str) -> list[dict[str, Any]]:
    return [{key: row[key] for key in ("id", "guild_id", "created_at", "channel_id", "message_id")}
            for row in _export_rows("db/support_queue.db", "support_cases", "notify_users LIKE ?", (f"%{uid}%",))
            if uid in {str(value) for value in json.loads(row["notify_users"] or "[]")}]


def _erase_support_cases(uid: str) -> int:
    with _connect("db/support_queue.db") as conn:
        if not _table_exists(conn, "support_cases"):
            return 0
        count = conn.execute("DELETE FROM support_cases WHERE CAST(user_id AS TEXT)=? OR CAST(supporter_id AS TEXT)=?", (uid, uid)).rowcount
        columns = {row[1] for row in conn.execute("PRAGMA table_info(support_cases)")}
        if "notify_users" in columns:
            for row in conn.execute("SELECT id,notify_users FROM support_cases WHERE notify_users LIKE ?", (f"%{uid}%",)).fetchall():
                before = json.loads(row["notify_users"] or "[]")
                after = [value for value in before if str(value) != uid]
                if after != before:
                    conn.execute("UPDATE support_cases SET notify_users=?,updated_at=? WHERE id=?", (json.dumps(after), time.time(), row["id"]))
                    count += len(before) - len(after)
        for row in conn.execute("SELECT id,comments FROM support_cases WHERE comments LIKE ?", (f"%{uid}%",)).fetchall():
            before = json.loads(row["comments"] or "[]")
            after = [n for n in before if str(n.get("author")) != uid]
            if len(after) != len(before):
                conn.execute("UPDATE support_cases SET comments=?,updated_at=? WHERE id=?", (json.dumps(after), time.time(), row["id"]))
                count += len(before) - len(after)
        return count


def _erase_cloudy_chat(user_id: str) -> dict[str, int]:
    """Remove history and its epoch atomically; pending answers cannot restore it."""
    result = {"cloudy_messages": 0, "cloudy_conversations": 0}
    path = "db/account_preferences.db"
    if not os.path.exists(path):
        return result
    conn = _connect(path)
    try:
        with conn:
            conn.execute("BEGIN IMMEDIATE")
            for table in result:
                if _table_exists(conn, table):
                    result[table] = conn.execute(f"DELETE FROM [{table}] WHERE user_id=?", (user_id,)).rowcount
    finally:
        conn.close()
    return result


def _delete(path: str, table: str, where: str, params: tuple) -> int:
    if not os.path.exists(path):
        return 0
    with _connect(path) as conn:
        if not _table_exists(conn, table):
            return 0
        cursor = conn.execute(f"DELETE FROM [{table}] WHERE {where}", params)
        return cursor.rowcount or 0


def _update(path: str, table: str, sql: str, params: tuple) -> int:
    if not os.path.exists(path):
        return 0
    with _connect(path) as conn:
        if not _table_exists(conn, table):
            return 0
        cursor = conn.execute(sql, params)
        return cursor.rowcount or 0


def erase_subject(user_id: str, username: str = "") -> dict[str, int]:
    """Remove account/profile data while preserving the documented exceptions."""
    ensure()
    uid = str(user_id)
    from utils import privacy_tombstones
    privacy_tombstones.mark(uid)
    digest = subject_hash(uid)
    anon = f"deleted:{digest}"
    # SQLite INTEGER accepts text, but the web-application reader casts its key
    # to int. A stable negative surrogate keeps that old reader working without
    # retaining the Discord snowflake.
    anon_number = -(int(digest[:15], 16) or 1)
    result: dict[str, int] = {}
    result["rp_assistant"] = _erase_rp(uid)
    result["support_cases"] = _erase_support_cases(uid)
    result["shift_breaks"] = _delete("db/team_operations.db", "shift_breaks", "CAST(user_id AS TEXT)=?", (uid,))
    result["shift_sessions"] = _delete("db/team_operations.db", "shift_sessions", "CAST(user_id AS TEXT)=?", (uid,))
    result["shift_week_stats"] = _delete("db/team_operations.db", "shift_week_stats", "CAST(user_id AS TEXT)=?", (uid,))
    result["shift_log_events"] = _delete("db/team_operations.db", "shift_log_events", "json_extract(data,'$.member_id')=? OR json_extract(data,'$.actor_id')=? OR json_extract(data,'$.candidate_id')=?", (uid,uid,uid))
    # Grants belong to servers. The connection of this account goes with its
    # token: the supervisor stops that bot and the main bot takes over.
    result["custom_bot_connections"] = _update("db/custom_bots.db", "custom_bots",
        "UPDATE custom_bots SET user_id='',token_encrypted=NULL,enabled=0,bot_name=NULL,bot_avatar='',revision=revision+1 WHERE user_id=?", (uid,))
    result["custom_bot_grants_by"] = _update("db/custom_bots.db", "custom_bots", "UPDATE custom_bots SET granted_by='' WHERE granted_by=?", (uid,))

    result["absence_chat_logs"] = _delete("db/absences.db", "absence_chat_logs", "user_id=?", (uid,))
    result["absence_notifications"] = _delete("db/absences.db", "absence_notifications", "user_id=?", (uid,))
    result["absence_special_requests"] = _delete("db/absences.db", "absence_special_requests", "user_id=?", (uid,))
    result["absence_special_reviewer"] = _update("db/absences.db", "absence_special_requests", "UPDATE absence_special_requests SET decided_by='',decision_note='' WHERE decided_by=?", (uid,))
    result["absence_entries"] = _delete("db/absences.db", "absence_entries", "user_id=?", (uid,))
    result["absence_audit_actor"] = _update("db/absences.db", "absence_audit", "UPDATE absence_audit SET actor_id='' WHERE actor_id=?", (uid,))
    result["absence_audit_user"] = _update("db/absences.db", "absence_audit", "UPDATE absence_audit SET user_id=NULL WHERE user_id=?", (uid,))
    result["partnership_requests_actor"] = _update("db/partnerships.db", "partnership_requests", "UPDATE partnership_requests SET created_by='' WHERE created_by=?", (uid,))
    result["partnership_audit_actor"] = _update("db/partnerships.db", "partnership_audit", "UPDATE partnership_audit SET actor_id='' WHERE actor_id=?", (uid,))
    result["automod_events"] = _delete("db/automod.db", "automod_events", "user_id=?", (uid,))
    result["antinuke_incidents"] = _delete("db/anti.db", "nuke_incidents", "executor_id=?", (uid,))
    result["honeypot_events"] = _delete("db/honeypot.db", "honeypot_events", "user_id=?", (uid,))
    result["lookup_activity"] = _delete("db/lookup_activity.db", "lookup_activity_events", "user_id=?", (uid,))
    result["lookup_activity_actor"] = _update("db/lookup_activity.db", "lookup_activity_events", "UPDATE lookup_activity_events SET actor_id='' WHERE actor_id=?", (uid,))
    result["verification_history"] = _delete("db/verification.db", "verification_logs", "user_id=?", (uid,))
    result["cloudy_changes"] = _delete("db/admin_config.db", "admin_audit_log", "actor = ? AND action LIKE 'cloudy_change%'", (uid,))
    result["dashboard_profile"] = _delete("db/admin_config.db", "dashboard_logins", "user_id = ?", (uid,))
    result["verification_membership_watch"] = _delete("db/verification.db", "verification_membership_watch", "CAST(user_id AS TEXT)=?", (uid,))
    result["verification_oauth_grants"] = _delete("db/verification.db", "verification_oauth_grants", "CAST(user_id AS TEXT)=?", (uid,))
    result["verification_pull_authorizations"] = _delete("db/verification.db", "verification_pull_authorizations", "CAST(user_id AS TEXT)=?", (uid,))
    result["custom_command_panels"] = _delete("db/custom_commands.db", "custom_command_panels", "CAST(owner_id AS TEXT)=?", (uid,))
    result["discord_ai_chat"] = _delete("db/ai_chat.db", "chat_turns", "CAST(user_id AS TEXT)=?", (uid,))
    result["claudex_jobs"] = _update("db/ai_chat.db", "claudex_jobs", "UPDATE claudex_jobs SET user_id=0 WHERE CAST(user_id AS TEXT)=?", (uid,))
    result["claudex_decisions"] = _update("db/ai_chat.db", "claudex_requests", "UPDATE claudex_requests SET decided_by='' WHERE decided_by=?", (uid,))
    result["claudex_requests"] = _delete("db/ai_chat.db", "claudex_requests", "requester=?", (uid,))
    result["discord_ai_limits"] = _delete("db/ai_chat.db", "chat_limits", "CAST(user_id AS TEXT)=?", (uid,))
    result["ticket_ai_coaching"] = _delete("db/ticket.db", "ticket_ai_coaching", "user_id=?", (uid,))
    result["support_ai_tickets"] = _delete("db/support_ai.db", "support_ai_tickets", "creator_id=?", (uid,))
    result["owner_louckup_oauth"] = _delete("db/owner_louckup.db", "louckup_oauth", "user_id=?", (uid,))
    result["owner_louckup_audit"] = _delete("db/owner_louckup.db", "louckup_audit", "target=? OR actor=?", (uid, uid))
    result["owner_louckup_grants"] = _delete("db/owner_louckup.db", "louckup_grants", "actor=?", (uid,))
    result["owner_louckup_security"] = _delete("db/owner_louckup.db", "louckup_security", "actor=?", (uid,))
    result["dm_preferences"] = _delete("db/dm_preferences.db", "dm_preferences", "CAST(user_id AS TEXT)=?", (uid,))
    result["cookie_consents"] = _delete("db/cookie_consent.db", "cookie_consents", "user_id = ?", (uid,))

    result["web_application"] = _update(
        "db/web_apply.db", "web_applications",
        "UPDATE web_applications SET user_id=?,user_name=?,avatar='',answers='[]' WHERE CAST(user_id AS TEXT)=?",
        (anon_number, ANON_LABEL, uid),
    )
    result["beta_applications"] = _update(
        "db/beta_applications.db", "beta_applications",
        "UPDATE beta_applications SET user_id=?,user_name=?,avatar='',warum='',gut='',besser='',schluss='' WHERE user_id=?",
        (anon, ANON_LABEL, uid),
    )
    result["tester_feedback"] = _update(
        "db/tester_feedback.db", "tester_feedback",
        "UPDATE tester_feedback SET user_id=?,user_name=? WHERE user_id=?",
        (anon, ANON_LABEL, uid),
    )
    result["tester_votes"] = _delete("db/tester_feedback.db", "tester_feedback_votes", "user_id = ?", (uid,))
    result["tester_log_authors"] = _update(
        "db/tester_feedback.db", "tester_feedback_log",
        "UPDATE tester_feedback_log SET author=? WHERE author IN (?,?)",
        (ANON_LABEL, uid, str(username)),
    )

    # Premium is removed immediately. The redeemed key remains revoked for
    # accounting/abuse evidence, but its direct Discord identifier is replaced.
    result["premium_keys"] = _update(
        "db/premium.db", "premium_keys",
        "UPDATE premium_keys SET revoked=1,redeemed_by=? WHERE redeemed_by=?",
        (anon, uid),
    )
    result["premium_trial"] = _update(
        "db/premium_trial.db", "premium_trials",
        "UPDATE premium_trials SET user_id=?,guild_id=NULL,reset_by='' WHERE user_id=?",
        (anon, uid),
    )
    result["premium_trial_resets"] = _update(
        "db/premium_trial.db", "premium_trial_resets",
        "UPDATE premium_trial_resets SET user_id=?,last_by='' WHERE user_id=?",
        (anon, uid),
    )
    result["autorole_queue"] = _delete("db/autorole.db", "autorole_queue", "CAST(user_id AS TEXT)=?", (uid,))
    for table in ("vanity_holders", "vanity_events"):
        result[table] = _delete("db/vanity.db", table, "CAST(user_id AS TEXT)=?", (uid,))
    result["boost_events"] = _delete("db/boost.db", "boost_events", "CAST(user_id AS TEXT)=?", (uid,))
    result["invite_joins"] = _delete("db/invite.db", "invite_joins", "CAST(member_id AS TEXT)=?", (uid,))
    result["invites_sent"] = _update("db/invite.db", "invite_joins",
        "UPDATE invite_joins SET inviter_id=NULL,credit='none' WHERE CAST(inviter_id AS TEXT)=?", (uid,))
    result["premium_notice"] = _delete("db/premium_notice.db", "premium_notice", "user_id = ?", (uid,))
    _delete("db/premium_membership.db", "coin_admin_grants", "actor_id=?", (uid,))
    _update("db/premium_membership.db", "premium_boost_orders", "UPDATE premium_boost_orders SET manual_checked_by='' WHERE manual_checked_by=?", (uid,))
    for table in ("premium_boost_orders", "premium_boost_episodes", "premium_boost_notices", "coin_wallets", "coin_transactions", "coin_redemptions", "coin_admin_grants", "premium_accounts", "premium_slots", "premium_slot_cooldowns", "premium_purchase_requests", "premium_server_notices"):
        result[table] = _delete("db/premium_membership.db", table, "user_id=?", (uid,))
    try:
        from utils import account_security
        result["account_sessions"] = account_security.erase_subject(uid)
    except Exception:  # pragma: no cover - eine optionale Tabelle blockiert keine Löschung
        result["account_sessions"] = 0
    result["account_preferences"] = _delete(
        "db/account_preferences.db", "account_preferences", "user_id = ?", (uid,)
    )
    result.update(_erase_cloudy_chat(uid))

    with _connect() as conn:
        conn.execute("INSERT OR IGNORE INTO erased_trial_subjects(subject_hash,erased_at) VALUES(?,?)", (digest, int(time.time())))

    # Deliberately retained: levels/messages, voice data, moderation/security
    # records, bans, server settings, and dashboard access assigned by owners.
    return result


def approve(request_id: str, actor: str) -> dict[str, Any] | None:
    ensure()
    with _connect() as conn:
        row = conn.execute("SELECT * FROM erasure_requests WHERE id=? AND status='pending'", (request_id,)).fetchone()
    if row is None:
        return None
    result = erase_subject(str(row["user_id"]), str(row["username"]))
    now = int(time.time())
    anon = f"deleted:{subject_hash(row['user_id'])}"
    with _connect() as conn:
        conn.execute(
            "UPDATE erasure_requests SET user_id=?,username=?,status='completed',"
            "decided_by=?,decided_at=?,completed_at=?,result_json=? WHERE id=?",
            (anon, ANON_LABEL, str(actor), now, now, json.dumps(result, sort_keys=True), request_id),
        )
        finished = conn.execute("SELECT * FROM erasure_requests WHERE id=?", (request_id,)).fetchone()
    return _row(finished)


def trial_already_used(user_id: str | int) -> bool:
    ensure()
    with _connect() as conn:
        return conn.execute("SELECT 1 FROM erased_trial_subjects WHERE subject_hash=?", (subject_hash(user_id),)).fetchone() is not None
