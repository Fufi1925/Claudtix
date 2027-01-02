"""
Moderation history for the dashboard.

Reading and writing both go through ``utils/warn_store.py``. That module
is also what ``cogs/moderation/warn.py`` uses, which is the point: these
endpoints and the ``>warn`` command used to keep their own SQL, so a
warning issued in Discord arrived here without a reason and a
``>clearwarns`` in Discord left the entries visible in the dashboard.
"""

import heapq
import unicodedata
from typing import TYPE_CHECKING

import aiosqlite
from fastapi import APIRouter, Depends, HTTPException, Query

from api.dependencies import get_bot, run_on_bot_loop
from utils import cloudy_navigation, feature_audit, warn_store
from utils.moderation_notices import notify
from utils.moderation_logging import publish_action

if TYPE_CHECKING:
    from core.universitybot import universitybot

router = APIRouter()

WARN_DB = "db/warn.db"


async def _ensure(db: aiosqlite.Connection) -> None:
    """Das Schema kommt aus warn_store, damit es nur eine Fassung gibt."""
    await warn_store.ensure_schema(db)


@router.get("/{guild_id}/warnings", summary="All warnings in a guild")
async def list_warnings(guild_id: int, bot: "universitybot" = Depends(get_bot)):
    async with aiosqlite.connect(WARN_DB) as db:
        await _ensure(db)
        db.row_factory = aiosqlite.Row

        async with db.execute(
            "SELECT user_id, warns FROM warns WHERE guild_id = ? AND warns > 0"
            " ORDER BY warns DESC",
            (guild_id,),
        ) as cursor:
            counters = [dict(row) for row in await cursor.fetchall()]

        async with db.execute(
            "SELECT * FROM warn_log WHERE guild_id = ? AND active = 1"
            " ORDER BY created_at DESC LIMIT 300",
            (guild_id,),
        ) as cursor:
            entries = [dict(row) for row in await cursor.fetchall()]

    guild = bot.get_guild(guild_id)

    def name_of(user_id: int) -> str | None:
        member = guild.get_member(user_id) if guild else None
        if member:
            return member.display_name
        user = bot.get_user(user_id)
        return str(user) if user else None

    # Merge the counter with the detailed entries so the UI can show both.
    by_user: dict[int, dict] = {}
    for row in counters:
        uid = int(row["user_id"])
        by_user[uid] = {
            "user_id": str(uid),
            "username": name_of(uid),
            "count": int(row["warns"] or 0),
            "entries": [],
        }

    for entry in entries:
        uid = int(entry["user_id"])
        target = by_user.setdefault(
            uid,
            {"user_id": str(uid), "username": name_of(uid), "count": 0, "entries": []},
        )
        target["entries"].append(
            {
                "id": entry["id"],
                "moderator_id": str(entry["moderator_id"] or ""),
                "moderator": name_of(int(entry["moderator_id"])) if entry["moderator_id"] else None,
                "reason": entry["reason"] or "",
                "created_at": entry["created_at"],
            }
        )

    users = sorted(by_user.values(), key=lambda u: u["count"], reverse=True)
    return {"guild_id": str(guild_id), "users": users, "total": sum(u["count"] for u in users)}


@router.post("/{guild_id}/warnings", summary="Add a warning")
async def add_warning(guild_id: int, data: dict, bot: "universitybot" = Depends(get_bot)):
    user_id = str(data.get("user_id", "")).strip()
    if not user_id.isdigit():
        raise HTTPException(status_code=400, detail="user_id must be a valid Discord ID.")

    reason = str(data.get("reason", "")).strip()[:500]
    if not reason:
        raise HTTPException(status_code=400, detail="A reason is required.")

    actor = str(data.get("actor", "")).strip()

    # Dieselbe Funktion, die auch >warn im Discord aufruft.
    neuer_stand = await warn_store.add(
        guild_id,
        int(user_id),
        reason=reason,
        moderator_id=int(actor) if actor.isdigit() else None,
    )
    guild = bot.get_guild(guild_id)
    await run_on_bot_loop(publish_action(bot, guild, int(user_id), "warn", source="dashboard",
                                        reason=reason, moderator=actor, count=neuer_stand))

    await feature_audit.log_action(
        "warning_added", actor=actor, guild_id=guild_id, detail=f"{user_id}: {reason}"
    )

    # Best effort: let the member know why they were warned.
    guild = bot.get_guild(guild_id)
    member = guild.get_member(int(user_id)) if guild else None
    if member:
        moderator = guild.get_member(int(actor)) if actor.isdigit() else None
        await run_on_bot_loop(notify(bot, member, guild, "warn", reason=reason,
                                     moderator=moderator or "Dashboard moderation", count=neuer_stand))
    from cogs.events.guild_settings_enforcement import escalate
    followup = await run_on_bot_loop(escalate(bot, guild, member, neuer_stand))

    return {"status": "success", "user_id": user_id, "count": neuer_stand, "followup": followup}


@router.delete("/{guild_id}/warnings/{entry_id}", summary="Remove a single warning")
async def remove_warning(guild_id: int, entry_id: int, actor: str = "", bot: "universitybot" = Depends(get_bot)):
    ergebnis = await warn_store.remove_one(guild_id, entry_id)
    if ergebnis is None:
        raise HTTPException(status_code=404, detail="Warning not found.")
    user_id, remaining = ergebnis
    guild = bot.get_guild(guild_id)
    await run_on_bot_loop(publish_action(bot, guild, user_id, "warning_removed", source="dashboard",
                                        moderator=actor, count=remaining))
    member = guild.get_member(user_id) if guild else None
    if member:
        moderator = guild.get_member(int(actor)) if actor.isdigit() else None
        await run_on_bot_loop(notify(bot, member, guild, "warning_removed",
                                     moderator=moderator or "Dashboard moderation", count=remaining))

    await feature_audit.log_action(
        "warning_removed", actor=actor, guild_id=guild_id, detail=f"entry #{entry_id}"
    )
    return {"status": "success", "user_id": str(user_id), "count": remaining}


@router.delete("/{guild_id}/warnings/user/{user_id}", summary="Clear all warnings of a user")
async def clear_warnings(guild_id: int, user_id: int, actor: str = "", bot: "universitybot" = Depends(get_bot)):
    # Dieselbe Funktion, die auch >clearwarns im Discord aufruft.
    removed = await warn_store.clear(guild_id, user_id)
    guild = bot.get_guild(guild_id)
    if removed:
        await run_on_bot_loop(publish_action(bot, guild, user_id, "warnings_cleared", source="dashboard",
                                            moderator=actor, count=0))
    member = guild.get_member(user_id) if guild else None
    if removed and member:
        moderator = guild.get_member(int(actor)) if actor.isdigit() else None
        await run_on_bot_loop(notify(bot, member, guild, "warnings_cleared",
                                     moderator=moderator or "Dashboard moderation", count=0))

    await feature_audit.log_action(
        "warnings_cleared", actor=actor, guild_id=guild_id, detail=f"user {user_id}"
    )
    return {"status": "success", "user_id": str(user_id)}


# ── Member lookup ─────────────────────────────────────────────────────────


@router.get("/{guild_id}/members/search", summary="Search members by name or ID")
async def search_members(
    guild_id: int,
    q: str = Query("", max_length=200),
    limit: int = 25,
    bot: "universitybot" = Depends(get_bot),
):
    """
    Powers the user picker in the dashboard so nobody has to copy raw IDs.
    """
    guild = bot.get_guild(guild_id)
    if not guild:
        raise HTTPException(status_code=404, detail="Guild not found.")

    needle = " ".join(q.casefold().split())
    limit = max(1, min(limit, 50))
    results = []

    # Numeric IDs resolve exactly, including uncached members. A missing ID
    # never becomes a partial-ID or a fuzzy name/identity match.
    if needle.isascii() and needle.isdecimal():
        if len(needle) <= 20 and 0 < int(needle) < 2 ** 64:
            member = guild.get_member(int(needle))
            if member is None:
                try:
                    member = await guild.fetch_member(int(needle))
                except Exception:
                    member = None
            if member:
                results.append(member)
    else:
        def normalise_name(value: str) -> str:
            # Keep Unicode scripts, emoji and punctuation intact. Only case,
            # accents and whitespace differ from the original-name search.
            decomposed = unicodedata.normalize("NFKD", value.casefold())
            return " ".join("".join(char for char in decomposed if not unicodedata.combining(char)).split())

        normalised_needle = normalise_name(needle)

        def ranked_members():
            # The full cache remains eligible for exact/substring matches.
            # Only more expensive spelling comparisons consume this budget.
            fuzzy_budget = 2000
            for member in guild.members:
                names = tuple(dict.fromkeys(
                    value for value in (member.name, member.display_name, getattr(member, "global_name", None))
                    if isinstance(value, str) and value
                ))
                originals = tuple(" ".join(value.casefold().split()) for value in names)
                normalised = tuple(normalise_name(value) for value in names)
                if not needle:
                    rank = (0, 0)
                elif needle in originals:
                    rank = (0, 0)
                elif normalised_needle and normalised_needle in normalised:
                    rank = (1, 0)
                elif any(needle in value for value in originals):
                    rank = (2, min(len(value) - len(needle) for value in originals if needle in value))
                elif normalised_needle and any(normalised_needle in value for value in normalised):
                    rank = (3, min(len(value) - len(normalised_needle) for value in normalised if normalised_needle in value))
                else:
                    if len(normalised_needle) < 4 or fuzzy_budget <= 0:
                        continue
                    best = 0.0
                    for name in names:
                        if fuzzy_budget <= 0:
                            break
                        fuzzy_budget -= 1
                        best = max(best, cloudy_navigation.name_score(needle, name))
                    if best <= 0:
                        continue
                    rank = (4, -best)
                display = member.display_name or member.name
                yield ((*rank, normalise_name(display), display.casefold(), member.id), member)

        results = [member for _, member in heapq.nsmallest(limit, ranked_members(), key=lambda item: item[0])]

    return {
        "members": [
            {
                "id": str(m.id),
                "name": m.name,
                "display_name": m.display_name,
                "avatar": str(m.display_avatar.url),
                "bot": m.bot,
                "top_role": m.top_role.name if m.top_role else None,
            }
            for m in results[:limit]
        ]
    }
