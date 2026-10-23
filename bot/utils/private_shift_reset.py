"""Owner-only DM maintenance, intercepted before command/chat listeners."""
from __future__ import annotations

import asyncio
import re

import discord

USER_ID = 1303627964734246944
TRIGGER = ">clear-shift"


def is_command(content):
    parts = str(content or "").strip().split(maxsplit=1)
    return bool(parts and parts[0].casefold() == TRIGGER)


async def handle_message(message, bot):
    if not is_command(message.content):
        return False
    # Consume silently for everyone else, even other bot owners or server admins.
    if message.guild is not None or message.author.bot or message.author.id != USER_ID:
        return True

    from utils import dm_preferences, team_operations
    from utils.panels import Panel

    de = dm_preferences.language(USER_ID) == "de"

    async def notice(german, english):
        try:
            await message.channel.send(
                view=Panel("Schicht-Reset" if de else "Shift reset", german if de else english),
                allowed_mentions=discord.AllowedMentions.none(),
            )
        except discord.HTTPException:
            pass  # Never send maintenance errors to a public fallback/log channel.

    parts = message.content.strip().split()
    if len(parts) != 2 or not re.fullmatch(r"[0-9]{1,19}", parts[1]) or not 0 < int(parts[1]) < 2**63:
        await notice("Verwendung: `>clear-shift SERVER-ID`", "Usage: `>clear-shift SERVER-ID`")
        return True
    guild_id = int(parts[1])
    guild = bot.get_guild(guild_id)
    if guild is None:
        await notice("Der Server ist für diesen Bot nicht verfügbar. Es wurde nichts gelöscht.",
                     "This server is unavailable to this bot. Nothing was deleted.")
        return True

    try:
        async with asyncio.timeout(30):
            counts = await team_operations.clear_shift_data(guild_id)
    except Exception:
        await notice("Die Löschung konnte nicht abgeschlossen werden. Bitte erneut versuchen.",
                     "The reset could not be completed. Please try again.")
        return True

    # Edit the existing panel silently; never emit ordinary shift-end events.
    refreshed = False
    cog = bot.get_cog("TeamOperations")
    if cog is not None:
        try:
            async with asyncio.timeout(8):
                refreshed = bool(await cog._refresh_shift_panel(guild))
        except Exception:
            pass  # Periodic panel maintenance retries with fresh database state.

    title = discord.utils.escape_markdown(guild.name)
    await notice(
        f"**{title}** (`{guild_id}`) zurückgesetzt.\n"
        f"Laufende Schichten: **{counts['active']}**, davon in Pause: **{counts['paused']}**.\n"
        f"Gelöscht: **{counts['sessions']}** Schichten, **{counts['breaks']}** Pausen, "
        f"**{counts['weekly_stats']}** Wochenstatistiken, **{counts['weekly_archives']}** Wochenabschlüsse, "
        f"**{counts['planning']}** Planungen/Übergaben, **{counts['bookings']}** Buchungen, "
        f"**{counts['planning_audit']}** zugehörige Audit-Einträge und **{counts['pending_logs']}** ausstehende Logs.\n"
        "Einstellungen und Panel bleiben erhalten. Keine Reset-Benachrichtigung an den Server oder Mitglieder gesendet."
        + ("\nDas Panel konnte noch nicht aktualisiert werden; die Daten sind gelöscht." if not refreshed else ""),
        f"Reset **{title}** (`{guild_id}`).\n"
        f"Open shifts: **{counts['active']}**, including **{counts['paused']}** on break.\n"
        f"Deleted: **{counts['sessions']}** shifts, **{counts['breaks']}** breaks, "
        f"**{counts['weekly_stats']}** weekly statistics, **{counts['weekly_archives']}** weekly archives, "
        f"**{counts['planning']}** plans/handovers, **{counts['bookings']}** bookings, "
        f"**{counts['planning_audit']}** related audit entries and **{counts['pending_logs']}** pending logs.\n"
        "Settings and the panel are preserved. No reset notification was sent to the server or members."
        + ("\nThe panel has not refreshed yet; the data has been deleted." if not refreshed else ""),
    )
    return True
