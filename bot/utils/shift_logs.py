"""Transactional shift-log outbox and bounded Discord delivery."""

from __future__ import annotations

import asyncio
from datetime import datetime, timezone
import json
import logging
import time

import discord

log = logging.getLogger(__name__)
_delivery_lock = asyncio.Lock()

SCHEMA = """
CREATE TABLE IF NOT EXISTS shift_log_events (
 id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id INTEGER NOT NULL,
 channel_id INTEGER NOT NULL, action TEXT NOT NULL, data TEXT NOT NULL,
 occurred_at REAL NOT NULL, attempts INTEGER NOT NULL DEFAULT 0,
 next_attempt REAL NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS shift_logs_due ON shift_log_events(next_attempt,id);
"""


async def queue(db, guild_id, action, data, *, at=None):
    """Use the caller's transaction: rolled-back actions never create logs."""
    row = await (
        await db.execute(
            "SELECT settings FROM team_tool_settings WHERE guild_id=? AND kind='shifts'",
            (guild_id,),
        )
    ).fetchone()
    channel = json.loads(row[0]).get("log_channel_id") if row else None
    if not channel:
        return
    await db.execute(
        "INSERT INTO shift_log_events(guild_id,channel_id,action,data,occurred_at) VALUES(?,?,?,?,?)",
        (
            guild_id,
            int(channel),
            action,
            json.dumps(data),
            time.time() if at is None else at,
        ),
    )


async def session_event(db, session_id, action, at, *, reason="manual"):
    row = await (
        await db.execute("SELECT * FROM shift_sessions WHERE id=?", (session_id,))
    ).fetchone()
    if row is None:
        return
    breaks = await (
        await db.execute(
            "SELECT started_at,ended_at FROM shift_breaks WHERE session_id=? ORDER BY id",
            (session_id,),
        )
    ).fetchall()
    ended = row["ended_at"] if row["ended_at"] is not None else at
    pause = sum(
        max(
            0, (b["ended_at"] if b["ended_at"] is not None else ended) - b["started_at"]
        )
        for b in breaks
    )
    data = {
        "member_id": str(row["user_id"]),
        "actor_id": (
            str(row["user_id"]) if reason in {"manual", "handover", "shift_end"} else ""
        ),
        "session_id": row["id"],
        "started_at": row["started_at"],
        "active_seconds": max(0, ended - row["started_at"] - pause),
        "pause_seconds": pause,
        "reason": reason,
    }
    if breaks and action == "break_end":
        data["break_seconds"] = max(0, ended - breaks[-1]["started_at"])
    await queue(db, row["guild_id"], action, data, at=at)


async def planning_event(db, guild_id, actor, item_id, action):
    """Resolve the actual record; support appointments never enter shift logs."""
    if action == "goal_save":
        goal = await (
            await db.execute(
                "SELECT minutes FROM operation_goals WHERE guild_id=? AND role_id=?",
                (guild_id, item_id),
            )
        ).fetchone()
        if goal:
            await queue(
                db,
                guild_id,
                "goal_save",
                {"actor_id": str(actor), "role_id": item_id, "minutes": goal[0]},
            )
        return
    if action in {"book", "booking_cancel"}:
        row = await (
            await db.execute(
                "SELECT i.*,b.user_id AS booked_user FROM operation_bookings b JOIN operation_items i ON i.id=b.slot_id WHERE b.guild_id=? AND b.id=?",
                (guild_id, item_id),
            )
        ).fetchone()
        if row is None or row["kind"] != "shift_slot":
            return
        event, member = (
            "booking_create" if action == "book" else "booking_cancel"
        ), row["booked_user"]
        status = "booked" if action == "book" else "cancelled"
    else:
        row = await (
            await db.execute(
                "SELECT * FROM operation_items WHERE guild_id=? AND id=?",
                (guild_id, item_id),
            )
        ).fetchone()
        if row is None or row["kind"] not in {
            "shift_slot",
            "swap",
            "handover",
            "absence",
            "probation",
        }:
            return
        member = row["owner_id"]
        event = row["kind"] + ("_create" if action == "create" else "_update")
        status = row["status"]
    details = json.loads(row["data"])
    if row["kind"] == "probation":
        member = details.get("user_id", member)
    await queue(
        db,
        guild_id,
        event,
        {
            "actor_id": str(actor),
            "member_id": member,
            "candidate_id": details.get("candidate_id"),
            "record_id": item_id,
            "status": status,
            "start": details.get("start"),
            "end": details.get("end"),
            # Deliberately keep free-form handover/review/absence text in its own workspace.
        },
    )


TITLES = {
    "settings_update": ("Schichteinstellungen gespeichert", "Shift settings saved"),
    "panel_publish": ("Schichtpanel veröffentlicht", "Shift panel published"),
    "week_archive": ("Schichtwoche archiviert", "Shift week archived"),
    "shift_start": ("Schicht begonnen", "Shift started"),
    "shift_end": ("Schicht beendet", "Shift ended"),
    "break_start": ("Pause begonnen", "Break started"),
    "break_end": ("Pause beendet", "Break ended"),
    "shift_slot_create": ("Schichttermin erstellt", "Planned shift created"),
    "shift_slot_update": ("Schichttermin geändert", "Planned shift updated"),
    "booking_create": ("Schichttermin gebucht", "Planned shift booked"),
    "booking_cancel": ("Schichtbuchung storniert", "Shift booking cancelled"),
    "swap_create": ("Schichttausch angeboten", "Shift exchange offered"),
    "swap_update": ("Schichttausch aktualisiert", "Shift exchange updated"),
    "handover_create": ("Schichtübergabe erstellt", "Shift handover created"),
    "handover_update": ("Schichtübergabe bestätigt", "Shift handover acknowledged"),
    "absence_create": ("Abwesenheit eingetragen", "Absence submitted"),
    "absence_update": ("Abwesenheit geprüft", "Absence reviewed"),
    "probation_create": ("Probezeit erstellt", "Probation created"),
    "probation_update": ("Probezeit geprüft", "Probation reviewed"),
    "goal_save": ("Schichtziel gespeichert", "Shift goal saved"),
}
STATUSES = {
    "booked": ("Gebucht", "Booked"),
    "open": ("Offen", "Open"),
    "pending": ("Ausstehend", "Pending"),
    "cancelled": ("Storniert", "Cancelled"),
    "approved": ("Genehmigt", "Approved"),
    "accepted": ("Angenommen", "Accepted"),
    "rejected": ("Abgelehnt", "Rejected"),
    "acknowledged": ("Bestätigt", "Acknowledged"),
    "passed": ("Bestanden", "Passed"),
    "failed": ("Nicht bestanden", "Failed"),
}
REASONS = {
    "absence": ("Über das Abmeldesystem abwesend gemeldet", "Marked absent through the absence system"),
    "absence_return": ("Rückkehr aus der Abwesenheit", "Returned from absence"),
    "left": ("Server verlassen", "Left the server"),
    "role_lost": (
        "Teamrolle oder Schichtberechtigung verloren",
        "Team role or shift eligibility lost",
    ),
    "handover": ("Mit Übergabe beendet", "Ended with a handover"),
    "shift_end": ("Zusammen mit der Schicht beendet", "Closed when the shift ended"),
}


def render(event, language):
    de = str(language).startswith("de")

    def text(pair):
        return pair[0 if de else 1]

    data = json.loads(event["data"])
    title = text(TITLES[event["action"]])
    if event["action"] == "shift_end" and data.get("reason") in {"left", "role_lost"}:
        title = text(("Schicht automatisch beendet", "Shift ended automatically"))
    stamp = int(event["occurred_at"])
    embed = discord.Embed(
        title=title,
        colour=0x83C8A1,
        timestamp=datetime.fromtimestamp(stamp, timezone.utc),
    )

    def field(label, value):
        embed.add_field(name=text(label), value=str(value), inline=False)

    if data.get("member_id"):
        field(("Mitglied", "Member"), f"<@{data['member_id']}> · `{data['member_id']}`")
    if data.get("candidate_id"):
        field(
            ("Tauschpartner", "Exchange partner"),
            f"<@{data['candidate_id']}> · `{data['candidate_id']}`",
        )
    actor = data.get("actor_id")
    field(
        ("Ausgeführt von", "Performed by"),
        f"<@{actor}> · `{actor}`" if actor else "CloudTIX",
    )
    field(("Zeitpunkt", "Time"), f"<t:{stamp}:F> · <t:{stamp}:R>")
    if data.get("reason") in REASONS:
        field(("Grund", "Reason"), text(REASONS[data["reason"]]))
    if data.get("started_at") is not None:
        field(("Schichtbeginn", "Shift start"), f"<t:{int(data['started_at'])}:F>")

    def duration(seconds):
        minutes, seconds = divmod(int(seconds), 60)
        hours, minutes = divmod(minutes, 60)
        return f"{hours} h {minutes:02d} min {seconds:02d} s"

    for key, label in [
        ("active_seconds", ("Aktive Dienstzeit", "Active duty")),
        ("pause_seconds", ("Pausen insgesamt", "Total breaks")),
        ("break_seconds", ("Beendete Pause", "Completed break")),
    ]:
        if key in data:
            field(label, duration(data[key]))
    if data.get("status"):
        field(
            ("Status", "Status"),
            text(STATUSES.get(data["status"], (data["status"], data["status"]))),
        )
    for key, label in [
        ("start", ("Geplanter Beginn", "Planned start")),
        ("end", ("Geplantes Ende", "Planned end")),
    ]:
        if data.get(key) is not None:
            field(label, f"<t:{int(data[key])}:F>")
    if data.get("role_id"):
        field(("Rolle", "Role"), f"<@&{data['role_id']}>")
    if "minutes" in data:
        field(("Wochenziel", "Weekly goal"), f"{data['minutes']} min")
    if data.get("channel_id"):
        field(("Panel-Kanal", "Panel channel"), f"<#{data['channel_id']}>")
    identifier = data.get(
        "session_id", data.get("record_id", data.get("message_id", ""))
    )
    footer = f"CloudTIX · {text(('Schichtprotokoll','Shift log'))}"
    embed.set_footer(text=footer + (f" · {identifier}" if identifier else ""))
    return embed


async def deliver(bot, *, limit=10):
    from utils import team_operations as store, guild_locale

    # Hosted bot workers can share the store in-process. Do not send a batch twice concurrently.
    async with _delivery_lock:
        guild_ids = [guild.id for guild in bot.guilds]
        if not guild_ids:
            return
        async with store.connection() as db:
            now = time.time()
            marks = ",".join("?" for _ in guild_ids)
            events = await (
                await db.execute(
                    f"SELECT e.* FROM shift_log_events e WHERE e.guild_id IN ({marks}) AND e.next_attempt<=? AND NOT EXISTS (SELECT 1 FROM shift_log_events p WHERE p.guild_id=e.guild_id AND p.channel_id=e.channel_id AND p.id<e.id AND p.next_attempt>?) ORDER BY e.id LIMIT ?",
                    (*guild_ids, now, now, limit),
                )
            ).fetchall()
        blocked = set()
        for row in events:
            if row["channel_id"] in blocked:
                continue
            guild = bot.get_guild(row["guild_id"])
            if guild is None:
                continue  # Another bot in the fleet may own this guild.
            config = await store.settings(guild.id, "shifts")
            async with store.connection() as db:
                if str(config.get("log_channel_id")) != str(row["channel_id"]):
                    await db.execute(
                        "DELETE FROM shift_log_events WHERE id=?", (row["id"],)
                    )
                    await db.commit()
                    continue
            channel = guild.get_channel(row["channel_id"])
            try:
                if not isinstance(channel, discord.TextChannel):
                    raise ValueError("Shift log channel is missing")
                permissions = channel.permissions_for(guild.me) if guild.me else None
                if not permissions or not (
                    permissions.administrator
                    or (
                        permissions.view_channel
                        and permissions.send_messages
                        and permissions.embed_links
                    )
                ):
                    raise ValueError("Shift log channel permissions are missing")
                async with asyncio.timeout(5):
                    await channel.send(
                        embed=render(row, guild_locale.language(guild.id)),
                        allowed_mentions=discord.AllowedMentions.none(),
                        nonce=f"shift:{row['id']}",
                    )
            except (discord.HTTPException, TimeoutError, ValueError):
                blocked.add(row["channel_id"])
                attempts = row["attempts"] + 1
                async with store.connection() as db:
                    await db.execute(
                        "UPDATE shift_log_events SET attempts=?,next_attempt=? WHERE id=?",
                        (
                            attempts,
                            time.time() + min(300, 5 * 2 ** min(attempts, 6)),
                            row["id"],
                        ),
                    )
                    await db.commit()
                if attempts in {1, 6}:
                    log.warning(
                        "Shift log delivery pending for guild %s, channel %s",
                        guild.id,
                        row["channel_id"],
                    )
            else:
                async with store.connection() as db:
                    await db.execute(
                        "DELETE FROM shift_log_events WHERE id=?", (row["id"],)
                    )
                    await db.commit()
