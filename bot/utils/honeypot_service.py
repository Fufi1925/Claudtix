"""Rules, checks and the warning message of the honeypot.

Dashboard, connected AIs and the Discord side all use this file, so a change is
checked the same way wherever it comes from.
"""
from __future__ import annotations

from datetime import timedelta

import discord

from utils import guild_locale, guild_modules, honeypot as store
from utils.application_emojis import load_collection
from utils.branding import brand_logo_url
from utils.dm_i18n import preserve
from utils.message_style import GREY

#: A channel people wrote in lately is a conversation, not a trap.
ACTIVE_DAYS = 14

# One sentence per problem: what is wrong and what to do about it.
PROBLEMS = {
    "not_loaded": ("Der Honeypot startet gerade. Versuche es gleich noch einmal.", "The honeypot is starting. Try again in a moment."),
    "off": ("Der Honeypot ist ausgeschaltet. Schalte ihn zuerst ein.", "The honeypot is turned off. Turn it on first."),
    "no_ban": ("Dem Bot fehlt die Berechtigung „Mitglieder bannen“.", "The bot needs the “Ban Members” permission."),
    "no_kick": ("Dem Bot fehlt die Berechtigung „Mitglieder kicken“.", "The bot needs the “Kick Members” permission."),
    "no_timeout": ("Dem Bot fehlt die Berechtigung „Mitglieder im Timeout“.", "The bot needs the “Timeout Members” permission."),
    "no_manage_channels": ("Dem Bot fehlt „Kanäle verwalten“, um den Köderkanal anzulegen. Gib ihm das Recht oder wähle selbst einen Kanal.",
                           "The bot needs “Manage Channels” to create the bait channel. Grant it or choose a channel yourself."),
    "low_role": ("Die Bot-Rolle steht ganz unten. Schiebe sie über die Rollen deiner Mitglieder, sonst bleibt die Maßnahme ohne Wirkung.",
                 "The bot role is at the very bottom. Move it above your members’ roles, otherwise the action has no effect."),
    "channel_missing": ("Den Köderkanal gibt es nicht mehr. Wähle einen anderen oder lass ihn neu anlegen.",
                        "The bait channel no longer exists. Choose another one or have it created again."),
    "channel_unknown": ("Diesen Kanal gibt es auf dem Server nicht.", "This channel does not exist on the server."),
    "channel_hidden": ("Mitglieder ohne Rolle sehen den Köderkanal nicht. Spam-Konten finden ihn so nicht.",
                       "Members without a role cannot see the bait channel, so spam accounts will not find it."),
    "channel_readonly": ("Mitglieder ohne Rolle dürfen im Köderkanal nicht schreiben. So kann niemand hineintappen.",
                         "Members without a role cannot write in the bait channel, so nobody can fall for it."),
    "channel_no_access": ("Der Bot darf in diesem Kanal nicht lesen oder schreiben.", "The bot cannot read or write in this channel."),
    "channel_reserved": ("Discord nutzt diesen Kanal für Systemnachrichten, Regeln oder Updates. Wähle einen anderen Köderkanal.",
                         "Discord uses this channel for system messages, rules or updates. Choose another bait channel."),
    "channel_active": ("In diesem Kanal haben Mitglieder in den letzten 14 Tagen geschrieben. Als Köderkanal träfe die Maßnahme alle, die dort weiterschreiben.",
                       "Members have written in this channel during the last 14 days. As a bait channel, the action would hit everyone who keeps writing there."),
    "channel_unreadable": ("Der Bot kann den Verlauf dieses Kanals nicht prüfen. Gib ihm „Nachrichtenverlauf anzeigen“ oder bestätige den Kanal.",
                           "The bot cannot check this channel’s history. Grant “Read Message History” or confirm the channel."),
    "message_missing": ("Die Warnung steht nicht im Köderkanal. Sende sie neu.", "The warning is not in the bait channel. Send it again."),
    "message_failed": ("Die Warnung konnte nicht gesendet werden. Prüfe, ob der Bot im Köderkanal schreiben darf.",
                       "The warning could not be sent. Check whether the bot can write in the bait channel."),
    "create_failed": ("Discord hat den neuen Kanal abgelehnt. Wähle einen vorhandenen Kanal oder versuche es später.",
                      "Discord refused the new channel. Choose an existing channel or try again later."),
    "log_missing": ("Den Protokollkanal gibt es nicht mehr. Wähle einen anderen.", "The log channel no longer exists. Choose another one."),
    "log_no_access": ("Der Bot darf im Protokollkanal nicht schreiben.", "The bot cannot write in the log channel."),
    "log_is_bait": ("Protokoll und Köder brauchen verschiedene Kanäle.", "The log and the bait need different channels."),
    "ping_without_log": ("Die Rolle wird erst erwähnt, wenn ein Protokollkanal gewählt ist.", "The role is only mentioned once a log channel is set."),
    "ping_unknown": ("Die Rolle für Benachrichtigungen gibt es nicht mehr.", "The role for notifications no longer exists."),
    "observing": ("Der Honeypot beobachtet nur. Kein Konto wird bestraft.", "The honeypot only observes. No account is punished."),
    "invalid": ("Eine Angabe ist ungültig. Prüfe deine Eingaben.", "A value is invalid. Check what you entered."),
    "too_many": ("Höchstens 50 Rollen und 50 Mitglieder können ausgenommen werden.", "You can exempt at most 50 roles and 50 members."),
    "role_unknown": ("Eine ausgewählte Rolle gibt es nicht mehr. Lade die Seite neu.", "A selected role no longer exists. Reload the page."),
    "mentions": ("@everyone und @here sind in der Warnung nicht erlaubt.", "@everyone and @here are not allowed in the warning."),
}
_WARNINGS = {"low_role", "message_missing", "log_missing", "log_no_access", "ping_without_log", "ping_unknown", "observing"}
#: A team member can be confirmed for these two after reading the consequence.
CONFIRMABLE = {"channel_active", "channel_unreadable"}


class HoneypotError(Exception):
    def __init__(self, code: str):
        self.code = code
        self.de, self.en = PROBLEMS[code]
        super().__init__(self.de)


def tr(language: str, de: str, en: str) -> str:
    return de if language == "de" else en


def icon(key: str) -> str:
    return load_collection()[f"mono_{key}"]


# ── the warning ─────────────────────────────────────────────────────

CONSEQUENCE = {
    "softban": ("**Wer hier schreibt, wird automatisch vom Server entfernt.** Die letzten Nachrichten des Kontos werden gelöscht.",
                "**Anyone who writes here is removed from the server automatically.** The account’s recent messages are deleted."),
    "kick": ("**Wer hier schreibt, wird automatisch vom Server entfernt.**",
             "**Anyone who writes here is removed from the server automatically.**"),
    "ban": ("**Wer hier schreibt, wird automatisch gebannt.** Die letzten Nachrichten des Kontos werden gelöscht.",
            "**Anyone who writes here is banned automatically.** The account’s recent messages are deleted."),
    "timeout": ("**Wer hier schreibt, kann auf dem ganzen Server vorübergehend nicht mehr schreiben.**",
                "**Anyone who writes here is temporarily muted on the whole server.**"),
    "observe": ("**Nachrichten in diesem Kanal werden dem Serverteam gemeldet.**",
                "**Messages in this channel are reported to the server team.**"),
}


def default_notice(action: str, language: str) -> dict:
    return {"title": tr(language, "Bitte nicht schreiben", "Please do not write here"),
            "text": tr(language, "Dieser Kanal ist eine Falle für Spam-Bots und gestohlene Konten. Für Mitglieder gibt es hier nichts zu tun.",
                       "This channel is a trap for spam bots and hijacked accounts. There is nothing for members to do here.")
            + "\n\n" + tr(language, *CONSEQUENCE[action])}


def notice(settings: dict, language: str) -> dict:
    """The text of the warning. A server's own title or text always wins."""
    default = default_notice(settings["action"], language)
    return {"title": settings["notice_title"] or default["title"], "text": settings["notice_text"] or default["text"]}


def notice_view(settings: dict, language: str, button: discord.ui.Button) -> discord.ui.LayoutView:
    words = notice(settings, language)
    view = discord.ui.LayoutView(timeout=None)
    box = discord.ui.Container(accent_colour=discord.Colour(GREY))
    box.add_item(discord.ui.Section(
        discord.ui.TextDisplay(f"## {icon('blocked')} {words['title']}"),
        discord.ui.TextDisplay(words["text"]),
        accessory=discord.ui.Thumbnail(brand_logo_url(), description="CloudTIX")))
    box.add_item(discord.ui.Separator())
    box.add_item(discord.ui.ActionRow(button))
    view.add_item(box)
    # Both languages are written here; a server's own words are never translated.
    view._cloudtix_own_design = True
    return preserve(view)


# ── who is left alone ───────────────────────────────────────────────

STAFF_PERMISSIONS = ("administrator", "manage_guild", "manage_channels", "manage_roles", "manage_messages",
                     "ban_members", "kick_members", "moderate_members")


def exemption(member, settings: dict) -> str | None:
    """Why this account is not punished, or None."""
    if member.bot:
        return "bot"
    if member.id == getattr(getattr(member, "guild", None), "owner_id", None):
        return "owner"
    if member.id in settings["whitelist_users"]:
        return "member"
    allowed = set(settings["whitelist_roles"])
    if allowed and any(role.id in allowed for role in getattr(member, "roles", ())):
        return "role"
    permissions = getattr(member, "guild_permissions", None)
    if settings["protect_staff"] and permissions and any(getattr(permissions, name, False) for name in STAFF_PERMISSIONS):
        return "staff"
    return None


def needed_permission(action: str) -> tuple[str, str] | None:
    """The bot permission for an action and the problem if it is missing."""
    return {"softban": ("ban_members", "no_ban"), "ban": ("ban_members", "no_ban"), "kick": ("kick_members", "no_kick"),
            "timeout": ("moderate_members", "no_timeout")}.get(action)


# ── checks ──────────────────────────────────────────────────────────


def _reserved(guild) -> set[int]:
    return {channel.id for channel in (getattr(guild, name, None) for name in
            ("system_channel", "rules_channel", "public_updates_channel", "safety_alerts_channel")) if channel}


async def check_channel(guild, channel_id: int, *, confirmed=False):
    """A channel someone picked as bait. Raises with the reason if it is unsafe."""
    channel = guild.get_channel(channel_id)
    if channel is None or channel not in guild.text_channels:
        raise HoneypotError("channel_unknown")
    if channel.id in _reserved(guild):
        raise HoneypotError("channel_reserved")
    access = channel.permissions_for(guild.me)
    if not (access.view_channel and access.send_messages):
        raise HoneypotError("channel_no_access")
    if confirmed:
        return channel
    if not access.read_message_history:
        raise HoneypotError("channel_unreadable")
    since = discord.utils.utcnow() - timedelta(days=ACTIVE_DAYS)
    try:
        async for message in channel.history(limit=100, after=since, oldest_first=False):
            if not message.author.bot and not message.is_system():
                raise HoneypotError("channel_active")
    except discord.HTTPException as error:
        raise HoneypotError("channel_unreadable") from error
    return channel


def issues(guild, settings: dict) -> list[dict]:
    """Everything that keeps the honeypot from working, worst first."""
    found: list[str] = []
    me = guild.me
    if me is None:
        return []
    needed = needed_permission(settings["action"])
    if needed and not getattr(me.guild_permissions, needed[0]):
        found.append(needed[1])
    elif needed and me.top_role.is_default():
        found.append("low_role")
    if settings["enabled"]:
        channel = guild.get_channel(settings["channel_id"]) if settings["channel_id"] else None
        if channel is None:
            found.append("channel_missing")
        else:
            access, everyone = channel.permissions_for(me), channel.permissions_for(guild.default_role)
            if channel.id in _reserved(guild):
                found.append("channel_reserved")
            if not (access.view_channel and access.send_messages):
                found.append("channel_no_access")
            if not everyone.view_channel:
                found.append("channel_hidden")
            elif not everyone.send_messages:
                found.append("channel_readonly")
            if not settings["message_id"]:
                found.append("message_missing")
        if settings["action"] == "observe":
            found.append("observing")
    elif not settings["custom_channel_id"] and not me.guild_permissions.manage_channels:
        found.append("no_manage_channels")
    elif settings["custom_channel_id"] and guild.get_channel(settings["custom_channel_id"]) is None:
        found.append("channel_missing")
    if settings["log_channel_id"]:
        log = guild.get_channel(settings["log_channel_id"])
        if log is None:
            found.append("log_missing")
        elif not (log.permissions_for(me).view_channel and log.permissions_for(me).send_messages):
            found.append("log_no_access")
    elif settings["ping_role_id"]:
        found.append("ping_without_log")
    if settings["ping_role_id"] and guild.get_role(settings["ping_role_id"]) is None:
        found.append("ping_unknown")
    return sorted(({"code": code, "level": "info" if code == "observing" else "warning" if code in _WARNINGS else "error",
                    "de": PROBLEMS[code][0], "en": PROBLEMS[code][1]} for code in found),
                  key=lambda item: ("error", "warning", "info").index(item["level"]))


# ── changes ─────────────────────────────────────────────────────────

EDITABLE = {"custom_channel_id", *store.DEFAULTS}


def _number(value) -> int:
    if isinstance(value, bool) or not str(value).isdigit() or int(value) >= 2**63:
        raise HoneypotError("invalid")
    return int(value)


async def clean(guild, changes: dict, current: dict, *, confirmed=False) -> dict:
    """Checked values for the store. Nothing is corrected silently."""
    result: dict = {}
    for key, value in changes.items():
        if key not in EDITABLE:
            raise HoneypotError("invalid")
        if key == "action":
            if value not in store.ACTIONS:
                raise HoneypotError("invalid")
        elif key in ("timeout_minutes", "delete_days"):
            low, high = (1, store.MAX_TIMEOUT_MINUTES) if key == "timeout_minutes" else (0, store.MAX_DELETE_DAYS)
            if type(value) is not int or not low <= value <= high:
                raise HoneypotError("invalid")
        elif key in ("protect_staff", "notify_member"):
            if type(value) is not bool:
                raise HoneypotError("invalid")
        elif key in ("notice_title", "notice_text"):
            if value is not None and not isinstance(value, str) or len(value or "") > (store.MAX_TITLE if key == "notice_title" else store.MAX_TEXT):
                raise HoneypotError("invalid")
            value = (value or "").strip() or None
            if value and ("@everyone" in value or "@here" in value):
                raise HoneypotError("mentions")
        elif key in ("whitelist_roles", "whitelist_users"):
            if not isinstance(value, (list, tuple)):
                raise HoneypotError("invalid")
            value = list(dict.fromkeys(_number(item) for item in value))
            if len(value) > store.MAX_ROLES:
                raise HoneypotError("too_many")
            if key == "whitelist_roles":
                # A role deleted in Discord disappears; a new unknown one is a mistake.
                if any(guild.get_role(item) is None and item not in current[key] for item in value):
                    raise HoneypotError("role_unknown")
                value = [item for item in value if guild.get_role(item) is not None and item != guild.id]
        elif value in (None, "", "0"):
            value = None
        else:
            value = _number(value)
            if key == "ping_role_id" and (guild.get_role(value) is None or value == guild.id):
                raise HoneypotError("role_unknown")
            if key == "log_channel_id" and value != current[key]:
                channel = guild.get_channel(value)
                if channel is None:
                    raise HoneypotError("channel_unknown")
                access = channel.permissions_for(guild.me)
                if not (access.view_channel and access.send_messages):
                    raise HoneypotError("log_no_access")
            if key == "custom_channel_id" and value != current[key]:
                await check_channel(guild, value, confirmed=confirmed)
        result[key] = value
    after = {**current, **result}
    bait = after["custom_channel_id"] or (None if "custom_channel_id" in result else current["channel_id"])
    if after["log_channel_id"] and after["log_channel_id"] == bait:
        raise HoneypotError("log_is_bait")
    return result


def _cog(bot):
    cog = bot.get_cog("Honeypot")
    if cog is None:
        raise HoneypotError("not_loaded")
    return cog


async def update(bot, guild, changes: dict, *, confirmed=False) -> dict:
    """Save settings and bring Discord in line. A channel that cannot be set up
    leaves the former honeypot untouched."""
    cog = _cog(bot)
    db = await cog._db()
    before = await store.get(db, guild.id)
    changes = await clean(guild, changes, before, confirmed=confirmed)
    moved = "custom_channel_id" in changes and changes["custom_channel_id"] != before["custom_channel_id"]
    if moved:
        changes.update(channel_id=None, message_id=None)
    after = await store.save(db, guild.id, **changes)
    if not after["enabled"]:
        return after
    if moved:
        try:
            await cog.activate(guild)
        except Exception:
            await store.save(db, guild.id, **{key: before[key] for key in (*changes, "enabled")})
            raise
        await cog.retire_notice(guild, before)
    elif {"action", "notice_title", "notice_text"} & changes.keys():
        await cog.publish(guild)
    return await store.get(db, guild.id)


async def switch(bot, guild, enabled: bool, *, confirmed=False) -> dict:
    """Turning off keeps channel, message and settings for the next time."""
    cog = _cog(bot)
    db = await cog._db()
    if enabled:
        current = await store.get(db, guild.id)
        needed = needed_permission(current["action"])
        if needed and not getattr(guild.me.guild_permissions, needed[0]):
            raise HoneypotError(needed[1])
        if current["custom_channel_id"] and not current["enabled"]:
            # While it was off, people may have started to talk there.
            await check_channel(guild, current["custom_channel_id"], confirmed=confirmed)
        await cog.activate(guild)
    else:
        await store.save(db, guild.id, enabled=False)
    await guild_modules.set_enabled(guild.id, "honeypot", enabled)
    return await store.get(db, guild.id)


async def reset(bot, guild, scope: str) -> dict:
    """Back to the defaults. Channel, switch and numbers stay."""
    if scope not in ("message", "all"):
        raise HoneypotError("invalid")
    keys = ("notice_title", "notice_text") if scope == "message" else tuple(store.DEFAULTS)
    return await update(bot, guild, {key: store.DEFAULTS[key] for key in keys})


async def renew(bot, guild) -> dict:
    """Send the warning again, and the channel too if it was deleted."""
    cog = _cog(bot)
    db = await cog._db()
    settings = await store.get(db, guild.id)
    if not settings["enabled"]:
        raise HoneypotError("off")
    await cog.activate(guild)
    return await store.get(db, guild.id)


def language(guild) -> str:
    return guild_locale.language(guild.id)
