"""AutoMod for connected AIs, in the vocabulary of utils/ai_dashboard.py.

ai_dashboard checks session, server and Manage Server first. Every change passes
the same rules as in the dashboard.
"""
from __future__ import annotations

from fastapi import HTTPException

from utils import automod_service as service, automod_store as store

SPECS = ("mod_rules", "mod_words", "mod_roles", "mod_channels", "mod_domains", "mod_channel")
FIELDS = {
    "enabled": "bool", "rules": "mod_rules", "word_rules": "mod_words", "ignored_roles": "mod_roles", "ignored_channels": "mod_channels", "allowed_domains": "mod_domains",
    "log_channel": "mod_channel", "protect_staff": "bool", "notify": "bool", "explicit": "bool", "confirm_off": "bool",
}
_WORD_FIELDS = {"id", "name", "words", "whole", "enabled", "punishment", "duration", "delete"}
HELP = {
    "about": "Checks new and edited messages. Read first: issues lists what is wrong, recent what happened. Message texts are never stored",
    "rules": {"items": {key: {"limit": list(spec["limit"][1:]), "recommended": spec["recommended"], "about": spec["en_text"]} for key, spec in store.RULES.items()},
              "format": "{rule: {enabled, punishment, threshold, window, duration}}. punishment is one of " + ", ".join(store.ACTIONS) + ". duration is minutes of timeout, window seconds and only for spam and duplicates. Only send what changes"},
    "word_rules": f"List of patches, up to {store.MAX_WORD_RULES} rules. Without id a new rule: name, words (1 to {store.MAX_WORDS}), whole true for whole words only, punishment, duration. With id only that rule changes. {{id, delete: true}} removes it. Others stay",
    "ignored_roles": "Complete list of names or IDs, [] clears it. Same for ignored_channels, which also takes categories", "allowed_domains": "Complete list such as example.com for the links rule. Discord, Spotify and GIFs are always allowed",
    "log_channel": "Text channel name or ID, null for none", "protect_staff": "true exempts everybody who manages messages", "notify": "true posts a short line in the channel that disappears after seconds",
    "explicit": "true turns on Discord’s own filter for sexual words. The bot needs Manage Server", "confirm_off": "Required to turn AutoMod off. Ask the user first",
}


def check(condition, message, status=400):
    if not condition:
        raise HTTPException(status, "AutoMod: " + message)


def valid(spec, value) -> bool:
    names = lambda item: isinstance(item, str) and 0 < len(item.strip()) <= 253
    if spec == "mod_channel":
        return value is None or names(value)
    if spec == "mod_rules":
        return isinstance(value, dict) and bool(value) and all(key in store.RULES and isinstance(change, dict) and change and not change.keys() - {"enabled", "punishment", "threshold", "window", "duration"}
                                                               and ("window" not in change or store.RULES[key]["window"]) for key, change in value.items())
    if spec == "mod_words":
        return isinstance(value, list) and 1 <= len(value) <= store.MAX_WORD_RULES and all(isinstance(rule, dict) and rule and not rule.keys() - _WORD_FIELDS for rule in value)
    return isinstance(value, list) and len(value) <= store.MAX_IGNORED and all(map(names, value))


def _find(options, name):
    from api.routes.dashboard_ai import _unique
    if name.isdecimal() and len(name) >= 17:
        check(any(str(item.id) == name for item in options), "Unknown ID " + name, 422)
        return name
    return _unique(options, name)


def resolve(guild, member, spec, value):
    """Names become IDs, so the approval shows exactly what will be saved."""
    visible = lambda items: [item for item in items if item.permissions_for(member).view_channel]
    if spec == "mod_roles":
        return list(dict.fromkeys(_find([role for role in guild.roles if not role.is_default()], item) for item in value))
    if spec == "mod_channels":
        return list(dict.fromkeys(_find(visible(guild.channels), item) for item in value))
    if spec == "mod_domains":
        try:
            return list(dict.fromkeys(store.domain(item) for item in value))
        except store.AutomodError as error:
            raise HTTPException(400, "AutoMod: " + error.en) from error
    if spec == "mod_channel" and value is not None:
        from utils.ai_dashboard import channel_for
        channel_id = _find(visible(guild.text_channels), value)
        channel_for(guild, member, channel_id, send=True)
        return channel_id
    return value


def words(stored: list[dict], patches: list[dict]) -> list[dict]:
    """The complete list after these patches. Rules that were not named stay."""
    result = [dict(rule) for rule in stored]
    for patch in patches:
        change = {key: value for key, value in patch.items() if key not in ("id", "delete")}
        if "id" not in patch:
            check("delete" not in patch and {"name", "words"} <= patch.keys(), "A new word rule needs name and words")
            result.append(change)
            continue
        target = next((rule for rule in result if rule.get("id") == patch["id"]), None)
        check(target is not None, "Unknown word rule " + str(patch["id"])[:20], 404)
        if patch.get("delete") is True:
            result.remove(target)
        else:
            target.update(change)
    return result


async def _patch(guild, data: dict) -> dict:
    import asyncio
    patch = {key: value for key, value in data.items() if key not in ("word_rules", "confirm_off")}
    if "word_rules" in data:
        patch["words"] = words((await asyncio.to_thread(store.load, guild.id))["words"], data["word_rules"])
    return patch


async def prepare(guild, member, op: dict) -> None:
    import asyncio
    confirmed = op["changes"].pop("confirm_off", False)
    check(op["changes"], "Check fields against catalog")
    before = await asyncio.to_thread(store.load, guild.id)
    try:
        store.merge(before, await _patch(guild, op["changes"]))
    except store.AutomodError as error:
        raise HTTPException(400, "AutoMod: " + error.en) from error
    if before["enabled"] and op["changes"].get("enabled") is False:
        check(confirmed is True, "Messages are no longer checked after this. Ask the user, then send confirm_off true.", 409)
        op["critical"] = True


async def snapshot(bot, guild) -> dict:
    info = await service.overview(bot, guild)
    return {
        "enabled": info["enabled"], "module_enabled": info["enabled"],
        "rules": {rule["key"]: {"name": rule["en"], **{key: rule[key] for key in ("enabled", "punishment", "threshold", "duration")}, **({"window": rule["window"]} if rule["has_window"] else {})} for rule in info["rules"]},
        "word_rules": info["words"], **{key: info[key] for key in ("ignored_roles", "ignored_channels", "allowed_domains", "log_channel", "protect_staff", "notify", "explicit")},
        "log_channel_name": info["log_channel_info"]["name"], "stats": info["stats"],
        "recent": [{"at": event["at"], "member_id": event["user_id"], "name": event["name"], "rules": [rule["en"] for rule in event["rules"]], "action": event["action"], "result": event["result"], "messages": event["messages"]} for event in info["events"][:15]],
        "issues": [f"{item['level']}: {item['en']}" for item in info["issues"]],
    }


async def apply(bot, guild, member, data: dict) -> None:
    try:
        await service.update(bot, guild, member, await _patch(guild, data))
    except store.AutomodError as error:
        raise HTTPException(503 if error.code == "not_loaded" else 400, "AutoMod: " + error.en) from error


def verified(wanted: dict, saved: dict) -> bool:
    for key, value in wanted.items():
        if key == "rules":
            if any(saved["rules"][rule][name] != part for rule, change in value.items() for name, part in change.items()):
                return False
        elif key == "word_rules":
            known = {rule["id"]: rule for rule in saved["word_rules"]}
            for patch in value:
                if patch.get("delete") is True:
                    if patch.get("id") in known:
                        return False
                elif patch.get("id") and (patch["id"] not in known or any(known[patch["id"]][name] != patch[name] for name in ("enabled", "whole", "punishment", "duration") if name in patch)):
                    return False
                elif not patch.get("id") and not any(rule["name"] == " ".join(patch["name"].split()) for rule in known.values()):
                    return False
        elif saved[key] != value:
            return False
    return True
