"""Bounded owner-lookup provenance. Never read credential or private-content tables."""

from __future__ import annotations

import asyncio
from contextlib import contextmanager
from datetime import datetime, timezone
import json
import logging
from pathlib import Path
import re
import sqlite3
import time

DB_PATH = "db/lookup_activity.db"
RETENTION = 90 * 86400
PER_USER = 1000
SOURCE_LIMIT = 200
PATHS = {
    "sessions": "db/account_security.db",
    "logins": "db/admin_config.db",
    "verification": "db/verification.db",
}
KINDS = {
    "oauth_authorized",
    "verification_attempt",
    "verification_denied",
    "verification_failed",
    "verification_removed",
    "verification_review",
    "dashboard_login_denied",
}
SOURCES = {"dashboard", "verification", "membership_guard"}
METHODS = {"oauth", "manual", "captcha", "button", "discord"}
OUTCOMES = {
    "success",
    "denied",
    "error",
    "pending",
    "removed",
    "role_error",
    "blocked",
    "active",
    "revoked",
    "reauthorize",
}
REASONS = {
    "math_failed",
    "captcha_failed",
    "browser_failed",
    "vpn_detected",
    "security_rate_limited",
    "not_configured",
    "security_changed",
    "security_unavailable",
    "not_a_member",
    "server_blacklist",
    "account_too_young",
    "role_error",
    "role_missing",
    "oauth_revoked",
    "grant_revoked",
    "missing_scope",
    "unknown",
}
SCOPES = {
    "identify",
    "guilds",
    "connections",
    "guilds.members.read",
    "guilds.join",
    "email",
}
logger = logging.getLogger(__name__)


def valid_id(value):
    return bool(re.fullmatch(r"[0-9]{15,20}", str(value)) and 0 < int(value) < 2**64)


@contextmanager
def connect():
    Path(DB_PATH).parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(DB_PATH, timeout=2)
    db.row_factory = sqlite3.Row
    try:
        db.execute(
            "CREATE TABLE IF NOT EXISTS lookup_activity_events (id INTEGER PRIMARY KEY AUTOINCREMENT,user_id TEXT NOT NULL,kind TEXT NOT NULL,source TEXT NOT NULL,at INTEGER NOT NULL,guild_id TEXT NOT NULL DEFAULT '',method TEXT NOT NULL DEFAULT '',outcome TEXT NOT NULL DEFAULT '',actor_id TEXT NOT NULL DEFAULT '',scopes TEXT NOT NULL DEFAULT '[]')"
        )
        db.execute("BEGIN IMMEDIATE")
        if "reason" not in {
            row[1] for row in db.execute("PRAGMA table_info(lookup_activity_events)")
        }:
            db.execute(
                "ALTER TABLE lookup_activity_events ADD COLUMN reason TEXT NOT NULL DEFAULT ''"
            )
        db.execute(
            "CREATE INDEX IF NOT EXISTS lookup_activity_user ON lookup_activity_events(user_id,at DESC,id DESC)"
        )
        db.execute(
            "CREATE INDEX IF NOT EXISTS lookup_activity_retention ON lookup_activity_events(at)"
        )
        db.execute(
            "DELETE FROM lookup_activity_events WHERE at<?",
            (int(time.time()) - RETENTION,),
        )
        yield db
        db.commit()
    finally:
        db.close()


def record(
    user_id,
    kind,
    source,
    *,
    guild_id="",
    method="",
    outcome="",
    actor_id="",
    scopes=(),
    reason="",
):
    """Named, allowlisted fields only; no arbitrary payloads, URLs, notes or secrets."""
    if not valid_id(user_id) or kind not in KINDS or source not in SOURCES:
        return
    with connect() as db:
        db.execute(
            "INSERT INTO lookup_activity_events(user_id,kind,source,at,guild_id,method,outcome,actor_id,scopes,reason) VALUES(?,?,?,?,?,?,?,?,?,?)",
            (
                str(user_id),
                kind,
                source,
                int(time.time()),
                str(guild_id) if valid_id(guild_id) else "",
                method if method in METHODS else "",
                outcome if outcome in OUTCOMES else "",
                str(actor_id) if valid_id(actor_id) else "",
                json.dumps(sorted(set(scopes) & SCOPES)),
                reason if reason in REASONS else "",
            ),
        )
        db.execute(
            "DELETE FROM lookup_activity_events WHERE user_id=? AND id NOT IN (SELECT id FROM lookup_activity_events WHERE user_id=? ORDER BY at DESC,id DESC LIMIT ?)",
            (str(user_id), str(user_id), PER_USER),
        )


async def note(*args, **kwargs):
    # A metadata-write failure cannot prevent sign-in, verification or role removal.
    try:
        await asyncio.to_thread(record, *args, **kwargs)
    except Exception:
        logger.warning("Lookup activity bookkeeping unavailable")


def purge_expired():
    with connect():
        pass


def _read(source, sql, args):
    path = Path(PATHS[source]).resolve()
    if not path.is_file():
        return [], "not_recorded"
    try:
        db = sqlite3.connect(path.as_uri() + "?mode=ro", uri=True, timeout=1)
        try:
            db.row_factory = sqlite3.Row
            return [dict(row) for row in db.execute(sql, args)], "available"
        finally:
            db.close()
    except sqlite3.DatabaseError as exc:
        return [], (
            "not_recorded"
            if "no such table" in str(exc) or "no such column" in str(exc)
            else "unavailable"
        )


def _timestamp(value):
    try:
        parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        return int(parsed.replace(tzinfo=parsed.tzinfo or timezone.utc).timestamp())
    except (ValueError, TypeError, OverflowError):
        return None


def _path(value):
    return (
        value
        if isinstance(value, str) and re.fullmatch(r"/[A-Za-z0-9_/-]{0,199}", value)
        else ""
    )


def report(user_id, guilds=()):
    """Explicit projections only, returning retained records rather than invented history."""
    uid, now = str(user_id), int(time.time())
    if not valid_id(uid):
        raise ValueError("Invalid Discord ID")
    sources, events = [], []

    def source(key, table, status, count):
        sources.append(
            {"id": key, "table": table, "status": status, "retained_count": count}
        )

    try:
        with connect() as db:
            journal = [
                dict(row)
                for row in db.execute(
                    "SELECT id,kind,source,at,guild_id,method,outcome,actor_id,scopes,reason FROM lookup_activity_events WHERE user_id=? ORDER BY at DESC,id DESC LIMIT ?",
                    (uid, PER_USER),
                )
            ]
        source(
            "activity",
            "lookup_activity.db / lookup_activity_events",
            "available",
            len(journal),
        )
    except sqlite3.Error:
        journal = []
        source(
            "activity", "lookup_activity.db / lookup_activity_events", "unavailable", 0
        )
    for row in journal:
        # Revalidate on read too: migrated or corrupted rows cannot turn into a data dump.
        if row["kind"] not in KINDS or row["source"] not in SOURCES:
            continue
        try:
            granted = set(json.loads(row["scopes"])) & SCOPES
        except (ValueError, TypeError):
            granted = set()
        events.append(
            {
                "id": f"activity:{row['id']}",
                "kind": row["kind"],
                "source": row["source"],
                "table": "lookup_activity_events",
                "at": row["at"],
                "guild_id": str(row["guild_id"]) if valid_id(row["guild_id"]) else "",
                "method": row["method"] if row["method"] in METHODS else "",
                "outcome": row["outcome"] if row["outcome"] in OUTCOMES else "",
                "actor_id": str(row["actor_id"]) if valid_id(row["actor_id"]) else "",
                "scopes": sorted(granted),
                "reason": row["reason"] if row["reason"] in REASONS else "",
            }
        )
    sessions, state = _read(
        "sessions",
        "SELECT id,device,device_class,created_at,unusual,entry_path FROM account_sessions WHERE user_id=? AND created_at>=? ORDER BY created_at DESC,id DESC LIMIT ?",
        (uid, now - RETENTION, SOURCE_LIMIT),
    )
    source("sessions", "account_security.db / account_sessions", state, len(sessions))
    for row in sessions:
        events.append(
            {
                "id": f"session:{row['id']}",
                "kind": "dashboard_sign_in",
                "source": "dashboard",
                "table": "account_sessions",
                "at": row["created_at"],
                "guild_id": "",
                "method": "oauth",
                "outcome": "success",
                "device_class": (
                    row["device_class"]
                    if row["device_class"] in ("mobile", "desktop", "unknown")
                    else "unknown"
                ),
                "device": (
                    row["device"]
                    if isinstance(row["device"], str)
                    and re.fullmatch(
                        r"(?:Edge|Opera|Firefox|Chrome|Safari|Browser) auf (?:iPhone/iPad|Android|Windows|macOS|Linux|Unbekanntes Gerät)",
                        row["device"],
                    )
                    else ""
                ),
                "unusual": bool(row["unusual"]),
                "entry_path": _path(row["entry_path"]),
            }
        )
    logins, state = _read(
        "logins",
        "SELECT first_seen,last_seen,login_count,last_path FROM dashboard_logins WHERE user_id=?",
        (uid,),
    )
    source("logins", "admin_config.db / dashboard_logins", state, len(logins))
    login = logins[0] if logins else None
    if login:
        login["last_path"] = _path(login["last_path"])
    logs, state = _read(
        "verification",
        "SELECT id,guild_id,verification_method,verified_at FROM verification_logs WHERE user_id=? ORDER BY id DESC LIMIT ?",
        (uid, SOURCE_LIMIT),
    )
    counts, _ = _read(
        "verification",
        "SELECT guild_id,COUNT(*) count,MAX(id) latest_id,verification_method,verified_at FROM verification_logs WHERE user_id=? GROUP BY guild_id",
        (uid,),
    )
    source(
        "verifications",
        "verification.db / verification_logs",
        state,
        sum(row["count"] for row in counts),
    )
    verification_map = {
        str(row["guild_id"]): {
            "guild_id": str(row["guild_id"]),
            "latest_success_at": _timestamp(row["verified_at"]),
            "method": (
                row["verification_method"]
                if row["verification_method"] in METHODS
                else "other"
            ),
            "current_status": "unknown",
            "role_ids": [],
        }
        for row in counts
        if valid_id(row["guild_id"])
    }
    for row in logs:
        gid, at = str(row["guild_id"]), _timestamp(row["verified_at"])
        if not valid_id(gid):
            continue
        method = (
            row["verification_method"]
            if row["verification_method"] in METHODS
            else "other"
        )
        events.append(
            {
                "id": f"verification:{row['id']}",
                "kind": "verification_success",
                "source": "verification",
                "table": "verification_logs",
                "at": at,
                "guild_id": gid,
                "method": method,
                "outcome": "success",
            }
        )
        entry = verification_map.setdefault(
            gid,
            {
                "guild_id": gid,
                "latest_success_at": at,
                "method": method,
                "current_status": "unknown",
                "role_ids": [],
            },
        )
        if at and (not entry["latest_success_at"] or at > entry["latest_success_at"]):
            entry.update(latest_success_at=at, method=method)
    watches, state = _read(
        "verification",
        "SELECT guild_id,requires_verify,last_checked,status FROM verification_membership_watch WHERE user_id=?",
        (uid,),
    )
    source(
        "watches",
        "verification.db / verification_membership_watch",
        state,
        len(watches),
    )
    for row in watches:
        gid = str(row["guild_id"])
        if valid_id(gid):
            verification_map.setdefault(
                gid, {"guild_id": gid, "current_status": "unknown", "role_ids": []}
            ).update(
                requires_verify=bool(row["requires_verify"]),
                last_checked_at=row["last_checked"],
            )
    configs, _ = _read(
        "verification",
        "SELECT guild_id,verified_role_id,verified_role_ids FROM verification_config",
        (),
    )
    configs = {str(row["guild_id"]): row for row in configs}
    count_map = {str(row["guild_id"]): row["count"] for row in counts}
    for guild in guilds:
        gid = guild["guild_id"]
        config = configs.get(gid)
        if not config:
            continue
        try:
            roles = {
                str(value)
                for value in json.loads(config["verified_role_ids"] or "[]")
                if valid_id(value)
            }
        except (ValueError, TypeError):
            roles = set()
        if valid_id(config["verified_role_id"]):
            roles.add(str(config["verified_role_id"]))
        if not roles:
            continue
        entry = verification_map.setdefault(gid, {"guild_id": gid})
        owned = {str(role["id"]) for role in guild.get("role_details", [])}
        entry.update(
            current_status="verified" if roles <= owned else "not_verified",
            role_ids=sorted(roles),
            observed_at=now,
        )
    for gid, entry in verification_map.items():
        entry["verification_count"] = count_map.get(gid, 0)
    events.sort(key=lambda row: (row["at"] or 0, row["id"]), reverse=True)
    return {
        "events": events,
        "verifications": list(verification_map.values()),
        "login": login,
        "sources": sources,
        "retention_days": 90,
        "per_source_limit": SOURCE_LIMIT,
        "activity_limit": PER_USER,
        "retrieved_at": now,
    }
