"""Puts members in jail and gives them back exactly what they had.

Order matters. The roles are stored first, then Discord swaps them in a single
request, and the stored copy disappears only once Discord confirmed that the
member has the roles again. If a step fails, the previous state stays.

Cog, buttons and dashboard share this module. Everything asynchronous here runs
on the bot's own event loop (api.dependencies.run_on_bot_loop).
"""
from __future__ import annotations

import asyncio
from collections import defaultdict, deque
from contextlib import asynccontextmanager
import logging
import re
import time

import discord

from utils import guild_locale, jail_store as store
from utils.application_emojis import load_collection
from utils.dm_i18n import preserve

LOG = logging.getLogger(__name__)
GREY = 0xC7C7CC
MIN_SECONDS, MAX_SECONDS = 60, 365 * 86400
SYNC_PAUSE = 1.5   # Discord passes category permissions on to synced channels.
MAX_PERSONAL = 40   # Personal channel locks per member, a safety limit.
SETTLE_SECONDS = 20  # Discord reports our own change back within this time.

settings_cache: dict[int, dict] = {}
active: dict[tuple[int, int], dict] = {}
jobs: dict[int, dict] = {}
_tasks: dict[int, asyncio.Task] = {}
_busy: set[tuple[int, int]] = set()
_locks: dict[tuple[int, int], asyncio.Lock] = {}
_touched: dict[tuple[int, int], float] = {}
_taken: dict[tuple[int, int], deque] = defaultdict(lambda: deque(maxlen=6))
_revision = 0

# One sentence per problem: what is wrong and what to do about it.
PROBLEMS = {
    "module_off": ("Jail ist ausgeschaltet. Schalte das Modul zuerst ein.", "Jail is turned off. Turn the module on first."),
    "not_configured": ("Richte zuerst Jail-Rolle und Jail-Kanal ein.", "Set up the jail role and the jail channel first."),
    "role_missing": ("Die Jail-Rolle gibt es nicht mehr. Wähle eine andere oder richte Jail neu ein.", "The jail role no longer exists. Choose another one or set up jail again."),
    "channel_missing": ("Den Jail-Kanal gibt es nicht mehr. Wähle einen anderen oder richte Jail neu ein.", "The jail channel no longer exists. Choose another one or set up jail again."),
    "role_high": ("Die Jail-Rolle steht über der Bot-Rolle. Schiebe die Bot-Rolle darüber.", "The jail role is above the bot role. Move the bot role above it."),
    "role_managed": ("Die Jail-Rolle gehört einer Integration und kann nicht vergeben werden.", "The jail role belongs to an integration and cannot be assigned."),
    "role_admin": ("Die Jail-Rolle hat Administratorrechte. Nimm ihr diese Rechte.", "The jail role has administrator permissions. Remove them from the role."),
    "no_manage_roles": ("Dem Bot fehlt die Berechtigung „Rollen verwalten“.", "The bot needs the “Manage Roles” permission."),
    "no_manage_channels": ("Dem Bot fehlt die Berechtigung „Kanäle verwalten“.", "The bot needs the “Manage Channels” permission."),
    "not_member": ("Diese Person ist nicht auf dem Server.", "This person is not on the server."),
    "owner": ("Der Serverinhaber kann nicht ins Jail.", "The server owner cannot be jailed."),
    "bot": ("Bots können nicht ins Jail.", "Bots cannot be jailed."),
    "self_jail": ("Du kannst dich nicht selbst ins Jail setzen.", "You cannot jail yourself."),
    "self_release": ("Du kannst dich nicht selbst freilassen.", "You cannot release yourself."),
    "rank": ("Die höchste Rolle dieses Mitglieds steht nicht unter deiner.", "This member’s highest role is not below yours."),
    "member_high": ("Das Mitglied hat eine Rolle über der Bot-Rolle. Schiebe die Bot-Rolle höher, sonst bleibt diese Rolle bestehen.", "This member has a role above the bot role. Move the bot role higher, otherwise that role stays."),
    "member_admin": ("Das Mitglied hat Administratorrechte über eine Integration. Jail hätte keine Wirkung.", "This member has administrator permissions through an integration. Jail would have no effect."),
    "not_jailed": ("Dieses Mitglied ist nicht im Jail.", "This member is not in jail."),
    "refused": ("Discord hat die Änderung abgelehnt. Prüfe, ob die Bot-Rolle über allen betroffenen Rollen steht.", "Discord refused the change. Check that the bot role is above every affected role."),
    "unavailable": ("Discord antwortet gerade nicht. Versuche es gleich noch einmal.", "Discord is not responding right now. Try again in a moment."),
    "duration": ("Die Dauer muss zwischen 1 Minute und 365 Tagen liegen.", "The duration must be between 1 minute and 365 days."),
}


class JailError(Exception):
    def __init__(self, code: str, *, uncertain: bool = False):
        self.code = code
        # Discord may have applied the change although no answer arrived.
        self.uncertain = uncertain
        self.de, self.en = PROBLEMS[code]
        super().__init__(self.de)

    def text(self, language: str) -> str:
        return tr(language, self.de, self.en)


# ── wording and cards ───────────────────────────────────────────────


def icon(key: str) -> str:
    return load_collection()[f"mono_{key}"]


def tr(language: str, de: str, en: str) -> str:
    return de if language == "de" else en


def field(key: str, name: str, value: str) -> str:
    return f"{icon(key)} **{name}:** {value}"


def _amount(count: int, one: str, many: str) -> str:
    return f"{count} {one if count == 1 else many}"


def duration_text(seconds: int | None, language: str) -> str:
    if not seconds:
        return tr(language, "Bis zur Freilassung", "Until released")
    minutes = max(1, round(seconds / 60))
    days, minutes = divmod(minutes, 1440)
    hours, minutes = divmod(minutes, 60)
    parts = [(days, tr(language, "Tag", "day"), tr(language, "Tage", "days")),
             (hours, tr(language, "Stunde", "hour"), tr(language, "Stunden", "hours")),
             (minutes, tr(language, "Minute", "minute"), tr(language, "Minuten", "minutes"))]
    return ", ".join(_amount(*part) for part in parts if part[0])


_UNITS = {"m": 60, "h": 3600, "d": 86400, "t": 86400, "w": 604800}


def parse_duration(text: str | None) -> int | None:
    """Seconds for `30m`, `2h`, `1d12h` or `1w`; None when it is not a duration at all."""
    value = str(text or "").strip().lower()
    if not re.fullmatch(r"(?:\d{1,6}[mhdtw])+", value):
        return None
    seconds = sum(int(amount) * _UNITS[unit] for amount, unit in re.findall(r"(\d+)([mhdtw])", value))
    if not MIN_SECONDS <= seconds <= MAX_SECONDS:
        raise JailError("duration")
    return seconds


def plain(value, limit=500) -> str:
    """A written reason as one harmless line."""
    return discord.utils.escape_markdown(discord.utils.escape_mentions(" ".join(str(value or "").split())[:limit]))


def card(key: str, title: str, *sections: str, buttons=(), dm=False) -> discord.ui.LayoutView:
    view = discord.ui.LayoutView(timeout=None)
    box = discord.ui.Container(accent_colour=None if dm else discord.Colour(GREY))
    box.add_item(discord.ui.TextDisplay(f"### {icon(key)} {title}"))
    for section in sections:
        if section:
            box.add_item(discord.ui.Separator())
            box.add_item(discord.ui.TextDisplay(section[:3500]))
    if buttons:
        box.add_item(discord.ui.ActionRow(*buttons))
    view.add_item(box)
    return preserve(view)


def _roles_line(ids, language: str) -> str:
    ids = list(ids)
    if not ids:
        return tr(language, "Keine", "None")
    shown, rest = " ".join(f"<@&{role}>" for role in ids[:15]), len(ids) - 15
    return f"{shown} +{rest}" if rest > 0 else shown


def facts(entry: dict, language: str, *, roles=True) -> str:
    end = entry.get("ends_at")
    lines = [field("message", tr(language, "Grund", "Reason"),
                   plain(entry["reason"]) or tr(language, "Kein Grund angegeben", "No reason given"))]
    if entry.get("mod_id"):
        lines.append(field("moderator", tr(language, "Moderator", "Moderator"), f"<@{entry['mod_id']}>"))
    lines.append(field("timer", tr(language, "Ende", "Ends"), f"<t:{end}:F> · <t:{end}:R>" if end else duration_text(None, language)))
    if roles:
        lines.append(field("role", tr(language, "Gesicherte Rollen", "Saved roles"), _roles_line(entry["roles"], language)))
    return "\n".join(lines)


def problem_card(problem: JailError, language: str) -> discord.ui.LayoutView:
    return card("warning", tr(language, "Das hat nicht geklappt", "That did not work"), problem.text(language))


class ReleaseButton(discord.ui.DynamicItem[discord.ui.Button], template=r"cloudtix:jail:release:(?P<user>[0-9]{15,21})"):
    def __init__(self, user_id: int, language: str = "en"):
        self.user_id = int(user_id)
        super().__init__(discord.ui.Button(
            label=tr(language, "Freilassen", "Release"), style=discord.ButtonStyle.secondary,
            emoji=discord.PartialEmoji.from_str(icon("unlocked")), custom_id=f"cloudtix:jail:release:{int(user_id)}"))

    @classmethod
    async def from_custom_id(cls, interaction, item, match):
        return cls(int(match["user"]))

    async def callback(self, interaction: discord.Interaction):
        guild = interaction.guild
        language = guild_locale.language(guild.id)
        await interaction.response.defer(ephemeral=True, thinking=True)
        if not may_use(interaction.user, await load_settings(guild.id)):
            view = card("permission_denied", tr(language, "Keine Berechtigung", "No permission"),
                        tr(language, "Du brauchst „Rollen verwalten“ oder die Mod-Rolle dieses Servers.",
                           "You need “Manage Roles” or this server’s moderator role."))
        else:
            try:
                view = released_card(await release(guild, self.user_id, actor=interaction.user), language)
            except JailError as problem:
                view = problem_card(problem, language)
        await interaction.followup.send(view=view, ephemeral=True, allowed_mentions=discord.AllowedMentions.none())


def released_card(result: dict, language: str) -> discord.ui.LayoutView:
    cause = {
        "released": tr(language, "Freigelassen", "Released"),
        "expired": tr(language, "Zeit abgelaufen", "Time is up"),
        "manual": tr(language, "Jail-Rolle wurde in Discord entfernt", "Jail role was removed in Discord"),
        "left": tr(language, "Nicht mehr auf dem Server", "No longer on the server"),
        "banned": tr(language, "Wurde gebannt", "Was banned"),
    }[result["outcome"]]
    lines = [field("member", tr(language, "Mitglied", "Member"), f"<@{result['entry']['user_id']}>"),
             field("info", tr(language, "Anlass", "Cause"), cause)]
    if result["actor_id"]:
        lines.append(field("moderator", tr(language, "Moderator", "Moderator"), f"<@{result['actor_id']}>"))
    if result["present"]:
        lines.append(field("role", tr(language, "Zurückgegebene Rollen", "Roles given back"), _roles_line(result["restored"], language)))
    note = ""
    if result["blocked"]:
        text = tr(language, "Diese Rollen stehen über der Bot-Rolle. Vergib sie bitte selbst:",
                  "These roles are above the bot role. Please assign them yourself:")
        note = f"{icon('warning')} {text} {_roles_line(result['blocked'], language)}"
    elif result["gone"]:
        text = tr(language, "Gelöschte Rollen konnte CloudTIX nicht zurückgeben.", "Deleted roles could not be given back.")
        note = f"{icon('info')} {text}"
    return card("unlocked", tr(language, "Mitglied aus dem Jail entlassen", "Member released from jail"), "\n".join(lines), note)


# ── rules ───────────────────────────────────────────────────────────


def may_use(member, settings: dict) -> bool:
    from utils.owner_commands import actor_permissions
    permissions = actor_permissions(member)
    return bool(permissions.administrator or permissions.manage_roles or
                settings.get("mod_role") and any(role.id == settings["mod_role"] for role in getattr(member, "roles", ())))


def role_problem(guild, role_id) -> str | None:
    role = guild.get_role(role_id) if role_id else None
    if not role_id:
        return "not_configured"
    if role is None:
        return "role_missing"
    me = guild.me
    if not me.guild_permissions.manage_roles:
        return "no_manage_roles"
    if role.managed:
        return "role_managed"
    if role >= me.top_role:
        return "role_high"
    if getattr(getattr(role, "permissions", None), "administrator", False):
        return "role_admin"
    return None


def channel_problem(guild, channel_id) -> str | None:
    if not channel_id:
        return "not_configured"
    return None if guild.get_channel(channel_id) else "channel_missing"


def _own_roles(member) -> list:
    return [role for role in member.roles if not role.is_default()]


def _removable(guild, role, jail_role_id) -> bool:
    return not role.managed and role.id != jail_role_id and role < guild.me.top_role


def _check_target(guild, member, actor) -> None:
    from utils.owner_commands import is_owner_actor
    if member.id == guild.owner_id:
        raise JailError("owner")
    if member.bot:
        raise JailError("bot")
    if actor is not None:
        if actor.id == member.id:
            raise JailError("self_jail")
        if actor.id != guild.owner_id and not is_owner_actor(actor):
            top = getattr(actor, "top_role", None)
            if top is None or member.top_role >= top:
                raise JailError("rank")
    for role in _own_roles(member):
        if role.managed:
            if role.permissions.administrator:
                raise JailError("member_admin")
        elif role >= guild.me.top_role:
            raise JailError("member_high")


def sees(channel, target) -> bool:
    return bool(channel.permissions_for(target).view_channel)


def open_channels(guild, settings: dict) -> list:
    """Channels a member with only the jail role could still open."""
    role = guild.get_role(settings["jail_role"]) if settings["jail_role"] else None
    if role is None:
        return []
    return [channel for channel in guild.channels if channel.id != settings["jail_channel"]
            and not isinstance(channel, discord.CategoryChannel)
            and channel.overwrites_for(role).view_channel is not False and sees(channel, role)]


# ── memory ──────────────────────────────────────────────────────────


def _remember(entry: dict | None, key) -> None:
    global _revision
    _revision += 1
    if entry is None:
        active.pop(key, None)
    else:
        active[key] = entry
    _touched[key] = time.monotonic()


async def load_settings(guild_id: int) -> dict:
    settings_cache[guild_id] = await asyncio.to_thread(store.settings, guild_id)
    return settings_cache[guild_id]


async def refresh() -> None:
    """Take over what another process or the dashboard stored."""
    before = _revision
    settings, entries = await asyncio.to_thread(store.snapshot)
    if before != _revision:
        return  # Something changed while reading; the next round is exact.
    settings_cache.clear()
    settings_cache.update(settings)
    active.clear()
    active.update(entries)


@asynccontextmanager
async def _exclusive(key):
    lock = _locks.setdefault(key, asyncio.Lock())
    async with lock:
        _busy.add(key)
        try:
            yield
        finally:
            _busy.discard(key)
    if not lock.locked() and not getattr(lock, "_waiters", None):
        _locks.pop(key, None)


async def _member(guild, user_id):
    member = guild.get_member(user_id)
    if member is not None:
        return member
    try:
        return await guild.fetch_member(user_id)
    except discord.NotFound:
        return None
    except discord.HTTPException as error:
        raise JailError("unavailable") from error


async def _set_roles(member, roles, reason: str):
    """Swap all roles in one request and make sure Discord really did it."""
    try:
        updated = await member.edit(roles=roles, reason=reason[:500])
    except discord.Forbidden as error:
        raise JailError("refused") from error
    except (discord.HTTPException, asyncio.TimeoutError, OSError) as error:
        raise JailError("unavailable", uncertain=getattr(error, "status", 500) >= 500) from error
    updated = updated or member
    if not {role.id for role in roles} <= {role.id for role in updated.roles}:
        raise JailError("refused", uncertain=True)
    return updated


async def _send(target, view, mentions=None) -> bool:
    if target is None:
        return False
    try:
        await target.send(view=view, allowed_mentions=mentions or discord.AllowedMentions.none())
        return True
    except (discord.HTTPException, AttributeError):
        return False


async def _log(guild, settings, view) -> None:
    if settings["log_channel"]:
        await _send(guild.get_channel(settings["log_channel"]), view)


# ── in and out ──────────────────────────────────────────────────────


async def _open_jail_channel(guild, settings) -> None:
    """The jail channel must stay readable even if someone changed it meanwhile."""
    channel, role = guild.get_channel(settings["jail_channel"]), guild.get_role(settings["jail_role"])
    overwrite = channel.overwrites_for(role)
    if overwrite.view_channel and overwrite.read_message_history and overwrite.send_messages is not None:
        return
    overwrite.update(view_channel=True, read_message_history=True)
    if overwrite.send_messages is None:
        overwrite.send_messages = True
    try:
        await channel.set_permissions(role, overwrite=overwrite, reason="CloudTIX Jail")
    except discord.HTTPException:
        LOG.info("Jail channel permissions unchanged (guild=%s)", guild.id)


def _leaks(guild, member, settings) -> list:
    """Channels the member still sees. Personal access, such as an own ticket, is left alone."""
    return [channel for channel in guild.channels if channel.id != settings["jail_channel"]
            and not isinstance(channel, discord.CategoryChannel) and sees(channel, member)
            and channel.overwrites_for(member).view_channel is None]


async def _hide_rest(guild, member, entry, settings):
    """Close what a role the bot cannot take away, such as Server Booster, keeps open."""
    leaks = _leaks(guild, member, settings)
    if not leaks or not guild.me.guild_permissions.manage_channels:
        return entry, [channel.id for channel in leaks]
    chosen = leaks[:MAX_PERSONAL]
    entry = await asyncio.to_thread(store.change, entry["guild_id"], entry["user_id"],
                                    closed=[*entry["closed"], *(channel.id for channel in chosen)])
    failed = [channel.id for channel in leaks[MAX_PERSONAL:]]
    for channel in chosen:
        try:
            await channel.set_permissions(member, overwrite=discord.PermissionOverwrite(view_channel=False), reason="CloudTIX Jail")
        except (discord.HTTPException, asyncio.TimeoutError, OSError):
            failed.append(channel.id)
    return entry, failed


async def _unhide(guild, user_id: int, channel_ids) -> None:
    for channel_id in channel_ids:
        channel = guild.get_channel(channel_id)
        if channel is None:
            continue
        try:
            # Works for members who already left, too.
            await channel._state.http.delete_channel_permissions(channel_id, user_id, reason="CloudTIX Jail")
        except (discord.HTTPException, asyncio.TimeoutError, OSError):
            LOG.info("Personal jail overwrite remains (guild=%s, channel=%s)", guild.id, channel_id)


async def imprison(guild, user_id: int, *, actor=None, reason: str = "", seconds: int | None = None) -> dict:
    """Jail a member. Someone already inside gets the new reason and end, never a new role copy."""
    from utils import guild_modules
    if seconds is not None and not MIN_SECONDS <= seconds <= MAX_SECONDS:
        raise JailError("duration")
    if not guild_modules.is_enabled(guild.id, "jail"):
        raise JailError("module_off")
    settings = await load_settings(guild.id)
    for problem in (role_problem(guild, settings["jail_role"]), channel_problem(guild, settings["jail_channel"])):
        if problem:
            raise JailError(problem)
    jail_role = guild.get_role(settings["jail_role"])
    key = (guild.id, int(user_id))
    reason = " ".join(str(reason or "").split())[:500]
    ends_at = int(time.time()) + seconds if seconds else None
    actor_id = getattr(actor, "id", None)
    async with _exclusive(key):
        member = await _member(guild, int(user_id))
        if member is None:
            raise JailError("not_member")
        _check_target(guild, member, actor)
        entry = await asyncio.to_thread(store.get, *key)
        if entry and entry["state"] != "active" and not any(role.id in (entry["jail_role"], jail_role.id) for role in member.roles):
            await asyncio.to_thread(store.drop, *key)  # Never took effect.
            entry = None
        inside = {entry["jail_role"]} if entry else set()
        current = [role for role in _own_roles(member) if role.id not in inside]
        kept = [role for role in current if role.managed]
        taken = [role.id for role in current if _removable(guild, role, jail_role.id)]
        changed = entry is not None
        if entry:
            values = {"mod_id": actor_id, "ends_at": ends_at, "roles": [*entry["roles"], *taken]}
            if reason:
                values["reason"] = reason
            previous = entry
            entry = await asyncio.to_thread(store.change, *key, **values)
        else:
            entry = await asyncio.to_thread(store.begin, *key, mod_id=actor_id, reason=reason, ends_at=ends_at,
                                            roles=taken, jail_role=jail_role.id)
        await _open_jail_channel(guild, settings)
        try:
            member = await _set_roles(member, [*kept, jail_role], f"CloudTIX Jail · {getattr(actor, 'name', 'CloudTIX')}: {reason or '-'}")
        except JailError as problem:
            if changed:
                entry = await asyncio.to_thread(store.change, *key, mod_id=previous["mod_id"], ends_at=previous["ends_at"],
                                                reason=previous["reason"], roles=entry["roles"])
            elif not problem.uncertain:
                await asyncio.to_thread(store.drop, *key)
                entry = None
            # An uncertain entry stays pending. The next check looks at the member.
            _remember(entry, key)
            raise
        entry = await asyncio.to_thread(store.change, *key, state="active", jail_role=jail_role.id)
        entry, still_open = await _hide_rest(guild, member, entry, settings)
        _remember(entry, key)
    if getattr(member, "voice", None) and member.voice.channel:
        try:
            await member.move_to(None, reason="CloudTIX Jail")
        except discord.HTTPException:
            pass
    await _announce(guild, member, entry, settings, changed, still_open)
    return {"entry": entry, "changed": changed, "open_channels": still_open}


def jailed_card(entry, language, *, changed=False, still_open=()):
    title = tr(language, "Jail-Zeit geändert", "Jail time changed") if changed else tr(language, "Mitglied ist im Jail", "Member is in jail")
    warning = ""
    if still_open:
        text = tr(language, "Einige Kanäle sind noch sichtbar. Öffne im Dashboard **Jail** und wähle **Kanäle sperren**.",
                  "Some channels are still visible. Open **Jail** in the dashboard and choose **Lock channels**.")
        warning = f"{icon('warning')} {text}\n" + " ".join(f"<#{channel}>" for channel in still_open[:10])
    who = field("member", tr(language, "Mitglied", "Member"), f"<@{entry['user_id']}>")
    return card("jail", title, f"{who}\n{facts(entry, language)}", warning, buttons=[ReleaseButton(entry["user_id"], language)])


async def _announce(guild, member, entry, settings, changed, still_open) -> None:
    language = guild_locale.language(guild.id)
    server = plain(guild.name, 100)
    back = tr(language, "Deine Rollen sind gespeichert. Du bekommst sie bei der Freilassung zurück.",
              "Your roles are saved. You get them back when you are released.")
    tasks = [_log(guild, settings, jailed_card(entry, language, changed=changed, still_open=still_open))]
    if settings["notify_member"]:
        title = tr(language, f"Du bist auf {server} im Jail", f"You are in jail on {server}")
        tasks.append(_send(member, card("jail", title, facts(entry, language, roles=False), f"{icon('info')} {back}", dm=True)))
    if settings["notify_channel"] and not changed:
        tasks.append(_send(guild.get_channel(settings["jail_channel"]), card(
            "jail", tr(language, "Du bist im Jail", "You are in jail"), f"<@{member.id}>\n{facts(entry, language, roles=False)}",
            f"{icon('info')} {back}"), discord.AllowedMentions(everyone=False, roles=False, users=[member])))
    await asyncio.gather(*tasks)


async def release(guild, user_id: int, *, actor=None, outcome: str = "released") -> dict:
    """Give all roles back. The stored copy stays until Discord confirmed them."""
    from utils.owner_commands import is_owner_actor
    key = (guild.id, int(user_id))
    if actor is not None and actor.id == key[1] and not is_owner_actor(actor) and actor.id != guild.owner_id:
        raise JailError("self_release")
    settings = await load_settings(guild.id)
    async with _exclusive(key):
        entry = await asyncio.to_thread(store.get, *key)
        if entry is None:
            _remember(None, key)
            raise JailError("not_jailed")
        member = None if outcome == "banned" else await _member(guild, key[1])
        restored, blocked, gone = [], [], []
        if member is None:
            outcome = "banned" if outcome == "banned" else "left"
        else:
            jail_ids = {entry["jail_role"], settings["jail_role"]}
            for role_id in entry["roles"]:
                role = guild.get_role(role_id)
                if role_id in jail_ids:
                    continue
                if role is None:
                    gone.append(role_id)
                elif role >= guild.me.top_role:
                    blocked.append(role_id)
                elif not role.managed and not role.is_default():
                    restored.append(role)
            target = {role.id: role for role in [*(role for role in _own_roles(member) if role.id not in jail_ids), *restored]}
            await _set_roles(member, list(target.values()), f"CloudTIX Jail · {getattr(actor, 'name', 'CloudTIX')}: {outcome}")
        await _unhide(guild, key[1], entry["closed"])
        await asyncio.to_thread(store.finish, entry, released_by=getattr(actor, "id", None), outcome=outcome)
        _remember(None, key)
        _taken.pop(key, None)
    result = {"entry": entry, "outcome": outcome, "present": member is not None, "actor_id": getattr(actor, "id", None),
              "restored": [role.id for role in restored], "blocked": blocked, "gone": gone}
    language = guild_locale.language(guild.id)
    server = plain(guild.name, 100)
    notices = [_log(guild, settings, released_card(result, language))]
    if member is not None:
        channel = guild.get_channel(settings["jail_channel"]) if settings["jail_channel"] else None
        # The former bot also let members in one by one and never removed that.
        if channel is not None and channel.overwrites_for(member).view_channel:
            try:
                await channel.set_permissions(member, overwrite=None, reason="CloudTIX Jail")
            except discord.HTTPException:
                pass
        if settings["notify_member"]:
            title = tr(language, f"Du bist auf {server} wieder frei", f"You are free again on {server}")
            text = (tr(language, "Einige Rollen konnte CloudTIX nicht zurückgeben. Frag dafür das Serverteam.",
                       "Some roles could not be given back. Ask the server team about them.") if blocked or gone else
                    tr(language, "Du hast deine früheren Rollen zurück.", "You have your previous roles back."))
            notices.append(_send(member, card("unlocked", title, text, dm=True)))
    await asyncio.gather(*notices)
    return result


# ── keeping it that way ─────────────────────────────────────────────


async def rejoin(guild, member) -> None:
    """Leaving and coming back does not end the jail."""
    key = (guild.id, member.id)
    entry = active.get(key)
    if entry is None or key in _busy:
        return
    if entry["state"] != "active":
        await asyncio.to_thread(store.drop, *key)
        _remember(None, key)
        return
    role = guild.get_role(entry["jail_role"]) if entry["jail_role"] else None
    if role is None:
        return
    async with _exclusive(key):
        extra = [item.id for item in _own_roles(member) if _removable(guild, item, role.id)]
        if extra:
            entry = await asyncio.to_thread(store.change, *key, roles=[*entry["roles"], *extra])
        await _set_roles(member, [*(item for item in _own_roles(member) if item.managed), role], "CloudTIX Jail · rejoin")
        _remember(entry, key)


async def enforce(guild, member) -> None:
    """Handle roles someone changed by hand while the member is in jail.

    Removing the jail role means freedom. Any other role that appears is kept
    safe with the rest and comes back at the end.
    """
    key = (guild.id, member.id)
    entry = active.get(key)
    if entry is None or key in _busy or entry["state"] != "active":
        return
    jail_role = guild.get_role(entry["jail_role"]) if entry["jail_role"] else None
    if jail_role is None:
        return
    if jail_role not in member.roles:
        joined = getattr(member, "joined_at", None)
        if joined and joined.timestamp() > entry["started_at"]:
            await rejoin(guild, member)
        else:
            await release(guild, member.id, outcome="manual")
        return
    extra = [role.id for role in _own_roles(member) if _removable(guild, role, jail_role.id)]
    if not extra:
        return
    # Another bot may insist on its role. Do not fight it forever.
    attempts, now = _taken[key], time.monotonic()
    if len(attempts) == attempts.maxlen and now - attempts[0] < 600:
        return
    attempts.append(now)
    async with _exclusive(key):
        entry = await asyncio.to_thread(store.change, *key, roles=[*entry["roles"], *extra])
        if entry is None:
            return
        await _set_roles(member, [*(role for role in _own_roles(member) if role.managed), jail_role], "CloudTIX Jail")
        _remember(entry, key)


def settled(key) -> bool:
    """False while Discord may still be reporting our own last change."""
    return key not in _busy and time.monotonic() - _touched.get(key, -SETTLE_SECONDS) >= SETTLE_SECONDS


async def adopt(guild, member, entry) -> None:
    """Take over an entry of the former bot, or one cut off by a restart."""
    key = (entry["guild_id"], entry["user_id"])
    role_id = entry["jail_role"] or settings_cache.get(key[0], {}).get("jail_role")
    async with _exclusive(key):
        if role_id and any(role.id == role_id for role in member.roles):
            entry = await asyncio.to_thread(store.change, *key, state="active", jail_role=role_id,
                                            roles=[role for role in entry["roles"] if role != role_id])
        else:
            # The member was never jailed or is long free. Giving old roles
            # back now would undo what the team decided since.
            await asyncio.to_thread(store.drop, *key)
            entry = None
        _remember(entry, key)


# ── channels ────────────────────────────────────────────────────────


async def close_channel(channel, role) -> bool:
    """True when the jail role can no longer open the channel."""
    overwrite = channel.overwrites_for(role)
    if overwrite.view_channel is False:
        return True
    overwrite.update(view_channel=False, send_messages=False, connect=False)
    try:
        await channel.set_permissions(role, overwrite=overwrite, reason="CloudTIX Jail")
        return True
    except (discord.HTTPException, asyncio.TimeoutError, OSError):
        return not sees(channel, role)


async def _lock_all(guild, role, jail_channel_id, job) -> None:
    try:
        channels = [channel for channel in guild.channels if channel.id != jail_channel_id]
        job["total"] = len(channels)
        groups = [channel for channel in channels if isinstance(channel, discord.CategoryChannel)]
        rest = [channel for channel in channels if not isinstance(channel, discord.CategoryChannel)]
        for group in (groups, rest):
            for channel in group:
                if not await close_channel(channel, role):
                    job["failed"] += 1
                job["done"] += 1
            if group is groups and groups and rest:
                await asyncio.sleep(SYNC_PAUSE)
    finally:
        job["running"] = False


async def setup(guild, *, wait: float = 8) -> dict:
    """Create what is missing and hide every other channel. Safe to repeat."""
    me = guild.me
    if not me.guild_permissions.manage_roles:
        raise JailError("no_manage_roles")
    if not me.guild_permissions.manage_channels:
        raise JailError("no_manage_channels")
    running = jobs.get(guild.id)
    if running and running["running"]:
        return {**running}
    job = jobs[guild.id] = {"running": True, "total": 0, "done": 0, "failed": 0, "created_role": False, "created_channel": False}
    try:
        settings = await load_settings(guild.id)
        role = guild.get_role(settings["jail_role"]) if settings["jail_role"] else None
        if role is None:
            role = await guild.create_role(name="Jailed", permissions=discord.Permissions.none(), colour=discord.Colour(0x8E8E93), reason="CloudTIX Jail")
            job["created_role"] = True
            await asyncio.to_thread(store.save_settings, guild.id, {"jail_role": role.id})
        else:
            problem = role_problem(guild, role.id)
            if problem:
                raise JailError(problem)
        channel = guild.get_channel(settings["jail_channel"]) if settings["jail_channel"] else None
        if channel is None:
            inside = discord.PermissionOverwrite(view_channel=True, send_messages=True, read_message_history=True)
            channel = await guild.create_text_channel("jail", reason="CloudTIX Jail", overwrites={
                guild.default_role: discord.PermissionOverwrite(view_channel=False), role: inside, me: inside})
            job["created_channel"] = True
            await asyncio.to_thread(store.save_settings, guild.id, {"jail_channel": channel.id})
        settings = await load_settings(guild.id)
        if not job["created_channel"]:
            await _open_jail_channel(guild, settings)
    except BaseException as error:
        job["running"] = False
        if isinstance(error, discord.Forbidden):
            raise JailError("refused") from error
        if isinstance(error, discord.HTTPException):
            raise JailError("unavailable") from error
        raise
    task = _tasks[guild.id] = asyncio.create_task(_lock_all(guild, role, channel.id, job), name=f"jail-channels-{guild.id}")
    await asyncio.wait({task}, timeout=wait)
    return {**job}


async def new_channel(channel) -> None:
    """A channel created later is hidden from the jail as well."""
    guild = channel.guild
    settings = settings_cache.get(guild.id)
    if not settings or not settings["jail_role"] or not guild.me.guild_permissions.manage_channels:
        return
    await asyncio.sleep(SYNC_PAUSE)
    settings = settings_cache.get(guild.id) or settings
    role = guild.get_role(settings["jail_role"])
    job = jobs.get(guild.id)
    if role is None or channel.id == settings["jail_channel"] or job and job["running"]:
        return
    await close_channel(channel, role)
