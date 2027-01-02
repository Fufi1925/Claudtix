"""Statistic channels for connected AIs, in the vocabulary of utils/ai_dashboard.py.

ai_dashboard checks session, server and Manage Server first. Every change then
passes the same limits and checks as in the dashboard.
"""
from __future__ import annotations

import hashlib

from fastapi import HTTPException

from utils import guild_modules, server_stats_service as service, server_stats_store as store

PATCH = {"name", "new_name", "type", "role", "roles", "exclude_roles", "match", "people", "emoji", "enabled", "channel", "remove"}
SPECS = ("statistics", "stat_styles", "stat_order", "stat_channels", "stat_interval")
OPTIONS = ("interval", "number_format", "on_deleted", "auto_repair", "sync_order")
FIELDS = {
    **dict.fromkeys(store.LOCAL_KINDS, "bool"), "enabled": "bool", "category": "discord_category", "styles": "stat_styles",
    "statistics": "statistics", "role_counters": "statistics", "use_channels": "stat_channels", "order": "stat_order",
    "interval": "stat_interval", "number_format": ["plain", "grouped", "short"], "on_deleted": ["recreate", "disable"],
    "auto_repair": "bool", "sync_order": "bool",
}
HELP = {
    "about": "Server stats are locked voice channels whose name shows a live number. true creates the channel, false deletes only that managed channel",
    "counters": {"humans": "members without bots", "bots": "bots", "boosts": "server boosts", "online": "online members, Premium",
                 "roles": "roles, Premium", "channels": "channels, Premium"},
    "statistics": "Custom statistics, 3 without Premium and 13 with it (read shows slots). List of patches {name, type, roles, exclude_roles, match, people, emoji, enabled, channel, new_name, remove}. "
                  "An unknown name creates one. remove true deletes it. Entries above the limit stay saved and are paused",
    "types": {"members": "members, filter by roles and people", "online": "online members, Premium", "voice": "members in voice channels right now",
              "joined": "joined in the last 24 hours", "emojis": "custom emojis", "stickers": "stickers"},
    "roles": "Names or IDs. match any counts members with one of them, all needs every role. exclude_roles are not counted. people: humans, bots or all",
    "names": "The number follows the name. A name with {count} or {percent} is the whole pattern, for example \"{count} of {total} members\". Also {server}. Regular emoji only",
    "category": "name or ID of an existing Discord category. New counters are created there and existing ones move there once. null moves them out of any category",
    "channel": "Empty voice channel to use instead of a new one, null for a channel made by CloudTIX. Members can no longer join it. It is handed back later, never deleted. "
               "For built-in counters use_channels {counter: channel or null}",
    "styles": "Premium. {counter: {name, emoji}} changes a built-in counter, null resets it",
    "order": "Counter keys and statistic names from top to bottom. The first entries keep their place if Premium ends",
    "interval": "Shortest time between two renames in minutes: 0 as soon as Discord allows (two renames in ten minutes), 10, 15, 30, 60 or 360",
    "number_format": "plain 12345, grouped 12,345, short 12.3K",
    "on_deleted": "recreate makes a deleted channel again, disable switches the statistic off",
    "role_counters": "Former name of statistics, still accepted",
}


def check(condition, message, status=400):
    if not condition:
        raise HTTPException(status, "Dashboard: " + message)


def valid(spec, value) -> bool:
    name = lambda item: isinstance(item, str) and 0 < len(item.strip()) <= 100  # noqa: E731
    if spec == "stat_interval":
        return type(value) is int and value in store.INTERVALS
    if spec == "stat_styles":
        return isinstance(value, dict) and bool(value)
    if spec == "stat_order":
        return isinstance(value, list) and 1 <= len(value) <= 40 and all(map(name, value))
    if spec == "stat_channels":
        return isinstance(value, dict) and bool(value) and not value.keys() - set(store.LOCAL_KINDS) and all(item is None or name(item) for item in value.values())
    if not isinstance(value, list) or not 1 <= len(value) <= store.STORED_CUSTOM_COUNTERS:
        return False
    for row in value:
        if not isinstance(row, dict) or row.keys() - PATCH or not name(row.get("name")):
            return False
        if any(key in row and type(row[key]) is not bool for key in ("enabled", "remove")) or any(key in row and not isinstance(row[key], str) for key in ("new_name", "emoji")):
            return False
        if row.get("type", "members") not in store.SOURCES or row.get("people", "all") not in store.PEOPLE or row.get("match", "any") not in store.MATCHES:
            return False
        if any(key in row and not (isinstance(row[key], list) and len(row[key]) <= store.MAX_FILTER_ROLES and all(map(name, row[key]))) for key in ("roles", "exclude_roles")):
            return False
        if "role" in row and not name(row["role"]) or row.get("channel") is not None and not name(row["channel"]):
            return False
    return True


def normalise(changes: dict) -> dict:
    """Assistants with an older tool description still say role_counters."""
    if "role_counters" not in changes:
        return changes
    check("statistics" not in changes, "Use statistics only")
    return {"statistics" if key == "role_counters" else key: value for key, value in changes.items()}


async def state(guild) -> dict:
    """Saved settings in the same words that change them."""
    data = await store.load(guild.id)
    settings, adopted = data["settings"], data["adopted"]
    category = store.category_of(guild, settings, data["custom"])
    names = lambda ids: [getattr(guild.get_role(i), "name", None) or str(i) for i in ids]  # noqa: E731
    own = lambda channel_id: str(channel_id) if channel_id in adopted else None  # noqa: E731
    rows = [{"id": row["id"], "name": row["name"], "emoji": row["emoji"], "type": row["source"], "roles": names(row["roles"]), "role_ids": [str(i) for i in row["roles"]],
             "exclude_roles": names(row["exclude"]), "exclude_role_ids": [str(i) for i in row["exclude"]], "match": row["match"], "people": row["people"],
             "enabled": row["enabled"], "channel_id": own(row["channel_id"])} for row in data["custom"]]
    keys = [(kind, kind) for kind in store.LOCAL_KINDS] + [(f"custom:{row['id']}",) * 2 for row in rows]
    return {
        **{kind: settings[f"{kind}_enabled"] for kind in store.LOCAL_KINDS}, "category": category.name if category else None, "category_id": str(category.id) if category else None,
        "styles": {kind: {"name": style["name"], "emoji": style["emoji"]} for kind, style in data["styles"].items() if kind in store.LOCAL_KINDS},
        "statistics": sorted(rows, key=lambda row: row["id"]), "use_channels": {kind: own(settings[f"{kind}_channel_id"]) for kind in store.LOCAL_KINDS if own(settings[f"{kind}_channel_id"])},
        "order": service.in_order(keys, data["options"]["order"]), **{key: data["options"][key] for key in OPTIONS},
    }


async def snapshot(bot, guild, member) -> dict:
    info = await service.overview(bot, guild, str(member.id))
    enabled = await guild_modules.get_enabled(guild.id, "server-stats")
    visible = lambda row: row["channel_id"] and guild.get_channel(int(row["channel_id"])) and guild.get_channel(int(row["channel_id"])).permissions_for(member).view_channel  # noqa: E731
    return {
        **await state(guild), "premium": info["premium"], "slots": info["slots"], "counts": {kind: info["counts"][kind] for kind in store.LOCAL_KINDS},
        "live": [{"statistic": row["name"], "state": row["state"], "value": row["value"], "channel": row["channel_name"] if visible(row) else None,
                  "problem": service.PROBLEMS[row["problem"]][2] if row["problem"] else None} for row in info["stats"] if row["enabled"]],
        "warnings": [issue["text"][1] for issue in info["issues"]], "enabled": enabled, "module_enabled": enabled,
    }


def _role(guild, value: str):
    from api.routes.dashboard_ai import _unique
    role = guild.get_role(int(value if value.isdecimal() and len(value) >= 17 else _unique(guild.roles, value)))
    check(role and not role.is_default(), "Unknown role", 422)
    return role


def _channel(guild, member, value):
    from api.routes.dashboard_ai import _unique
    if value is None:
        return None
    usable = [channel for channel in guild.voice_channels if channel.permissions_for(member).view_channel and channel.permissions_for(member).manage_channels]
    found = value if value.isdecimal() and len(value) >= 17 else _unique(usable, value)
    check(any(str(channel.id) == found for channel in usable), "Voice channel not found", 422)
    return found


def _statistics(guild, member, rows: list[dict], patches: list[dict]) -> list[dict]:
    from api.routes.dashboard_ai import _normal
    rows, touched = [dict(row) for row in rows], set()
    for patch in patches:
        name = patch["name"]
        check(_normal(name) and _normal(name) not in touched, "Use each statistic name once")
        touched.add(_normal(name))
        hits = [row for row in rows if row["name"] == name.strip()] or [row for row in rows if _normal(row["name"]) == _normal(name)]
        check(len(hits) <= 1, "Statistic name is ambiguous", 422)
        if "remove" in patch:
            check(patch["remove"] is True and patch.keys() == {"name", "remove"} and hits, "Remove an existing statistic by name alone")
            rows.remove(hits[0])
            continue
        if hits:
            row = hits[0]
        else:
            check(patch.keys() & {"type", "role", "roles"} and "new_name" not in patch, "Unknown statistic. Send type or roles to create it")
            key = "ai-" + hashlib.sha256(name.strip().encode()).hexdigest()[:16]
            while any(row["id"] == key for row in rows):
                key += "x"
            row = {"id": key, "name": name, "emoji": "", "type": "members", "roles": [], "role_ids": [], "exclude_roles": [], "exclude_role_ids": [],
                   "match": "any", "people": "humans", "enabled": True, "channel_id": None}
            rows.append(row)
        if "role" in patch:
            check("roles" not in patch, "Use roles only")
            patch = {**patch, "roles": [patch["role"]]}
        for key, ids in (("roles", "role_ids"), ("exclude_roles", "exclude_role_ids")):
            if key in patch:
                found = list({role.id: role for role in (_role(guild, value) for value in patch[key])}.values())
                row[key], row[ids] = [role.name for role in found], [str(role.id) for role in found]
        row.update({key: patch[key] for key in ("type", "match", "people", "emoji", "enabled") if key in patch})
        row["name"] = patch.get("new_name", row["name"])
        if "channel" in patch:
            row["channel_id"] = _channel(guild, member, patch["channel"])
    try:
        for row in rows:
            entry = store.clean_custom(_entry(row))
            row.update(name=entry["name"], emoji=entry["emoji"], match=entry["match"], people=entry["people"])
            if not entry["roles"]:
                row.update(roles=[], role_ids=[])
            if not entry["exclude"]:
                row.update(exclude_roles=[], exclude_role_ids=[])
    except ValueError:
        check(False, "Invalid statistic. Use a short name, a regular emoji and up to ten roles per filter")
    return sorted(rows, key=lambda row: row["id"])


def _entry(row: dict) -> dict:
    return {"id": row["id"], "name": row["name"], "emoji": row["emoji"], "source": row["type"], "roles": row["role_ids"], "exclude": row["exclude_role_ids"],
            "match": row["match"], "people": row["people"], "enabled": row["enabled"]}


def resolve(guild, member, saved: dict, changes: dict):
    """The complete result of a patch, so an approval shows exactly what will be saved."""
    from api.routes.dashboard_ai import _normal
    from utils.ai_dashboard import discord_category
    result, home = dict(changes), None
    if changes.get("category") is not None:
        home = discord_category(guild, member, changes["category"])
        check(home is not None, "Discord category not found", 422)
        result["category"] = home.name
    if "styles" in changes:
        try:
            styles = store.normalize_styles(changes["styles"], store.LOCAL_KINDS)
        except ValueError:
            check(False, "Invalid styles. Use counter names with a short name and a regular emoji")
        result["styles"] = {key: value for key, value in {**saved["styles"], **styles}.items() if value is not None}
    if "statistics" in changes:
        result["statistics"] = _statistics(guild, member, saved["statistics"], changes["statistics"])
    if "use_channels" in changes:
        wishes = {kind: _channel(guild, member, value) for kind, value in changes["use_channels"].items()}
        result["use_channels"] = {kind: value for kind, value in {**saved["use_channels"], **wishes}.items() if value}
    if "order" in changes:
        rows = result.get("statistics", saved["statistics"])
        keys = [*store.LOCAL_KINDS, *(f"custom:{row['id']}" for row in rows)]
        found = []
        for wanted in changes["order"]:
            hits = [wanted] if wanted in keys else [f"custom:{row['id']}" for row in rows if _normal(row["name"]) == _normal(wanted)]
            check(len(hits) == 1, "Unknown statistic in order", 422)
            found += hits
        check(len(set(found)) == len(found), "Use each statistic once in order")
        rest = [key for key in saved["order"] if key in keys and key not in found]
        result["order"] = found + rest + [key for key in keys if key not in found and key not in rest]
    return result, home


async def prepare(guild, member, op: dict) -> None:
    saved = await state(guild)
    op["request"] = op["changes"].copy()
    op["changes"], home = resolve(guild, member, saved, op["request"])
    op["category_id"] = str(home.id) if home else None
    if "statistics" in op["changes"]:
        left = {row["id"] for row in op["changes"]["statistics"]}
        gone = [row["name"] for row in saved["statistics"] if row["id"] not in left]
        if gone:
            op["message"] = "Removes statistics: " + ", ".join(gone)


async def apply(bot, guild, member, op: dict) -> dict:
    check(member.guild_permissions.manage_channels, "Manage Channels required", 403)
    saved = await state(guild)
    # Names, roles and counters may have changed since approval.
    desired, home = resolve(guild, member, saved, op["request"])
    check(desired == op["changes"] and (str(home.id) if home else None) == op["category_id"], "Statistics changed. Refresh first", 409)
    body: dict = {f"{kind}_enabled": desired[kind] for kind in store.LOCAL_KINDS if kind in desired}
    if "category" in desired:
        body["category_id"] = op["category_id"]
    if "styles" in desired:
        body["counter_styles"] = {**{key: None for key in saved["styles"] if key not in desired["styles"]}, **desired["styles"]}
    channels = {}
    if "use_channels" in desired:
        old, new = saved["use_channels"], desired["use_channels"]
        channels = {kind: new.get(kind) for kind in {*old, *new} if new.get(kind) != old.get(kind)}
    if "statistics" in desired:
        body["custom_counters"] = [_entry(row) for row in desired["statistics"]]
        before = {row["id"]: row["channel_id"] for row in saved["statistics"]}
        channels |= {f"custom:{row['id']}": row["channel_id"] for row in desired["statistics"] if row["channel_id"] != before.get(row["id"])}
    if channels:
        body["channels"] = channels
    if "order" in desired:
        body["order"] = desired["order"]
    options = {key: desired[key] for key in OPTIONS if key in desired}
    if options:
        body["options"] = options
    if desired.get("enabled") is not None:
        await guild_modules.set_enabled(guild.id, "server-stats", desired["enabled"])
    if not body:
        return {}
    try:
        outcome = await service.change(bot, guild, body, str(member.id))
    except service.StatsError as error:
        check(False, error.en, error.status)
    warning = outcome.get("unmoved") or outcome.get("errors")
    return {"warning": "Saved, but some channels could not be created, moved or renamed. Read warnings and live"} if warning else {}
