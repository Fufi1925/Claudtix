"""Messages around a verification. The server's regular bot sends them."""
from __future__ import annotations

import logging

import aiosqlite
import discord

from utils import custom_bots, verify_store as store
from utils.verification_cards import Receipt, audit_card, clean, icon

LOG = logging.getLogger(__name__)


async def deliver(bot, guild_id, kind, **data):
    """Send here, or hand the facts to the custom bot. Never both."""
    if custom_bots.WORKER or custom_bots.active_bot(guild_id) is None:
        # The main bot keeps its verification duty here, so a short routing
        # outage never swallows the answer to a finished verification.
        await KINDS[kind](bot, guild_id, **data)
        return
    try:
        await bot.custom_bots.ask(guild_id, "verification_message", kind=kind, details=data)
    except Exception as error:
        # A second attempt through the main bot could duplicate the message.
        LOG.warning("Verification message not delivered (%s, %s)", kind, type(error).__name__)


async def _context(bot, guild_id, user_id):
    guild = bot.get_guild(int(guild_id))
    if guild is None:
        return None, None, {}
    async with aiosqlite.connect(store.DB_PATH, timeout=30) as db:
        settings = await store.get_settings(db, guild.id)
    member = guild.get_member(int(user_id))
    if member is None:
        try:
            member = await guild.fetch_member(int(user_id))
        except discord.HTTPException:
            member = None
    return guild, member, settings


async def _send(target, view):
    if target is None or not hasattr(target, "send"):
        return
    try:
        await target.send(view=view, allowed_mentions=discord.AllowedMentions.none())
    except discord.HTTPException:
        pass  # Closed DMs or a missing log channel never change the result.


def _channel(guild, *ids):
    found = next((value for value in ids if value), None)
    return guild.get_channel(int(found)) if found else None


async def denied(bot, guild_id, *, user_id, blocked):
    guild, member, settings = await _context(bot, guild_id, user_id)
    if guild is None or member is None:
        return
    names = ", ".join(clean(item["name"]) for item in blocked)
    custom = blocked and settings.get("blacklist_custom_message")
    if custom:
        title = settings.get("blacklist_title") or "Verification declined"
        text = store.render(
            settings.get("blacklist_text") or "Your verification was declined.",
            server=guild.name, user_mention=member.mention, user_name=member.display_name,
            member_count=guild.member_count or 0, blocked_server=names,
        )
    elif blocked:
        title = "Verification blocked"
        text = (f"**{clean(guild.name)}** restricts membership in these servers:\n"
                f"{icon('servers')} {names[:2500]}\n\n"
                "If you leave those servers, you can verify again. Contact the server team if this looks wrong.")
    else:
        title = "Account age requirement"
        text = (f"**{clean(guild.name)}** requires a Discord account at least "
                f"**{settings['min_account_age_days']} days** old. Try again when your account reaches that age.")
    card = Receipt("cross", title, text)
    if custom:
        from utils.dm_i18n import preserve_values
        preserve_values(card, [card.heading, text.strip()])
    await _send(member, card)
    reason = (f"{icon('servers')} **Gesperrte Server**\n{names}" if blocked else
              f"{icon('clock')} **Mindestalter** · {settings['min_account_age_days']} Tage")
    await _send(_channel(guild, settings.get("blacklist_log_channel_id"), settings.get("log_channel_id")),
                audit_card(member.id, "Verifizierung abgelehnt", reason, symbol="cross"))


async def succeeded(bot, guild_id, *, user_id, role_names):
    guild, member, settings = await _context(bot, guild_id, user_id)
    if guild is None or member is None:
        return
    names = clean(", ".join(role_names))
    await _send(_channel(guild, settings.get("log_channel_id")), audit_card(
        member.id, "Verifizierung erfolgreich", f"{icon('custom_role')} **Zugewiesene Rollen**\n{names}", symbol="check"))
    if not settings.get("dm_on_success"):
        return
    from utils.dm_i18n import verification_success
    text = store.render(
        settings.get("dm_success_text", ""), server=guild.name, user_mention=member.mention,
        user_name=member.display_name, role=", ".join(f"@{name}" for name in role_names),
        member_count=guild.member_count or 0,
    )
    if settings.get("dm_success_text") == store.DEFAULTS["dm_success_text"]:
        text = f"Welcome to **{clean(guild.name)}**. Your access is ready."
    receipt = Receipt("check", "Verification complete", text, guild_id=guild.id,
                      extra=f"{icon('custom_role')} **Your roles**\n{names}")
    try:
        await member.send(view=verification_success(receipt, settings))
    except discord.HTTPException:
        pass


async def rechecked(bot, guild_id, *, user_id, reason, blocked, status):
    from utils import verification_guard
    guild = bot.get_guild(int(guild_id))
    if guild is None:
        return
    async with aiosqlite.connect(store.DB_PATH, timeout=30) as db:
        settings = await store.get_settings(db, guild.id)
    await verification_guard.log(guild, settings, user_id, reason, blocked, status)


KINDS = {"denied": denied, "succeeded": succeeded, "rechecked": rechecked}
