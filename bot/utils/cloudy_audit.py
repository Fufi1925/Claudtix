"""Record changes made through Cloudy in the existing admin audit log.

The marker is part of the signed actor assertion, so a browser cannot attach
it to a request itself. Only field names, switches and numbers are kept:
message texts, names and reasons never enter the log.
"""
from __future__ import annotations

import json
import re
import time
from typing import Any

HEADER = "x-dashboard-via"
SOURCES = {"cloudy", "cloudy-page"}
#: Stated in the privacy policy. Entries of the team keep their own rules.
KEEP_DAYS = 90
_pruned = 0.0


def entry(claim: dict[str, Any] | None, method: str, path: str, body: bytes, status: int) -> dict[str, str] | None:
    headers = (claim or {}).get("headers") or {}
    source = headers.get(HEADER)
    if (claim or {}).get("service") != "bff" or source not in SOURCES or method in {"GET", "HEAD", "OPTIONS"}:
        return None
    local = path.removeprefix("/api/v1")
    try:
        data = json.loads(body or b"{}")
    except ValueError:
        data = {}
    data = data if isinstance(data, dict) else {}
    fields = [f"{key}={str(value).lower()}" if isinstance(value, (bool, int)) and not re.search(r"(?:^|_)id$", key) else key
              for key, value in list(data.items())[:12] if key != "actor" and re.fullmatch(r"[a-z_]{1,40}", key)]
    guild = re.search(r"/([1-9][0-9]{16,19})(?:/|$)", local)
    confirmed = "bestätigt" if headers.get("x-dashboard-via-confirmed") == "1" else "direkt"
    way = f"über Cloudy ({confirmed})" if source == "cloudy" else "über Cloudy auf der Seite"
    return {
        "action": "cloudy_change" if status < 400 else "cloudy_change_failed",
        "actor": str(claim.get("actor", "")),
        "guild_id": guild.group(1) if guild else str(data.get("guild_id", ""))[:20],
        "detail": f"{way} · {method} {local[:160]}" + (f" · {', '.join(fields)}" if fields else "") + f" · {status}",
    }


async def _prune() -> None:
    """Once a day is enough; the policy promises days, not minutes."""
    global _pruned
    if time.time() - _pruned < 86400:
        return
    _pruned = time.time()
    import aiosqlite
    from utils import feature_audit
    async with aiosqlite.connect(feature_audit.AUDIT_DB) as db:
        await db.execute("DELETE FROM admin_audit_log WHERE action LIKE 'cloudy_change%' AND created_at < ?",
                         (int(time.time()) - KEEP_DAYS * 86400,))
        await db.commit()


async def record(claim: dict[str, Any] | None, method: str, path: str, body: bytes, status: int) -> None:
    """Never let bookkeeping change the answer of the finished request."""
    found = entry(claim, method, path, body, status)
    if not found:
        return
    try:
        from utils import feature_audit
        await feature_audit.log_action(found["action"], actor=found["actor"], guild_id=found["guild_id"], detail=found["detail"])
        await _prune()
    except Exception as error:
        print(f"[cloudy_audit] {type(error).__name__}")
