"""Invites: who brought whom, the log message and honest counters.

Discord never says which invite a new member used. The bot compares the use
counts before and after a join. When two invites moved at once the join stays
"unknown" instead of crediting the wrong person.

Storage functions are synchronous; callers use asyncio.to_thread.
"""
from __future__ import annotations

import asyncio
from dataclasses import dataclass
import json
import logging
import time
from typing import Any

import discord

from utils import banner_policy, community_cards as cards, guild_locale

DB_PATH = "db/invite.db"
# Entries of members who left. Entries of present members stay, otherwise a
# later departure could not be taken off the right counter.
HISTORY_DAYS = 90
BANNER_TABLE = "invite_banner"
LINKED, VANITY, BOT, UNKNOWN = "invite", "vanity", "bot", "unknown"
SETTINGS = {"min_account_days": 0, "log_bots": True, "log_unknown": True, "leave_enabled": False, "leave_message": None}
DEFAULTS = {
    "de": {"title": "Neues Mitglied",
           "message": "{user.mention} ist beigetreten, eingeladen von {inviter.mention}.\nEinladungen von {inviter.name}: {inviter.invites}",
           "vanity": "{user.mention} ist über die Server-URL beigetreten.",
           "bot": "Der Bot {user.mention} wurde hinzugefügt.",
           "unknown": "{user.mention} ist beigetreten. Die Einladung ließ sich nicht zuordnen.",
           "leave_title": "Mitglied hat den Server verlassen",
           "leave": "{user.name} hat den Server verlassen. Eingeladen von: {inviter.name}"},
    "en": {"title": "New member",
           "message": "{user.mention} joined, invited by {inviter.mention}.\nInvites by {inviter.name}: {inviter.invites}",
           "vanity": "{user.mention} joined through the server URL.",
           "bot": "The bot {user.mention} was added.",
           "unknown": "{user.mention} joined. The invite could not be identified.",
           "leave_title": "Member left the server",
           "leave": "{user.name} left the server. Invited by: {inviter.name}"},
}
NOBODY = {"de": {VANITY: "Server-URL", BOT: "Bot hinzugefügt", UNKNOWN: "Unbekannt"},
          "en": {VANITY: "Server URL", BOT: "Bot added", UNKNOWN: "Unknown"}}
TOKENS = ("{user.mention}", "{user.name}", "{user.tag}", "{user.id}", "{user.created_at}", "{inviter.mention}", "{inviter.name}",
          "{inviter.invites}", "{inviter.total}", "{invite.code}", "{invite.channel}", "{server.name}", "{server.member_count}")
log = logging.getLogger(__name__)


def _schema(db) -> None:
    db.execute("CREATE TABLE IF NOT EXISTS logging (guild_id INTEGER PRIMARY KEY, channel_id INTEGER)")
    db.execute("CREATE TABLE IF NOT EXISTS invite_settings (guild_id INTEGER PRIMARY KEY, config TEXT NOT NULL)")
    cards.banner_schema(db, BANNER_TABLE)
    db.execute("CREATE TABLE IF NOT EXISTS invite_joins (id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id INTEGER NOT NULL,"
               " member_id INTEGER NOT NULL, inviter_id INTEGER, code TEXT, channel_id INTEGER, source TEXT NOT NULL,"
               " credit TEXT NOT NULL DEFAULT 'none', joined_at INTEGER NOT NULL, left_at INTEGER,"
               " status TEXT NOT NULL DEFAULT 'open', error TEXT, UNIQUE(guild_id, member_id, joined_at))")
    db.execute("CREATE INDEX IF NOT EXISTS invite_joins_guild ON invite_joins(guild_id, joined_at)")


def connect(*, write=True):
    return cards.transaction(DB_PATH, _schema, "invite_joins", write=write)


def _counters(db, guild_id: int) -> str:
    """Every server has its own counter table since the first version."""
    table = f"invites_{int(guild_id)}"
    db.execute(f"CREATE TABLE IF NOT EXISTS {table} (user_id INTEGER PRIMARY KEY, total INTEGER DEFAULT 0,"
               " fake INTEGER DEFAULT 0, left INTEGER DEFAULT 0, rejoin INTEGER DEFAULT 0)")
    return table


# ── Settings ────────────────────────────────────────────────────────


def _clean(patch: dict) -> dict[str, Any]:
    result: dict[str, Any] = {}
    for key in ("log_bots", "log_unknown", "leave_enabled"):
        if key in patch:
            if type(patch[key]) is not bool:
                raise cards.CardError("Bitte einen Schalter mit An oder Aus senden.")
            result[key] = patch[key]
    if "min_account_days" in patch:
        if type(patch["min_account_days"]) is not int or not 0 <= patch["min_account_days"] <= 365:
            raise cards.CardError("Kontoalter: Bitte 0 bis 365 Tage angeben.")
        result["min_account_days"] = patch["min_account_days"]
    if "leave_message" in patch:
        result["leave_message"] = cards.clean({"message": patch["leave_message"]})["message"]
    return result


def _read(db, guild_id: int) -> dict[str, Any]:
    row = db.execute("SELECT config FROM invite_settings WHERE guild_id=?", (guild_id,)).fetchone()
    target = db.execute("SELECT channel_id FROM logging WHERE guild_id=?", (guild_id,)).fetchone()
    channel = str(target[0]) if target and target[0] else None
    try:
        raw = json.loads(row[0]) if row else {}
    except (ValueError, TypeError):
        raw = {}
    raw = raw if isinstance(raw, dict) else {}
    settings = dict(SETTINGS)
    for key in SETTINGS:
        if key in raw:
            try:
                settings.update(_clean({key: raw[key]}))
            except cards.CardError:
                pass
    banner = raw.get("banner")
    if not (isinstance(banner, dict) and banner.get("mode") in cards.MODES):
        # A log that already ran before banners existed stays as it was.
        banner = {"mode": "none" if channel else "cloudtix"}
    return {"card": cards.stored(raw.get("card")), **settings, "channel_id": channel,
            "banner": {"mode": banner["mode"], "url": str(banner.get("url") or "")}}


def load(guild_id: int) -> dict[str, Any]:
    with connect(write=False) as db:
        return {**_read(db, guild_id), "banner_image": cards.banner_info(db, BANNER_TABLE, guild_id)}


def merge(config: dict, patch: dict) -> tuple[dict, dict | None, bool]:
    result = {**config, "card": {**config["card"], **cards.clean(patch)}, **_clean(patch)}
    if "channel_id" in patch:
        channel = str(patch["channel_id"] or "")
        if channel and not channel.isdigit():
            raise cards.CardError("Bitte einen Kanal aus der Liste wählen.")
        result["channel_id"] = channel or None
    upload, remove = None, False
    if "banner" in patch:
        result["banner"], upload, remove = cards.clean_banner(patch["banner"])
    return result, upload, remove


def save(guild_id: int, patch: dict) -> dict[str, Any]:
    with connect() as db:
        before = _read(db, guild_id)
        banner_policy.check_own(guild_id, before["banner"], patch)
        config, upload, remove = merge(before, patch)
        if "banner" in patch:
            cards.save_banner(db, BANNER_TABLE, guild_id, config["banner"], upload, remove)
        # The choice is stored first: a new channel must not look like an old log.
        db.execute("INSERT OR REPLACE INTO invite_settings (guild_id, config) VALUES (?, ?)", (guild_id, json.dumps(
            {"card": config["card"], "banner": config["banner"], **{key: config[key] for key in SETTINGS}})))
        if "channel_id" in patch:
            db.execute("INSERT OR REPLACE INTO logging (guild_id, channel_id) VALUES (?, ?)",
                       (guild_id, int(config["channel_id"]) if config["channel_id"] else None))
        return {**config, "banner_image": cards.banner_info(db, BANNER_TABLE, guild_id)}


def banner_file(guild_id: int) -> dict | None:
    with connect(write=False) as db:
        return cards.banner_file(db, BANNER_TABLE, guild_id)


# ── Counters ────────────────────────────────────────────────────────


def _net(row) -> int:
    return row["total"] - row["fake"] - row["left"] - row["rejoin"]


def _count(db, table: str, user_id) -> dict[str, int]:
    row = db.execute(f"SELECT total,fake,left,rejoin FROM {table} WHERE user_id=?", (user_id,)).fetchone()
    counts = dict(zip(("total", "fake", "left", "rejoin"), (int(value or 0) for value in row or (0, 0, 0, 0))))
    return {**counts, "net": _net(counts)}


def counts(guild_id: int, user_id: int) -> dict[str, int]:
    with connect() as db:
        return _count(db, _counters(db, guild_id), user_id)


def leaderboard(guild_id: int, limit: int = 10) -> list[dict[str, int]]:
    table = f"invites_{int(guild_id)}"
    with connect(write=False) as db:
        if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (table,)).fetchone():
            return []
        rows = db.execute(f"SELECT user_id FROM {table} WHERE total>0 ORDER BY total-fake-left-rejoin DESC, total DESC, user_id LIMIT ?",
                          (limit,)).fetchall()
        return [{"user_id": row[0], **_count(db, table, row[0])} for row in rows]


def adjust(guild_id: int, user_id: int, *, add: int | None = None, total: int | None = None, reset=False) -> None:
    """Corrections by the server team. They never touch the other columns."""
    with connect() as db:
        table = _counters(db, guild_id)
        if reset:
            db.execute(f"DELETE FROM {table} WHERE user_id=?", (user_id,))
            return
        db.execute(f"INSERT OR IGNORE INTO {table} (user_id) VALUES (?)", (user_id,))
        if add is not None:
            db.execute(f"UPDATE {table} SET total=MAX(0,total+?) WHERE user_id=?", (add, user_id))
        else:
            db.execute(f"UPDATE {table} SET total=MAX(0,?) WHERE user_id=?", (total, user_id))


def _close(db, table: str, row, moment: int) -> None:
    """A departure takes one counted join off the person who invited."""
    identifier, inviter_id, credit = row
    db.execute("UPDATE invite_joins SET left_at=? WHERE id=?", (moment, identifier))
    if inviter_id and credit == "counted":
        db.execute(f"UPDATE {table} SET left=left+1 WHERE user_id=?", (inviter_id,))


def record_join(guild_id: int, member_id: int, joined_at: int, source: str, *, inviter_id: int | None = None,
                code: str | None = None, channel_id: int | None = None, young=False) -> dict[str, Any] | None:
    """The stored join with the inviter's counts, or None when it is already known."""
    with connect() as db:
        table = _counters(db, guild_id)
        if db.execute("SELECT 1 FROM invite_joins WHERE guild_id=? AND member_id=? AND joined_at=?",
                      (guild_id, member_id, joined_at)).fetchone():
            return None
        earlier = db.execute("SELECT id,inviter_id,credit FROM invite_joins WHERE guild_id=? AND member_id=? AND left_at IS NULL",
                             (guild_id, member_id)).fetchall()
        returning = db.execute("SELECT 1 FROM invite_joins WHERE guild_id=? AND member_id=?", (guild_id, member_id)).fetchone()
        for row in earlier:  # The departure happened while the bot was away.
            _close(db, table, row, joined_at)
        credit = "none"
        if inviter_id:
            credit = "rejoin" if returning else "fake" if young or inviter_id == member_id else "counted"
            db.execute(f"INSERT OR IGNORE INTO {table} (user_id) VALUES (?)", (inviter_id,))
            extra = f", {credit}={credit}+1" if credit in ("rejoin", "fake") else ""
            db.execute(f"UPDATE {table} SET total=total+1{extra} WHERE user_id=?", (inviter_id,))
        identifier = db.execute("INSERT INTO invite_joins (guild_id,member_id,inviter_id,code,channel_id,source,credit,joined_at)"
                                " VALUES (?,?,?,?,?,?,?,?)", (guild_id, member_id, inviter_id, code, channel_id, source, credit, joined_at)).lastrowid
        return {"id": identifier, "source": source, "credit": credit, "inviter_id": inviter_id, "code": code, "channel_id": channel_id,
                "counts": _count(db, table, inviter_id) if inviter_id else None}


def record_leave(guild_id: int, member_id: int, now: int | None = None) -> dict[str, Any] | None:
    with connect() as db:
        table = _counters(db, guild_id)
        row = db.execute("SELECT id,inviter_id,credit,code,channel_id,source FROM invite_joins WHERE guild_id=? AND member_id=?"
                         " AND left_at IS NULL ORDER BY id DESC", (guild_id, member_id)).fetchone()
        if not row:
            return None
        _close(db, table, tuple(row)[:3], int(time.time()) if now is None else now)
        return {"id": row[0], "inviter_id": row[1], "credit": row[2], "code": row[3], "channel_id": row[4], "source": row[5],
                "counts": _count(db, table, row[1]) if row[1] else None}


def finish(identifier: int, status: str, error: str | None = None) -> None:
    with connect() as db:
        db.execute("UPDATE invite_joins SET status=?, error=? WHERE id=?", (status, error, identifier))


def purge(now: int | None = None) -> int:
    with connect() as db:
        return db.execute("DELETE FROM invite_joins WHERE left_at<?",
                          ((int(time.time()) if now is None else now) - HISTORY_DAYS * 86400,)).rowcount


def history(guild_id: int, limit: int = 25, now: int | None = None) -> dict[str, Any]:
    now = int(time.time()) if now is None else now
    with connect(write=False) as db:
        rows = db.execute("SELECT id,member_id,inviter_id,code,channel_id,source,credit,joined_at,left_at,status,error FROM invite_joins"
                          " WHERE guild_id=? ORDER BY joined_at DESC, id DESC LIMIT ?", (guild_id, limit)).fetchall()
        recent = db.execute("SELECT source,joined_at,left_at FROM invite_joins WHERE guild_id=? AND joined_at>?",
                            (guild_id, now - 30 * 86400)).fetchall()
        first = db.execute("SELECT MIN(joined_at) FROM invite_joins WHERE guild_id=?", (guild_id,)).fetchone()[0]
        last = db.execute("SELECT error,joined_at FROM invite_joins WHERE guild_id=? AND status NOT IN ('open','quiet')"
                          " ORDER BY id DESC LIMIT 1", (guild_id,)).fetchone()
    days, sources = [0] * 30, {LINKED: 0, VANITY: 0, BOT: 0, UNKNOWN: 0}
    for source, moment, _ in recent:
        days[29 - min(29, max(0, (now - moment) // 86400))] += 1
        sources[source] = sources.get(source, 0) + 1
    return {
        "events": [dict(zip(("id", "member_id", "inviter_id", "code", "channel_id", "source", "credit", "at", "left_at", "status", "error"), row))
                   for row in rows],
        "days": days, "month": len(recent), "left": sum(bool(gone) for _, _, gone in recent), "sources": sources, "since": first,
        "last_error": {"code": last[0], "at": last[1]} if last and last[0] else None,
    }


# ── Which invite was used ───────────────────────────────────────────


@dataclass(frozen=True)
class Link:
    code: str
    uses: int
    max_uses: int
    inviter_id: int | None
    channel_id: int | None


def link(invite) -> Link:
    return Link(invite.code, invite.uses or 0, invite.max_uses or 0,
                getattr(invite.inviter, "id", None), getattr(invite.channel, "id", None))


class Tracker:
    """The last known use counts of one server."""

    def __init__(self):
        self.lock = asyncio.Lock()
        self.links: dict[str, Link] | None = None
        self.vanity: int | None = None
        self.gone: dict[str, tuple[Link, float]] = {}
        self.extra: list[tuple[Link, float]] = []

    def created(self, invite) -> None:
        if self.links is not None:
            self.links[invite.code] = link(invite)

    def deleted(self, code: str) -> None:
        # A single-use invite disappears right before its member arrives.
        known = (self.links or {}).pop(code, None)
        if known:
            self.gone[code] = (known, time.monotonic() + 15)

    def compare(self, after: dict[str, Link], vanity: int | None) -> tuple[str, Link | None]:
        now = time.monotonic()
        before, old_vanity = self.links, self.vanity
        self.links, self.vanity = after, vanity
        gone = {code: known for code, (known, until) in self.gone.items() if until > now}
        waiting = [known for known, until in self.extra if until > now]
        self.gone, self.extra = {}, []
        if before is None:
            return UNKNOWN, None
        used: list[Link] = []
        for code, current in after.items():
            growth = current.uses - (before[code].uses if code in before else 0)
            if growth > 0:
                used.append(current)
                # Several people joined together; the next ones are already on their way.
                self.extra += [(current, now + 10)] * min(growth - 1, 20)
        for code, known in {**before, **gone}.items():
            if code not in after and known.max_uses and known.uses + 1 >= known.max_uses:
                used.append(known)
        through_url = vanity is not None and old_vanity is not None and vanity > old_vanity
        if len(used) == 1 and not through_url:
            return LINKED, used[0]
        if through_url and not used:
            return VANITY, None
        if not used and len({known.code for known in waiting}) == 1:
            self.extra = [(known, now + 10) for known in waiting[1:]]
            return LINKED, waiting[0]
        return UNKNOWN, None


async def fetch(guild) -> tuple[dict[str, Link], int | None] | None:
    """Current counts, or None when Discord does not show them to the bot."""
    try:
        invites = {invite.code: link(invite) for invite in await guild.invites()}
    except discord.HTTPException:
        return None
    vanity = None
    if "VANITY_URL" in getattr(guild, "features", ()):
        try:
            found = await guild.vanity_invite()
            vanity = found.uses if found else None
        except discord.HTTPException:
            pass
    return invites, vanity


# ── Discord message ─────────────────────────────────────────────────


def defaults(guild_id: int, source: str = LINKED, *, leave=False) -> dict[str, str]:
    texts = DEFAULTS[guild_locale.language(guild_id)]
    if leave:
        return {"title": texts["leave_title"], "message": texts["leave"]}
    return {"title": texts["title"], "message": texts["message" if source == LINKED else source]}


def values(member, entry: dict) -> dict[str, str]:
    guild = member.guild
    found = cards.member_values(member)
    inviter = guild.get_member(entry["inviter_id"]) if entry["inviter_id"] else None
    nobody = NOBODY[guild_locale.language(guild.id)].get(entry["source"], "–")
    channel = entry.get("channel_id")
    numbers = entry.get("counts")
    name = discord.utils.escape_markdown(inviter.display_name) if inviter else str(entry["inviter_id"] or nobody)
    return {**found, "{inviter.mention}": f"<@{entry['inviter_id']}>" if entry["inviter_id"] else nobody, "{inviter.name}": name,
            "{inviter.id}": str(entry["inviter_id"] or "–"), "{inviter.invites}": str(numbers["net"]) if numbers else "–",
            "{inviter.total}": str(numbers["total"]) if numbers else "–", "{invite.code}": entry.get("code") or "–",
            "{invite.channel}": f"<#{channel}>" if channel else "–"}


async def announce(member, entry: dict, config: dict, image, *, leave=False, notify=True, channel_id=None) -> tuple[str, str | None, Any]:
    guild = member.guild
    target = channel_id or config["channel_id"]
    if not target or not leave and (entry["source"] == BOT and not config["log_bots"]
                                    or entry["source"] == UNKNOWN and not config["log_unknown"]):
        return "quiet", None, None
    problem = cards.channel_problem(guild, target)
    if problem:
        return "failed", problem, None
    card = config["card"]
    if leave:
        # A departure has its own wording and never notifies anybody.
        card = {**card, "message": config["leave_message"], "title": None, "ping": False, "ping_role": None}
    try:
        sent = await cards.send(guild.get_channel(int(target)), card, defaults(guild.id, entry["source"], leave=leave),
                                values(member, entry), member, config["banner"], image, notify=notify)
        return "sent", None, sent
    except Exception as failure:
        log.warning("Invite log failed in guild %s (%s)", guild.id, type(failure).__name__)
        return "failed", cards.error_code(failure), None


async def picture(guild_id: int, config: dict) -> dict | None:
    return await asyncio.to_thread(banner_file, guild_id) if config["banner"]["mode"] == "custom" else None


async def joined(member, tracker: Tracker) -> None:
    guild = member.guild
    source, used = BOT, None
    if not member.bot:
        async with tracker.lock:
            current = await fetch(guild)
            source, used = tracker.compare(*current) if current else (UNKNOWN, None)
    config = await asyncio.to_thread(load, guild.id)
    joined_at = int((member.joined_at or discord.utils.utcnow()).timestamp())
    age = (discord.utils.utcnow() - member.created_at).days
    entry = await asyncio.to_thread(
        record_join, guild.id, member.id, joined_at, source, inviter_id=used.inviter_id if used else None,
        code=used.code if used else None, channel_id=used.channel_id if used else None, young=age < config["min_account_days"])
    if entry is None:
        return
    status, error = "failed", "internal"
    try:
        status, error, _ = await announce(member, entry, config, await picture(guild.id, config))
    finally:
        await asyncio.to_thread(finish, entry["id"], status, error)


async def left(member) -> None:
    guild = member.guild
    entry = await asyncio.to_thread(record_leave, guild.id, member.id)
    config = await asyncio.to_thread(load, guild.id)
    if entry and config["leave_enabled"]:
        await announce(member, entry, config, await picture(guild.id, config), leave=True)


async def example(guild, member) -> dict[str, Any]:
    """For test messages: the person who asks appears as the inviter, with their real counts."""
    return {"source": LINKED, "inviter_id": member.id, "code": None, "channel_id": None,
            "counts": await asyncio.to_thread(counts, guild.id, member.id)}


async def overview(guild) -> dict[str, Any]:
    from utils.boost_service import _person
    config, past, top = await asyncio.gather(asyncio.to_thread(load, guild.id), asyncio.to_thread(history, guild.id),
                                             asyncio.to_thread(leaderboard, guild.id, 10))
    upload = config["banner"]["mode"] == "custom" and not config["banner"]["url"]
    cid, texts = config["channel_id"], DEFAULTS[guild_locale.language(guild.id)]
    keep = ("id", "code", "source", "credit", "at", "left_at", "status", "error")
    return {
        "version": 2, "guild_id": str(guild.id), "server": guild.name, "member_count": guild.member_count or 0, "language": guild_locale.language(guild.id),
        "channel_id": cid, "card": config["card"], **{key: config[key] for key in SETTINGS},
        "channel": {"id": cid, "name": getattr(guild.get_channel(int(cid)), "name", None),
                    "problem": cards.channel_problem(guild, cid, files=upload)} if cid else None,
        "ping_problem": cards.role_problem(guild, config["card"]["ping_role"]) if config["card"]["ping_role"] else None,
        "can_track": guild.me.guild_permissions.manage_guild,
        "banner": {**config["banner"], "image": config["banner_image"]}, "advertising": await banner_policy.visible(guild.id), "own_banner_allowed": await asyncio.to_thread(banner_policy.own_allowed, guild.id),
        "defaults": {key: texts[key] for key in ("title", "message", "leave_title", "leave")}, "tokens": list(TOKENS),
        "stats": {key: past[key] for key in ("days", "month", "left", "sources", "since", "last_error")},
        "events": [{**{key: event[key] for key in keep}, "person": _person(guild, event["member_id"]),
                    "inviter": _person(guild, event["inviter_id"]) if event["inviter_id"] else None} for event in past["events"]],
        "leaders": [{"person": _person(guild, row["user_id"]), **{key: row[key] for key in ("total", "fake", "left", "rejoin", "net")}} for row in top],
        "history_days": HISTORY_DAYS,
    }
