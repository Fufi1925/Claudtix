"""Rules and checks of AutoMod. Dashboard, commands, setup and connected AIs use these."""
from __future__ import annotations

import asyncio
import logging
from typing import Any

import discord

from utils import automod_store as store, feature_audit, guild_locale, guild_modules
from utils.automod_engine import NEEDED
from utils.automod_store import AutomodError

log = logging.getLogger(__name__)
NATIVE_NAMES = ("CloudTIX · Explicit content", "Anti NSFW Links")
PROBLEMS = {
    "not_loaded": ("AutoMod startet gerade. Versuche es gleich noch einmal.", "AutoMod is starting. Try again in a moment."),
    "no_rules": ("AutoMod ist an, aber keine Regel ist aktiv.", "AutoMod is on, but no rule is active."),
    "no_manage_messages": ("Dem Bot fehlt „Nachrichten verwalten“. Er kann nichts löschen.", "The bot needs “Manage Messages”. It cannot delete anything."),
    "no_moderate_members": ("Dem Bot fehlt „Mitglieder im Timeout“.", "The bot needs “Timeout Members”."),
    "no_kick_members": ("Dem Bot fehlt „Mitglieder kicken“.", "The bot needs “Kick Members”."),
    "no_ban_members": ("Dem Bot fehlt „Mitglieder bannen“.", "The bot needs “Ban Members”."),
    "low_role": ("Die Bot-Rolle steht ganz unten. Schiebe sie über die Rollen deiner Mitglieder.", "The bot role is at the very bottom. Move it above your members’ roles."),
    "log_missing": ("Den Protokollkanal gibt es nicht mehr. Wähle einen anderen.", "The log channel no longer exists. Choose another one."),
    "log_silent": ("Der Bot kann im Protokollkanal nicht schreiben.", "The bot cannot write in the log channel."),
    "ignored_gone": ("Eine Ausnahme verweist auf eine gelöschte Rolle oder einen gelöschten Kanal.", "An exception points to a deleted role or channel."),
}
_ERRORS = {"not_loaded", "no_rules", "no_manage_messages", "low_role"}


async def _native(guild, settings: dict[str, Any]) -> None:
    """Discord’s own filter for explicit words blocks a message before anybody sees it."""
    wanted = settings["enabled"] and settings["explicit"]
    rules = [rule for rule in await guild.fetch_automod_rules() if rule.name in NATIVE_NAMES and rule.creator_id == guild.me.id]
    if not wanted:
        for rule in rules:
            if rule.enabled:
                await rule.edit(enabled=False, reason="CloudTIX AutoMod")
        return
    places = {"exempt_roles": [role for item in settings["ignored_roles"][:20] if (role := guild.get_role(item))],
              "exempt_channels": [channel for item in settings["ignored_channels"][:50] if (channel := guild.get_channel(item))]}
    if rules:
        await rules[0].edit(enabled=True, reason="CloudTIX AutoMod", **places)
    else:
        await guild.create_automod_rule(
            name=NATIVE_NAMES[0], event_type=discord.AutoModRuleEventType.message_send, enabled=True, reason="CloudTIX AutoMod",
            trigger=discord.AutoModTrigger(type=discord.AutoModRuleTriggerType.keyword_preset, presets=discord.AutoModPresets(sexual_content=True)),
            actions=[discord.AutoModRuleAction(custom_message="CloudTIX AutoMod")], **places)


async def update(bot, guild, actor, patch: dict[str, Any]) -> dict[str, Any]:
    """Save one change and bring Discord’s own filter in line."""
    if patch.get("enabled") is True and bot.get_cog("AutoModGuard") is None:
        raise AutomodError(*PROBLEMS["not_loaded"], "not_loaded")
    known = await asyncio.to_thread(store.load, guild.id)
    if patch.get("enabled") is True and not known["configured"] and not patch.keys() & {"rules", "words"}:
        # Whoever starts with the plain switch gets the recommended rules, not an AutoMod without any.
        patch = {**patch, "rules": {key: {"enabled": spec["recommended"]} for key, spec in store.RULES.items()}}
    wanted = store.merge(known, patch)
    for role_id in set(wanted["ignored_roles"]) - set(known["ignored_roles"]):
        if guild.get_role(role_id) is None:
            raise AutomodError("Eine ausgewählte Rolle gibt es nicht mehr.", "A selected role no longer exists.", "role")
    for channel_id in set(wanted["ignored_channels"]) - set(known["ignored_channels"]):
        if guild.get_channel(channel_id) is None:
            raise AutomodError("Einen ausgewählten Kanal gibt es nicht mehr.", "A selected channel no longer exists.", "channel")
    if wanted["log_channel"] and wanted["log_channel"] != known["log_channel"]:
        channel = guild.get_channel(wanted["log_channel"])
        access = channel.permissions_for(guild.me) if channel is not None and hasattr(channel, "send") else None
        if access is None or not access.view_channel or not access.send_messages:
            raise AutomodError("Der Bot kann in diesem Kanal nicht schreiben.", "The bot cannot write in this channel.", "channel")
    native = ("enabled", "explicit", "ignored_roles", "ignored_channels")
    if (wanted["explicit"] or known["explicit"]) and any(wanted[key] != known[key] for key in native):
        try:
            await _native(guild, wanted)
        except (discord.HTTPException, AttributeError) as error:
            log.info("Discord filter not changed in %s (%s)", guild.id, type(error).__name__)
            # Switching AutoMod off must never fail because of this.
            if wanted["enabled"] and wanted["explicit"] and not (known["enabled"] and known["explicit"]):
                raise AutomodError("Discord hat den Filter für anstößige Wörter verweigert. Der Bot braucht „Server verwalten“.",
                                   "Discord refused the filter for explicit words. The bot needs “Manage Server”.", "native") from error
    _, after = await asyncio.to_thread(store.save, guild.id, patch)
    # The general module switch is older. Left off, it would silently win.
    if after["enabled"] and not guild_modules.is_enabled(guild.id, "automod"):
        await guild_modules.set_enabled(guild.id, "automod", True)
    await feature_audit.log_action("automod_saved", actor=str(getattr(actor, "id", actor) or "dashboard"), guild_id=guild.id, detail=", ".join(sorted(patch)))
    return after


def issues(bot, guild, settings: dict[str, Any]) -> list[dict[str, str]]:
    me, found = guild.me, []
    if me is None:
        return []
    chosen = [rule for rule in (*settings["rules"].values(), *settings["words"]) if rule["enabled"]]
    actions = {rule["punishment"] for rule in chosen}
    if bot.get_cog("AutoModGuard") is None:
        found.append("not_loaded")
    if settings["enabled"] and not chosen and not settings["explicit"]:
        found.append("no_rules")
    if actions - {"log"} and not me.guild_permissions.manage_messages:
        found.append("no_manage_messages")
    for action in sorted(actions & NEEDED.keys()):
        if not getattr(me.guild_permissions, NEEDED[action]):
            found.append(f"no_{NEEDED[action]}")
    if actions & NEEDED.keys() and me.top_role.is_default():
        found.append("low_role")
    if settings["log_channel"]:
        channel = guild.get_channel(settings["log_channel"])
        if channel is None:
            found.append("log_missing")
        elif not channel.permissions_for(me).send_messages or not channel.permissions_for(me).view_channel:
            found.append("log_silent")
    if any(guild.get_role(item) is None for item in settings["ignored_roles"]) or any(guild.get_channel(item) is None for item in settings["ignored_channels"]):
        found.append("ignored_gone")
    return sorted(({"code": code, "level": "error" if code in _ERRORS else "warning", "de": PROBLEMS[code][0], "en": PROBLEMS[code][1]} for code in found),
                  key=lambda item: item["level"])


async def overview(bot, guild) -> dict[str, Any]:
    """Everything the dashboard and connected AIs show. Older dashboards read the same names."""
    settings, past = await asyncio.gather(asyncio.to_thread(store.load, guild.id), asyncio.to_thread(store.history, guild.id))
    enabled = settings["enabled"] and await guild_modules.get_enabled(guild.id, "automod")
    words = {rule["id"]: rule["name"] for rule in settings["words"]}
    en = guild_locale.language(guild.id) == "en"

    def named(item_id, get):
        item = get(item_id)
        return {"id": str(item_id), "name": getattr(item, "name", None), "missing": item is None}

    problems = issues(bot, guild, settings)
    log_info = named(settings["log_channel"], guild.get_channel) if settings["log_channel"] else {"id": None, "name": None, "missing": False}
    return {
        "version": 2, "guild_id": str(guild.id), "configured": settings["configured"], "enabled": enabled, "status": enabled,
        "rules": [{"key": key, "de": spec["de"], "en": spec["en"], "de_text": spec["de_text"], "en_text": spec["en_text"], "de_unit": spec["de_unit"], "en_unit": spec["en_unit"],
                   "label": spec["en" if en else "de"], "description": spec["en_text" if en else "de_text"], "threshold_label": spec["en_unit" if en else "de_unit"],
                   "threshold_min": spec["limit"][1], "threshold_max": spec["limit"][2], "has_window": spec["window"] is not None, "recommended": spec["recommended"],
                   "defaults": {"threshold": spec["limit"][0], "window": spec["window"], "duration": spec["duration"], "punishment": "mute"}, **settings["rules"][key]}
                  for key, spec in store.RULES.items()],
        "active_count": sum(store.active(settings, key) for key in store.RULES) + (sum(rule["enabled"] for rule in settings["words"]) if settings["enabled"] else 0),
        "punishments": list(store.ACTIONS), "words": settings["words"],
        "limits": {"words": store.MAX_WORDS, "word_rules": store.MAX_WORD_RULES, "word": store.MAX_WORD, "domains": store.MAX_DOMAINS, "ignored": store.MAX_IGNORED, "duration": store.MAX_DURATION},
        "ignored_roles": [str(item) for item in settings["ignored_roles"]], "ignored_roles_info": [named(item, guild.get_role) for item in settings["ignored_roles"]],
        "ignored_channels": [str(item) for item in settings["ignored_channels"]], "ignored_channels_info": [named(item, guild.get_channel) for item in settings["ignored_channels"]],
        "log_channel": log_info["id"], "log_channel_info": log_info, **{key: settings[key] for key in store.OPTIONS},
        "events": [{**event, "user_id": str(event["user_id"]), "channel_id": str(event["channel_id"] or ""), "channel": getattr(guild.get_channel(event["channel_id"] or 0), "name", None),
                    "avatar": str(member.display_avatar.url) if (member := guild.get_member(event["user_id"])) else None,
                    "rules": [{"key": key, "de": store.RULES[key]["de"] if key in store.RULES else words.get(key, "Wortregel"), "en": store.RULES[key]["en"] if key in store.RULES else words.get(key, "Word rule")}
                              for key in event["rules"]]} for event in past["events"]],
        "stats": {key: past[key] for key in ("total", "week", "messages", "per_rule")}, "event_days": store.EVENT_DAYS,
        "issues": problems, "warnings": [item["en" if en else "de"] for item in problems],
    }
