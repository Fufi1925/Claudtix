"""Team planning, support appointments and review workflows with scoped access."""

from __future__ import annotations

from datetime import datetime, timedelta
import json
import asyncio
import math
import time
import uuid
from zoneinfo import ZoneInfo

import discord
import aiosqlite

from utils import (
    operations_store as store,
    team_operations as shifts,
    shift_stats,
    guild_modules,
)

ZONE = ZoneInfo("Europe/Berlin")


def text(data, key, maximum=1000, *, required=True):
    value = data.get(key, "")
    if (
        not isinstance(value, str)
        or len(value) > maximum
        or (required and not value.strip())
    ):
        raise ValueError(f"Invalid {key} (maximum {maximum} characters).")
    return value.strip()


def number(data, key, low, high):
    value = data.get(key)
    if (
        isinstance(value, bool)
        or not isinstance(value, int)
        or not math.isfinite(value)
        or not low <= value <= high
    ):
        raise ValueError(f"Invalid {key}.")
    return value


def stamp(value):
    if not isinstance(value, str) or len(value) > 60:
        raise ValueError("Enter an ISO date and time.")
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if parsed.tzinfo is None:
            early, late = (
                parsed.replace(tzinfo=ZONE, fold=0),
                parsed.replace(tzinfo=ZONE, fold=1),
            )
            if early.utcoffset() != late.utcoffset():
                raise ValueError(
                    "This Berlin time is ambiguous or does not exist. Enter an explicit UTC offset."
                )
            parsed = early
        return parsed.timestamp()
    except (ValueError, OverflowError) as exc:
        raise ValueError(str(exc)) from None


def interval(data, *, future=True):
    start, end = stamp(data.get("start")), stamp(data.get("end"))
    if (
        not 0 < end - start <= 31 * 86400
        or (future and start <= time.time())
        or end > time.time() + 366 * 86400
    ):
        raise ValueError(
            "Choose a future interval of at most 31 days within the next year."
        )
    return start, end


async def member(guild, value):
    if not str(value).isdigit() or not 0 < int(value) < 2**63:
        raise ValueError("Invalid member ID.")
    found = guild.get_member(int(value))
    if found is None:
        try:
            async with asyncio.timeout(10):
                found = await guild.fetch_member(int(value))
        except (discord.HTTPException, TimeoutError):
            raise ValueError("Member not found on this server.") from None
    if found.bot:
        raise ValueError("Choose a human member.")
    return found


def role(guild, value, *, optional=False):
    if optional and not value:
        return ""
    found = guild.get_role(int(value)) if str(value).isdigit() else None
    if found is None or found.is_default() or found.managed:
        raise ValueError("Choose an existing team role.")
    return str(found.id)


async def can_book(guild, candidate, slot):
    if slot["status"] != "open" or slot["data"]["start"] <= time.time():
        raise ValueError("This time slot is closed or has already started.")
    if slot["kind"] == "shift_slot":
        if not guild_modules.is_enabled(
            guild.id, "shifts"
        ) or not await shifts.eligible(candidate):
            raise ValueError("An enabled shift system and a team role are required.")
        role_id = slot["data"].get("role_id")
        if role_id and not any(str(r.id) == role_id for r in candidate.roles):
            raise ValueError("This time slot requires a different team role.")
    else:
        if not guild_modules.is_enabled(guild.id, "supportqueue"):
            raise ValueError("The support module is disabled.")
        if slot["data"]["staff_id"] == str(candidate.id):
            raise ValueError("You cannot book a support appointment with yourself.")


async def booking_conflict(db, guild_id, user_id, start, end, *, exclude=""):
    rows = await (
        await db.execute(
            "SELECT i.data FROM operation_bookings b JOIN operation_items i ON i.id=b.slot_id WHERE b.guild_id=? AND b.user_id=? AND b.status='booked' AND i.status='open' AND b.id!=?",
            (guild_id, str(user_id), exclude),
        )
    ).fetchall()
    for row in rows:
        d = json.loads(row[0])
        if d["start"] < end and d["end"] > start:
            raise ValueError("You already have an overlapping booking.")


async def change(guild, actor, action, data):
    try:
        return await _change(guild, actor, action, data)
    except aiosqlite.IntegrityError:
        raise ValueError(
            "This operation conflicts with an existing booking or record. Refresh and try again."
        ) from None


async def _change(guild, actor, action, data):
    manages = (
        isinstance(actor, discord.Member)
        and actor.guild.id == guild.id
        and await shifts.manager(actor)
    )
    if (
        action in {"absence_create", "handover_create", "handover_ack", "end_handover"}
        and not manages
        and not await shifts.eligible(actor)
    ):
        raise PermissionError("A current team role is required.")
    admin_actions = {
        "slot_create",
        "slot_cancel",
        "swap_decide",
        "goal_save",
        "absence_decide",
        "probation_create",
        "probation_review",
        "appeal_assign",
        "appeal_decide",
        "topic_save",
    }
    if action in admin_actions and not manages:
        raise PermissionError("Team management permission is required.")
    # Resolve Discord entities before entering SQLite's write transaction.
    resolved = {}
    if action == "slot_create":
        kind = data.get("kind")
        if kind not in {"shift_slot", "appointment"}:
            raise ValueError("Invalid slot type.")
        start, end = interval(data)
        if end - start > 24 * 3600:
            raise ValueError("A shift or appointment may last at most 24 hours.")
        resolved = {
            "title": text(data, "title", 120),
            "start": start,
            "end": end,
            "capacity": int(number(data, "capacity", 1, 100)),
            "approval_required": data.get("approval_required", True) is not False,
        }
        if kind == "shift_slot":
            resolved["role_id"] = role(guild, data.get("role_id"), optional=True)
        else:
            staff = await member(guild, data.get("staff_id"))
            from utils import support_queue
            import aiosqlite

            async with aiosqlite.connect(support_queue.DB_PATH) as cfg:
                await support_queue.ensure_schema(cfg)
                settings = await support_queue.get(cfg, guild.id)
            if not (
                staff.guild_permissions.manage_guild
                or staff.guild_permissions.administrator
                or any(r.id == settings.get("staff_role_id") for r in staff.roles)
            ):
                raise ValueError("The assigned member must belong to the support team.")
            resolved.update(
                staff_id=str(staff.id), topic_id=str(data.get("topic_id", ""))
            )
    elif action in {"swap_accept", "swap_decide"}:
        # Eligibility is checked again using the actual accepting member below.
        pass
    elif action == "goal_save":
        resolved = {
            "role_id": role(guild, data.get("role_id")),
            "minutes": int(number(data, "minutes", 0, 7 * 24 * 60)),
        }
    elif action == "probation_create":
        target, mentor = (
            await member(guild, data.get("user_id")),
            await member(guild, data.get("mentor_id")),
        )
        if target.id == mentor.id or not await shifts.manager(mentor):
            raise ValueError(
                "Choose a different mentor with team management permission."
            )
        end = stamp(data.get("end"))
        if not time.time() < end <= time.time() + 366 * 86400:
            raise ValueError("Choose an end date within the next year.")
        resolved = {
            "user_id": str(target.id),
            "mentor_id": str(mentor.id),
            "end": end,
            "note": text(data, "note", required=False),
        }
    elif action == "appeal_assign":
        resolved["reviewer_id"] = str((await member(guild, data.get("reviewer_id"))).id)
        reviewer = await member(guild, resolved["reviewer_id"])
        if not await shifts.manager(reviewer):
            raise ValueError("The reviewer requires team management permission.")
    elif action == "topic_save":
        from utils import support_queue

        async with aiosqlite.connect(support_queue.DB_PATH) as cfg:
            await support_queue.ensure_schema(cfg)
            support_settings = await support_queue.get(cfg, guild.id)
        topic_role_id = role(guild, data.get("role_id"))
        channel = guild.get_channel(support_settings.get("notify_channel_id"))
        topic_role = guild.get_role(int(topic_role_id))
        if (
            data.get("active", True) is not False
            and channel
            and guild.me
            and not support_settings["duty_only"]
            and not topic_role.mentionable
            and not channel.permissions_for(guild.me).mention_everyone
        ):
            raise ValueError(
                "Make the specialty role mentionable or allow the bot to mention roles in the notification channel."
            )
        resolved = {
            "name": text(data, "name", 80),
            "role_id": role(guild, data.get("role_id")),
            "active": data.get("active", True) is not False,
        }
    elif action in {"handover_create", "end_handover"}:
        if not guild_modules.is_enabled(guild.id, "shifts"):
            raise ValueError("The shift module is disabled.")
        resolved = {
            "note": text(data, "note", 1800),
            "cases": text(data, "cases", 800, required=False),
        }
    elif action == "absence_create":
        start, end = interval(data)
        resolved = {"start": start, "end": end, "reason": text(data, "reason", 500)}
    async with store.connection(write=True) as db:
        uid = str(actor.id)
        if action == "slot_create":
            if data["kind"] == "appointment":
                topic = await store.get(db, guild.id, resolved["topic_id"], "topic")
                if not topic["data"]["active"]:
                    raise ValueError("This specialty is disabled.")
                if (
                    not any(str(r.id) == topic["data"]["role_id"] for r in staff.roles)
                    and not staff.guild_permissions.manage_guild
                ):
                    raise ValueError("The supporter does not have the specialty role.")
                for slot in await store.items(db, guild.id, "appointment"):
                    d = slot["data"]
                    if (
                        slot["status"] == "open"
                        and d["staff_id"] == resolved["staff_id"]
                        and d["start"] < resolved["end"]
                        and d["end"] > resolved["start"]
                    ):
                        raise ValueError(
                            "The supporter already has an overlapping appointment."
                        )
            return await store.create(db, guild.id, data["kind"], uid, resolved)
        if action == "goal_save":
            await db.execute(
                "INSERT INTO operation_goals VALUES(?,?,?) ON CONFLICT(guild_id,role_id) DO UPDATE SET minutes=excluded.minutes",
                (guild.id, resolved["role_id"], resolved["minutes"]),
            )
            await store.audit(db, guild.id, uid, resolved["role_id"], "goal_save")
            return resolved
        if action in {"probation_create", "absence_create", "topic_save"}:
            kind = {
                "probation_create": "probation",
                "absence_create": "absence",
                "topic_save": "topic",
            }[action]
            if action == "topic_save" and data.get("id"):
                row = await store.get(db, guild.id, data["id"], kind)
                return await store.update(db, row, uid, data=resolved)
            return await store.create(
                db,
                guild.id,
                kind,
                uid,
                resolved,
                "pending" if kind == "absence" else "open",
            )
        if action == "topic_select":
            topic = await store.get(db, guild.id, text(data, "id", 32), "topic")
            if not topic["data"]["active"]:
                raise ValueError("This specialty is disabled.")
            choices = await store.items(db, guild.id, "topic_choice", limit=5000)
            own = next((r for r in choices if r["owner_id"] == uid), None)
            if own:
                return await store.update(db, own, uid, data={"topic_id": topic["id"]})
            return await store.create(
                db, guild.id, "topic_choice", uid, {"topic_id": topic["id"]}
            )
        if action == "end_handover":
            current = await (
                await db.execute(
                    "SELECT id,started_at FROM shift_sessions WHERE guild_id=? AND user_id=? AND ended_at IS NULL",
                    (guild.id, actor.id),
                )
            ).fetchone()
            if current is None:
                raise ValueError(
                    "No active shift to end. Add a handover to an already ended shift instead."
                )
            await shifts._finish_shift(db, current, time.time(),reason="handover")
            return await store.create(
                db, guild.id, "handover", uid, {**resolved, "session_id": current["id"]}
            )
        if action == "handover_create":
            session_id = data.get("session_id")
            row = await (
                await db.execute(
                    "SELECT * FROM shift_sessions WHERE id=? AND guild_id=? AND user_id=? AND ended_at IS NOT NULL",
                    (session_id, guild.id, actor.id),
                )
            ).fetchone()
            if row is None:
                raise ValueError("End your shift before adding its handover.")
            existing = await store.items(db, guild.id, "handover", limit=5000)
            if any(r["data"]["session_id"] == row["id"] for r in existing):
                raise ValueError("This shift already has a handover.")
            return await store.create(
                db, guild.id, "handover", uid, {**resolved, "session_id": row["id"]}
            )
        if action in {"book", "booking_cancel", "swap_offer"}:
            if action == "book":
                slot = await store.get(db, guild.id, text(data, "id", 32))
                if slot["kind"] not in {"shift_slot", "appointment"}:
                    raise ValueError("Choose a time slot.")
                await can_book(guild, actor, slot)
                bookings = await (
                    await db.execute(
                        "SELECT * FROM operation_bookings WHERE slot_id=? AND status='booked'",
                        (slot["id"],),
                    )
                ).fetchall()
                if any(r["user_id"] == uid for r in bookings):
                    raise ValueError("You already booked this time slot.")
                if len(bookings) >= slot["data"]["capacity"]:
                    raise ValueError("This time slot is full.")
                await booking_conflict(
                    db, guild.id, uid, slot["data"]["start"], slot["data"]["end"]
                )
                bid = uuid.uuid4().hex
                await db.execute(
                    "INSERT INTO operation_bookings(id,guild_id,slot_id,user_id,created_at) VALUES(?,?,?,?,?)",
                    (bid, guild.id, slot["id"], uid, time.time()),
                )
                await store.audit(db, guild.id, uid, bid, "book")
                return {"id": bid}
            booking = await (
                await db.execute(
                    "SELECT * FROM operation_bookings WHERE id=? AND guild_id=? AND status='booked'",
                    (data.get("id"), guild.id),
                )
            ).fetchone()
            if booking is None or booking["user_id"] != uid:
                raise ValueError("Choose your own active booking.")
            slot = await store.get(db, guild.id, booking["slot_id"])
            if slot["data"]["start"] <= time.time():
                raise ValueError("This time slot has already started.")
            if action == "booking_cancel":
                await db.execute(
                    "UPDATE operation_bookings SET status='cancelled' WHERE id=?",
                    (booking["id"],),
                )
                await db.execute(
                    "UPDATE operation_items SET status='cancelled',version=version+1,updated_at=? WHERE guild_id=? AND kind='swap' AND status IN ('open','pending') AND json_extract(data,'$.booking_id')=?",
                    (time.time(), guild.id, booking["id"]),
                )
                await store.audit(db, guild.id, uid, booking["id"], action)
                return {"changed": True}
            if slot["kind"] != "shift_slot":
                raise ValueError("Only planned shifts can be exchanged.")
            for swap in await store.items(db, guild.id, "swap"):
                if swap["data"]["booking_id"] == booking["id"] and swap["status"] in {
                    "open",
                    "pending",
                }:
                    raise ValueError("This booking is already offered for exchange.")
            return await store.create(
                db,
                guild.id,
                "swap",
                uid,
                {
                    "booking_id": booking["id"],
                    "slot_id": slot["id"],
                    "candidate_id": "",
                    "approval_required": slot["data"]["approval_required"],
                },
            )
        item = await store.get(db, guild.id, text(data, "id", 32))
        expected = {
            "slot_cancel": {"shift_slot", "appointment"},
            "swap_accept": {"swap"},
            "swap_decide": {"swap"},
            "swap_withdraw": {"swap"},
            "handover_ack": {"handover"},
            "absence_decide": {"absence"},
            "probation_review": {"probation"},
            "appeal_create": {"moderation_case"},
            "appeal_assign": {"appeal"},
            "appeal_decide": {"appeal"},
        }
        if action not in expected or item["kind"] not in expected[action]:
            raise ValueError("Unsupported operation.")
        if action == "swap_withdraw":
            if item["owner_id"] != uid or item["status"] not in {"open", "pending"}:
                raise ValueError("Only the owner may withdraw an open exchange.")
            return await store.update(db, item, uid, status="cancelled")
        if action == "slot_cancel":
            if item["status"] != "open":
                raise ValueError("This time slot is already closed.")
            await db.execute(
                "UPDATE operation_bookings SET status='cancelled' WHERE slot_id=? AND status='booked'",
                (item["id"],),
            )
            await db.execute(
                "UPDATE operation_items SET status='cancelled',version=version+1,updated_at=? WHERE guild_id=? AND kind='swap' AND status IN ('open','pending') AND json_extract(data,'$.slot_id')=?",
                (time.time(), guild.id, item["id"]),
            )
            return await store.update(db, item, uid, status="cancelled")
        if action in {"swap_accept", "swap_decide"}:
            if item["owner_id"] == uid:
                raise ValueError("You cannot accept or approve your own exchange.")
            d = item["data"]
            if action == "swap_accept":
                if item["status"] != "open":
                    raise ValueError("This exchange is no longer available.")
                d = {**d, "candidate_id": uid}
            elif item["status"] != "pending":
                raise ValueError("This exchange is not awaiting approval.")
            elif uid == d["candidate_id"]:
                raise ValueError("Another manager must approve your exchange.")
            if action == "swap_decide" and data.get("approve") is not True:
                return await store.update(db, item, uid, status="rejected")
            candidate = (
                actor
                if action == "swap_accept"
                else await member(guild, d["candidate_id"])
            )
            slot = await store.get(db, guild.id, d["slot_id"], "shift_slot")
            await can_book(guild, candidate, slot)
            booking = await (
                await db.execute(
                    "SELECT * FROM operation_bookings WHERE id=? AND status='booked'",
                    (d["booking_id"],),
                )
            ).fetchone()
            if booking is None or booking["user_id"] != item["owner_id"]:
                raise ValueError("The original booking has changed.")
            await booking_conflict(
                db,
                guild.id,
                candidate.id,
                slot["data"]["start"],
                slot["data"]["end"],
                exclude=booking["id"],
            )
            if action == "swap_accept" and d["approval_required"]:
                return await store.update(db, item, uid, data=d, status="pending")
            await db.execute(
                "UPDATE operation_bookings SET user_id=?,reminder='' WHERE id=?",
                (str(candidate.id), booking["id"]),
            )
            return await store.update(
                db, item, uid, data={**d, "approved_by": uid}, status="accepted"
            )
        if action == "handover_ack":
            if (
                item["status"] != "open"
                or item["owner_id"] == uid
                or not await shifts.eligible(actor)
            ):
                raise ValueError(
                    "A different team member must acknowledge this open handover."
                )
            current = await (
                await db.execute(
                    "SELECT id FROM shift_sessions WHERE guild_id=? AND user_id=? AND ended_at IS NULL",
                    (guild.id, actor.id),
                )
            ).fetchone()
            if current is None:
                raise ValueError("Start your shift before accepting a handover.")
            return await store.update(
                db,
                item,
                uid,
                data={
                    **item["data"],
                    "acknowledged_by": uid,
                    "acknowledged_at": time.time(),
                },
                status="acknowledged",
            )
        if action == "absence_decide":
            if item["status"] != "pending" or item["owner_id"] == uid:
                raise ValueError(
                    "A different manager must review this pending absence."
                )
            return await store.update(
                db,
                item,
                uid,
                data={**item["data"], "reviewer_id": uid},
                status="approved" if data.get("approve") is True else "rejected",
            )
        if action == "probation_review":
            if item["status"] != "open" or item["data"]["user_id"] == uid:
                raise ValueError("You cannot review this probation.")
            decision = data.get("decision")
            if decision not in {"passed", "failed", "extended"}:
                raise ValueError("Choose passed, failed or extended.")
            metrics = await probation_metrics(db, item)
            d = {
                **item["data"],
                "review": text(data, "review", 1800),
                "reviewer_id": uid,
                "metrics": metrics,
            }
            if decision == "extended":
                end = stamp(data.get("end"))
                if end <= max(d["end"], time.time()) or end > time.time() + 366 * 86400:
                    raise ValueError("Choose a later end date within one year.")
                d["review_history"] = [
                    *d.get("review_history", []),
                    {
                        "review": d["review"],
                        "reviewer_id": uid,
                        "metrics": metrics,
                        "at": time.time(),
                        "decision": "extended",
                    },
                ]
                d.pop("metrics", None)
                d.pop("reminded", None)
                d["end"] = end
                return await store.update(db, item, uid, data=d)
            return await store.update(db, item, uid, data=d, status=decision)
        if action == "appeal_create":
            if item["data"]["user_id"] != uid:
                raise PermissionError("You may only appeal your own moderation cases.")
            appeals = await store.items(db, guild.id, "appeal", limit=5000)
            if any(r["data"]["case_id"] == item["id"] for r in appeals):
                raise ValueError("An appeal already exists for this case.")
            return await store.create(
                db,
                guild.id,
                "appeal",
                uid,
                {
                    "case_id": item["id"],
                    "reason": text(data, "reason", 1800),
                    "reviewer_id": "",
                    "original_moderator_id": item["data"]["moderator_id"],
                },
            )
        if action == "appeal_assign":
            original = await store.get(
                db, guild.id, item["data"]["case_id"], "moderation_case"
            )
            original_moderator = original["data"]["moderator_id"]
            if not original_moderator:
                raise ValueError(
                    "The original moderator is unknown. Independent review cannot be verified yet."
                )
            item["data"]["original_moderator_id"] = original_moderator
            if item["status"] != "open" or resolved["reviewer_id"] in {
                item["owner_id"],
                item["data"]["original_moderator_id"],
            }:
                raise ValueError("Choose a reviewer independent of the original case.")
            return await store.update(db, item, uid, data={**item["data"], **resolved})
        if action == "appeal_decide":
            original = await store.get(
                db, guild.id, item["data"]["case_id"], "moderation_case"
            )
            original_moderator = original["data"]["moderator_id"]
            if not original_moderator or original_moderator == uid:
                raise PermissionError(
                    "Independent review of the original moderation case is required."
                )
            if (
                item["status"] != "open"
                or uid != item["data"]["reviewer_id"]
                or uid in {item["owner_id"], item["data"]["original_moderator_id"]}
            ):
                raise PermissionError(
                    "Only the assigned independent reviewer may decide."
                )
            return await store.update(
                db,
                item,
                uid,
                status="accepted" if data.get("approve") is True else "rejected",
                data={
                    **item["data"],
                    "resolution": text(data, "resolution", 1800),
                    "resolved_at": time.time(),
                },
            )


async def probation_metrics(db, row):
    uid, start, end = (
        int(row["data"]["user_id"]),
        row["created_at"],
        min(time.time(), row["data"]["end"]),
    )
    sessions = await (
        await db.execute(
            "SELECT * FROM shift_sessions WHERE guild_id=? AND user_id=? AND started_at<? AND COALESCE(ended_at,?)>?",
            (row["guild_id"], uid, end, end, start),
        )
    ).fetchall()
    active, pauses = 0.0, 0.0
    for session in sessions:
        a, b = max(start, session["started_at"]), min(end, session["ended_at"] or end)
        breaks = await (
            await db.execute(
                "SELECT * FROM shift_breaks WHERE session_id=?", (session["id"],)
            )
        ).fetchall()
        pause = sum(
            max(0, min(b, r["ended_at"] or end) - max(a, r["started_at"]))
            for r in breaks
        )
        active += max(0, b - a - pause)
        pauses += pause
    activity = await (
        await db.execute(
            "SELECT COUNT(*),COALESCE(SUM(m.responded_at IS NOT NULL),0) FROM activity_members m JOIN activity_checks c ON c.id=m.check_id WHERE c.guild_id=? AND m.user_id=? AND c.created_at>=? AND c.created_at<=? AND c.state='closed'",
            (row["guild_id"], uid, start, end),
        )
    ).fetchone()
    return {
        "active_seconds": active,
        "pause_seconds": pauses,
        "shifts": len(sessions),
        "checks": activity[0],
        "responded": activity[1],
    }


async def progress(guild, actor, db, week=None):
    begin = (
        shift_stats.monday(time.time())
        if week is None
        else datetime.fromisoformat(week).date()
    )
    start = datetime.combine(begin, datetime.min.time(), ZONE).timestamp()
    end = datetime.combine(
        begin + timedelta(days=7), datetime.min.time(), ZONE
    ).timestamp()
    roles = {str(r.id): r.position for r in actor.roles}
    goals = [
        dict(r)
        for r in await (
            await db.execute(
                "SELECT role_id,minutes FROM operation_goals WHERE guild_id=?",
                (guild.id,),
            )
        ).fetchall()
    ]
    matches = sorted(
        (r for r in goals if r["role_id"] in roles),
        key=lambda r: roles[r["role_id"]],
        reverse=True,
    )
    target = matches[0]["minutes"] * 60 if matches else 0
    absences = [
        r
        for r in await store.items(db, guild.id, "absence", limit=5000)
        if r["owner_id"] == str(actor.id) and r["status"] == "approved"
    ]
    intervals = sorted(
        (max(start, r["data"]["start"]), min(end, r["data"]["end"]))
        for r in absences
        if r["data"]["start"] < end and r["data"]["end"] > start
    )
    merged = []
    for a, b in intervals:
        if merged and a <= merged[-1][1]:
            merged[-1] = (merged[-1][0], max(b, merged[-1][1]))
        else:
            merged.append((a, b))
    absence = sum(b - a for a, b in merged)
    reduced = target * max(0, 1 - absence / (end - start))
    stats = await shift_stats.statistics(
        guild.id, actor.id, week_start=begin.isoformat()
    )
    active = stats["week"]["active_seconds"]
    return {
        "week": begin.isoformat(),
        "base_seconds": target,
        "target_seconds": reduced,
        "active_seconds": active,
        "absence_seconds": absence,
        "percent": min(100, active / reduced * 100)
        if reduced
        else (100 if target else None),
        "role_id": matches[0]["role_id"] if matches else None,
    }


async def state(guild, actor, area):
    manages = (
        isinstance(actor, discord.Member)
        and actor.guild.id == guild.id
        and await shifts.manager(actor)
    )
    kinds = {
        "team": ("shift_slot", "swap", "handover", "absence", "probation"),
        "support": ("topic", "appointment", "topic_choice"),
        "appeals": ("moderation_case", "appeal"),
    }
    if area not in kinds:
        raise ValueError("Unknown workspace.")
    uid = str(actor.id)
    async with store.connection() as db:
        result = {kind: await store.items(db, guild.id, kind) for kind in kinds[area]}
        for kind in ("absence", "appeal"):
            if kind in result and not manages:
                result[kind] = [r for r in result[kind] if r["owner_id"] == uid]
        if "moderation_case" in result and not manages:
            result["moderation_case"] = [
                r for r in result["moderation_case"] if r["data"]["user_id"] == uid
            ]
        if "topic_choice" in result:
            result["topic_choice"] = [
                r for r in result["topic_choice"] if r["owner_id"] == uid
            ]
        if "probation" in result:
            result["probation"] = [
                r for r in result["probation"] if manages or r["data"]["user_id"] == uid
            ]
            for row in result["probation"]:
                row["metrics"] = row["data"].get("metrics") or await probation_metrics(
                    db, row
                )
        if area == "team":
            result["goals"] = [
                dict(r)
                for r in await (
                    await db.execute(
                        "SELECT role_id,minutes FROM operation_goals WHERE guild_id=?",
                        (guild.id,),
                    )
                ).fetchall()
            ]
            result["progress"] = await progress(guild, actor, db)
            if not manages:
                result["goals"] = []
            recent = await (
                await db.execute(
                    "SELECT id,ended_at FROM shift_sessions WHERE guild_id=? AND user_id=? AND ended_at IS NOT NULL ORDER BY ended_at DESC LIMIT 30",
                    (guild.id, actor.id),
                )
            ).fetchall()
            result["ended_sessions"] = [dict(r) for r in recent]
        result["bookings"] = (
            [
                dict(r)
                for r in await (
                    await db.execute(
                        "SELECT b.* FROM operation_bookings b JOIN operation_items i ON i.id=b.slot_id WHERE b.guild_id=? AND i.kind=? ORDER BY b.created_at DESC LIMIT 2000",
                        (guild.id, "shift_slot" if area == "team" else "appointment"),
                    )
                ).fetchall()
            ]
            if area != "appeals"
            else []
        )
        if not manages:
            # Public occupancy is a count; individual booking identities stay private.
            counts = {}
            for b in result["bookings"]:
                if b["status"] == "booked":
                    counts[b["slot_id"]] = counts.get(b["slot_id"], 0) + 1
            result["occupancy"] = counts
            result["bookings"] = [b for b in result["bookings"] if b["user_id"] == uid]
        ids = {uid}
        for values in result.values():
            if isinstance(values, list):
                for record in values:
                    if not isinstance(record, dict):
                        continue
                    ids.add(str(record.get("owner_id", "")))
                    ids.add(str(record.get("user_id", "")))
                    for field in (
                        "user_id",
                        "staff_id",
                        "mentor_id",
                        "reviewer_id",
                        "candidate_id",
                        "acknowledged_by",
                    ):
                        ids.add(str(record.get("data", {}).get(field, "")))
        result["names"] = {
            value: guild.get_member(int(value)).display_name
            for value in ids
            if value.isdigit() and guild.get_member(int(value))
        }
        result.update(
            can_manage=manages,
            actor_id=uid,
            guild_id=str(guild.id),
            timezone="Europe/Berlin",
            module_enabled=guild_modules.is_enabled(
                guild.id, "shifts" if area == "team" else "supportqueue"
            ),
            roles=[
                {"id": str(r.id), "name": r.name}
                for r in sorted(guild.roles, key=lambda r: r.position, reverse=True)
                if not r.is_default() and not r.managed
            ]
            if manages
            else [],
        )
        return result
