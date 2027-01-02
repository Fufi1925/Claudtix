"""Rules and checks of Anti-Nuke. Dashboard, commands and connected AIs use these.

Anti-Nuke protects a server from its own administrators. Whoever may manage the
server can therefore make the protection stronger, but only the owner and the
people the owner trusts can make it weaker. Otherwise the attacker would simply
switch it off first.
"""
from __future__ import annotations

import asyncio
import json
from typing import Any

import discord

from utils import antinuke_store as store, feature_audit, guild_locale, guild_modules, guild_owner, nuke_alert, nuke_guard
from utils.antinuke_engine import TEAM, team_role
from utils.antinuke_store import AntinukeError

PROBLEMS = {
    "no_audit": ("Dem Bot fehlt „Audit-Log anzeigen“. Ohne dieses Recht sieht er nicht, wer etwas ändert.", "The bot needs “View Audit Log”. Without it, it cannot see who changes something."),
    "no_ban": ("Dem Bot fehlt „Mitglieder bannen“.", "The bot needs “Ban Members”."),
    "no_kick": ("Dem Bot fehlt „Mitglieder kicken“.", "The bot needs “Kick Members”."),
    "no_manage_roles": ("Dem Bot fehlt „Rollen verwalten“. Er kann Rollen nicht entziehen oder wiederherstellen.", "The bot needs “Manage Roles”. It cannot remove or restore roles."),
    "no_manage_channels": ("Dem Bot fehlt „Kanäle verwalten“. Er kann Kanäle nicht wiederherstellen.", "The bot needs “Manage Channels”. It cannot restore channels."),
    "no_manage_guild": ("Dem Bot fehlt „Server verwalten“. Er kann Name und Bilder nicht zurücksetzen.", "The bot needs “Manage Server”. It cannot restore the name and pictures."),
    "no_manage_webhooks": ("Dem Bot fehlt „Webhooks verwalten“.", "The bot needs “Manage Webhooks”."),
    "no_timeout": ("Dem Bot fehlt „Mitglieder im Timeout“.", "The bot needs “Timeout Members”."),
    "above": ("Diese Rollen haben Teamrechte und stehen nicht unter der Bot-Rolle: {names}. Gegen sie kann der Bot nichts tun.", "These roles have team permissions and are not below the bot role: {names}. The bot cannot act against them."),
    "no_channel": ("Es gibt keinen privaten Kanal für Meldungen. Wähle einen aus.", "There is no private channel for reports. Choose one."),
    "observing": ("Anti-Nuke beobachtet nur. Niemand wird gestoppt.", "Anti-Nuke only observes. Nobody is stopped."),
    "full_exception": ("{names} darf alles. Wird dieses Konto gehackt, hält nichts es auf.", "{names} may do everything. If this account is hijacked, nothing stops it."),
    "not_loaded": ("Anti-Nuke startet gerade. Versuche es gleich noch einmal.", "Anti-Nuke is starting. Try again in a moment."),
}
_LEVEL = {"no_audit": "error", "no_ban": "error", "no_kick": "error", "not_loaded": "error", "observing": "info"}
NOT_ALLOWED = ("Das schwächt den Schutz. Nur wem der Server gehört und Vertrauenspersonen dürfen das ändern.",
               "This weakens the protection. Only the server owner and trusted people can change it.")
OWNER_ONLY = ("Vertrauenspersonen kann nur festlegen, wem der Server gehört.", "Only the server owner can choose trusted people.")


def actor_id(actor) -> int:
    """Session IDs arrive as text, connected AIs add a prefix."""
    text = str(getattr(actor, "id", actor) or "").rsplit(":", 1)[-1]
    return int(text) if text.isdigit() else 0


def is_owner(guild, actor) -> bool:
    from utils.config import OWNER_IDS
    person = actor_id(actor)
    return bool(person) and (guild_owner.is_owner(guild, person) or person in OWNER_IDS)


def may_weaken(guild, actor, settings: dict[str, Any]) -> bool:
    return is_owner(guild, actor) or actor_id(actor) in settings["trusted"]


async def update(bot, guild, actor, patch: dict[str, Any]) -> dict[str, Any]:
    """Save one change. Checked against what is stored in the same moment."""
    def allow(before, after):
        weaker = store.weakens(before, after)
        if "trusted" in weaker and not is_owner(guild, actor):
            raise AntinukeError(*OWNER_ONLY, "owner_only")
        if weaker and not may_weaken(guild, actor, before):
            raise AntinukeError(*NOT_ALLOWED, "not_allowed")
        found.extend(weaker)

    found: list[str] = []
    if patch.get("enabled") is True and not patch.keys() & {"preset", "areas"} and not (await asyncio.to_thread(store.load, guild.id))["configured"]:
        # Whoever starts with the plain switch gets the recommended limits, not a ban for the first change.
        patch = {**patch, "preset": "balanced"}
    if patch.get("enabled") is True and bot.get_cog("AntiNukeGuard") is None:
        raise AntinukeError(*PROBLEMS["not_loaded"], "not_loaded")
    before, after = await asyncio.to_thread(lambda: store.save(guild.id, patch, allow=allow))
    # The general module switch is older. Left off, it would silently win.
    if after["enabled"] and not guild_modules.is_enabled(guild.id, "antinuke"):
        await guild_modules.set_enabled(guild.id, "antinuke", True)
    await feature_audit.log_action("antinuke_changed", actor=str(actor_id(actor) or actor), guild_id=guild.id,
                                   detail=json.dumps({"fields": sorted(patch), "weaker": found}))
    return after


async def update_alerts(guild, actor, patch: dict[str, Any]) -> dict[str, Any]:
    """Where reports go and who hears about them."""
    allowed = {"enabled", "channel_id", "create_channel", "clean_channels", "dm_owner", "offer_rebuild", "post_incidents"}
    if patch.keys() - allowed:
        raise AntinukeError("Diese Einstellung gibt es nicht.", "This setting does not exist.")
    clean = dict(patch)
    for key, value in patch.items():
        if key != "channel_id":
            if type(value) is not bool and value not in (0, 1):
                raise AntinukeError("Bitte An oder Aus senden.", "Please send on or off.")
        elif value not in (None, "", "0"):
            channel = guild.get_channel(int(value)) if str(value).isdigit() else None
            if channel is None or not hasattr(channel, "send"):
                raise AntinukeError("Diesen Kanal gibt es nicht.", "This channel does not exist.", "channel")
            access = channel.permissions_for(guild.me)
            if not access.view_channel or not access.send_messages:
                raise AntinukeError("Der Bot kann in diesem Kanal nicht schreiben.", "The bot cannot write in this channel.", "channel")
        else:
            clean[key] = None
    before, settings = await asyncio.gather(nuke_alert.get_settings(guild.id), asyncio.to_thread(store.load, guild.id))
    silent = any(before[key] and key in clean and not clean[key] for key in ("enabled", "dm_owner"))
    if silent and settings["enabled"] and not may_weaken(guild, actor, settings):
        raise AntinukeError(*NOT_ALLOWED, "not_allowed")
    after = await nuke_alert.save_settings(guild.id, clean)
    store.forget(guild.id)
    await feature_audit.log_action("nuke_alert_settings", actor=str(actor_id(actor) or actor), guild_id=guild.id, detail=", ".join(sorted(patch)))
    return after


def _people(guild, ids) -> str:
    members = [guild.get_member(user_id) for user_id in ids]
    return ", ".join((member.display_name if member else str(user_id)) for member, user_id in zip(members, ids))


def issues(bot, guild, settings: dict[str, Any]) -> list[dict[str, str]]:
    """What keeps the protection from working, worst first."""
    me, found = guild.me, []

    def add(code, **values):
        de, en = (text.format(**values) for text in PROBLEMS[code])
        found.append({"code": code, "level": _LEVEL.get(code, "warning"), "de": de, "en": en})

    if me is None:
        return []
    if bot.get_cog("AntiNukeGuard") is None:
        add("not_loaded")
    rights, areas = me.guild_permissions, settings["areas"]
    active = {key for key, area in areas.items() if area["enabled"]}
    if not rights.view_audit_log:
        add("no_audit")
    if settings["response"] == "ban" and not rights.ban_members:
        add("no_ban")
    if settings["response"] == "kick" and not rights.kick_members:
        add("no_kick")
    if not rights.manage_roles and (settings["response"] == "strip" or settings["restore"] and active & {"rldl", "rlcr", "rlup", "memup"}):
        add("no_manage_roles")
    if "meneve" in active and not rights.moderate_members:
        add("no_timeout")
    if settings["restore"] and settings["response"] != "observe":
        for needed, keys, code in (("manage_channels", {"chdl", "chcr", "chup"}, "no_manage_channels"), ("manage_guild", {"serverup"}, "no_manage_guild"),
                                   ("manage_webhooks", {"mngweb"}, "no_manage_webhooks")):
            if active & keys and not getattr(rights, needed):
                add(code)
    above = [role for role in guild.roles if role >= me.top_role and role not in me.roles and team_role(role)]
    if above:
        add("above", names=", ".join(f"@{role.name}" for role in sorted(above, reverse=True)[:5]))
    full = [user_id for user_id, allowed in settings["exceptions"].items() if len(allowed) == len(store.AREAS)
            and not guild_owner.is_owner(guild, user_id) and not nuke_guard.is_trusted_bot(user_id)]
    if full:
        add("full_exception", names=_people(guild, full[:3]))
    if settings["enabled"] and settings["response"] == "observe":
        add("observing")
    return sorted(found, key=lambda item: ("error", "warning", "info").index(item["level"]))


def person(bot, guild, user_id: int) -> dict[str, Any]:
    member = guild.get_member(int(user_id)) or bot.get_user(int(user_id))
    return {"id": str(user_id), "name": member.display_name if member else None, "avatar": str(member.display_avatar.url) if member else None,
            "bot": bool(member and member.bot), "missing": guild.get_member(int(user_id)) is None}


def trusted_bots(bot, guild) -> list[dict[str, Any]]:
    """Bots that are never stopped anywhere, as far as they are on this server."""
    return [person(bot, guild, user_id) for user_id in sorted(nuke_guard.trusted_bot_ids()) if guild.get_member(user_id)]


def incident(row: dict[str, Any]) -> dict[str, Any]:
    try:
        counts = json.loads(row.get("counts") or "{}")
    except ValueError:
        counts = {}
    counts = counts or {row["action"]: 1}
    return {"id": row["id"], "at": row["at"], "outcome": row["outcome"], "result": row.get("result"), "undone": row.get("undone") or 0, "failed": row.get("failed") or 0,
            "person": {"id": str(row["executor_id"] or ""), "name": row["executor_name"] or ""},
            "events": [{"action": name, "count": count, "de": nuke_alert.LABELS.get(name, (name, name))[0], "en": nuke_alert.LABELS.get(name, (name, name))[1]}
                       for name, count in counts.items()]}


def powerful_people(guild) -> int:
    """How many accounts could do serious damage. The reason for this module."""
    return sum(1 for member in guild.members if not member.bot and not guild_owner.is_owner(guild, member.id) and member.guild_permissions.value & TEAM.value & ~discord.Permissions.mention_everyone.flag)


async def overview(bot, guild, actor=None) -> dict[str, Any]:
    """Everything the dashboard and connected AIs show."""
    settings, alerts, rows = await asyncio.gather(asyncio.to_thread(store.load, guild.id), nuke_alert.get_settings(guild.id), nuke_alert.incidents(guild.id, 30))
    enabled = settings["enabled"] and await guild_modules.get_enabled(guild.id, "antinuke")
    problems = issues(bot, guild, settings)
    target = await nuke_alert.alert_channel(guild, alerts, create=False)
    if guild.me and alerts["enabled"] and target is None and not (alerts["create_channel"] and guild.me.guild_permissions.manage_channels):
        problems.append({"code": "no_channel", "level": "warning", "de": PROBLEMS["no_channel"][0], "en": PROBLEMS["no_channel"][1]})
    return {
        "version": 2, "guild_id": str(guild.id), "configured": settings["configured"], "enabled": enabled, "status": enabled,
        "response": settings["response"], "restore": settings["restore"], "preset": store.preset_of(settings),
        "areas": [{"key": key, "de": area[0], "en": area[1], "de_text": area[2], "en_text": area[3], "recommended": {"limit": area[4], "window": area[5]},
                   **{name: settings["areas"][key][name] for name in ("enabled", "limit", "window")}} for key, area in store.AREAS.items()],
        "exceptions": [{**person(bot, guild, user_id), "areas": sorted(allowed)} for user_id, allowed in settings["exceptions"].items()],
        "trusted": [person(bot, guild, user_id) for user_id in settings["trusted"]], "trusted_bots": trusted_bots(bot, guild),
        "alerts": {**{key: bool(alerts[key]) for key in ("enabled", "create_channel", "clean_channels", "dm_owner", "offer_rebuild", "post_incidents")},
                   "channel_id": str(alerts["channel_id"]) if alerts["channel_id"] else None,
                   "target": {"id": str(target.id), "name": target.name} if target else None},
        "incidents": [incident(row) for row in rows], "issues": problems, "powerful": powerful_people(guild),
        "may_weaken": may_weaken(guild, actor, settings), "is_owner": is_owner(guild, actor),
        "language": guild_locale.language(guild.id),
    }
