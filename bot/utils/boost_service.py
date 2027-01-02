"""Server boosts: settings, history, announcements and reward roles.

Discord reports a boost in up to two ways: the member's ``premium_since``
appears, and a system message arrives if the server shows them. A second boost
by the same person only creates the system message. ``record`` joins both
reports in one transaction, so every boost is announced exactly once.

Storage functions are synchronous; callers use asyncio.to_thread.
"""
from __future__ import annotations

import asyncio
import json
import logging
import time
from typing import Any

import discord

from utils import banner_policy, community_cards as cards, guild_locale

DB_PATH = "db/boost.db"
HISTORY_DAYS = 180
MAX_CHANNELS, MAX_ROLES = 10, 25
# Both reports of one boost arrive within seconds.
SAME_BOOST = 120
# The new boost count follows the member update a moment later.
COUNT_DELAY = 2.0
BANNER_TABLE = "boost_banner"
OLD_DEFAULT = "{user.mention} just boosted {server.name}! 🎉"
LEVELS = (2, 7, 14)
DEFAULTS = {
    "de": {"title": "Neuer Server-Boost",
           "message": "{user.mention} hat den Server geboostet. Danke!\nBoosts: {server.boost_count}, {server.boost_level}"},
    "en": {"title": "New server boost",
           "message": "{user.mention} boosted the server. Thank you!\nBoosts: {server.boost_count}, {server.boost_level}"},
}
TOKENS = ("{user.mention}", "{user.name}", "{user.tag}", "{user.id}", "{user.created_at}", "{user.joined_at}",
          "{user.top_role}", "{user.boosted_at}", "{server.name}", "{server.boost_count}", "{server.boost_level}",
          "{server.member_count}", "{server.owner}")
log = logging.getLogger(__name__)


def _schema(db) -> None:
    db.execute("CREATE TABLE IF NOT EXISTS boost_config (guild_id INTEGER PRIMARY KEY, config TEXT NOT NULL)")
    cards.banner_schema(db, BANNER_TABLE)
    db.execute("CREATE TABLE IF NOT EXISTS boost_events (id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id INTEGER NOT NULL,"
               " user_id INTEGER NOT NULL, kind TEXT NOT NULL, amount INTEGER NOT NULL DEFAULT 1, since INTEGER,"
               " message_id INTEGER, total INTEGER, created_at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'open', error TEXT)")
    db.execute("CREATE INDEX IF NOT EXISTS boost_events_guild ON boost_events(guild_id, created_at)")


def connect(*, write=True):
    return cards.transaction(DB_PATH, _schema, "boost_events", write=write)


# ── Settings ────────────────────────────────────────────────────────


def _ids(values, limit) -> list[str]:
    return list(dict.fromkeys(str(v) for v in values or [] if str(v).isdigit()))[:limit]


def _read(db, guild_id: int) -> tuple[dict[str, Any], dict]:
    row = db.execute("SELECT config FROM boost_config WHERE guild_id=?", (guild_id,)).fetchone()
    try:
        raw = json.loads(row[0]) if row else {}
    except (ValueError, TypeError):
        raw = {}
    raw = raw if isinstance(raw, dict) else {}
    boost = raw.get("boost") if isinstance(raw.get("boost"), dict) else {}
    roles = raw.get("boost_roles") if isinstance(raw.get("boost_roles"), dict) else {}
    card = cards.stored(boost)
    if card["message"] == OLD_DEFAULT:
        card["message"] = None
    config = {"card": card, "channels": _ids(boost.get("channel"), MAX_CHANNELS), "roles": _ids(roles.get("roles"), MAX_ROLES),
              "remove_roles": roles.get("remove", True) is not False}
    banner = raw.get("banner")
    if isinstance(banner, dict) and banner.get("mode") in cards.MODES:
        config["banner"] = {"mode": banner["mode"], "url": str(banner.get("url") or "")}
    else:
        # A server set up before banners existed keeps its message as it was.
        used = config["channels"] or card != cards.CARD
        config["banner"] = {"mode": "none" if used else "cloudtix", "url": ""}
    return config, raw


def load(guild_id: int) -> dict[str, Any]:
    with connect(write=False) as db:
        config, _ = _read(db, guild_id)
        config["banner_image"] = cards.banner_info(db, BANNER_TABLE, guild_id)
        return config


def merge(config: dict, patch: dict) -> tuple[dict, dict | None, bool]:
    """Apply one checked change to a copy. Used for saving and for previews."""
    result = {**config, "card": {**config["card"], **cards.clean(patch)}}
    for key, limit in (("channels", MAX_CHANNELS), ("roles", MAX_ROLES)):
        if key in patch:
            values = patch[key]
            if not isinstance(values, list) or any(not str(v).isdigit() for v in values):
                raise cards.CardError("Bitte Kanäle und Rollen aus der Liste wählen.")
            if len(set(map(str, values))) > limit:
                raise cards.CardError(f"Höchstens {limit} Einträge sind möglich.")
            result[key] = _ids(values, limit)
    if "remove_roles" in patch:
        if type(patch["remove_roles"]) is not bool:
            raise cards.CardError("Bitte einen Schalter mit An oder Aus senden.")
        result["remove_roles"] = patch["remove_roles"]
    upload, remove = None, False
    if "banner" in patch:
        result["banner"], upload, remove = cards.clean_banner(patch["banner"])
    return result, upload, remove


def save(guild_id: int, patch: dict) -> dict[str, Any]:
    """Only the sent fields change. The former keys stay readable for older versions."""
    with connect() as db:
        config, raw = _read(db, guild_id)
        banner_policy.check_own(guild_id, config["banner"], patch)
        config, upload, remove = merge(config, patch)
        if "banner" in patch:
            cards.save_banner(db, BANNER_TABLE, guild_id, config["banner"], upload, remove)
        raw["boost"] = {**config["card"], "channel": [int(c) for c in config["channels"]]}
        raw["boost_roles"] = {"roles": [int(r) for r in config["roles"]], "remove": config["remove_roles"]}
        raw["banner"] = config["banner"]
        db.execute("INSERT OR REPLACE INTO boost_config (guild_id, config) VALUES (?, ?)", (guild_id, json.dumps(raw)))
        config["banner_image"] = cards.banner_info(db, BANNER_TABLE, guild_id)
        return config


def banner_file(guild_id: int) -> dict | None:
    with connect(write=False) as db:
        return cards.banner_file(db, BANNER_TABLE, guild_id)


# ── History ─────────────────────────────────────────────────────────


def record(guild_id: int, user_id: int, *, since: int | None = None, message_id: int | None = None,
           amount: int = 1, total: int = 0, now: int | None = None) -> int | None:
    """The new entry, or None when this boost is already known."""
    now = int(time.time()) if now is None else now
    with connect() as db:
        if message_id is not None:
            if db.execute("SELECT 1 FROM boost_events WHERE guild_id=? AND message_id=?", (guild_id, message_id)).fetchone():
                return None
            twin = db.execute("SELECT id FROM boost_events WHERE guild_id=? AND user_id=? AND kind='boost' AND message_id IS NULL"
                              " AND created_at>=? ORDER BY id DESC", (guild_id, user_id, now - SAME_BOOST)).fetchone()
            if twin:
                db.execute("UPDATE boost_events SET message_id=?, amount=? WHERE id=?", (message_id, amount, twin[0]))
                return None
        else:
            if db.execute("SELECT 1 FROM boost_events WHERE guild_id=? AND user_id=? AND kind='boost' AND since=?",
                          (guild_id, user_id, since)).fetchone():
                return None
            twin = db.execute("SELECT id FROM boost_events WHERE guild_id=? AND user_id=? AND kind='boost' AND since IS NULL"
                              " AND created_at>=? ORDER BY id", (guild_id, user_id, now - SAME_BOOST)).fetchone()
            if twin:
                db.execute("UPDATE boost_events SET since=? WHERE id=?", (since, twin[0]))
                return None
        return db.execute("INSERT INTO boost_events (guild_id,user_id,kind,amount,since,message_id,total,created_at)"
                          " VALUES (?,?,'boost',?,?,?,?,?)",
                          (guild_id, user_id, amount, since, message_id, total, now)).lastrowid


def record_end(guild_id: int, user_id: int, since: int, *, total: int = 0, now: int | None = None) -> bool:
    with connect() as db:
        if db.execute("SELECT 1 FROM boost_events WHERE guild_id=? AND user_id=? AND kind='ended' AND since=?",
                      (guild_id, user_id, since)).fetchone():
            return False
        db.execute("INSERT INTO boost_events (guild_id,user_id,kind,since,total,created_at,status) VALUES (?,?,'ended',?,?,?,'quiet')",
                   (guild_id, user_id, since, total, int(time.time()) if now is None else now))
        return True


def finish(event_id: int, status: str, error: str | None = None) -> None:
    with connect() as db:
        db.execute("UPDATE boost_events SET status=?, error=? WHERE id=?", (status, error, event_id))


def purge(now: int | None = None) -> int:
    with connect() as db:
        return db.execute("DELETE FROM boost_events WHERE created_at<?",
                          ((int(time.time()) if now is None else now) - HISTORY_DAYS * 86400,)).rowcount


def history(guild_id: int, limit: int = 25, now: int | None = None) -> dict[str, Any]:
    now = int(time.time()) if now is None else now
    with connect(write=False) as db:
        rows = db.execute("SELECT id,user_id,kind,amount,total,created_at,status,error FROM boost_events WHERE guild_id=?"
                          " ORDER BY created_at DESC, id DESC LIMIT ?", (guild_id, limit)).fetchall()
        recent = db.execute("SELECT kind,amount,created_at FROM boost_events WHERE guild_id=? AND created_at>?",
                            (guild_id, now - 30 * 86400)).fetchall()
        first = db.execute("SELECT MIN(created_at) FROM boost_events WHERE guild_id=?", (guild_id,)).fetchone()[0]
        failed = db.execute("SELECT error,created_at FROM boost_events WHERE guild_id=? AND kind='boost' AND status<>'open'"
                            " ORDER BY id DESC LIMIT 1", (guild_id,)).fetchone()
    days = [0] * 30
    for kind, amount, moment in recent:
        if kind == "boost":
            days[29 - min(29, max(0, (now - moment) // 86400))] += amount
    return {
        "events": [dict(zip(("id", "user_id", "kind", "amount", "total", "at", "status", "error"), row)) for row in rows],
        "days": days, "month": sum(days), "ended": sum(kind == "ended" for kind, _, _ in recent), "since": first,
        "last_error": {"code": failed[0], "at": failed[1]} if failed and failed[0] else None,
    }


# ── Discord ─────────────────────────────────────────────────────────


def defaults(guild_id: int) -> dict[str, str]:
    return DEFAULTS[guild_locale.language(guild_id)]


def values(member) -> dict[str, str]:
    since = getattr(member, "premium_since", None)
    return {**cards.member_values(member), "{user.boosted_at}": f"<t:{int(since.timestamp())}:D>" if since else "–",
            "{user.is_booster}": str(bool(since)), "{user.is_mobile}": "–"}


async def announce(guild, member, config, image, *, channels=None, notify=True) -> tuple[str, str | None, Any]:
    """Send to every chosen channel. One broken channel does not stop the others."""
    sent, error = None, None
    wanted = config["channels"] if channels is None else channels
    for channel_id in wanted:
        problem = cards.channel_problem(guild, channel_id)
        if problem:
            error = problem
            continue
        try:
            sent = await cards.send(guild.get_channel(int(channel_id)), config["card"], defaults(guild.id), values(member),
                                    member, config["banner"], image, notify=notify)
        except Exception as failure:
            error = cards.error_code(failure)
            log.warning("Boost message failed in guild %s (%s)", guild.id, type(failure).__name__)
    if not wanted:
        return "quiet", None, None
    return ("sent" if sent and not error else "partial" if sent else "failed"), error, sent


def reward_problem(guild, role) -> str | None:
    if role is None:
        return "role_missing"
    if not guild.me.guild_permissions.manage_roles:
        return "no_manage_roles"
    if role.managed or role.is_default():
        return "role_managed"
    return "role_high" if role >= guild.me.top_role else None


_POWERFUL = discord.Permissions(
    administrator=True, manage_guild=True, manage_roles=True, manage_channels=True, manage_webhooks=True, ban_members=True,
    kick_members=True, moderate_members=True, manage_messages=True, mention_everyone=True)


def grant_problem(guild, actor, role) -> str | None:
    """Nobody may use the reward to hand out more than they hold themselves."""
    if actor is not None and actor.id == guild.owner_id:
        return None
    if actor is None:
        # Support staff without a seat on this server.
        return "role_power" if role.permissions.value & _POWERFUL.value else None
    if role >= actor.top_role:
        return "role_actor"
    return None if actor.guild_permissions.administrator or not role.permissions.value & _POWERFUL.value & ~actor.guild_permissions.value else "role_power"


def reward_text(problem: str, name: str = "") -> str:
    return {
        "role_missing": "Die Rolle gibt es nicht mehr.",
        "no_manage_roles": "Dem Bot fehlt „Rollen verwalten“.",
        "role_managed": f"@{name} gehört einer Integration und kann nicht vergeben werden.",
        "role_high": f"@{name} steht über der Bot-Rolle. Schiebe die Bot-Rolle in Discord darüber.",
        "role_actor": f"@{name} steht über deiner höchsten Rolle.",
        "role_power": f"@{name} hat Rechte, die du selbst nicht hast.",
    }[problem]


async def set_roles(member, config, *, give: bool) -> str | None:
    """Give or take the reward roles the bot is able to manage."""
    guild, error, chosen = member.guild, None, []
    held = {role.id for role in member.roles}
    for role_id in config["roles"]:
        role = guild.get_role(int(role_id))
        problem = reward_problem(guild, role)
        if problem:
            error = problem
        elif (role.id in held) != give:
            chosen.append(role)
    if chosen:
        try:
            if give:
                await member.add_roles(*chosen, reason="CloudTIX · Server-Boost")
            else:
                await member.remove_roles(*chosen, reason="CloudTIX · Boost beendet")
        except discord.HTTPException as failure:
            error = cards.error_code(failure)
    return error


_syncing: dict[int, asyncio.Task] = {}


def sync_roles(guild) -> None:
    """Hand the reward roles to everyone who already boosts. Gentle, one run per server."""
    old = _syncing.get(guild.id)
    if old and not old.done():
        old.cancel()

    async def run():
        config = await asyncio.to_thread(load, guild.id)
        for member in list(guild.premium_subscribers) if config["roles"] else ():
            await set_roles(member, config, give=True)
            await asyncio.sleep(0.5)

    task = asyncio.create_task(run(), name=f"boost-roles-{guild.id}")
    _syncing[guild.id] = task
    task.add_done_callback(lambda done: _syncing.pop(guild.id, None) if _syncing.get(guild.id) is done else None)


async def boosted(member, **report) -> None:
    """One report from Discord. Does nothing if the boost is already known."""
    guild = member.guild
    event_id = await asyncio.to_thread(record, guild.id, member.id, total=guild.premium_subscription_count or 0, **report)
    if event_id is None:
        return
    status, error = "failed", "internal"
    try:
        await asyncio.sleep(COUNT_DELAY)
        config = await asyncio.to_thread(load, guild.id)
        image = await asyncio.to_thread(banner_file, guild.id) if config["banner"]["mode"] == "custom" else None
        trouble = await set_roles(member, config, give=True)
        status, error, _ = await announce(guild, member, config, image)
        error = error or trouble
    finally:
        await asyncio.to_thread(finish, event_id, status, error)


async def ended(member, since: int) -> None:
    guild = member.guild
    if not await asyncio.to_thread(record_end, guild.id, member.id, since, total=guild.premium_subscription_count or 0):
        return
    config = await asyncio.to_thread(load, guild.id)
    if config["remove_roles"]:
        await set_roles(member, config, give=False)


async def overview(guild) -> dict[str, Any]:
    """Everything the dashboard and connected AIs show. Only measured values."""
    config, past = await asyncio.gather(asyncio.to_thread(load, guild.id), asyncio.to_thread(history, guild.id))
    person = lambda user_id: _person(guild, user_id)
    upload = config["banner"]["mode"] == "custom" and not config["banner"]["url"]
    count, boosters = guild.premium_subscription_count or 0, list(guild.premium_subscribers)
    goal = next((value for value in LEVELS if count < value), None)
    permissions = guild.me.guild_permissions
    return {
        "version": 2, "guild_id": str(guild.id), "server": guild.name, "member_count": guild.member_count or 0, "language": guild_locale.language(guild.id),
        "boost": {**config["card"], "channel": config["channels"]},
        "channels": [{"id": cid, "name": getattr(guild.get_channel(int(cid)), "name", None),
                      "problem": cards.channel_problem(guild, cid, files=upload)} for cid in config["channels"]],
        "roles": config["roles"], "remove_roles": config["remove_roles"],
        "roles_info": [{"id": rid, "name": getattr(guild.get_role(int(rid)), "name", None),
                        "problem": reward_problem(guild, guild.get_role(int(rid)))} for rid in config["roles"]],
        "ping_problem": cards.role_problem(guild, config["card"]["ping_role"]) if config["card"]["ping_role"] else None,
        "manage_roles": permissions.manage_roles,
        "banner": {**config["banner"], "image": config["banner_image"]}, "advertising": await banner_policy.visible(guild.id), "own_banner_allowed": await asyncio.to_thread(banner_policy.own_allowed, guild.id),
        "defaults": defaults(guild.id), "tokens": list(TOKENS),
        "boost_count": count, "boost_level": guild.premium_tier, "next_level": goal,
        "boosters_total": len(boosters),
        "boosters": [{**person(m.id), "since": int(m.premium_since.timestamp()) if getattr(m, "premium_since", None) else None}
                     for m in sorted(boosters, key=lambda m: getattr(m, "premium_since", None) or discord.utils.utcnow())[:60]],
        "stats": {key: past[key] for key in ("days", "month", "ended", "since", "last_error")},
        "events": [{**{k: v for k, v in event.items() if k != "user_id"}, "person": person(event["user_id"])} for event in past["events"]],
        "history_days": HISTORY_DAYS,
    }


def _person(guild, user_id) -> dict[str, Any]:
    member = guild.get_member(int(user_id)) if user_id else None
    return {"id": str(user_id), "name": member.display_name if member else None,
            "avatar": str(member.display_avatar.url) if member else None}
