"""Technische Support-Informationen zu einer Person und ihrem betroffenen Server.

Quelle sind nur Daten, die der Bot ohnehin sieht: Mitgliedschaft, Discord-Rechte
und CloudTIX-Einstellungen. Server ohne Verwaltungsrechte der Person kommen nicht
vor. Fehlerprotokolle bleiben beim Team; `prompt_facts` gibt der KI nur Angaben,
die die Person ueber ihren eigenen Server selbst sehen darf.
"""
from __future__ import annotations

import asyncio
import time

from utils import bot_permissions, dashboard_authority, guild_modules, support_ai_knowledge as knowledge
from utils.official_server import OFFICIAL_SUPPORT_GUILD_ID

RELEVANT = {
    "administrator": "Administrator", "manage_guild": "Server verwalten", "manage_roles": "Rollen verwalten", "manage_channels": "Kanäle verwalten",
    "manage_messages": "Nachrichten verwalten", "manage_webhooks": "Webhooks verwalten", "manage_nicknames": "Nicknames verwalten", "ban_members": "Mitglieder bannen",
    "kick_members": "Mitglieder kicken", "moderate_members": "Mitglieder im Timeout", "view_audit_log": "Audit-Log einsehen", "move_members": "Mitglieder verschieben",
    "connect": "Verbinden", "speak": "Sprechen", "view_channel": "Kanal ansehen", "send_messages": "Nachrichten senden", "embed_links": "Links einbetten",
    "attach_files": "Dateien anhängen", "add_reactions": "Reaktionen hinzufügen", "read_message_history": "Nachrichtenverlauf anzeigen",
}
BY_LABEL = {label: key for key, label in RELEVANT.items()}
USER_RIGHTS = ("administrator", "manage_guild", "manage_roles", "manage_channels", "manage_messages", "ban_members", "kick_members", "moderate_members", "manage_nicknames", "view_audit_log")
AUTHORITY = {"owner": "Inhaber", "administrator": "Administrator", "manage_guild": "Server verwalten"}


def stamp(value) -> int:
    return int(value.timestamp()) if value else 0


def person(guild, user_id: int, fallback=None) -> dict:
    member = guild.get_member(int(user_id)) or fallback
    if member is None:
        return {"id": str(user_id), "name": "", "display_name": "", "avatar": "", "created_at": 0, "joined_at": 0, "present": False}
    avatar = getattr(getattr(member, "display_avatar", None), "url", "")
    return {"id": str(member.id), "name": str(getattr(member, "name", member)), "display_name": str(getattr(member, "display_name", "")), "avatar": str(avatar),
            "created_at": stamp(getattr(member, "created_at", None)), "joined_at": stamp(getattr(member, "joined_at", None)), "present": guild.get_member(int(user_id)) is not None}


def servers(bot, user_id: int) -> list[dict]:
    """Nur Server mit CloudTIX, die diese Person tatsaechlich verwaltet."""
    found = []
    for guild in bot.guilds:
        level = dashboard_authority.guild_authority(bot, str(user_id), guild.id)
        if not level or guild.id == OFFICIAL_SUPPORT_GUILD_ID and level != "owner":
            continue
        member = guild.get_member(int(user_id))
        rights = getattr(member, "guild_permissions", None)
        found.append({"id": str(guild.id), "name": guild.name, "icon": str(guild.icon.url) if getattr(guild, "icon", None) else "", "members": guild.member_count or 0,
                      "authority": level, "authority_label": AUTHORITY[level], "owner": level == "owner", "administrator": level in ("owner", "administrator"),
                      "permissions": [RELEVANT[key] for key in USER_RIGHTS if level == "owner" or getattr(rights, key, False)]})
    order = {"owner": 0, "administrator": 1, "manage_guild": 2}
    return sorted(found, key=lambda item: (order[item["authority"]], item["name"].casefold()))[:25]


def _features(version: str = "") -> dict[str, dict]:
    index = knowledge.ready(version)
    if index is None:
        return {}
    return {row["module"]: row for row in index.entries.values() if row["kind"] == "feature" and row["audience"] == "public"}


def _guild_errors(guild_id: int) -> list[dict]:
    from utils import support_operations
    support_operations.ensure()
    with support_operations._connect() as db:
        rows = db.execute("SELECT error_id,feature,error_type,count,last_seen,status FROM support_errors WHERE guild_id=? AND last_seen>? ORDER BY last_seen DESC LIMIT 6",
                          (str(guild_id), int(time.time()) - 7 * 86400)).fetchall()
    return [dict(row) for row in rows]


async def diagnose(bot, server_id: int, *, deep: bool = False) -> dict | None:
    guild = bot.get_guild(int(server_id))
    if guild is None:
        return None
    from api.routes.guilds import get_module_status
    from utils import feature_gates, support_operations

    async def safe(coroutine, fallback):
        try:
            async with asyncio.timeout(12):
                return await coroutine
        except Exception:
            return fallback
    status, errors = await asyncio.gather(safe(get_module_status(guild.id, bot), None), safe(asyncio.to_thread(_guild_errors, guild.id), []))
    states = await safe(guild_modules.get_states(guild.id), {})
    me = guild.me
    administrator = bot_permissions.administrator(guild)
    features, causes = _features(), []
    known = {item["key"]: item for item in (status or {}).get("modules", [])}
    modules = []
    for key, enabled in sorted(states.items()):
        row, item = features.get(key), known.get(key)
        needs = [BY_LABEL[label] for label in (row or {}).get("permissions", []) if label in BY_LABEL]
        missing = [RELEVANT[name] for name in needs if not bot_permissions.allows(guild, name)]
        configured = item["configured"] if item else None
        modules.append({"key": key, "name": row["title"] if row else key, "enabled": bool(enabled), "configured": configured, "missing": missing, "path": row["path"] if row else ""})
        if missing and enabled and configured:
            causes.append({"severity": "high", "module": key, "area": row["title"] if row else key, "problem": "Dem Bot fehlt: " + ", ".join(missing), "solution": "Bot-Rolle in den Servereinstellungen ergänzen."})
    missing_rights = [RELEVANT[name] for name in ("view_channel", "send_messages", "embed_links", "read_message_history", "manage_roles", "manage_channels", "manage_messages") if not bot_permissions.allows(guild, name)]
    above = [role for role in guild.roles if me is not None and role != guild.default_role and not role.managed and role >= me.top_role]
    if above:
        causes.append({"severity": "medium", "module": "", "area": "Rollenhierarchie", "problem": f"{len(above)} Rollen stehen auf oder über der Bot-Rolle.", "solution": "Bot-Rolle über alle Rollen ziehen, die der Bot vergeben oder moderieren soll."})
    if missing_rights:
        causes.append({"severity": "high", "module": "", "area": "Bot-Berechtigungen", "problem": "Serverweit fehlt: " + ", ".join(missing_rights), "solution": "Bot-Rolle ergänzen oder den Bot erneut einladen."})
    for error in errors:
        if error["status"] != "resolved":
            causes.append({"severity": "high", "module": "", "area": f"Technischer Fehler {error['error_id']}", "problem": f"{error['feature']}: {error['error_type']}, {error['count']} Mal", "solution": "In der Owner-Konsole prüfen."})
    if deep:
        report = await safe(support_operations.diagnose_guild(guild), {"findings": []})
        have = {item["area"] for item in causes}
        causes += [{"module": "", **{key: str(item[key])[:400] for key in ("severity", "area", "problem", "solution")}} for item in report["findings"] if item["area"] not in have][:15]
    rank = {"critical": 0, "high": 1, "medium": 2, "low": 3}
    premium = feature_gates.is_premium_guild(guild.id)
    return {"id": str(guild.id), "name": guild.name, "icon": str(guild.icon.url) if getattr(guild, "icon", None) else "", "bot_present": True, "bot_ready": bool(getattr(bot, "is_ready", lambda: True)()),
            "bot_joined_at": stamp(getattr(me, "joined_at", None)), "bot_administrator": administrator, "bot_missing": missing_rights, "roles_above_bot": len(above), "premium": premium,
            "prefix": (status or {}).get("prefix", ""), "modules": modules, "errors": errors, "causes": sorted(causes, key=lambda item: rank.get(item["severity"], 3)), "deep": deep}


def dashboard_areas(server: dict) -> dict:
    """Bereiche, die diese Person im Dashboard ihres Servers oeffnen kann."""
    names = sorted({row["title"] for row in _features().values() if row["path"]})
    restricted = [] if server["owner"] else ["Dashboard-Zugriff verwalten"]
    return {"level": server["authority_label"], "areas": [name for name in names if server["owner"] or name != "Dashboard-Zugriff"], "restricted": restricted}


async def collect(bot, guild, user_id: int, *, server_id: str = "", deep: bool = False, member=None) -> dict:
    available = servers(bot, user_id)
    chosen = next((item for item in available if item["id"] == str(server_id or "")), None)
    if chosen is None and len(available) == 1:
        chosen = available[0]
    result = {"user": person(guild, user_id, member), "servers": available, "server_id": chosen["id"] if chosen else "", "server": None, "dashboard": None, "collected_at": int(time.time())}
    if chosen:
        result["server"] = await diagnose(bot, int(chosen["id"]), deep=deep)
        result["dashboard"] = dashboard_areas(chosen)
    return result


def prompt_facts(snapshot: dict | None, wanted: set[str]) -> str:
    """Angaben fuer die KI. Keine Fehlernummern, Protokolle oder fremden Server."""
    if not snapshot:
        return ""
    lines = []
    server = snapshot.get("server")
    count = len(snapshot.get("servers", []))
    if not count:
        return "Die Person verwaltet keinen Server, auf dem CloudTIX installiert ist."
    if not server:
        return f"Die Person verwaltet {count} Server mit CloudTIX und hat noch keinen ausgewählt."
    own = next((item for item in snapshot["servers"] if item["id"] == server["id"]), {})
    lines.append(f"Betroffener Server: {server['name'][:80]}. Die Person ist dort: {own.get('authority_label', 'unbekannt')}.")
    lines.append("CloudTIX hat dort Administrator." if server["bot_administrator"] else "CloudTIX fehlen dort serverweit: " + (", ".join(server["bot_missing"]) or "keine der Grundrechte") + ".")
    if server["roles_above_bot"]:
        lines.append(f"{server['roles_above_bot']} Rollen stehen auf oder über der Bot-Rolle. Diese Rollen und ihre Mitglieder kann der Bot nicht verwalten.")
    lines.append("Premium ist auf dem Server aktiv." if server["premium"] else "Premium ist auf dem Server nicht aktiv.")
    if server.get("prefix"):
        lines.append(f"Präfix: {server['prefix'][:10]}")
    for item in server["modules"]:
        if item["key"] in wanted:
            state = "eingeschaltet" if item["enabled"] else "AUSGESCHALTET"
            detail = "" if item["configured"] is None else (", eingerichtet" if item["configured"] else ", noch nicht eingerichtet")
            lines.append(f"Bereich {item['name']}: {state}{detail}" + (f", dem Bot fehlen dafür {', '.join(item['missing'])}" if item["missing"] else "") + ".")
    if any(error["status"] != "resolved" for error in server.get("errors", [])):
        lines.append("Auf diesem Server wurde kürzlich ein technischer Fehler des Bots erfasst. Das kann nur das Team prüfen.")
    return "\n".join(lines)


def has_problem(snapshot: dict | None, wanted: set[str]) -> bool:
    server = (snapshot or {}).get("server")
    return bool(server and any(item["key"] in wanted and (not item["enabled"] or item["missing"] or item["configured"] is False) for item in server["modules"]))
