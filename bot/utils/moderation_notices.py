"""Localized moderation receipts at this bot's Discord HTTP boundary.

Only actions made by this client are intercepted; never other applications or
human moderators. Ban/kick receipts are attempted BEFORE removal. Other receipts
are sent only after Discord confirms success. Notification failures cannot stop
moderation. ContextVar metadata follows commands and API coroutines safely.
"""
from __future__ import annotations

import asyncio
from contextlib import contextmanager
from contextvars import ContextVar
from datetime import datetime, timezone
import functools
import inspect
import logging
from pathlib import Path
import time

import aiohttp
import discord

from utils import dm_preferences, emoji
from utils.dm_i18n import preserve, translate

LOG = logging.getLogger(__name__)
ART = Path(__file__).resolve().parents[1] / "assets" / "moderation"
ATTACHMENT = "attachment://moderation.gif"
_banner_checks = {}
_context = ContextVar("cloudtix_moderation_notice", default=None)

# A separate localized animation for every action, not a shared generic image.
COPY = {
    "ban": ("Access restricted", "Zugang gesperrt", "You were banned", "Du wurdest gebannt", "ZBAN"),
    "kick": ("Time to step out", "Server verlassen", "You were kicked", "Du wurdest gekickt", "ZARROW"),
    "mute": ("Take a moment", "Eine kurze Pause", "You were muted", "Du wurdest stummgeschaltet", "MUTE"),
    "unmute": ("Your voice is back", "Du kannst wieder reden", "Your mute was removed", "Deine Stummschaltung wurde aufgehoben", "ZUNMUTE"),
    "unban": ("A fresh start", "Ein neuer Anfang", "Your ban was removed", "Dein Bann wurde aufgehoben", "UNLOCK"),
    "warn": ("A friendly reminder", "Bitte beachte die Regeln", "You received a warning", "Du hast eine Verwarnung erhalten", "WARNING"),
    "warnings_cleared": ("A clean slate", "Wieder bei null", "Your warnings were cleared", "Deine Verwarnungen wurden gelöscht", "TICK"),
    "warning_removed": ("One less warning", "Verwarnung entfernt", "A warning was removed", "Eine Verwarnung wurde gelöscht", "TICK"),
    "honeypot": ("Keep your account safe", "Schütze deinen Account", "Honeypot protection", "Honeypot-Schutz", "ZSAFE"),
}

AUTOMATIC_REASONS = {
    "Spam": ("Spam", "Spam"),
    "Zu viele Emojis": ("Excessive emoji use", "Zu viele Emojis"),
    "Link gepostet": ("Link posted", "Link gepostet"),
    "Server-Einladung": ("Server invite posted", "Server-Einladung gepostet"),
    "Massen-Erwähnung": ("Mass mentions", "Massen-Erwähnung"),
    "Zu viele Großbuchstaben": ("Excessive capital letters", "Zu viele Großbuchstaben"),
    "Selbst Administrator-Rolle vergeben": ("Self-assigned administrator role", "Selbst Administrator-Rolle vergeben"),
    "Mentioned Everyone/Here | Unwhitelisted User": ("Everyone/here mention without security exemption", "Everyone-/Here-Erwähnung ohne Sicherheitsausnahme"),
    "Member Role Update with Dangerous Permissions | Unwhitelisted User": ("Dangerous member role change without security exemption", "Gefährliche Rollenänderung ohne Sicherheitsausnahme"),
}
for _event, _de in {
    "Member Kick": "Mitglied gekickt", "Member Ban": "Mitglied gebannt",
    "Channel Create": "Kanal erstellt", "Channel Delete": "Kanal gelöscht", "Channel Update": "Kanal geändert",
    "Role Create": "Rolle erstellt", "Role Delete": "Rolle gelöscht", "Role Update": "Rolle geändert",
    "Webhook Create": "Webhook erstellt", "Webhook Delete": "Webhook gelöscht", "Webhook Update": "Webhook geändert",
    "Member Prune": "Mitgliederbereinigung", "Integration Create": "Integration erstellt", "Guild Update": "Server geändert",
}.items():
    AUTOMATIC_REASONS[f"{_event} | Unwhitelisted User"] = (
        f"{_event} without security exemption", f"{_de} ohne Sicherheitsausnahme")


@contextmanager
def notice_context(**metadata):
    values = {**(_context.get() or {}), **metadata}
    token = _context.set(values)
    try:
        yield values
    finally:
        _context.reset(token)


def _plain(value, limit=800):
    # No mentions, injected headings, block quotes, or markdown links in values.
    text = " ".join(str(value or "").split())[:limit]
    return discord.utils.escape_markdown(discord.utils.escape_mentions(text))


def _when(value):
    if isinstance(value, str):
        try:
            value = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            return None
    if isinstance(value, datetime):
        return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value
    return None


async def _reachable(url):
    async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=1.5)) as session:
        async with session.head(url, allow_redirects=False) as response:
            return response.status == 200 and response.content_type == "image/gif"


async def banner_url(action, language):
    """Current banner on the website, or None while it cannot be reached.

    The animations are too large for the hosting package. The smaller local
    files stay as a fallback, so receipts never depend on the website.
    """
    from utils.links import PUBLIC_WEBSITE_URL
    url = f"{PUBLIC_WEBSITE_URL.rstrip('/')}/moderation/{action}-{language}-v2.gif"
    known = _banner_checks.get(url)
    if known is None or known[1] <= time.monotonic():
        try:
            ok = await _reachable(url)
        except (aiohttp.ClientError, asyncio.TimeoutError, OSError):
            ok = False
        known = _banner_checks[url] = (ok, time.monotonic() + (3600 if ok else 300))
    return url if known[0] else None


def card(guild, user, action, *, language="en", banner=ATTACHMENT, reason=None, moderator=None,
         until=None, count=None, delete_seconds=None, invite=None, pending=False,
         failed=False, rejoin_ready=False, rejoin_blocked=False, preview=False):
    de = language == "de"
    copy = COPY[action]
    icon = getattr(emoji, copy[4])
    title = copy[3 if de else 2]
    if pending and action in {"ban", "kick"}:
        title = ({"ban": "Du wirst gebannt", "kick": "Du wirst gekickt"} if de else
                 {"ban": "You are about to be banned", "kick": "You are about to be kicked"})[action]
    if failed:
        title = "Aktion fehlgeschlagen" if de else "Action could not be completed"
    view = discord.ui.LayoutView(timeout=None)
    box = discord.ui.Container(accent_colour=discord.Colour(0x000000))
    if preview:
        box.add_item(discord.ui.TextDisplay(f"-# {emoji.INFO} " + (
            "VORSCHAU · Keine Moderationsaktion ausgeführt." if de else
            "PREVIEW · No moderation action was performed.")))
    box.add_item(discord.ui.TextDisplay(f"## {icon} {title}"))
    box.add_item(discord.ui.TextDisplay(f"> {emoji.ZSAFE} **{'Server' if de else 'Server'}:** {_plain(guild.name, 100)}\n> **ID:** `{guild.id}`"))
    box.add_item(discord.ui.MediaGallery(discord.MediaGalleryItem(banner)))
    box.add_item(discord.ui.Separator())
    details = []
    if failed:
        details.append("Discord hat die Aktion nicht bestätigt. Diese Nachricht ist keine Bestätigung einer Strafe." if de else
                       "Discord did not confirm this action. This message does not confirm a punishment.")
    elif action == "honeypot":
        details.append(("Der Bann konnte nicht automatisch aufgehoben werden. Bitte kontaktiere das Serverteam; über den Einladungslink kannst du mit aktivem Bann noch nicht zurückkehren." if de else
                        "The bot could not lift your ban automatically. Contact the server team; the invite cannot bypass an active ban.") if rejoin_blocked else
                       ("Du hast im Honeypot-Kanal geschrieben. Zum Schutz des Servers wirst du kurz gebannt; dabei werden letzte Nachrichten gelöscht. Danach versucht der Bot, den Bann sofort aufzuheben." if de else
                        "You posted in the honeypot channel. To protect the server, a softban removes you and deletes recent messages. The bot then attempts to lift the ban immediately.") if not rejoin_ready else
                       ("Der Honeypot-Softban ist abgeschlossen und dein Bann wurde aufgehoben. Sichere deinen Account, bevor du erneut beitrittst." if de else
                        "The honeypot softban is complete and your ban has been lifted. Secure your account before rejoining."))
    elif action == "ban":
        details.append("Du kannst erst nach einer Entbannung wieder beitreten." if de else "You can rejoin only after the server lifts your ban.")
    elif action == "kick":
        details.append(("Du wirst vom Server entfernt. Beachte beim erneuten Beitritt die Serverregeln." if de else "You will be removed from the server. Follow the server rules if you rejoin.") if pending else
                       ("Du wurdest vom Server entfernt. Beachte beim erneuten Beitritt die Serverregeln." if de else "You were removed from the server. Follow the server rules if you rejoin."))
    elif action == "mute":
        details.append("Du kannst während des Timeouts keine Nachrichten senden oder an Sprachkanälen teilnehmen." if de else "You cannot send messages or participate in voice channels during this timeout.")
    elif action == "unmute":
        details.append("Du kannst entsprechend deinen Serverrechten wieder schreiben und sprechen." if de else "You can write and speak again according to your server permissions.")
    elif action == "unban":
        details.append("Du darfst dem Server wieder beitreten." if de else "You may rejoin the server.")
    elif action == "warn":
        details.append("Bitte beachte die Serverregeln. Weitere Verstöße können zu weiteren Maßnahmen führen." if de else "Please follow the server rules. Further violations may lead to additional action.")
    elif action == "warnings_cleared":
        details.append("Die angegebenen Verwarnungen wurden aus deinem aktiven Verlauf entfernt." if de else "These warnings were removed from your active record.")
    elif action == "warning_removed":
        details.append("Eine Verwarnung wurde aus deinem aktiven Verlauf entfernt." if de else "One warning was removed from your active record.")
    why = reason if reason else ("Kein Grund angegeben." if de else "No reason provided.")
    if action == "honeypot" and not reason:
        why = "Nachricht im geschützten Honeypot-Kanal." if de else "Message posted in the protected honeypot channel."
    # Only bot-authored audit templates are localized. Moderator reasons remain exact.
    if not moderator:
        why = AUTOMATIC_REASONS.get(str(why), (translate(why, "en"), translate(why, "de")))[int(de)]
    details.append(f"{emoji.MESSAGE} **{'Grund' if de else 'Reason'}:** {_plain(why)}")
    actor = moderator if moderator else "CloudTIX"
    if actor == "Dashboard moderation" and de:
        actor = "Dashboard-Moderation"
    details.append(f"{emoji.U_ADMIN} **{'Moderator' if de else 'Moderator'}:** {_plain(actor, 140)}")
    end = _when(until)
    if end and not failed:
        seconds = max(0, int((end - discord.utils.utcnow()).total_seconds()))
        days, remainder = divmod(seconds, 86400)
        hours, remainder = divmod(remainder, 3600)
        minutes, seconds = divmod(remainder, 60)
        duration = (f"{days}d {hours}h {minutes}m {seconds}s" if not de else f"{days}T {hours}Std {minutes}Min {seconds}Sek")
        details.append(f"{emoji.TIMER} **{'Dauer' if de else 'Duration'}:** {duration}\n{emoji.TIME} **{'Ende' if de else 'Ends'}:** <t:{int(end.timestamp())}:F> · <t:{int(end.timestamp())}:R>")
    elif action == "ban" and not failed:
        details.append(f"{emoji.TIMER} **{'Dauer' if de else 'Duration'}:** " + ("Bis zur Entbannung" if de else "Until unbanned"))
    if count is not None and not failed:
        details.append(f"{emoji.WARNING} **{'Aktive Verwarnungen' if de else 'Active warnings'}:** {int(count)}")
    if delete_seconds and not failed:
        hours = int(delete_seconds) // 3600
        details.append(f"{emoji.DELETE} " + (f"Nachrichtenbereinigung: bis zu {hours} Stunden." if de else f"Message cleanup: up to {hours} hours."))
    box.add_item(discord.ui.TextDisplay("\n\n".join(details)))
    if action == "honeypot" and not failed:
        box.add_item(discord.ui.TextDisplay(f"> {emoji.LOCK} " + ("Falls dein Account übernommen wurde: Ändere dein Passwort, beende fremde Sitzungen und aktiviere Zwei-Faktor-Authentifizierung." if de else
                              "If your account was compromised: change your password, end unknown sessions and enable two-factor authentication.")))
        if invite:
            box.add_item(discord.ui.TextDisplay("> " + ("Wenn du deinen Account wieder sicher kontrollierst, kannst du über den Link zurückkehren. Ein noch aktiver Bann muss zuerst aufgehoben werden." if de else
                              "Once you have secured your account, use the link to return. Any remaining ban must first be lifted.")))
        else:
            box.add_item(discord.ui.TextDisplay("> " + ("Für eine Rückkehr bitte das Serverteam um einen Einladungslink bitten. Ein noch aktiver Bann muss zuerst aufgehoben werden." if de else
                              "Ask the server team for an invite to return. Any remaining ban must first be lifted.")))
    if invite and not failed and not rejoin_blocked and action in {"honeypot", "unban"}:
        box.add_item(discord.ui.ActionRow(discord.ui.Button(label="Zum Server zurückkehren" if de else "Rejoin server", url=invite, emoji=emoji.HANDSHAKE)))
    from utils.links import dashboard_url
    from utils.shift_panel import symbols
    if not failed and action in {"ban", "kick", "mute", "warn", "honeypot"} and getattr(guild,"id",0) and dashboard_url():
        box.add_item(discord.ui.ActionRow(discord.ui.Button(label="Entscheidung prüfen / Einspruch" if de else "Review decision / appeal",url=f"{dashboard_url()}/dashboard/operations?server={guild.id}&area=appeals",emoji=discord.PartialEmoji.from_str(symbols()["history"]))))
    box.add_item(discord.ui.Separator())
    box.add_item(discord.ui.TextDisplay(f"-# {emoji.ZCLOUD} CloudTIX · <t:{int(discord.utils.utcnow().timestamp())}:f> · " + ("Fragen? Wende dich an das Serverteam." if de else "Questions? Contact the server team.")))
    view.add_item(box)
    return preserve(view)


async def send_all_previews(bot, user):
    """Send the actual nine card designs with synthetic data and no guild writes."""
    from datetime import timedelta
    from types import SimpleNamespace
    from utils.links import support_url

    de = dm_preferences.language(user.id) == "de"
    guild = SimpleNamespace(id=0, name="CloudTIX · Vorschau" if de else "CloudTIX · Preview")
    for action in COPY:
        metadata = {
            "preview": True,
            "moderator": "CloudTIX · Vorschau" if de else "CloudTIX · Preview",
            "reason": "Beispielgrund für diese Vorschau." if de else "Example reason for this preview.",
        }
        if action == "mute":
            metadata["until"] = discord.utils.utcnow() + timedelta(minutes=10)
        if action == "warn":
            metadata["count"] = 3
        if action == "warning_removed":
            metadata["count"] = 2
        if action == "warnings_cleared":
            metadata["count"] = 0
        if action in {"ban", "honeypot"}:
            metadata["delete_seconds"] = 86400
        if action in {"unban", "honeypot"}:
            # Existing public support link only; never create preview invites.
            metadata["invite"] = support_url()
        if action == "honeypot":
            metadata["rejoin_ready"] = True
        if await notify(bot, user, guild, action, **metadata) is None:
            return False
        await asyncio.sleep(1)
    return True


async def notify(bot, user, guild, action, **metadata):
    """Return the sent receipt, or None. Do not turn a DM error into an action error."""
    if user is None or getattr(user, "bot", False) or action not in COPY:
        return None
    async def deliver():
        from utils.dm_delivery import send_urgent
        lang = dm_preferences.language(user.id)
        path = ART / f"{action}-{lang}-v1.gif"
        options = dict(metadata)
        options["language"] = lang
        remote = await banner_url(action, lang)
        if remote:
            return await send_urgent(user, view=card(guild, user, action, banner=remote, **options),
                                     allowed_mentions=discord.AllowedMentions.none())
        view = card(guild, user, action, **options)
        with path.open("rb") as stream:
            return await send_urgent(user, view=view, file=discord.File(stream, filename="moderation.gif"),
                                     allowed_mentions=discord.AllowedMentions.none())
    try:
        return await asyncio.wait_for(deliver(), timeout=6)
    except Exception as exc:
        LOG.info("Moderation DM unavailable (guild=%s, user=%s, action=%s, error=%s)", guild.id, user.id, action, type(exc).__name__)
        return None


async def revise(message, guild, user, action, **metadata):
    if message is None:
        return
    try:
        lang = dm_preferences.language(user.id)
        # Keep the banner the receipt was sent with: uploaded file or website image.
        remote = None if getattr(message, "attachments", None) else await banner_url(action, lang)
        view = card(guild, user, action, language=lang, banner=remote or ATTACHMENT, **metadata)
        await asyncio.wait_for(message.edit(view=view, allowed_mentions=discord.AllowedMentions.none()), timeout=4)
    except Exception as exc:
        LOG.info("Moderation receipt update unavailable (%s)", type(exc).__name__)


async def return_invite(guild):
    """Reuse public invites; only create a bounded invite in a publicly visible channel."""
    if guild.vanity_url_code:
        return f"https://discord.gg/{guild.vanity_url_code}"
    me = guild.me
    if me is None:
        return None
    try:
        if me.guild_permissions.manage_guild:
            for invite in await guild.invites():
                channel = guild.get_channel(invite.channel.id) if invite.channel else None
                if (invite.max_uses == 0 and not invite.temporary and
                    (invite.expires_at is None or invite.expires_at > discord.utils.utcnow()) and
                    channel and channel.permissions_for(guild.default_role).view_channel):
                    return invite.url
        channels = ([guild.system_channel] if guild.system_channel else []) + list(guild.text_channels)
        for channel in dict.fromkeys(channels):
            if (channel.permissions_for(guild.default_role).view_channel and
                    channel.permissions_for(me).create_instant_invite):
                invite = await channel.create_invite(max_age=604800, max_uses=0, temporary=False, unique=False,
                                                     reason="CloudTIX: account recovery after moderation")
                return invite.url
    except discord.HTTPException:
        pass
    return None


def install(bot):
    """Wrap this HTTPClient instance once, covering every bot moderation path."""
    if getattr(bot, "_cloudtix_moderation_notices", False):
        return
    bot._cloudtix_moderation_notices = True
    originals = {}

    def wrap(name):
        original = getattr(bot.http, name)
        originals[name] = original
        signature = inspect.signature(original)

        @functools.wraps(original)
        async def request(*args, **kwargs):
            bound = signature.bind(*args, **kwargs)
            values = bound.arguments
            fields = values.get("fields", {})
            async def perform():
                # A failed receipt or disabled DM must never hide a successful moderation action.
                from utils.moderation_logging import http_changes
                try:
                    changes = http_changes(bot, name, values, _context.get() or {})
                except Exception:
                    LOG.exception("Could not snapshot moderation log metadata")
                    changes = []
                result = await original(*args, **kwargs)
                for change in changes:
                    change.stamp = datetime.now(timezone.utc).timestamp()
                    try:
                        bot.dispatch("moderation_action", change)
                    except Exception:
                        LOG.exception("Could not dispatch moderation log")
                return result
            action = name
            if name == "edit_member":
                if "communication_disabled_until" not in fields:
                    return await perform()
                action = "mute" if fields["communication_disabled_until"] else "unmute"
            context = _context.get() or {}
            if context.get("skip"):
                return await perform()
            # A softban has ONE receipt; its internal unban must not send another.
            if context.get("action") == "honeypot" and name == "unban":
                return await perform()
            if context.get("action") in COPY:
                action = context["action"]
            guild = bot.get_guild(int(values["guild_id"]))
            if guild is None:
                return await perform()
            user_id = int(values["user_id"])
            user = guild.get_member(user_id) or bot.get_user(user_id)
            if user is None:
                try:
                    user = await asyncio.wait_for(bot.fetch_user(user_id), timeout=3)
                except Exception:
                    return await perform()
            if user.bot:
                return await perform()
            # Skip no-op timeout removals and duplicate timestamp updates.
            cached_member = guild.get_member(user_id)
            before = getattr(cached_member, "timed_out_until", None)
            until = _when(fields.get("communication_disabled_until"))
            if name == "edit_member" and ((action == "unmute" and cached_member is not None and not before) or
                    (before and until and abs((before - until).total_seconds()) < 1)):
                return await perform()
            metadata = {"reason": context.get("reason", values.get("reason")),
                        "moderator": context.get("moderator"), "until": until,
                        "delete_seconds": values.get("delete_message_seconds") if name == "ban" else None}
            if action in {"honeypot", "unban"}:
                try:
                    metadata["invite"] = await asyncio.wait_for(return_invite(guild), timeout=3)
                except Exception:
                    metadata["invite"] = None
            early = name in {"ban", "kick"}
            receipt = await notify(bot, user, guild, action, pending=True, **metadata) if early else None
            try:
                result = await perform()
            except Exception:
                await revise(receipt, guild, user, action, failed=True, **metadata)
                raise
            if early:
                context["dm_sent"] = receipt is not None
                # Do not delay the immediate softban unban with a DM edit.
                if action == "honeypot":
                    context["receipt"] = (receipt, user, metadata)
                else:
                    await revise(receipt, guild, user, action, **metadata)
            else:
                await notify(bot, user, guild, action, **metadata)
            return result

        setattr(bot.http, name, request)

    for name in ("ban", "kick", "unban", "edit_member"):
        wrap(name)
    bot._cloudtix_moderation_http_originals = originals
