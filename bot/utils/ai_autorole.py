"""Auto roles for connected AIs, in the vocabulary of utils/ai_dashboard.py.

ai_dashboard checks session, server and Manage Server first. Every change
passes the same rules as in the dashboard.
"""
from __future__ import annotations

from fastapi import HTTPException

from utils import autorole_service as service, autorole_store as store, guild_modules

SPECS = ("auto_roles", "auto_people", "auto_channel")
FIELDS = {
    "enabled": "bool", "humans": "auto_roles", "bots": "auto_roles", "humans_enabled": "bool", "bots_enabled": "bool",
    "delay": [0, store.MAX_DELAY], "min_account_days": [0, store.MAX_AGE], "wait_for_rules": "bool", "exempt_members": "auto_people",
    "log_channel": "auto_channel", "log_given": "bool", "log_failed": "bool", "retry": "bool",
}
HELP = {
    "about": "Roles that new members (humans) and new bots (bots) receive when they join. Members who are already there are not changed",
    "humans": f"Complete list of role names or IDs, up to {store.MAX_ROLES}, [] clears it. Same for bots. humans_enabled and bots_enabled pause one group and keep its list",
    "delay": "Seconds between joining and the roles", "min_account_days": "Younger accounts receive no role. Never applies to bots",
    "wait_for_rules": "true waits until somebody accepted the server rules in Discord", "exempt_members": "Complete list of names or IDs that receive nothing",
    "log_channel": "Text channel name or ID, null for none. log_given and log_failed choose what is reported", "retry": "true tries again when Discord itself had a problem",
}


def check(condition, message, status=400):
    if not condition:
        raise HTTPException(status, "Auto roles: " + message)


def valid(spec, value) -> bool:
    names = lambda item: isinstance(item, str) and 0 < len(item.strip()) <= 100
    if spec == "auto_channel":
        return value is None or names(value)
    # Lists from before the limit may shrink step by step, the store decides.
    return isinstance(value, list) and len(value) <= (10 if spec == "auto_roles" else store.MAX_EXEMPT) and all(map(names, value))


def _find(options, name):
    from api.routes.dashboard_ai import _unique
    if name.isdecimal() and len(name) >= 17:
        check(any(str(item.id) == name for item in options), "Unknown ID " + name, 422)
        return name
    return _unique(options, name)


def resolve(guild, member, spec, value):
    """Names become IDs, so the approval shows exactly what will be saved."""
    if spec == "auto_people":
        return list(dict.fromkeys(_find(guild.members, item) for item in value))
    if spec == "auto_roles":
        return [_find([role for role in guild.roles if not role.is_default()], item) for item in value]
    if value is None:
        return None
    from utils.ai_dashboard import channel_for
    channel_id = _find([channel for channel in guild.text_channels if channel.permissions_for(member).view_channel], value)
    channel_for(guild, member, channel_id, send=True)
    return channel_id


async def snapshot(bot, guild) -> dict:
    info = await service.overview(bot, guild)
    settings, enabled = info["settings"], await guild_modules.get_enabled(guild.id, "autorole")
    warnings = [] if info["can_manage"] else ["The bot needs Manage Roles"]
    warnings += [f"{role['name'] or role['id']}: {service.PROBLEMS[role['problem']][1]}" for group in store.GROUPS for role in info["roles"][group]
                 if role["problem"] and role["problem"] != "no_manage_roles"]
    return {
        **{group: info[group] for group in store.GROUPS}, "roles": info["roles"], "max_roles": store.MAX_ROLES,
        **{key: settings[key] for key in ("humans_enabled", "bots_enabled", "delay", "min_account_days", "wait_for_rules", "log_given", "log_failed", "retry")},
        "exempt_members": settings["exempt_users"], "log_channel": settings["log_channel_id"], "log_channel_name": (info["log_channel"] or {}).get("name"),
        "waiting": info["waiting"], "given_30_days": info["history"]["given"], "failed_30_days": info["history"]["failed"], "warnings": warnings,
        "enabled": enabled, "module_enabled": enabled,
    }


async def apply(bot, guild, member, data: dict) -> None:
    patch = {{"exempt_members": "exempt_users", "log_channel": "log_channel_id"}.get(key, key): value for key, value in data.items() if key != "enabled"}
    if not patch:
        return
    if patch.keys() & set(store.GROUPS):
        check(member.guild_permissions.manage_roles, "Manage Roles required", 403)
        check(not any((role := guild.get_role(int(item))) and role.permissions.administrator for group in store.GROUPS for item in patch.get(group, ())),
              "Administrator roles cannot be given automatically", 403)
    try:
        await service.save(bot, guild, member, patch)
    except store.AutoroleError as error:
        raise HTTPException(403 if error.code in ("role_actor", "role_power") else 400, "Auto roles: " + error.en) from error
