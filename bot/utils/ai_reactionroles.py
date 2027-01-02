"""Role panels for connected AIs, in the vocabulary of utils/ai_dashboard.py.

ai_dashboard checks session, server and Manage Server first. Every change
passes the same rules as in the dashboard.
"""
from __future__ import annotations

import asyncio

from fastapi import HTTPException

from utils import guild_modules, reaction_role_service as service, reaction_role_store as store

SPECS = ("role_panels",)
FIELDS = {"enabled": "bool", "dm_enabled": "bool", "panels": "role_panels"}
CARD = {"title": "title", "text": "message", "footer": "footer", "color": "color", "image": "image", "thumbnail": "thumbnail", "embed": "embed"}
PLAIN = ("kind", "name", "enabled", "mode", "max_roles", "removable")
PATCH = {"panel", "channel", "message_link", "roles", "required_roles", "blocked_roles", "remove", "resend", *CARD, *PLAIN}
ROLE = {"role", "emoji", "label", "description", "style"}
HELP = {
    "about": "Panels are messages where members pick their own roles. Saving a panel posts or edits its message at once, so there is no separate send step",
    "panels": "List of up to 5 patches. Without panel a new one is created and needs channel and roles. With panel (id, name or title from read) only the sent fields change. "
              "remove true deletes the panel and its message, members keep their roles. resend true posts a deleted message again",
    "kind": "button, menu or reaction. message_link adds reactions to an existing message instead of posting one",
    "roles": "Complete list of {role, emoji, label, description, style}. Reactions need one emoji each and allow 20 roles, buttons and menus 25. style 1 to 4 colours buttons",
    "mode": "multi or single. single replaces the former role. max_roles limits multi, 0 for no limit",
    "required_roles": "Names or IDs, one of them is enough to use the panel. blocked_roles excludes",
    "removable": "false keeps the role when the reaction is removed or the button is clicked again",
    "text": "null restores the default text. title null restores the default title, an empty string hides it. {panel.roles} lists the roles",
    "dm_enabled": "Direct message after a reaction. Buttons and menus always answer privately",
}


def check(condition, message, status=400):
    if not condition:
        raise HTTPException(status, "Role panels: " + message)


def valid(spec, value) -> bool:
    names = lambda item: isinstance(item, str) and 0 < len(item.strip()) <= 200
    if not isinstance(value, list) or not 1 <= len(value) <= 5:
        return False
    for row in value:
        if not isinstance(row, dict) or not row or row.keys() - PATCH:
            return False
        if any(key in row and not names(row[key]) for key in ("panel", "channel", "message_link")):
            return False
        if any(key in row and type(row[key]) is not bool for key in ("enabled", "removable", "remove", "resend", "embed")):
            return False
        if "panel" not in row and ("roles" not in row or not ("channel" in row) ^ ("message_link" in row) or "remove" in row or "resend" in row):
            return False
        if any("@everyone" in str(row.get(key)) or "@here" in str(row.get(key)) for key in CARD):
            return False
        for key in ("required_roles", "blocked_roles"):
            if key in row and not (isinstance(row[key], list) and len(row[key]) <= store.MAX_GATES and all(map(names, row[key]))):
                return False
        if "roles" in row and not (isinstance(row["roles"], list) and 1 <= len(row["roles"]) <= 25 and all(
                isinstance(item, dict) and not item.keys() - ROLE and names(item.get("role")) for item in row["roles"])):
            return False
    targets = [row["panel"] for row in value if "panel" in row]
    return len(set(targets)) == len(targets)


def _find(options, name):
    from api.routes.dashboard_ai import _unique
    if name.isdecimal() and len(name) >= 17:
        check(any(str(item.id) == name for item in options), "Unknown ID " + name, 422)
        return name
    return _unique(options, name)


def _title(panel) -> str:
    return panel["name"] or panel["card"]["title"] or ""


async def resolve(guild, member, value) -> list[dict]:
    """Names become IDs, so the approval shows exactly what will be saved."""
    from utils.ai_dashboard import channel_for
    saved = await asyncio.to_thread(store.panels, guild.id)
    roles = [role for role in guild.roles if not role.is_default()]
    result = []
    for row in value:
        row = dict(row)
        if "panel" in row:
            wanted = row["panel"].strip()
            hits = [panel for panel in saved if panel["panel_id"] == wanted] or [panel for panel in saved if _title(panel).casefold() == wanted.casefold()]
            check(len(hits) == 1, "Select one panel by its id from read", 404 if not hits else 422)
            row["panel"] = hits[0]["panel_id"]
        if "channel" in row:
            row["channel"] = _find([channel for channel in guild.text_channels if channel.permissions_for(member).view_channel], row["channel"])
            channel_for(guild, member, row["channel"], send=True)
        if "message_link" in row:
            try:
                channel_id, _ = service.parse_link(guild, row["message_link"])
            except store.PanelError as error:
                raise HTTPException(400, "Role panels: " + error.en) from error
            channel_for(guild, member, str(channel_id))
        if "roles" in row:
            row["roles"] = [{**item, "role": _find(roles, item["role"])} for item in row["roles"]]
        for key in ("required_roles", "blocked_roles"):
            if key in row:
                row[key] = [_find(roles, item) for item in row[key]]
        result.append(row)
    return result


def _patch(guild, row) -> dict:
    patch = {key: row[key] for key in (*PLAIN, "required_roles", "blocked_roles") if key in row}
    card = {target: row[key] for key, target in CARD.items() if key in row}
    if card:
        patch["card"] = card
    if "roles" in row:
        patch["roles"] = [{"role_id": item["role"], **{key: item[key] for key in ("emoji", "label", "description", "style") if key in item}} for item in row["roles"]]
    if "channel" in row:
        patch["channel_id"] = row["channel"]
    if "message_link" in row:
        channel_id, message_id = service.parse_link(guild, row["message_link"])
        patch |= {"kind": "reaction", "own": False, "channel_id": str(channel_id), "message_id": str(message_id)}
    return patch


async def snapshot(bot, guild) -> dict:
    try:
        info = await service.overview(bot, guild)
    except store.PanelError as error:
        raise HTTPException(503, "Role panels: " + error.en) from error
    enabled = await guild_modules.get_enabled(guild.id, "reactionroles")
    return {
        "panels": [{
            **{key: panel[key] for key in ("id", "kind", "name", "enabled", "mode", "max_roles", "required_roles", "blocked_roles", "removable", "url")},
            **{key: panel["card"][source] for key, source in CARD.items()}, "channel": panel["channel_id"], "channel_name": panel["channel_name"],
            "own_message": panel["own"],
            "roles": [{"role": row["role_id"], "role_name": row["name"], "members": row["members"], "problem": row["problem"],
                       **{key: row[key] for key in ("emoji", "label", "description", "style")}} for row in panel["roles"]],
            "problems": [service.PROBLEMS[code][1] for code in panel["problems"]],
        } for panel in info["panels"]],
        "max_panels": info["max_panels"], "default_messages": info["defaults"], "dm_enabled": info["dm_enabled"],
        "warnings": [] if info["can_manage"] else ["The bot needs Manage Roles"], "enabled": enabled, "module_enabled": enabled,
    }


async def apply(bot, guild, member, data: dict) -> None:
    """Check every patch first, then post. Discord errors stop at the failing panel."""
    rows = data.get("panels") or []
    try:
        worker = service.engine(bot)
        if rows:
            check(member.guild_permissions.manage_roles, "Manage Roles required", 403)
            check(not any((role := guild.get_role(int(item["role"]))) and role.permissions.administrator for row in rows for item in row.get("roles", ())),
                  "Administrator roles cannot be offered in a panel", 403)
        for row in rows:
            before = await asyncio.to_thread(store.get, guild.id, row["panel"]) if "panel" in row else None
            store.merge(before, _patch(guild, row))
        for row in rows:
            if row.get("remove"):
                await worker.delete(guild, row["panel"])
                continue
            patch = _patch(guild, row)
            if patch:
                row["panel"] = (await worker.save(guild, member, patch, row.get("panel")))["panel_id"]
            if row.get("resend"):
                await worker.resend(guild, row["panel"])
        if "dm_enabled" in data:
            await asyncio.to_thread(store.set_dm, guild.id, data["dm_enabled"])
    except store.PanelError as error:
        raise HTTPException(403 if error.code in ("role_actor", "role_power") else 400, "Role panels: " + error.en) from error


def verified(changes: dict, saved: dict) -> bool:
    """Whether the stored state really contains every requested change."""
    panels = {panel["id"]: panel for panel in saved["panels"]}
    for row in changes.get("panels") or ():
        panel = panels.get(row.get("panel"))
        if row.get("remove"):
            if panel:
                return False
            continue
        if panel is None or any(key in row and panel[key] != row[key] for key in (*PLAIN, "required_roles", "blocked_roles", "channel")):
            return False
        if "roles" in row and [item["role"] for item in row["roles"]] != [item["role"] for item in panel["roles"]]:
            return False
    return all(saved[key] == changes[key] for key in ("dm_enabled", "enabled") if key in changes)
