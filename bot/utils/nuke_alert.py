"""What Anti-Nuke tells the team, and what it keeps about an incident.

One incident is one message. It appears when the burst is over and is edited if
more follows. The rules about who hears what are the owner's own:

* Could the bot do nothing at all, nothing is posted.
* Something harmless that was stopped stays in the dashboard, unless the team
  wants every incident in the channel.
* The owner gets a direct message only if the server was really being destroyed
  and somebody was stopped for it.
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import sqlite3
import time
from typing import Any

import discord

from utils import guild_owner
from utils.community_cards import transaction
from utils.protection_cards import NO_PINGS, card, link, name_of, tr

log = logging.getLogger(__name__)
DB_PATH = "db/anti.db"
ALERT_CHANNEL_NAME = "nuke-alarm"
# A DM cannot be muted. One attack sends one.
DM_COOLDOWN = 900.0
KEEP_DAYS, KEEP_ROWS = 90, 200
_last_dm: dict[int, float] = {}

OUTCOMES = ("stopped", "partial", "observed", "no_perms", "blind", "disabled")
LABELS = {
    "channel_create": ("Kanal erstellt", "Channel created"), "channel_delete": ("Kanal gelöscht", "Channel deleted"),
    "channel_update": ("Kanal geändert", "Channel changed"), "role_create": ("Rolle erstellt", "Role created"),
    "role_delete": ("Rolle gelöscht", "Role deleted"), "role_update": ("Rolle geändert", "Role changed"),
    "ban": ("Mitglied gebannt", "Member banned"), "kick": ("Mitglied gekickt", "Member kicked"), "prune": ("Mitglieder bereinigt", "Members pruned"),
    "webhook_create": ("Webhook erstellt", "Webhook created"), "webhook_delete": ("Webhook gelöscht", "Webhook deleted"),
    "webhook_update": ("Webhook geändert", "Webhook changed"), "bot_add": ("Bot hinzugefügt", "Bot added"),
    "everyone": ("@everyone erwähnt", "@everyone mentioned"), "guild_update": ("Server geändert", "Server changed"),
    "integration": ("Integration hinzugefügt", "Integration added"), "member_update": ("Teamrechte vergeben", "Team permissions granted"),
    "self_promotion": ("Selbst Administrator vergeben", "Made themselves administrator"),
}
RESULTS = {
    "banned": ("Gebannt", "Banned"), "kicked": ("Vom Server entfernt", "Removed from the server"), "stripped": ("Teamrollen entzogen", "Team roles removed"),
    "timed_out": ("Eine Stunde Timeout", "Timed out for one hour"), "gone": ("Hat den Server bereits verlassen", "Already left the server"),
    "observed": ("Keine, nur beobachtet", "None, only observed"), "failed": ("Discord hat die Maßnahme verweigert", "Discord refused the action"),
}
# Without help a server does not come back from these.
DESTRUCTIVE = frozenset({"channel_delete", "role_delete", "prune", "guild_update"})


DEFAULTS = {"enabled": 1, "channel_id": None, "create_channel": 1, "clean_channels": 1, "ping_owner": 1, "dm_owner": 1, "offer_rebuild": 1,
            # A report channel full of "somebody gave a role" is not read anymore when it matters.
            "post_incidents": 0}


def _schema(db) -> None:
    db.execute("CREATE TABLE IF NOT EXISTS nuke_alerts (guild_id INTEGER PRIMARY KEY, enabled INTEGER DEFAULT 1, channel_id INTEGER, create_channel INTEGER DEFAULT 1,"
               " clean_channels INTEGER DEFAULT 1, ping_owner INTEGER DEFAULT 1, dm_owner INTEGER DEFAULT 1)")
    db.execute("CREATE TABLE IF NOT EXISTS nuke_incidents (id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id INTEGER NOT NULL, action TEXT NOT NULL, outcome TEXT NOT NULL,"
               " executor_id INTEGER, executor_name TEXT, detail TEXT, at REAL NOT NULL)")
    for table, columns in (("nuke_alerts", (("offer_rebuild", "INTEGER DEFAULT 1"), ("post_incidents", "INTEGER DEFAULT 0"))),
                           # One row per incident instead of one per event.
                           ("nuke_incidents", (("counts", "TEXT"), ("undone", "INTEGER DEFAULT 0"), ("failed", "INTEGER DEFAULT 0"), ("result", "TEXT")))):
        have = {row[1] for row in db.execute(f"PRAGMA table_info({table})").fetchall()}
        for name, definition in columns:
            if name not in have:
                db.execute(f"ALTER TABLE {table} ADD COLUMN {name} {definition}")
    db.execute("CREATE INDEX IF NOT EXISTS nuke_incidents_guild ON nuke_incidents (guild_id, at DESC)")
    db.execute("CREATE INDEX IF NOT EXISTS nuke_incidents_at ON nuke_incidents (at)")


def _connect(*, write=True):
    return transaction(DB_PATH, _schema, "nuke_incidents", write=write)


def _settings(db, guild_id: int) -> dict:
    row = db.execute(f"SELECT {', '.join(DEFAULTS)} FROM nuke_alerts WHERE guild_id=?", (int(guild_id),)).fetchone()
    return {key: default if row is None or row[index] is None and key != "channel_id" else row[index] for index, (key, default) in enumerate(DEFAULTS.items())}


def _load(guild_id: int) -> dict:
    with _connect(write=False) as db:
        return _settings(db, guild_id)


def _save(guild_id: int, updates: dict) -> dict:
    with _connect() as db:
        merged = {**_settings(db, guild_id), **{key: value for key, value in updates.items() if key in DEFAULTS}}
        channel = merged.pop("channel_id")
        merged = {**{key: int(bool(value)) for key, value in merged.items()}, "channel_id": int(channel) if str(channel or "").isdigit() else None}
        db.execute(f"INSERT OR REPLACE INTO nuke_alerts (guild_id, {', '.join(merged)}) VALUES ({', '.join('?' * (len(merged) + 1))})", (int(guild_id), *merged.values()))
        return merged


async def get_settings(guild_id: int) -> dict:
    try:
        return await asyncio.to_thread(_load, guild_id)
    except sqlite3.Error:
        log.exception("Anti-Nuke report settings unreadable for %s", guild_id)
        return dict(DEFAULTS)  # During an attack the report matters more.


async def save_settings(guild_id: int, updates: dict) -> dict:
    return await asyncio.to_thread(_save, guild_id, updates)


def outcome(incident) -> str:
    if incident.result == "observed":
        return "observed"
    if incident.result != "failed":
        return "stopped"
    return "partial" if incident.undone else "no_perms"


def _store(guild_id: int, person, record: int | None, values: tuple) -> int:
    with _connect() as db:
        if record:
            db.execute("UPDATE nuke_incidents SET action=?, outcome=?, counts=?, undone=?, failed=?, result=? WHERE id=?", (*values, record))
            return record
        now = time.time()
        record = db.execute("INSERT INTO nuke_incidents (action, outcome, counts, undone, failed, result, guild_id, executor_id, executor_name, detail, at) VALUES (?,?,?,?,?,?,?,?,?,'',?)",
                            (*values, guild_id, person.id, str(getattr(person, "name", "") or "")[:100], now)).lastrowid
        db.execute("DELETE FROM nuke_incidents WHERE at < ?", (now - KEEP_DAYS * 86400,))
        db.execute("DELETE FROM nuke_incidents WHERE guild_id=? AND id NOT IN (SELECT id FROM nuke_incidents WHERE guild_id=? ORDER BY at DESC LIMIT ?)", (guild_id, guild_id, KEEP_ROWS))
        return record


async def store_incident(incident) -> None:
    """Create or update the one row of this incident."""
    action = max(incident.counts, key=lambda name: (name in DESTRUCTIVE, incident.counts[name]))
    values = (action, outcome(incident), json.dumps(dict(incident.counts)), incident.undone, incident.failed, incident.result)
    try:
        incident.record = await asyncio.to_thread(_store, incident.guild.id, incident.person, incident.record, values)
    except sqlite3.Error:
        log.exception("Anti-Nuke incident not stored for %s", incident.guild.id)


def _incidents(guild_id: int, limit: int) -> list[dict]:
    with _connect(write=False) as db:
        cursor = db.execute("SELECT * FROM nuke_incidents WHERE guild_id=? ORDER BY at DESC LIMIT ?", (guild_id, max(1, min(limit, KEEP_ROWS))))
        names = [column[0] for column in cursor.description]
        return [dict(zip(names, row)) for row in cursor.fetchall()]


async def incidents(guild_id: int, limit: int = 50) -> list[dict]:
    """Newest first. A storage error is raised: an empty list would look like a quiet server."""
    return await asyncio.to_thread(_incidents, guild_id, limit)


def erase_user(user_id: int) -> int:
    with _connect() as db:
        return db.execute("DELETE FROM nuke_incidents WHERE executor_id=?", (int(user_id),)).rowcount


# ── where to ────────────────────────────────────────────────────────


def private_channel(guild, channel) -> bool:
    """Reports name people. They never go where every member reads along."""
    me = guild.me
    allowed = channel.permissions_for(me) if channel is not None and me is not None and hasattr(channel, "send") else None
    return bool(allowed and allowed.view_channel and allowed.send_messages and not channel.permissions_for(guild.default_role).view_channel)


async def alert_channel(guild, settings: dict, *, create: bool = True):
    """The chosen channel, one for the team, or a new private one. None if all of that fails."""
    me = guild.me
    if me is None:
        return None
    chosen = guild.get_channel(int(settings["channel_id"])) if settings.get("channel_id") else None
    if chosen is not None and hasattr(chosen, "send"):
        allowed = chosen.permissions_for(me)
        if allowed.view_channel and allowed.send_messages:
            return chosen  # Picked by the team, private or not.
    for name in (ALERT_CHANNEL_NAME, "mod-log", "modlog", "logs", "staff", "admin", "team"):
        for channel in guild.text_channels:
            if name in channel.name.lower() and private_channel(guild, channel):
                return channel
    if not create or not settings.get("create_channel") or not me.guild_permissions.manage_channels:
        return None
    try:
        return await guild.create_text_channel(
            ALERT_CHANNEL_NAME, reason="CloudTIX Anti-Nuke",
            topic=tr(guild.id, "Meldungen von Anti-Nuke. Nur für das Team.", "Anti-Nuke reports. For the team only."),
            overwrites={guild.default_role: discord.PermissionOverwrite(view_channel=False),
                        me: discord.PermissionOverwrite(view_channel=True, send_messages=True, embed_links=True)})
    except discord.HTTPException:
        return None


def missing_permissions(guild) -> list[str]:
    from utils.bot_permissions import required
    return required(guild)


def recovery_buttons(guild, *, restore: bool = False) -> list:
    """Links instead of callbacks: they still work after a restart."""
    from utils.links import guild_dashboard_url
    buttons = []
    client_id = os.getenv("PARTNER_BOT_CLIENT_ID", "").strip()
    if restore and client_id:
        from utils import partner_bot
        buttons.append(link(tr(guild.id, "Server wiederherstellen", "Restore server"),
                            partner_bot.invite_url(client_id, guild_id=guild.id, user_id=guild_owner.owner_id(guild))))
    buttons.append(link(tr(guild.id, "Anti-Nuke öffnen", "Open Anti-Nuke"), guild_dashboard_url(guild.id, "antinuke")))
    return [button for button in buttons if button is not None]


# ── the wording ─────────────────────────────────────────────────────


def label(guild_id, action: str) -> str:
    return tr(guild_id, *LABELS.get(action, (action, action)))


def summary(guild_id, counts) -> str:
    return ", ".join(f"{count}× {label(guild_id, name)}" for name, count in sorted(counts.items(), key=lambda item: -item[1])[:6])


def audit_reason(guild, counts) -> str:
    return f"CloudTIX Anti-Nuke: {summary(guild.id, counts)}"[:400]


def _repaired(incident) -> str:
    gid, parts = incident.guild.id, []
    if incident.undone:
        parts.append(tr(gid, f"{incident.undone} rückgängig gemacht", f"{incident.undone} undone"))
    if incident.failed:
        parts.append(tr(gid, f"{incident.failed} nicht möglich", f"{incident.failed} not possible"))
    if incident.permanent:
        parts.append(tr(gid, f"{incident.permanent} endgültig", f"{incident.permanent} permanent"))
    return " · ".join(parts)


def incident_card(incident, *, private: bool = False):
    guild, kind = incident.guild, outcome(incident)
    gid = guild.id
    symbol, title, text = {
        "stopped": ("shield_check", tr(gid, "Angriff gestoppt", "Attack stopped"), ""),
        "partial": ("warning", tr(gid, "Schaden behoben, Person noch aktiv", "Damage undone, person still active"),
                    tr(gid, "Discord hat die Maßnahme verweigert. Entzieht der Person die Teamrollen und schiebt die Bot-Rolle weiter nach oben.",
                       "Discord refused the action. Remove the person’s team roles and move the bot role further up.")),
        "observed": ("search", tr(gid, "Auffällige Änderungen", "Unusual changes"),
                     tr(gid, "Anti-Nuke beobachtet nur. Es wurde nichts rückgängig gemacht.", "Anti-Nuke only observes. Nothing was undone.")),
        "no_perms": ("warning", tr(gid, "Angriff nicht gestoppt", "Attack not stopped"), ""),
    }[kind]
    rows = [("member", tr(gid, "Person", "Person"), name_of(incident.person)),
            ("checklist", tr(gid, "Ausgelöst durch", "Triggered by"), summary(gid, incident.counts)),
            ("sword", tr(gid, "Maßnahme", "Action"), tr(gid, *RESULTS[incident.result])),
            ("restart", tr(gid, "Änderungen", "Changes"), _repaired(incident))]
    if private:
        rows.insert(0, ("server", "Server", discord.utils.escape_markdown(guild.name)))
    return card(symbol, title, rows, text=text, buttons=recovery_buttons(guild, restore=_needs_rebuild(incident)),
                footer=tr(gid, "Die nächsten 15 Minuten kommen keine weiteren Direktnachrichten.", "No further direct messages for the next 15 minutes.") if private else "")


def _needs_rebuild(incident) -> bool:
    """Only if destroyed things could not be brought back by CloudTIX itself."""
    return sum(incident.counts[name] for name in DESTRUCTIVE) >= 2 and incident.undone < incident.total and incident.result != "observed"


async def report(bot, incident) -> None:
    """Store the incident, then tell whoever has to know. Called again if more follows."""
    guild, kind = incident.guild, outcome(incident)
    if kind == "no_perms":
        return
    await store_incident(incident)
    settings = await get_settings(guild.id)
    if not settings["enabled"]:
        return
    moved = incident.replaced.get(int(settings["channel_id"] or 0))
    if moved:
        settings = await save_settings(guild.id, {"channel_id": moved})
    severe = any(name in DESTRUCTIVE for name in incident.counts)
    if severe or kind == "observed" or settings["post_incidents"]:
        try:
            if incident.message is not None:
                await incident.message.edit(view=incident_card(incident), allowed_mentions=NO_PINGS)
            else:
                channel = await alert_channel(guild, settings)
                if channel is not None:
                    incident.message = await channel.send(view=incident_card(incident), allowed_mentions=NO_PINGS)
                    remember_attack(guild.id, channel.id)
        except discord.HTTPException as error:
            log.warning("Anti-Nuke report not posted in %s (%s)", guild.id, type(error).__name__)
    if _needs_rebuild(incident) and settings["offer_rebuild"] and kind != "observed":
        await open_backup_channel(guild)
    stopped = incident.result in ("banned", "kicked", "stripped")
    if severe and stopped and settings["dm_owner"] and _last_dm.get(guild.id, 0) + DM_COOLDOWN <= time.time():
        _last_dm[guild.id] = time.time()
        await _tell_owner(bot, guild, incident_card(incident, private=True))


async def _tell_owner(bot, guild, view) -> bool:
    try:
        owner = await guild_owner.recipient(bot, guild)
        if owner is None:
            return False
        await guild_owner.send_notification(owner, guild, view=view, allowed_mentions=NO_PINGS)
        return True
    except (discord.HTTPException, OSError):
        return False  # Direct messages are closed.


async def report_self_promotion(bot, guild, member, role, *, removed: bool, timed_out: bool, observed: bool = False) -> None:
    """Somebody gave themselves Administrator. Stays in the channel, the owner only
    hears about it if there is none."""
    from collections import Counter
    from utils.antinuke_engine import Incident
    gid, now = guild.id, time.monotonic()
    row = Incident(guild, member, "strip", now, now, Counter({"self_promotion": 1}), undone=int(removed), failed=int(not removed and not observed),
                   result="observed" if observed else "stripped" if removed else "failed")
    await store_incident(row)
    settings = await get_settings(gid)
    if not settings["enabled"]:
        return
    done = [tr(gid, "Rolle entzogen", "Role removed") if removed else tr(gid, "Nur beobachtet", "Only observed") if observed else
            tr(gid, "Rolle konnte nicht entzogen werden. Prüft das sofort.", "The role could not be removed. Check this right away.")]
    if timed_out:
        done.append(tr(gid, "10 Minuten Timeout", "10 minute timeout"))
    view = lambda private=False: card(
        "warning" if not removed else "shield_check", tr(gid, "Selbst Administrator vergeben", "Made themselves administrator"),
        [("server", "Server", discord.utils.escape_markdown(guild.name) if private else ""), ("member", "Person", name_of(member)),
         ("role", tr(gid, "Rolle", "Role"), discord.utils.escape_markdown(role.name)), ("sword", tr(gid, "Maßnahme", "Action"), " · ".join(done))],
        buttons=recovery_buttons(guild))
    channel = await alert_channel(guild, settings)
    if channel is not None:
        try:
            await channel.send(view=view(), allowed_mentions=NO_PINGS)
            return
        except discord.HTTPException:
            pass
    await _tell_owner(bot, guild, view(True))


async def send_test(guild) -> Any:
    """Where a report would land. Returns the channel or None."""
    settings = await get_settings(guild.id)
    channel = await alert_channel(guild, settings)
    if channel is None:
        return None
    await channel.send(view=card(
        "shield_check", tr(guild.id, "Testmeldung", "Test report"), [],
        text=tr(guild.id, "Es ist nichts passiert. Meldungen von Anti-Nuke erscheinen ab jetzt in diesem Kanal.",
                "Nothing happened. Anti-Nuke reports will appear in this channel."),
        buttons=recovery_buttons(guild)), allowed_mentions=NO_PINGS)
    return channel


# ── the way to the template bot ─────────────────────────────────────

_recent_attack: dict[int, dict] = {}
# How long after an attack an arriving template bot counts as a rescue.
RESCUE_WINDOW = 3600.0
BACKUP_CHANNEL_NAME = "backup"
TEMPLATE_TRIGGER = "!start"
# Discord is still setting the member up when it joins.
TEMPLATE_TRIGGER_DELAY = 2.0


def remember_attack(guild_id: int, channel_id: int | None) -> None:
    _recent_attack[int(guild_id)] = {"at": time.time(), "channel_id": int(channel_id) if channel_id else None}


def recent_attack(guild_id: int) -> dict | None:
    entry = _recent_attack.get(int(guild_id))
    if entry and time.time() - entry["at"] > RESCUE_WINDOW:
        _recent_attack.pop(int(guild_id), None)
        return None
    return entry


def clear_attack(guild_id: int) -> None:
    _recent_attack.pop(int(guild_id), None)


_opening: dict[int, asyncio.Lock] = {}


async def open_backup_channel(guild) -> None:
    """One private channel with the way back, if CloudTIX could not restore everything."""
    async with _opening.setdefault(guild.id, asyncio.Lock()):
        known = recent_attack(guild.id)
        if known and known.get("rebuild"):
            return
        if guild.me is None or not guild.me.guild_permissions.manage_channels:
            return
        gid = guild.id
        channel = next((item for item in guild.text_channels if item.name == BACKUP_CHANNEL_NAME and private_channel(guild, item)), None)
        try:
            if channel is None:
                channel = await guild.create_text_channel(
                    BACKUP_CHANNEL_NAME, reason="CloudTIX Anti-Nuke",
                    overwrites={guild.default_role: discord.PermissionOverwrite(view_channel=False),
                                guild.me: discord.PermissionOverwrite(view_channel=True, send_messages=True, manage_channels=True)})
            await channel.send(view=card(
                "server_backup", tr(gid, "Server wiederherstellen", "Restore the server"), [],
                text=tr(gid, "Nicht alles kam von selbst zurück.\n1. Auf **Server wiederherstellen** tippen und den Bot bestätigen\n2. Er baut Kanäle und Rollen aus einer Vorlage neu auf\n\n"
                        "Gibt es ein CloudTIX-Backup, kannst du es auch im Dashboard einspielen.",
                        "Not everything came back by itself.\n1. Tap **Restore server** and confirm the bot\n2. It rebuilds channels and roles from a template\n\n"
                        "If there is a CloudTIX backup, you can also restore it in the dashboard."),
                buttons=recovery_buttons(guild, restore=True)), allowed_mentions=NO_PINGS)
        except discord.HTTPException as error:
            log.warning("Anti-Nuke backup channel not created in %s (%s)", gid, type(error).__name__)
            return
        remember_attack(gid, channel.id)
        _recent_attack[gid]["rebuild"] = True
