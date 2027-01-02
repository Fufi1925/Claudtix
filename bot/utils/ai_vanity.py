"""Vanity roles for connected AIs, in the vocabulary of utils/ai_dashboard.py.

ai_dashboard checks session, server and Manage Server first. Every change
passes the same rules as in the dashboard.
"""
from __future__ import annotations

import asyncio

from fastapi import HTTPException

from utils import boost_service, community_cards as cards, guild_modules, vanity_service as service, vanity_store as store

LOGS = {"granted_message": "granted", "removed_message": "removed"}
RULE_FIELDS = {"text", "new_text", "role", "log_channel", "enabled", "match", "remove", "take_back_roles"}
SPECS = ("vanity_rules", "vanity_log", "vanity_people", "vanity_roles")
FIELDS = {
    "enabled": "bool", "rules": "vanity_rules", "granted_message": "vanity_log", "removed_message": "vanity_log",
    "log_granted": "bool", "log_removed": "bool", "exempt_roles": "vanity_roles", "exempt_members": "vanity_people",
    "remove_after": [0, store.MAX_DELAY], "restore": "bool",
}
HELP = {
    "about": "Members with a text such as .gg/server in their Discord status receive a role. Offline and invisible members are never changed",
    "rules": "List of patches {text, role, log_channel, enabled, match, new_text, remove, take_back_roles}. An unknown text with role creates a rule. "
             "match invite needs an invite link, text also accepts the bare word. log_channel null for none. remove true deletes the rule, "
             "take_back_roles true also collects the roles it gave",
    "granted_message": "Patch of the log message {title, message, footer, color, image, thumbnail, embed, ping, ping_role, autodel}. null restores the default. Same for removed_message",
    "remove_after": "Minutes the text has to be gone before the role is taken",
    "restore": "true gives the role again after somebody took it away by hand",
    "exempt_roles": "Complete list of names or IDs, [] clears it. Same for exempt_members",
    "placeholders": list(service.TOKENS),
}


def check(condition, message, status=400):
    if not condition:
        raise HTTPException(status, "Vanity roles: " + message)


def valid(spec, value) -> bool:
    names = lambda item: isinstance(item, str) and 0 < len(item.strip()) <= 100
    if spec in ("vanity_people", "vanity_roles"):
        return isinstance(value, list) and len(value) <= store.MAX_EXEMPT and all(map(names, value))
    if spec == "vanity_log":
        if value is None:
            return True
        if not isinstance(value, dict) or not value or value.keys() - cards.CARD.keys():
            return False
        try:
            cards.clean({key: item for key, item in value.items() if key != "ping_role"})
        except cards.CardError:
            return False
        return "@everyone" not in str(value) and "@here" not in str(value) and (value.get("ping_role") is None or names(value["ping_role"]))
    if not isinstance(value, list) or not 1 <= len(value) <= store.MAX_RULES:
        return False
    for row in value:
        if not isinstance(row, dict) or row.keys() - RULE_FIELDS or not names(row.get("text")):
            return False
        if any(key in row and type(row[key]) is not bool for key in ("enabled", "remove", "take_back_roles")):
            return False
        if row.get("match", "text") not in store.MATCHES or any(key in row and not names(row[key]) for key in ("role", "new_text")):
            return False
        if row.get("log_channel") is not None and not names(row["log_channel"]):
            return False
    return len({store.normalise_trigger(row["text"]) for row in value}) == len(value)


def _find(options, name):
    from api.routes.dashboard_ai import _unique
    return name if name.isdecimal() and len(name) >= 17 else _unique(options, name)


def resolve(guild, member, spec, value):
    """Names become IDs, so the approval shows exactly what will be saved."""
    roles = [role for role in guild.roles if not role.is_default()]
    if spec == "vanity_people":
        return list(dict.fromkeys(_find(guild.members, item) for item in value))
    if spec == "vanity_roles":
        return list(dict.fromkeys(_find(roles, item) for item in value))
    if spec == "vanity_log":
        if value and value.get("ping_role"):
            value = {**value, "ping_role": _find(roles, value["ping_role"])}
            role = guild.get_role(int(value["ping_role"]))
            check(role is not None and (role.mentionable or member.guild_permissions.mention_everyone), "Mention permission required", 403)
        return value
    from utils.ai_dashboard import channel_for
    result = []
    for row in value:
        row = {**row, "text": store.normalise_trigger(row["text"])}
        check(row["text"], "Text is empty")
        if "role" in row:
            row["role"] = _find(roles, row["role"])
        if row.get("log_channel"):
            row["log_channel"] = _find([c for c in guild.text_channels if c.permissions_for(member).view_channel], row["log_channel"])
            channel_for(guild, member, row["log_channel"], send=True)
        result.append(row)
    return result


async def snapshot(bot, guild) -> dict:
    info = await service.overview(bot, guild)
    settings = info["settings"]
    return {
        "rules": [{"text": rule["display"], "role": rule["role_name"], "role_id": rule["role_id"], "enabled": rule["enabled"], "match": rule["match"],
                   "log_channel": rule["log_channel_name"], "log_channel_id": rule["log_channel_id"], "members": rule["holders"],
                   "given_total": rule["granted_total"], "problem": service.PROBLEMS.get(rule["problem"], (None, rule["problem"]))[1], "log_problem": rule["log_problem"]} for rule in info["setups"]],
        "granted_message": info["cards"]["granted"], "removed_message": info["cards"]["removed"], "default_messages": info["defaults"],
        "log_granted": settings["log_granted"], "log_removed": settings["log_removed"], "remove_after": settings["remove_after"], "restore": settings["restore"],
        "exempt_roles": settings["exempt_roles"], "exempt_members": settings["exempt_users"], "stats": info["stats"], "recent": info["events"][:10],
        "warnings": [] if info["presence_intent"] else ["The bot cannot see statuses. The operator has to enable the presence intent"],
        "enabled": await guild_modules.get_enabled(guild.id, "vanityroles"), "module_enabled": await guild_modules.get_enabled(guild.id, "vanityroles"),
    }


async def apply(bot, guild, member, data: dict) -> None:
    """Check everything first, then save. One wrong rule changes nothing."""
    rules = {rule["vanity"]: rule for rule in await asyncio.to_thread(store.list_rules, guild.id)}
    for row in data.get("rules") or ():
        before = rules.get(row["text"])
        if row.get("remove"):
            check(before, "Unknown rule " + row["text"], 404)
            continue
        check(before or "role" in row, "A new rule needs a role")
        if "role" in row and (not before or str(before["role_id"]) != row["role"]):
            check(member.guild_permissions.manage_roles, "Manage Roles required", 403)
            role = guild.get_role(int(row["role"]))
            problem = service.role_problem(guild, role) or boost_service.grant_problem(guild, member, role)
            check(not problem, service.PROBLEMS[problem][1] if problem else "", 403)
    settings = {{"exempt_members": "exempt_users"}.get(key, key): data[key] for key in
                ("log_granted", "log_removed", "remove_after", "restore", "exempt_roles", "exempt_members") if key in data}
    settings |= {kind: dict(cards.CARD) if data[key] is None else data[key] for key, kind in LOGS.items() if key in data}
    try:
        store.clean_settings(settings)
        for row in data.get("rules") or ():
            if row.get("remove"):
                await asyncio.to_thread(store.end_rule, guild.id, row["text"], take_back=row.get("take_back_roles") is True)
                continue
            patch = {key: row[key] for key in ("enabled", "match") if key in row}
            if "role" in row:
                patch["role_id"] = int(row["role"])
            if "log_channel" in row:
                patch["log_channel_id"] = int(row["log_channel"]) if row["log_channel"] else None
            await asyncio.to_thread(store.save_rule, guild.id, row.get("new_text") or row["text"], patch, previous=row["text"] if row["text"] in rules else None)
        if settings:
            await asyncio.to_thread(store.save_settings, guild.id, settings)
    except store.VanityError as error:
        raise HTTPException(400, "Vanity roles: " + error.en) from error
    await service.changed(bot, guild, check_members=True)


def verified(changes: dict, saved: dict) -> bool:
    """Whether the stored state really contains every requested change."""
    rules = {store.normalise_trigger(rule["text"]): rule for rule in saved["rules"]}
    for row in changes.get("rules") or ():
        rule = rules.get(store.normalise_trigger(row.get("new_text") or row["text"]))
        if row.get("remove"):
            if rule:
                return False
            continue
        if rule is None or any(key in row and row[key] != rule[key] for key in ("enabled", "match")):
            return False
        if "role" in row and row["role"] != rule["role_id"] or "log_channel" in row and (row["log_channel"] or None) != rule["log_channel_id"]:
            return False
    for key in LOGS:
        if key in changes and any(saved[key][name] != value for name, value in (cards.CARD if changes[key] is None else cards.clean(changes[key])).items()):
            return False
    return all(saved[key] == value for key, value in changes.items() if key != "rules" and key not in LOGS)
