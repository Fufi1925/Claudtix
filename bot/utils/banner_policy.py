"""The banner below CloudTIX messages. One rule for every module, now and later.

================================  ============  ==============
                                  Free server   Premium server
================================  ============  ==============
CloudTIX banner                   on            on
Turn the banner off               yes           yes
Own banner                        no            yes
================================  ============  ==============

Modules never decide this themselves. They show the shared CloudTIX banner from
utils/advertising_banner.py, and the transport layer leaves it, replaces it with
the server's own or takes it out right before Discord receives the message. The
plan is the one of the server, checked here and never in a browser. When Premium
ends, an own banner gives way to the CloudTIX one and stays stored. A banner that
was turned off stays off.
"""
from __future__ import annotations

import asyncio
import os
import threading
import time
from typing import Any

from utils import community_cards as cards

DB_PATH = "db/server_banner.db"
IMAGES = "server_banner_images"
CACHE_SECONDS = 30.0
NEEDS_PREMIUM = "Ein eigenes Banner gehört zu Server-Premium. Ausschalten kannst du das CloudTIX-Banner auf jedem Server."
_cache: dict[int, tuple[float, str | None]] = {}
_generation: dict[int, int] = {}
_lock = threading.Lock()


def _schema(db) -> None:
    db.execute("CREATE TABLE IF NOT EXISTS server_banner (guild_id INTEGER PRIMARY KEY, mode TEXT NOT NULL DEFAULT 'cloudtix', url TEXT NOT NULL DEFAULT '', updated_at REAL NOT NULL)")
    cards.banner_schema(db, IMAGES)


def _connect(*, write=True):
    return cards.transaction(DB_PATH, _schema, IMAGES, write=write)


def own_allowed(guild_id: int) -> bool:
    """Whether this server may use its own banner right now."""
    from utils import premium_membership
    return premium_membership.configurable_guild(int(guild_id))


def _read(db, guild_id: int) -> dict[str, Any]:
    row = db.execute("SELECT mode, url FROM server_banner WHERE guild_id=?", (guild_id,)).fetchone()
    if row is None:
        from utils import premium_membership
        # Chosen while turning it off still needed Premium.
        return {"mode": "cloudtix" if premium_membership.former_banner_choice(guild_id) else "none", "url": ""}
    return {"mode": row[0] if row[0] in cards.MODES else "cloudtix", "url": row[1] or ""}


def public_url(guild_id: int, digest: str) -> str:
    """Discord loads the picture once from here and keeps its own copy."""
    from utils.links import dashboard_url
    return f"{(dashboard_url() or 'https://cloudtix.vercel.app').rstrip('/')}/api/server-banner/{int(guild_id)}/{digest}"


def state(guild_id: int) -> dict[str, Any]:
    """The choice, what really appears and what this server may choose."""
    guild_id = int(guild_id)
    with _connect(write=False) as db:
        choice, image = _read(db, guild_id), cards.banner_info(db, IMAGES, guild_id)
    allowed = own_allowed(guild_id)
    own = choice["url"] or (public_url(guild_id, image["digest"]) if image else "")
    effective = "cloudtix" if choice["mode"] == "custom" and (not allowed or not own) else choice["mode"]
    return {**choice, "image": image, "effective": effective, "own_url": own if effective == "custom" else "", "own_allowed": allowed}


def save(guild_id: int, raw: Any) -> dict[str, Any]:
    """Change the banner of the whole server. ``raw`` has the form of cards.clean_banner."""
    guild_id = int(guild_id)
    choice, upload, remove = cards.clean_banner(raw)
    if (choice["mode"] == "custom" or upload or choice["url"]) and not own_allowed(guild_id):
        raise PermissionError(NEEDS_PREMIUM)
    with _connect() as db:
        cards.save_banner(db, IMAGES, guild_id, choice, upload, remove)
        db.execute("INSERT INTO server_banner (guild_id,mode,url,updated_at) VALUES (?,?,?,?) ON CONFLICT(guild_id) DO UPDATE SET mode=excluded.mode, url=excluded.url, updated_at=excluded.updated_at",
                   (guild_id, choice["mode"], choice["url"], time.time()))
    invalidate(guild_id)
    return state(guild_id)


def set_visible(guild_id: int, show: bool) -> dict[str, Any]:
    """The plain switch. Turning it on again brings an own banner back."""
    if type(show) is not bool:
        raise ValueError("show_banner must be a boolean")
    with _connect(write=False) as db:
        current, image = _read(db, int(guild_id)), cards.banner_info(db, IMAGES, int(guild_id))
    own = show and (current["url"] or image) and own_allowed(guild_id)
    mode = "none" if not show else "custom" if own else "cloudtix"
    with _connect() as db:
        db.execute("INSERT INTO server_banner (guild_id,mode,url,updated_at) VALUES (?,?,?,?) ON CONFLICT(guild_id) DO UPDATE SET mode=excluded.mode, updated_at=excluded.updated_at",
                   (int(guild_id), mode, current["url"], time.time()))
    invalidate(guild_id)
    return state(guild_id)


def image(guild_id: int, digest: str) -> dict | None:
    """The stored picture, only for somebody who knows its fingerprint."""
    if not os.path.exists(DB_PATH):
        return None
    with _connect(write=False) as db:
        found = cards.banner_file(db, IMAGES, int(guild_id))
    return found if found and found["digest"] == digest else None


def check_own(guild_id: int, before: dict, patch: dict) -> None:
    """Modules with their own banner follow the same rule. What was saved before stays."""
    raw = patch.get("banner")
    if not isinstance(raw, dict) or raw.get("mode") != "custom" and not raw.get("upload"):
        return
    unchanged = before["mode"] == "custom" and not raw.get("upload") and (raw.get("url") or "") == before["url"]
    if not unchanged and not own_allowed(guild_id):
        raise cards.CardError(NEEDS_PREMIUM)


# ── for the transport layer ─────────────────────────────────────────


def invalidate(guild_id: int, _state=None) -> None:
    guild_id = int(guild_id)
    with _lock:
        _generation[guild_id] = _generation.get(guild_id, 0) + 1
        _cache.pop(guild_id, None)


def _look_up(guild_id: int) -> str | None:
    with _lock:
        generation = _generation.get(guild_id, 0)
    try:
        now = state(guild_id)
    except Exception:
        return None  # A message is more important than its banner.
    found = {"cloudtix": None, "none": "", "custom": now["own_url"]}[now["effective"]]
    with _lock:
        if generation == _generation.get(guild_id, 0):
            if len(_cache) >= 2048:
                old = next(iter(_cache))
                _cache.pop(old, None)
                _generation.pop(old, None)
            _cache[guild_id] = (time.monotonic() + CACHE_SECONDS, found)
    return found


async def replacement(guild_id) -> str | None:
    """None keeps the CloudTIX banner, "" removes it, an address replaces it."""
    if not guild_id:
        return None
    with _lock:
        cached = _cache.get(int(guild_id))
    if cached and cached[0] > time.monotonic():
        return cached[1]
    return await asyncio.to_thread(_look_up, int(guild_id))


async def visible(guild_id) -> bool:
    return await replacement(guild_id) != ""
