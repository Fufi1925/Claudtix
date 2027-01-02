"""Rules of the statistic channels: limits, values, names, checks and changes.

The dashboard, the connected AI and the background worker all use these
functions, so a limit or a permission can never be passed on one of the ways.
Discord itself is only touched by cogs/events/server_stats.py.
"""
from __future__ import annotations

import asyncio
import re
import secrets
import time

import discord

from utils import bot_permissions, feature_audit, feature_gates, guild_locale
from utils import server_stats_store as store
from utils.discord_choices import ordered_channels, ordered_roles

TOKENS = ("{count}", "{percent}", "{total}", "{server}")
_NUMBER = re.compile(r"\{(?:count|percent|total)\}")
NEW_CATEGORY = "new"  # instead of an ID: the bot creates a category for the statistics
PAUSED = ("limit", "premium", "role_missing")

# code: level, German, English
PROBLEMS = {
    "no_manage": ("error", "Dem Bot fehlt das Recht „Kanäle verwalten“.", "The bot needs “Manage Channels”."),
    "blocked": ("error", "Der Bot darf diesen Kanal nicht umbenennen. Erlaube ihm dort „Kanal ansehen“, „Verbinden“ und „Kanäle verwalten“.",
                "The bot may not rename this channel. Allow “View Channel”, “Connect” and “Manage Channels” for it there."),
    "category_full": ("error", "Die Kategorie ist voll. Discord erlaubt höchstens 50 Kanäle je Kategorie.", "The category is full. Discord allows up to 50 channels per category."),
    "category_missing": ("warning", "Die gewählte Kategorie gibt es nicht mehr. Neue Kanäle entstehen ohne Kategorie.", "The chosen category no longer exists. New channels are created without one."),
    "channel_error": ("error", "Discord hat die Änderung abgelehnt. Der Bot versucht es automatisch noch einmal.", "Discord refused the change. The bot tries again automatically."),
    "members": ("warning", "Die Mitgliederliste ist noch nicht vollständig. Bis dahin bleiben die alten Zahlen stehen.", "The member list is not complete yet. The old numbers stay until it is."),
    "presence": ("error", "Der Bot darf keinen Online-Status sehen. Der Betreiber muss im Discord Developer Portal den „Presence Intent“ einschalten.",
                 "The bot may not see who is online. The operator has to enable the “Presence Intent” in the Discord Developer Portal."),
    "role_missing": ("error", "Die gezählte Rolle gibt es nicht mehr. Wähle eine andere.", "The counted role no longer exists. Choose another one."),
    "limit": ("info", "Pausiert, weil alle Plätze belegt sind. Der Eintrag bleibt gespeichert.", "Paused because every place is taken. The entry stays saved."),
    "premium": ("info", "Pausiert, weil Premium abgelaufen ist. Der Eintrag bleibt gespeichert.", "Paused because Premium has ended. The entry stays saved."),
    "no_move": ("warning", "Dem Bot fehlt „Mitglieder verschieben“. Administratoren können den Statistikkanälen deshalb beitreten.",
                "The bot needs “Move Members”. Until then administrators can join the statistic channels."),
}


class StatsError(Exception):
    def __init__(self, de: str, en: str, status: int = 400):
        self.de, self.en, self.status = de, en, status
        super().__init__(de)


def check(condition, de: str, en: str, status: int = 400) -> None:
    if not condition:
        raise StatsError(de, en, status)


# ── limits ──────────────────────────────────────────────────────────

def limit(premium: bool) -> int:
    return store.MAX_CUSTOM_COUNTERS if premium else store.FREE_CUSTOM_COUNTERS


class Entitlement:
    """Premium of one server, asked once per person who set something up."""

    def __init__(self, guild_id: int):
        self.guild_id, self._known = guild_id, {}

    def __call__(self, actor) -> bool:
        key = str(actor or "")
        if key not in self._known:
            self._known[key] = bool(feature_gates.has_premium_access(self.guild_id, key))
        return self._known[key]


def custom_states(entries: list[dict], order: list[str], entitled, guild) -> dict[str, str]:
    """active, off or the reason for a pause. The first places in the order win."""
    states, used = {}, 0
    for entry in in_order([(f"custom:{entry['id']}", entry) for entry in entries], order):
        premium = entitled(entry["configured_by"])
        if not entry["enabled"]:
            state = "off"
        elif entry["source"] in store.PREMIUM_SOURCES and not premium:
            state = "premium"
        elif entry["roles"] and not _countable(entry, guild):
            state = "role_missing"
        elif used >= limit(premium):
            state = "limit"
        else:
            state = "active"
        # An entry with a deleted role keeps its place, otherwise repairing it could fail.
        used += state in ("active", "role_missing")
        states[entry["id"]] = state
    return states


def _countable(entry: dict, guild) -> bool:
    found = [guild.get_role(role) is not None for role in entry["roles"]]
    return all(found) if entry["match"] == "all" else any(found)


def preset_state(kind: str, data: dict, entitled) -> str:
    if not data["settings"][f"{kind}_enabled"]:
        return "off"
    # Without a name the statistic was switched on before this was recorded and stays.
    actor = data["premium_by"].get(kind)
    return "premium" if kind in store.PREMIUM_KINDS and actor is not None and not entitled(actor) else "active"


def in_order(pairs: list[tuple[str, object]], order: list[str]) -> list:
    place = {key: index for index, key in enumerate(order)}
    return [value for _, value in sorted(pairs, key=lambda pair: place.get(pair[0], len(place)))]


# ── values and names ────────────────────────────────────────────────

_asked: dict[int, float] = {}  # when the whole list may be requested again


async def complete(guild) -> bool:
    """Member numbers are only right with the whole list. Discord's own count may drift by a few."""
    expected = getattr(guild, "member_count", None)
    if expected is None or len(guild.members) >= expected:
        return True
    if time.monotonic() > _asked.get(guild.id, 0):
        _asked[guild.id] = time.monotonic() + 300
        try:
            await asyncio.wait_for(guild.chunk(cache=True), timeout=20)
        except (asyncio.TimeoutError, discord.ClientException):
            return False
        _asked[guild.id] = time.monotonic() + 21600
    return len(guild.members) >= expected * .98 - 1


def preset_counts(guild) -> dict[str, int]:
    members = list(getattr(guild, "members", ()) or ())
    bots = sum(1 for member in members if member.bot)
    return {
        "humans": len(members) - bots,
        "bots": bots,
        "boosts": int(getattr(guild, "premium_subscription_count", 0) or 0),
        "online": sum(1 for member in members if not member.bot and str(getattr(member, "status", "offline")) != "offline"),
        # @everyone is a role for Discord, but nobody counts it as one.
        "roles": max(0, len(getattr(guild, "roles", ()) or ()) - 1),
        "channels": len(getattr(guild, "channels", ()) or ()),
    }


def _has(member, role_id: int) -> bool:
    return member.get_role(role_id) is not None  # Without building the sorted role list of every member.


def custom_count(guild, entry: dict, now: float | None = None) -> int:
    source = entry["source"]
    if source in ("emojis", "stickers"):
        return len(getattr(guild, source, ()) or ())
    if source == "voice":
        rooms = [*(getattr(guild, "voice_channels", ()) or ()), *(getattr(guild, "stage_channels", ()) or ())]
        members = {member.id: member for room in rooms for member in room.members}.values()
    else:
        members = guild.members
    wanted, without, every = entry["roles"], entry["exclude"], entry["match"] == "all"
    since = (now or time.time()) - 86400
    total = 0
    for member in members:
        if entry["people"] != "all" and member.bot != (entry["people"] == "bots"):
            continue
        if source == "online" and str(member.status) == "offline":
            continue
        if source == "joined" and not (member.joined_at and member.joined_at.timestamp() >= since):
            continue
        if any(_has(member, role) for role in without):
            continue
        if wanted and not (all if every else any)(_has(member, role) for role in wanted):
            continue
        total += 1
    return total


def number(value: int, style: str, language: str) -> str:
    if style == "short" and value >= 1000:
        size, words = (1_000_000, ("Mio.", "M")) if value >= 1_000_000 else (1000, ("Tsd.", "K"))
        # Rounded down, so nobody sees a mark before it is reached.
        tenths = value * 10 // size
        text = f"{tenths // 10:,}" + (f".{tenths % 10}" if tenths % 10 else "")
        return f"{_german(text)} {words[0]}" if language == "de" else text + words[1]
    if style == "grouped":
        return _german(f"{value:,}") if language == "de" else f"{value:,}"
    return str(value)


def _german(text: str) -> str:
    return text.translate(str.maketrans(",.", ".,"))


def channel_name(emoji: str, name: str, value: int | None, *, total: int = 0, server: str = "", style: str = "plain", language: str = "en") -> str:
    """The name in Discord. A name that contains a number placeholder is the whole pattern."""
    shown = "–" if value is None else number(value, style, language)
    if not _NUMBER.search(name):
        return store.default_channel_name(emoji, name.replace("{server}", server), shown)
    # Rounded half up like in the browser, not to the even number.
    percent = "–" if value is None or not total else f"{int(value / total * 100 + .5)}{' %' if language == 'de' else '%'}"
    text = name.replace("{count}", shown).replace("{percent}", percent).replace("{server}", server)
    text = text.replace("{total}", "–" if value is None else number(total, style, language))
    return f"{emoji + ' ' if emoji else ''}{text}"[:100]


async def rows(bot, guild, data: dict) -> tuple[list[dict], set[str]]:
    """Every statistic in its order, with state, value and the name it should have."""
    entitled = Entitlement(guild.id)
    language, style, problems = guild_locale.language(guild.id), data["options"]["number_format"], set()
    main = guild.id == store.MAIN_SUPPORT_GUILD_ID
    full = await complete(guild)
    counts = preset_counts(guild)
    if main:
        from utils.global_stats import global_counts
        try:
            counts.update(await global_counts(bot))
        except RuntimeError:
            counts.update(dict.fromkeys(store.GLOBAL_KINDS))
    presence = getattr(getattr(bot, "intents", None), "presences", True)
    total = len(getattr(guild, "members", ()) or ())
    defaults = store.default_styles(language)
    result = []

    def add(key, state, value, text, channel_id, source, **extra):
        needs_members = source in ("humans", "bots", "online", *store.MEMBER_SOURCES)
        problem = state if state in PAUSED else "presence" if source == "online" and not presence and state == "active" else None
        if (needs_members and not full) or (source == "online" and not presence):
            value = None
        result.append({"key": key, "state": state, "source": source, "value": value, "channel_id": channel_id, "problem": problem, **text, **extra,
                       # Unknown is not zero: without a name the channel keeps what it shows.
                       "label": None if value is None and state == "active" else channel_name(
                           text["emoji"], text["name"], value if state in ("active", "off") else None, total=total, server=getattr(guild, "name", ""), style=style, language=language)})
        if needs_members and not full and state == "active":
            problems.add("members")

    for kind in store.KINDS if main else store.LOCAL_KINDS:
        own = data["styles"].get(kind)
        text = own if own and entitled(own["configured_by"]) else defaults[kind]
        if kind == "channels" and data["settings"]["channels_enabled"] and counts[kind] is not None:
            # A counter that is about to be created counts itself.
            counts[kind] += guild.get_channel(data["settings"]["channels_channel_id"] or 0) is None
        add(kind, preset_state(kind, data, entitled), counts[kind], {"emoji": text["emoji"], "name": text["name"]}, data["settings"][f"{kind}_channel_id"], kind,
            enabled=data["settings"][f"{kind}_enabled"], premium=kind in store.PREMIUM_KINDS)
    states = custom_states(data["custom"], data["options"]["order"], entitled, guild)
    for entry in data["custom"]:
        add(f"custom:{entry['id']}", states[entry["id"]], custom_count(guild, entry), {"emoji": entry["emoji"], "name": entry["name"]}, entry["channel_id"], entry["source"],
            enabled=entry["enabled"], premium=entry["source"] in store.PREMIUM_SOURCES, id=entry["id"], roles=entry["roles"], exclude=entry["exclude"], match=entry["match"], people=entry["people"])
    return in_order([(row["key"], row) for row in result], data["options"]["order"]), problems


# ── changes ─────────────────────────────────────────────────────────

def _plain(entry: dict) -> dict:
    return {key: entry[key] for key in ("id", "name", "emoji", "source", "roles", "exclude", "match", "people", "enabled")}


def check_custom(guild, before: list[dict], after: list[dict], premium: bool) -> list[dict]:
    """Limits and roles of the result. An ended Premium still allows editing, pausing and removing."""
    old = {entry["id"]: _plain(entry) for entry in before}
    allowed = limit(premium)
    places = (("Alle 13 Plätze für eigene Statistiken sind belegt.", "All 13 places for your own statistics are taken.") if premium
              else ("Alle 3 Plätze für eigene Statistiken sind belegt. Mit Premium sind es 13.", "All 3 places for your own statistics are taken. Premium allows 13."))
    check(len(after) <= max(allowed, len(before)) and (len(after) <= allowed or not {entry["id"] for entry in after} - old.keys()), *places, 403)
    count = lambda entries: sum(entry["enabled"] for entry in entries)  # noqa: E731
    check(count(after) <= max(allowed, count(before)), *places, 403)
    result = []
    for entry in after:
        previous = old.get(entry["id"])
        entry = {**entry, "unchanged": previous == entry}
        if entry["source"] in store.PREMIUM_SOURCES and not premium:
            check(previous and (previous["source"] == entry["source"]) and (previous["enabled"] or not entry["enabled"]),
                  "Online-Zahlen sind nur mit Premium verfügbar.", "Online numbers require Premium.", 403)
        known = {*previous["roles"], *previous["exclude"]} if previous else set()
        for role in [*entry["roles"], *entry["exclude"]]:
            check(role != guild.id, "Wähle eine Rolle außer @everyone.", "Choose a role other than @everyone.")
            check(role in known or guild.get_role(role) is not None, "Diese Rolle gibt es nicht mehr. Wähle eine andere.", "This role no longer exists. Choose another one.")
        if entry["enabled"] and entry["roles"] and not (previous and previous["enabled"]):
            check(_countable(entry, guild), "Diese Rolle gibt es nicht mehr. Wähle eine andere.", "This role no longer exists. Choose another one.")
        result.append(entry)
    return result


def _complete(rows, before: list[dict]):
    """Callers that only know the first version send no filters. Keep what they leave out."""
    if not isinstance(rows, list) or not all(isinstance(row, dict) for row in rows):
        return rows
    old, result = {entry["id"]: entry for entry in before}, []
    for row in rows:
        known = old.get(str(row.get("id")), {})
        merged = {**known, **row}
        if "role_id" in row and "roles" not in row and str(row["role_id"]) != str((known.get("roles") or [0])[0]):
            merged["roles"] = [row["role_id"]]
        result.append(merged)
    return result


def _category(guild, raw):
    if not raw:
        return None
    category = guild.get_channel(int(raw)) if isinstance(raw, str) and raw.isascii() and raw.isdigit() and len(raw) <= 20 else None
    check(str(getattr(category, "type", "")) == "category", "Diese Kategorie gibt es nicht mehr. Bitte wähle eine andere.", "This category no longer exists. Please choose another one.")
    check(bot_permissions.allows(guild, "view_channel", "manage_channels", channel=category),
          "In dieser Kategorie fehlen dem Bot die Rechte „Kanal ansehen“ und „Kanäle verwalten“.", "The bot is missing View Channel and Manage Channels in this category.", 403)
    return category


def _existing_channel(guild, raw, data: dict, key: str):
    """A voice channel the server wants to use. Never one with people in it or with another job."""
    channel = guild.get_channel(int(raw)) if isinstance(raw, str) and raw.isdigit() and len(raw) <= 20 else None
    check(isinstance(channel, discord.VoiceChannel), "Diesen Sprachkanal gibt es nicht mehr. Bitte wähle einen anderen.", "This voice channel no longer exists. Please choose another one.")
    owners = {**{kind: data["settings"][f"{kind}_channel_id"] for kind in store.KINDS}, **{f"custom:{entry['id']}": entry["channel_id"] for entry in data["custom"]}}
    check(channel.id not in {value for name, value in owners.items() if name != key}, "Dieser Kanal zeigt schon eine andere Statistik.", "This channel already shows another statistic.")
    check(channel != getattr(guild, "afk_channel", None), "Der AFK-Kanal kann keine Statistik zeigen.", "The AFK channel cannot show a statistic.")
    check(not channel.members, "In diesem Kanal ist gerade jemand. Wähle einen leeren Kanal.", "Somebody is in this channel right now. Choose an empty one.", 409)
    check(bot_permissions.allows(guild, "view_channel", "connect", "manage_channels", channel=channel), PROBLEMS["blocked"][1], PROBLEMS["blocked"][2], 403)
    return channel


def plan(guild, data: dict, body: dict, premium: bool) -> dict:
    """Check a complete change before anything is saved. One wrong value changes nothing."""
    known = {f"{kind}_enabled" for kind in store.KINDS} | {"custom_counters", "counter", "remove", "counter_styles", "category_id", "options", "order", "channels", "actor"}
    check(not body.keys() - known and body.keys() - {"actor"}, "Keine gültige Statistik-Einstellung übermittelt.", "No valid statistics setting was sent.")
    kinds = store.KINDS if guild.id == store.MAIN_SUPPORT_GUILD_ID else store.LOCAL_KINDS
    switches = {kind: body[f"{kind}_enabled"] for kind in store.KINDS if f"{kind}_enabled" in body}
    check(all(type(value) is bool for value in switches.values()), "Der Aktivierungsstatus muss ein Schalterwert sein.", "The enabled setting must be on or off.")
    check(not switches.keys() - set(kinds), "Globale Bot-Statistiken können nur auf dem Main-Support-Server aktiviert werden.", "Global bot statistics can only be enabled in the main support server.", 403)
    now_on = {kind for kind, value in switches.items() if value and not data["settings"][f"{kind}_enabled"]}
    check(premium or not now_on & set(store.PREMIUM_KINDS), "Online-Nutzer, Rollen und Kanäle sind nur mit Premium verfügbar.", "Online users, roles and channels require Premium.", 403)
    result = {"switches": switches, "styles": None, "custom": None, "options": None, "premium_by": None, "category": ..., "new_category": False, "adopt": {}, "arrange": False, "created": None}
    if now_on & set(store.PREMIUM_KINDS):
        result["premium_by"] = {**data["premium_by"], **dict.fromkeys(now_on & set(store.PREMIUM_KINDS), str(body.get("actor") or ""))}
    try:
        if "counter_styles" in body:
            result["styles"] = store.normalize_styles(body["counter_styles"], kinds)
            check(premium or all(entry is None for entry in result["styles"].values()), "Eigene Zählertexte und Emojis sind nur mit Premium verfügbar.", "Custom counter texts and emojis require Premium.", 403)
        entries = [_plain(entry) for entry in data["custom"]]
        if "custom_counters" in body:
            entries = store.normalize_custom(_complete(body["custom_counters"], entries))
        if "counter" in body:
            patch = body["counter"]
            check(isinstance(patch, dict), "Ungültige Statistik.", "Invalid statistic.")
            before = next((entry for entry in entries if entry["id"] == patch.get("id")), None)
            check(before or not patch.get("id"), "Diese Statistik gibt es nicht mehr.", "This statistic no longer exists.", 404)
            fields = {key: value for key, value in patch.items() if key != "channel_id"}
            if "role_id" in fields and "roles" not in fields:
                fields["roles"] = [fields.pop("role_id")] if fields["role_id"] else []
            entry = store.clean_custom({**(before or {"id": f"s{secrets.token_hex(6)}"}), **fields})
            entries = [entry if old["id"] == entry["id"] else old for old in entries] if before else [*entries, entry]
            result["created"] = None if before else entry["id"]
            if "channel_id" in patch:
                result["adopt"][f"custom:{entry['id']}"] = patch["channel_id"]
        if "remove" in body:
            check(any(entry["id"] == body["remove"] for entry in entries), "Diese Statistik gibt es nicht mehr.", "This statistic no longer exists.", 404)
            entries = [entry for entry in entries if entry["id"] != body["remove"]]
        if {"custom_counters", "counter", "remove"} & body.keys():
            result["custom"] = check_custom(guild, data["custom"], entries, premium)
        if "options" in body or "order" in body:
            raw = body.get("options", {})
            check(isinstance(raw, dict) and "order" not in raw, "Diese Einstellung gibt es nicht.", "This setting does not exist.")
            result["options"] = store.clean_options({**raw, **({"order": body["order"]} if "order" in body else {})}, data["options"])
            result["arrange"] = "order" in body and result["options"]["sync_order"]
    except store.Invalid as error:
        raise StatsError(str(error), error.en) from None
    if body.get("category_id") == NEW_CATEGORY:
        check(bot_permissions.allows(guild, "manage_channels"), PROBLEMS["no_manage"][1], PROBLEMS["no_manage"][2], 403)
        result["new_category"] = True
    elif "category_id" in body:
        result["category"] = _category(guild, body["category_id"])
    channels = body.get("channels", {})
    entries = result["custom"] if result["custom"] is not None else data["custom"]
    check(isinstance(channels, dict) and not channels.keys() - {*kinds, *(f"custom:{entry['id']}" for entry in entries)}, "Ungültige Statistik.", "Invalid statistic.")
    result["adopt"].update(channels)
    after = {**data, "custom": [{"channel_id": None, **entry} for entry in result["custom"]] if result["custom"] is not None else data["custom"]}
    for key, raw in result["adopt"].items():
        # Null means: a channel of its own, made by the bot.
        result["adopt"][key] = _existing_channel(guild, raw, data, key) if raw else None
    _check_room(guild, data, after, result, kinds)
    return result


def _check_room(guild, data: dict, after: dict, result: dict, kinds) -> None:
    """Discord allows 50 channels per category. Look before anything is saved."""
    moves = result["category"] is not ...
    category = result["category"] if moves else store.category_of(guild, data["settings"], data["custom"])
    creates = bool(moves or result["switches"] or result["custom"] or result["adopt"])
    if creates:
        check(bot_permissions.allows(guild, "manage_channels"), "Dem Bot fehlt „Administrator“. Bitte die Bot-Rolle entsprechend freigeben.", "The bot is missing Administrator. Please grant it to the bot's role.", 403)
    if category is None or result["new_category"]:
        return
    known = {entry["id"]: entry["channel_id"] for entry in data["custom"]}
    planned = [data["settings"][f"{kind}_channel_id"] for kind in kinds if result["switches"].get(kind, data["settings"][f"{kind}_enabled"])]
    planned += [known.get(entry["id"]) for entry in after["custom"] if entry["enabled"]]
    inside = {channel.id for channel in category.channels}
    existing = {channel.id for channel in store.counter_channels(guild, data["settings"], data["custom"])}
    arriving = sum(1 for i in planned if i not in inside and (moves or i not in existing))
    check(not arriving or len(inside) + arriving <= 50, "Diese Kategorie ist voll. Discord erlaubt höchstens 50 Kanäle je Kategorie.", "This category is full. Discord allows up to 50 channels per category.")


def preview(guild, raw: dict) -> int:
    """The number a draft would show right now. Nothing is saved."""
    check(isinstance(raw, dict), "Ungültige Statistik.", "Invalid statistic.")
    try:
        entry = store.clean_custom({**raw, "id": "draft", "name": "draft", "emoji": ""})
    except store.Invalid as error:
        raise StatsError(str(error), error.en) from None
    return custom_count(guild, entry)


async def change(bot, guild, body: dict, actor: str) -> dict:
    """The one way to change statistics, for the dashboard and for connected AIs."""
    cog = bot.get_cog("ServerStats")
    check(cog is not None, "Das Server-Stats-Modul ist noch nicht bereit.", "The server stats module is not ready yet.", 503)
    premium = bool(feature_gates.has_premium_access(guild.id, actor, configure=True))
    outcome = await cog.configure(guild, {**body, "actor": actor}, premium, actor)
    detail = ", ".join(sorted(body.keys() - {"actor"}))
    await feature_audit.log_action("server_stats_changed", actor=actor, guild_id=guild.id, detail=detail)
    return outcome


# ── answer for the dashboard ────────────────────────────────────────

def _can_update(guild, channel) -> bool:
    return channel is not None and guild.me is not None and bot_permissions.allows(guild, "view_channel", "manage_channels", channel=channel)


async def overview(bot, guild, actor: str = "", *, premium: bool | None = None) -> dict:
    data = await store.load(guild.id)
    settings, custom, options = data["settings"], data["custom"], data["options"]
    if premium is None:
        premium = bool(feature_gates.has_premium_access(guild.id, actor))
    items, problems = await rows(bot, guild, data)
    cog = bot.get_cog("ServerStats")
    failed = dict(getattr(cog, "problems", {}).get(guild.id, {})) if cog else {}
    times = await store.rename_times([row["channel_id"] for row in items])
    can_manage = bot_permissions.allows(guild, "manage_channels")
    stats = []
    for row in items:
        channel = guild.get_channel(row["channel_id"]) if row["channel_id"] else None
        problem = row["problem"] or failed.get(row["key"])
        if problem is None and channel is not None and row["enabled"] and not _can_update(guild, channel):
            problem = "blocked"
        renamed = times.get(row["channel_id"] or 0)
        ids = {key: [str(i) for i in row.get(key, ())] for key in ("roles", "exclude")}
        stats.append({
            **{key: row.get(key) for key in ("key", "id", "source", "state", "enabled", "premium", "name", "emoji", "value", "match", "people")}, **ids,
            "label": row["label"], "channel_id": str(row["channel_id"]) if row["channel_id"] else None, "channel_name": getattr(channel, "name", None),
            "category": getattr(getattr(channel, "category", None), "name", None), "own_channel": (row["channel_id"] or 0) in data["adopted"],
            "problem": problem, "updated_at": renamed["at"] if renamed else None,
            "waiting": round(renamed["wait"]) if renamed and channel is not None and row["label"] and channel.name != row["label"] else 0,
            "missing_roles": [str(i) for i in row.get("roles", ()) if guild.get_role(i) is None],
        })
    active = any(row["enabled"] for row in stats)
    found = set(problems)
    if not can_manage:
        found.add("no_manage")
    elif active and not bot_permissions.allows(guild, "move_members"):
        found.add("no_move")
    category = store.category_of(guild, settings, custom)
    if settings["category_id"] and category is None:
        found.add("category_missing")
    states = [row["state"] for row in stats if row["id"]]
    counts = {row["key"]: row["value"] or 0 for row in items if not row["key"].startswith("custom:")}
    return {
        "version": 2, "guild_id": str(guild.id), "server": getattr(guild, "name", ""), "language": guild_locale.language(guild.id), "premium": premium,
        "configured": bool(options["setup_done"] or active or custom), "stats": stats, "options": options, "tokens": list(TOKENS), "intervals": list(store.INTERVALS),
        "slots": {"limit": limit(premium), "free": store.FREE_CUSTOM_COUNTERS, "premium": store.MAX_CUSTOM_COUNTERS, "stored": len(custom),
                  "active": states.count("active") + states.count("role_missing"), "paused": sum(state in ("limit", "premium") for state in states)},
        "issues": [{"code": code, "level": PROBLEMS[code][0], "text": list(PROBLEMS[code][1:])} for code in PROBLEMS if code in found],
        "problems": {code: list(PROBLEMS[code][1:]) for code in {row["problem"] for row in stats} if code in PROBLEMS},
        "category_id": str(category.id) if category else None, "category_name": category.name if category else None,
        "categories": [{"id": str(c.id), "name": c.name, "free": 50 - len(c.channels), "usable": bot_permissions.allows(guild, "view_channel", "manage_channels", channel=c)}
                       for c in ordered_channels(guild, "categories")],
        "voice_channels": _voice_choices(guild, settings, custom), "members": getattr(guild, "member_count", None) or len(guild.members),
        "role_options": [{"id": str(role.id), "name": role.name, "colour": getattr(getattr(role, "colour", None), "value", 0) or 0} for role in ordered_roles(guild) if role.id != guild.id],
        "counts": {**dict.fromkeys(store.LOCAL_KINDS, 0), **counts},
        **_former(guild, data, stats, can_manage, found),
    }


def _voice_choices(guild, settings: dict, custom: list[dict]) -> list[dict]:
    taken = {channel.id for channel in store.counter_channels(guild, settings, custom)} | {getattr(getattr(guild, "afk_channel", None), "id", 0)}
    return [{"id": str(channel.id), "name": channel.name, "category": getattr(getattr(channel, "category", None), "name", None)}
            for channel in ordered_channels(guild, "voice_channels") if channel.id not in taken and _can_update(guild, channel)]


def _former(guild, data: dict, stats: list[dict], can_manage: bool, found: set[str]) -> dict:
    """Keys of the first version, for dashboards that are still open during an update."""
    by_key = {row["key"]: row for row in stats}
    channels = {}
    for kind in store.KINDS:
        row, channel_id = by_key.get(kind), data["settings"][f"{kind}_channel_id"]
        channel = guild.get_channel(channel_id) if channel_id else None
        channels[kind] = {"id": str(channel_id) if channel_id else None, "name": row["channel_name"] if row else None, "missing": bool(channel_id and channel is None),
                          "can_update": _can_update(guild, channel), "category_id": str(channel.category_id) if getattr(channel, "category_id", None) else None}
    blocked = any(row["problem"] == "blocked" for row in stats)
    warning = PROBLEMS["no_manage"][1] if not can_manage else PROBLEMS["no_move"][1] if "no_move" in found else PROBLEMS["blocked"][1] if blocked else ""
    return {
        **{f"{kind}_enabled": data["settings"][f"{kind}_enabled"] for kind in store.KINDS}, "channels": channels,
        "counter_styles": {kind: {"name": entry["name"], "emoji": entry["emoji"]} for kind, entry in data["styles"].items()},
        "default_styles": store.default_styles(guild_locale.language(guild.id)), "global_stats_available": guild.id == store.MAIN_SUPPORT_GUILD_ID,
        "can_manage_channels": can_manage, "bot_administrator": bot_permissions.administrator(guild), "warning": warning,
        "custom_limit": store.MAX_CUSTOM_COUNTERS, "custom_warning": PROBLEMS["members"][1] if "members" in found else "", "role_counts_available": "members" not in found,
        "custom_counters": [{"id": row["id"], "name": row["name"], "emoji": row["emoji"], "enabled": row["enabled"], "count": row["value"], "channel_id": row["channel_id"], "channel_name": row["channel_name"],
                             "role_id": (row["roles"] or ["0"])[0], "role_name": getattr(guild.get_role(int((row["roles"] or ["0"])[0])), "name", None), "role_missing": bool(row["missing_roles"]),
                             "can_update": row["problem"] != "blocked"} for row in stats if row["id"]],
    }
