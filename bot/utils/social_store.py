"""Social notifications: creators, subscriptions, seen events and the outbox.

One creator is stored once, however many servers follow it. A new event and
its deliveries are written in the same transaction, so a restart can neither
lose nor repeat them. Functions are synchronous; callers use asyncio.to_thread.
"""
from __future__ import annotations

import hashlib
import json
import re
import secrets
import time
from typing import Any

from utils import community_cards as cards

DB_PATH = "db/notify.db"
MAX_PER_GUILD, MAX_WORDS, MAX_BUTTONS = 10, 20, 3
SEEN_DAYS, HISTORY_DAYS = 30, 30
# Older items are remembered, but nobody wants yesterday's news after an outage.
FRESH = 24 * 3600
OAUTH_TTL = 24 * 3600
PICTURES = (*cards.PICTURES[1:], "{media.image}", "{creator.avatar}")
CARD = {**cards.CARD, "image": "{media.image}", "buttons": None}
EVENT = {"on": False, "channel": None, "title": None, "message": None}


class SocialError(ValueError):
    """Something the server team can correct, in both languages."""

    def __init__(self, de: str, en: str, code: str = "invalid"):
        super().__init__(de)
        self.de, self.en, self.code = de, en, code


def _schema(db) -> None:
    db.execute("CREATE TABLE IF NOT EXISTS social_sources (id INTEGER PRIMARY KEY AUTOINCREMENT, platform TEXT NOT NULL, external_id TEXT NOT NULL,"
               " handle TEXT NOT NULL DEFAULT '', title TEXT NOT NULL DEFAULT '', url TEXT NOT NULL DEFAULT '', avatar TEXT NOT NULL DEFAULT '',"
               " state TEXT NOT NULL DEFAULT '{}', ready INTEGER NOT NULL DEFAULT 0, error TEXT, error_at INTEGER, push_until INTEGER NOT NULL DEFAULT 0,"
               " created_at INTEGER NOT NULL, UNIQUE(platform, external_id))")
    db.execute("CREATE TABLE IF NOT EXISTS social_subs (id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id INTEGER NOT NULL, source_id INTEGER NOT NULL,"
               " channel_id INTEGER NOT NULL, enabled INTEGER NOT NULL DEFAULT 1, config TEXT NOT NULL DEFAULT '{}', created_at INTEGER NOT NULL,"
               " UNIQUE(guild_id, source_id))")
    db.execute("CREATE TABLE IF NOT EXISTS social_seen (source_id INTEGER NOT NULL, kind TEXT NOT NULL, item_id TEXT NOT NULL,"
               " seen_at INTEGER NOT NULL, PRIMARY KEY (source_id, kind, item_id))")
    db.execute("CREATE TABLE IF NOT EXISTS social_deliveries (id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id INTEGER NOT NULL, sub_id INTEGER NOT NULL,"
               " source_id INTEGER NOT NULL, kind TEXT NOT NULL, item_id TEXT NOT NULL, payload TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending',"
               " attempts INTEGER NOT NULL DEFAULT 0, next_try INTEGER NOT NULL, channel_id INTEGER, message_id INTEGER, error TEXT,"
               " created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, UNIQUE(sub_id, kind, item_id))")
    db.execute("CREATE INDEX IF NOT EXISTS social_deliveries_open ON social_deliveries(status, next_try)")
    db.execute("CREATE INDEX IF NOT EXISTS social_deliveries_guild ON social_deliveries(guild_id, created_at)")
    db.execute("CREATE TABLE IF NOT EXISTS social_credentials (source_id INTEGER PRIMARY KEY, secret TEXT NOT NULL, expires_at INTEGER NOT NULL,"
               " updated_at INTEGER NOT NULL)")
    db.execute("CREATE TABLE IF NOT EXISTS social_links (state_hash TEXT PRIMARY KEY, guild_id INTEGER NOT NULL, actor TEXT NOT NULL DEFAULT '',"
               " channel_id INTEGER NOT NULL, expires_at INTEGER NOT NULL)")
    _migrate(db)


def _migrate(db) -> None:
    """Take over the former YouTube subscriptions exactly once. The old rows stay for a way back."""
    tables = {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    if "yt_subs" not in tables:
        return
    columns = {row[1] for row in db.execute("PRAGMA table_info(yt_subs)")}
    if "migrated" not in columns:
        db.execute("ALTER TABLE yt_subs ADD COLUMN migrated INTEGER NOT NULL DEFAULT 0")
    now = int(time.time())
    for row in db.execute("SELECT guild_id,channel_id,handle,title,post_channel,role_id,on_upload,on_live,last_video,last_live FROM yt_subs"
                          " WHERE migrated=0 ORDER BY rowid").fetchall():
        guild_id, external, handle, title, channel, role, upload, live, last_video, last_live = row
        db.execute("INSERT OR IGNORE INTO social_sources (platform,external_id,handle,title,url,created_at) VALUES ('youtube',?,?,?,?,?)",
                   (external, handle or "", title or handle or external, f"https://www.youtube.com/channel/{external}", now))
        source_id, raw = db.execute("SELECT id,state FROM social_sources WHERE platform='youtube' AND external_id=?", (external,)).fetchone()
        for item in filter(None, (last_video, last_live)):
            # Whatever the old version announced must not be announced again under any name.
            for kind in ("video", "short", "live", "premiere") if item == last_video else ("live",):
                db.execute("INSERT OR IGNORE INTO social_seen VALUES (?,?,?,?)", (source_id, kind, item, now))
        if last_video:
            state = {**_object(raw), "after": last_video}
            db.execute("UPDATE social_sources SET state=? WHERE id=?", (json.dumps(state), source_id))
        config = {"events": {kind: {"on": bool(upload)} for kind in ("video", "short")} | {"live": {"on": bool(live)}, "premiere": {"on": bool(live)}},
                  "card": {"ping_role": str(role) if role else None}}
        db.execute("INSERT OR IGNORE INTO social_subs (guild_id,source_id,channel_id,config,created_at) VALUES (?,?,?,?,?)",
                   (int(guild_id), source_id, int(channel), json.dumps(config), now))
        db.execute("UPDATE yt_subs SET migrated=1 WHERE guild_id=? AND channel_id=?", (guild_id, external))


def connect(*, write=True):
    return cards.transaction(DB_PATH, _schema, "social_links", write=write)


def _object(raw) -> dict:
    try:
        value = json.loads(raw or "{}")
    except (TypeError, ValueError):
        value = {}
    return value if isinstance(value, dict) else {}


# ── Settings of one subscription ────────────────────────────────────


def _buttons(value) -> list[dict] | None:
    """None keeps the button that opens the item, an empty list shows none."""
    if value is None:
        return None
    if not isinstance(value, list) or len(value) > MAX_BUTTONS:
        raise SocialError(f"Höchstens {MAX_BUTTONS} Buttons sind möglich.", f"Up to {MAX_BUTTONS} buttons are possible.")
    result = []
    for item in value:
        label, url = (str((item or {}).get(key) or "").strip() if isinstance(item, dict) else "" for key in ("label", "url"))
        if not label or len(label) > 80:
            raise SocialError("Jeder Button braucht eine Beschriftung mit höchstens 80 Zeichen.", "Every button needs a label of up to 80 characters.")
        if url not in ("{media.url}", "{creator.url}"):
            try:
                url = cards.image_url(url)
            except ValueError:
                url = ""
            if not url:
                raise SocialError("Buttons brauchen einen vollständigen Link mit https://.", "Buttons need a complete link starting with https://.")
        result.append({"label": label, "url": url})
    return result


def _words(value) -> list[str]:
    if not isinstance(value, list) or len(value) > MAX_WORDS or any(not isinstance(word, str) for word in value):
        raise SocialError(f"Höchstens {MAX_WORDS} Wörter sind möglich.", f"Up to {MAX_WORDS} words are possible.")
    return list(dict.fromkeys(" ".join(word.split())[:60].lower() for word in value if word.strip()))


def clean_config(patch: dict, kinds: tuple[str, ...]) -> dict[str, Any]:
    """Check one change. Unknown fields are ignored."""
    result: dict[str, Any] = {}
    if isinstance(patch.get("card"), dict):
        raw = dict(patch["card"])
        if "buttons" in raw:
            result["card"] = {"buttons": _buttons(raw.pop("buttons"))}
        result["card"] = {**result.get("card", {}), **cards.clean(raw, pictures=PICTURES)}
    if isinstance(patch.get("events"), dict):
        result["events"] = {}
        for kind, raw in patch["events"].items():
            if kind not in kinds or not isinstance(raw, dict):
                raise SocialError("Dieses Ereignis gibt es auf der Plattform nicht.", "This event does not exist on the platform.")
            event = cards.clean({key: raw[key] for key in ("title", "message") if key in raw})
            if "on" in raw:
                if type(raw["on"]) is not bool:
                    raise SocialError("Sende An oder Aus.", "Send on or off.")
                event["on"] = raw["on"]
            if "channel" in raw:
                value = str(raw["channel"] or "")
                if value and not re.fullmatch(r"[1-9]\d{16,19}", value):
                    raise SocialError("Wähle einen Kanal aus der Liste.", "Choose a channel from the list.")
                event["channel"] = value or None
            result["events"][kind] = event
    for key in ("include", "exclude"):
        if key in patch:
            result[key] = _words(patch[key])
    if "cooldown" in patch:
        if type(patch["cooldown"]) is not int or not 0 <= patch["cooldown"] <= 1440:
            raise SocialError("Der Mindestabstand liegt zwischen 0 und 1440 Minuten.", "The minimum interval is between 0 and 1440 minutes.")
        result["cooldown"] = patch["cooldown"]
    return result


def merge_config(config: dict, patch: dict, kinds: tuple[str, ...]) -> dict[str, Any]:
    clean = clean_config(patch, kinds)
    result = {**config, **{key: clean[key] for key in ("include", "exclude", "cooldown") if key in clean}}
    result["card"] = {**config["card"], **clean.get("card", {})}
    result["events"] = {kind: {**config["events"].get(kind, EVENT), **clean.get("events", {}).get(kind, {})} for kind in kinds}
    return result


def read_config(raw, kinds: tuple[str, ...]) -> dict[str, Any]:
    """Saved settings. One damaged value must never lose the others."""
    raw = _object(raw) if isinstance(raw, (str, bytes)) or raw is None else raw
    result = {"card": dict(CARD), "events": {kind: dict(EVENT) for kind in kinds}, "include": [], "exclude": [], "cooldown": 0}
    parts = [{"card": {key: value}} for key, value in (raw.get("card") or {}).items()] + [
        {"events": {kind: {key: value}}} for kind, event in (raw.get("events") or {}).items() if kind in kinds and isinstance(event, dict)
        for key, value in event.items()] + [{key: raw[key]} for key in ("include", "exclude", "cooldown") if key in raw]
    for part in parts:
        try:
            result = merge_config(result, part, kinds)
        except (SocialError, cards.CardError):
            pass
    return result


# ── Creators and subscriptions ──────────────────────────────────────

_SOURCE = ("id", "platform", "external_id", "handle", "title", "url", "avatar", "state", "ready", "error", "error_at", "push_until")


def _source(row) -> dict[str, Any]:
    result = dict(zip(_SOURCE, row))
    return {**result, "state": _object(result["state"]), "ready": bool(result["ready"])}


def sources(kinds_of) -> list[dict]:
    """Every creator somebody still follows, with the servers and the events they want."""
    with connect(write=False) as db:
        rows = [_source(row) for row in db.execute(f"SELECT {','.join(_SOURCE)} FROM social_sources ORDER BY id").fetchall()]
        wanted = db.execute("SELECT source_id,guild_id,config FROM social_subs WHERE enabled=1").fetchall()
    result = {row["id"]: {**row, "guilds": {}} for row in rows}
    for source_id, guild_id, config in wanted:
        if source := result.get(source_id):
            events = read_config(config, kinds_of(source["platform"]))["events"]
            source["guilds"][guild_id] = {kind for kind, event in events.items() if event["on"]}
    return [source for source in result.values() if source["guilds"]]


def seen(source_ids: list[int]) -> dict[int, set[tuple[str, str]]]:
    result: dict[int, set] = {source_id: set() for source_id in source_ids}
    with connect(write=False) as db:
        for source_id, kind, item in db.execute("SELECT source_id,kind,item_id FROM social_seen"):
            if source_id in result:
                result[source_id].add((kind, item))
    return result


def source_by(platform: str, external_id: str) -> dict | None:
    with connect(write=False) as db:
        row = db.execute(f"SELECT {','.join(_SOURCE)} FROM social_sources WHERE platform=? AND external_id=?", (platform, external_id)).fetchone()
    return _source(row) if row else None


def _sub(row, kinds_of) -> dict[str, Any]:
    source = _source(row[6:])
    kinds = kinds_of(source["platform"])
    return {"id": row[0], "guild_id": row[1], "source_id": row[2], "channel_id": row[3], "enabled": bool(row[4]),
            "config": read_config(row[5], kinds), "source": source}


_SUBS = ("SELECT u.id,u.guild_id,u.source_id,u.channel_id,u.enabled,u.config," + ",".join("s." + name for name in _SOURCE)
         + " FROM social_subs u JOIN social_sources s ON s.id=u.source_id")


def subs(guild_id: int, kinds_of) -> list[dict]:
    with connect(write=False) as db:
        return [_sub(row, kinds_of) for row in db.execute(_SUBS + " WHERE u.guild_id=? ORDER BY u.created_at, u.id", (guild_id,)).fetchall()]


def get_sub(guild_id: int, sub_id: int, kinds_of) -> dict | None:
    return next((sub for sub in subs(guild_id, kinds_of) if sub["id"] == int(sub_id)), None)


def follow(guild_id: int, found: dict, channel_id: int, patch: dict, kinds: tuple[str, ...], *, secret: tuple[str, int] | None = None) -> tuple[int, bool]:
    """Add a creator or change the existing entry. Returns the subscription and whether it is new."""
    now = int(time.time())
    with connect() as db:
        known = db.execute("SELECT u.id FROM social_subs u JOIN social_sources s ON s.id=u.source_id WHERE u.guild_id=? AND s.platform=? AND s.external_id=?",
                           (guild_id, found["platform"], found["external_id"])).fetchone()
        if not known and db.execute("SELECT COUNT(*) FROM social_subs WHERE guild_id=?", (guild_id,)).fetchone()[0] >= MAX_PER_GUILD:
            raise SocialError(f"Höchstens {MAX_PER_GUILD} Creator sind möglich. Entferne zuerst einen.",
                              f"Up to {MAX_PER_GUILD} creators are possible. Remove one first.", "too_many")
        db.execute("INSERT INTO social_sources (platform,external_id,handle,title,url,avatar,created_at) VALUES (?,?,?,?,?,?,?)"
                   " ON CONFLICT(platform,external_id) DO UPDATE SET handle=excluded.handle, title=excluded.title, url=excluded.url,"
                   " avatar=CASE WHEN excluded.avatar='' THEN avatar ELSE excluded.avatar END",
                   (found["platform"], found["external_id"], found["handle"], found["title"], found["url"], found.get("avatar") or "", now))
        source_id = db.execute("SELECT id FROM social_sources WHERE platform=? AND external_id=?", (found["platform"], found["external_id"])).fetchone()[0]
        if secret:
            db.execute("INSERT OR REPLACE INTO social_credentials VALUES (?,?,?,?)", (source_id, *secret, now))
            db.execute("UPDATE social_sources SET error=NULL, error_at=NULL WHERE id=?", (source_id,))
        row = db.execute("SELECT id,config FROM social_subs WHERE guild_id=? AND source_id=?", (guild_id, source_id)).fetchone()
        config = merge_config(read_config(row[1] if row else None, kinds), patch, kinds)
        if row:
            db.execute("UPDATE social_subs SET channel_id=?, enabled=1, config=? WHERE id=?", (channel_id, json.dumps(config), row[0]))
            return row[0], False
        # Nobody followed this creator lately: what exists now is not news.
        if not db.execute("SELECT 1 FROM social_subs WHERE source_id=? AND enabled=1", (source_id,)).fetchone():
            db.execute("UPDATE social_sources SET ready=0, state='{}' WHERE id=?", (source_id,))
        return db.execute("INSERT INTO social_subs (guild_id,source_id,channel_id,config,created_at) VALUES (?,?,?,?,?)",
                          (guild_id, source_id, channel_id, json.dumps(config), now)).lastrowid, True


def change(guild_id: int, sub_id: int, patch: dict, kinds_of) -> dict:
    with connect() as db:
        row = db.execute(_SUBS + " WHERE u.guild_id=? AND u.id=?", (guild_id, int(sub_id))).fetchone()
        if row is None:
            raise SocialError("Diesen Eintrag gibt es nicht mehr.", "This entry no longer exists.", "missing")
        sub = _sub(row, kinds_of)
        kinds = kinds_of(sub["source"]["platform"])
        config = read_config(None, kinds) | {"events": sub["config"]["events"]} if patch.get("reset") is True else sub["config"]
        if patch.get("reset") is True:
            config["events"] = {kind: {**EVENT, "on": event["on"]} for kind, event in config["events"].items()}
        config = merge_config(config, patch, kinds)
        channel = int(patch["channel_id"]) if str(patch.get("channel_id") or "").isdigit() else sub["channel_id"]
        enabled = patch["enabled"] if type(patch.get("enabled")) is bool else sub["enabled"]
        if enabled and not sub["enabled"] and not db.execute("SELECT 1 FROM social_subs WHERE source_id=? AND enabled=1", (sub["source_id"],)).fetchone():
            db.execute("UPDATE social_sources SET ready=0, state='{}' WHERE id=?", (sub["source_id"],))
        db.execute("UPDATE social_subs SET channel_id=?, enabled=?, config=? WHERE id=?", (channel, int(enabled), json.dumps(config), sub["id"]))
        return {**sub, "channel_id": channel, "enabled": enabled, "config": config}


def unfollow(guild_id: int, sub_id: int) -> dict | None:
    """Remove the entry. The last follower takes the creator and its access with it."""
    with connect() as db:
        row = db.execute(f"SELECT {','.join('s.' + name for name in _SOURCE)} FROM social_subs u JOIN social_sources s ON s.id=u.source_id"
                         " WHERE u.guild_id=? AND u.id=?", (guild_id, int(sub_id))).fetchone()
        if row is None:
            return None
        source = _source(row)
        secret = db.execute("SELECT secret FROM social_credentials WHERE source_id=?", (source["id"],)).fetchone()
        db.execute("DELETE FROM social_subs WHERE id=?", (int(sub_id),))
        db.execute("DELETE FROM social_deliveries WHERE sub_id=?", (int(sub_id),))
        last = not db.execute("SELECT 1 FROM social_subs WHERE source_id=?", (source["id"],)).fetchone()
        if last:
            for table in ("social_seen", "social_credentials"):
                db.execute(f"DELETE FROM {table} WHERE source_id=?", (source["id"],))
            db.execute("DELETE FROM social_sources WHERE id=?", (source["id"],))
        return {**source, "last": last, "secret": secret[0] if secret and last else None}


def forget_guild(guild_id: int) -> list[dict]:
    with connect(write=False) as db:
        ids = [row[0] for row in db.execute("SELECT id FROM social_subs WHERE guild_id=?", (guild_id,))]
    return [found for found in (unfollow(guild_id, sub_id) for sub_id in ids) if found]


# ── Events and deliveries ───────────────────────────────────────────


def wants(config: dict, item: dict) -> str | None:
    """Why a server does not want this item, or None."""
    event = config["events"].get(item["kind"])
    if not event or not event["on"]:
        return "off"
    text = f"{item.get('title') or ''} {item.get('category') or ''}".lower()
    if config["include"] and not any(word in text for word in config["include"]):
        return "filtered"
    return "filtered" if any(word in text for word in config["exclude"]) else None


def record(results: list[dict], kinds_of, *, allowed=lambda guild_id: True, now: int | None = None) -> int:
    """Store one round of checks in a single transaction. Returns the number of new deliveries.

    Each result has source (the stored row), items, state, error and first.
    """
    now = int(time.time()) if now is None else now
    created = 0
    if not results:
        return 0
    with connect() as db:
        for result in results:
            source = result["source"]
            if not db.execute("SELECT 1 FROM social_sources WHERE id=?", (source["id"],)).fetchone():
                continue
            if result.get("error"):
                db.execute("UPDATE social_sources SET error=?, error_at=? WHERE id=?", (result["error"], now, source["id"]))
                continue
            for item in result["items"]:
                if not db.execute("INSERT OR IGNORE INTO social_seen VALUES (?,?,?,?)", (source["id"], item["kind"], item["id"], now)).rowcount:
                    continue
                if item.get("quiet") or result.get("first") or item.get("at") and now - item["at"] > FRESH:
                    continue
                for row in db.execute(_SUBS + " WHERE u.source_id=? AND u.enabled=1", (source["id"],)).fetchall():
                    sub = _sub(row, kinds_of)
                    if not allowed(sub["guild_id"]) or wants(sub["config"], item) == "off":
                        continue
                    reason = wants(sub["config"], item)
                    if reason is None and sub["config"]["cooldown"] and db.execute(
                            "SELECT 1 FROM social_deliveries WHERE sub_id=? AND kind=? AND status IN ('pending','sending','sent') AND created_at>?",
                            (sub["id"], item["kind"], now - sub["config"]["cooldown"] * 60)).fetchone():
                        reason = "cooldown"
                    channel = sub["config"]["events"][item["kind"]]["channel"] or sub["channel_id"]
                    payload = json.dumps({key: value for key, value in item.items() if key != "quiet"})
                    added = db.execute(
                        "INSERT OR IGNORE INTO social_deliveries (guild_id,sub_id,source_id,kind,item_id,payload,status,next_try,channel_id,error,created_at,updated_at)"
                        " VALUES (?,?,?,?,?,?,?,?,?,?,?,?)", (sub["guild_id"], sub["id"], source["id"], item["kind"], item["id"], payload,
                                                             "skipped" if reason else "pending", now, int(channel), reason, now, now)).rowcount
                    created += added if reason is None else 0
            fields = result.get("profile") or {}
            db.execute("UPDATE social_sources SET state=?, ready=1, error=NULL, error_at=NULL, title=COALESCE(?,title), avatar=COALESCE(?,avatar), url=COALESCE(?,url) WHERE id=?",
                       (json.dumps(result["state"]), fields.get("title") or None, fields.get("avatar") or None, fields.get("url") or None, source["id"]))
    return created


_DELIVERY = ("id", "guild_id", "sub_id", "source_id", "kind", "item_id", "payload", "status", "attempts", "next_try", "channel_id", "message_id",
             "error", "created_at", "updated_at")


def _delivery(row) -> dict:
    result = dict(zip(_DELIVERY, row))
    return {**result, "payload": _object(result["payload"])}


def open_deliveries(now: int | None = None) -> list[dict]:
    """Read only. Most rounds find nothing and write nothing."""
    now = int(time.time()) if now is None else now
    with connect(write=False) as db:
        return [_delivery(row) for row in db.execute(f"SELECT {','.join(_DELIVERY)} FROM social_deliveries WHERE status IN ('pending','sending')"
                                                     " AND next_try<=? ORDER BY id LIMIT 50", (now,)).fetchall()]


def claim(ids: list[int], now: int | None = None, lease: int = 120) -> set[int]:
    """Mark deliveries as being sent. Only the process that moved a row may send it."""
    now = int(time.time()) if now is None else now
    with connect() as db:
        return {item for item in ids if db.execute(
            "UPDATE social_deliveries SET status='sending', attempts=attempts+1, next_try=?, updated_at=? WHERE id=? AND status IN ('pending','sending') AND next_try<=?",
            (now + lease, now, item, now)).rowcount}


def finish(results: list[dict], now: int | None = None) -> None:
    """Outcomes of sent messages: sent, failed or pending with a later next_try."""
    now = int(time.time()) if now is None else now
    with connect() as db:
        for item in results:
            db.execute("UPDATE social_deliveries SET status=?, error=?, message_id=COALESCE(?,message_id), channel_id=COALESCE(?,channel_id), next_try=?, updated_at=? WHERE id=?",
                       (item["status"], item.get("error"), item.get("message_id"), item.get("channel_id"), item.get("next_try", now), now, item["id"]))


def again(guild_id: int, delivery_id: int) -> bool:
    """Send a failed message once more, on request."""
    now = int(time.time())
    with connect() as db:
        return bool(db.execute("UPDATE social_deliveries SET status='pending', attempts=0, next_try=?, error=NULL, updated_at=? WHERE id=? AND guild_id=? AND status='failed'",
                               (now, now, int(delivery_id), guild_id)).rowcount)


def history(guild_id: int, limit: int = 25, now: int | None = None) -> dict[str, Any]:
    now = int(time.time()) if now is None else now
    with connect(write=False) as db:
        rows = db.execute(f"SELECT {','.join('d.' + name for name in _DELIVERY)},s.platform,s.title,s.avatar FROM social_deliveries d"
                          " JOIN social_sources s ON s.id=d.source_id WHERE d.guild_id=? ORDER BY d.created_at DESC, d.id DESC LIMIT ?", (guild_id, limit)).fetchall()
        counted = db.execute("SELECT status,COUNT(*) FROM social_deliveries WHERE guild_id=? AND created_at>? GROUP BY status",
                             (guild_id, now - HISTORY_DAYS * 86400)).fetchall()
    counts = {status: count for status, count in counted}
    return {"sent": counts.get("sent", 0), "failed": counts.get("failed", 0), "skipped": counts.get("skipped", 0),
            "events": [{**_delivery(row[:len(_DELIVERY)]), "platform": row[-3], "creator": row[-2], "avatar": row[-1]} for row in rows]}


def purge(now: int | None = None) -> None:
    now = int(time.time()) if now is None else now
    with connect() as db:
        db.execute("DELETE FROM social_deliveries WHERE created_at<? AND status NOT IN ('pending','sending')", (now - HISTORY_DAYS * 86400,))
        # Items still listed by a platform are older than FRESH by then and stay quiet.
        db.execute("DELETE FROM social_seen WHERE seen_at<?", (now - SEEN_DAYS * 86400,))
        db.execute("DELETE FROM social_links WHERE expires_at<?", (now,))


# ── Push and sign-in ────────────────────────────────────────────────


def set_push(source_ids: list[int], until: int) -> None:
    if source_ids:
        with connect() as db:
            db.executemany("UPDATE social_sources SET push_until=? WHERE id=?", [(until, source_id) for source_id in source_ids])


def credential(source_id: int) -> tuple[str, int] | None:
    with connect(write=False) as db:
        row = db.execute("SELECT secret,expires_at FROM social_credentials WHERE source_id=?", (source_id,)).fetchone()
    return (row[0], int(row[1])) if row else None


def save_credential(source_id: int, secret: str, expires_at: int) -> None:
    with connect() as db:
        db.execute("UPDATE social_credentials SET secret=?, expires_at=?, updated_at=? WHERE source_id=?", (secret, expires_at, int(time.time()), source_id))


def _hash(state: str) -> str:
    return hashlib.sha256(state.encode()).hexdigest()


def new_link(guild_id: int, actor: str, channel_id: int) -> tuple[str, int]:
    """A one-time state for a creator who signs in. Only its hash is stored."""
    state, expires = secrets.token_urlsafe(32), int(time.time()) + OAUTH_TTL
    with connect() as db:
        db.execute("DELETE FROM social_links WHERE expires_at<? OR guild_id=?", (int(time.time()), guild_id))
        db.execute("INSERT INTO social_links VALUES (?,?,?,?,?)", (_hash(state), guild_id, str(actor), channel_id, expires))
    return state, expires


def take_link(state: str) -> dict | None:
    with connect() as db:
        row = db.execute("SELECT guild_id,actor,channel_id,expires_at FROM social_links WHERE state_hash=?", (_hash(state),)).fetchone()
        db.execute("DELETE FROM social_links WHERE state_hash=?", (_hash(state),))
    return {"guild_id": row[0], "actor": row[1], "channel_id": row[2]} if row and row[3] > time.time() else None
