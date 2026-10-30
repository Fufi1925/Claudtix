"""Voice support lifecycle, persistent controls, and edit-only case/feedback cards."""
from __future__ import annotations

import asyncio
import json
import logging
import re
import time
from datetime import datetime, timezone

import discord

from utils import dm_preferences, guild_modules, support_queue, team_operations, bot_permissions
from utils import advertising_banner
from utils import support_cases as db
from utils.runtime_faults import Faults
from utils.support_case_views import CASE_BUTTON_PATTERN, FOOTER, case_view, rating_view, response_view, tr, case_language
from utils.support_case_rooms import RoomError, move_participants

log = logging.getLogger(__name__)


def artwork(show_banner, *, editing=False):
    if not editing:
        return {"file": discord.File(FOOTER)} if show_banner else {}
    if not show_banner:
        return {"attachments": []}
    # Replace the stored attachment too, so existing case/feedback cards receive
    # the current transparent artwork on their next normal edit.
    return {"attachments": [discord.File(FOOTER)]}


class SupportCases:
    def __init__(self, cog):
        self.cog = cog
        self.bot = cog.client
        self.retry = {}
        self.errors = {}
        self.room_retry = {}
        self._faults = Faults()
        self._delivery_settings = {}

    def staff(self, member, settings):
        return isinstance(member, discord.Member) and not member.bot and (
            member.guild_permissions.manage_guild or member.guild_permissions.administrator or
            any(r.id == settings.get("staff_role_id") for r in member.roles))

    async def reply(self, interaction, language, de, en, error=False):
        gid = interaction.guild_id or interaction.extras.get("cloudtix_support_guild")
        show_banner = support_queue.banner_enabled(await self.cog.settings(gid)) if gid else True
        view = response_view(language, de, en, error=error, footer=show_banner)
        kwargs = {"view": view, **artwork(show_banner), "ephemeral": True, "allowed_mentions": discord.AllowedMentions.none()}
        if interaction.response.is_done():
            await interaction.followup.send(**kwargs)
        else:
            await interaction.response.send_message(**kwargs)
        view.stop()

    async def reconcile(self, guild, settings, waiting, enabled, opened):
        """Called under the cog guild lock, including at startup and after voice moves."""
        active = await db.active(guild.id)
        revision = (settings.get("updated_at"), settings.get("notify_channel_id"), settings.get("ping_role_id"), settings.get("duty_only"))
        settings_changed = self._delivery_settings.get(guild.id) != revision
        self._delivery_settings[guild.id] = revision
        known = {c["user_id"] for c in active}
        for case in active:
            fields = {}
            if settings_changed and not case["message_id"] and not case["send_attempted"]:
                # A definitive rejection sent nothing. Saving a corrected channel
                # or role may retry immediately; uncertain deliveries keep recovery.
                self.retry.pop(case["id"], None)
            if (not case["message_id"] and not case["send_attempted"] and settings.get("notify_channel_id")
                    and case["channel_id"] != settings["notify_channel_id"]):
                fields["channel_id"] = settings["notify_channel_id"]
            if case["room_name"] != settings["room_name"]:
                fields["room_name"] = settings["room_name"]
            if settings["notes_enabled"] and case["message_id"] and not case["notes_thread_id"] and time.time() >= self.retry.get(case["id"], 0):
                fields["notes_thread_id"] = None
            if fields:
                await db.update(case["id"], **fields)
            if case["status"] == "waiting" and (case["user_id"] not in waiting or not enabled):
                await db.update(case["id"], status="cancelled", ended_at=time.time())
                known.discard(case["user_id"])
            elif case["status"] == "active":
                channel = guild.get_channel(case["voice_channel_id"])
                # voice_states remains authoritative when the member cache is incomplete.
                if not enabled or not isinstance(channel, discord.VoiceChannel) or case["user_id"] not in channel.voice_states:
                    await db.update(case["id"], status="closed", ended_at=time.time())
                    known.discard(case["user_id"])
        if enabled and opened and settings.get("notify_channel_id"):
            for uid in waiting - known:
                case = await db.create(guild.id, uid, settings["notify_channel_id"], settings.get("language", "en"), settings["room_name"])
                from utils.support_specialties import selected
                topic = await selected(guild.id, uid)
                if topic:
                    await db.update(case["id"], topic_id=topic["id"], topic_name=topic["data"]["name"], topic_role_id=int(topic["data"]["role_id"]))
        show_banner = int(support_queue.banner_enabled(settings))
        dirty = await db.rows("SELECT * FROM support_cases WHERE guild_id=? AND "
                              "(updated_at>rendered_at OR (status='waiting' AND message_id IS NULL) OR (status='closed' AND dm_attempted=0) OR banner_visible!=? "
                              "OR (dm_message_id IS NOT NULL AND dm_banner_visible!=?) "
                              "OR (message_id IS NOT NULL AND banner_revision!=?) "
                              "OR (dm_message_id IS NOT NULL AND dm_banner_revision!=?)) "
                              "ORDER BY (status='waiting' AND message_id IS NULL) DESC,"
                              "(updated_at>rendered_at OR (status='closed' AND dm_attempted=0)) DESC,"
                              "(status IN ('waiting','active')) DESC,updated_at LIMIT 100",
                              (guild.id, show_banner, show_banner, advertising_banner.REVISION, advertising_banner.REVISION))
        banner_upgrades = 3  # Backfill old artwork gradually; live case changes take priority.
        for case in dirty:
            if time.time() < self.retry.get(case["id"], 0):
                continue
            artwork_only = (bool(case["message_id"]) and case["updated_at"] <= case["rendered_at"]
                            and not (case["status"] == "closed" and not case["dm_attempted"])
                            and bool(case["banner_visible"]) == bool(show_banner)
                            and (not case["dm_message_id"] or bool(case["dm_banner_visible"]) == bool(show_banner)))
            if artwork_only:
                if banner_upgrades <= 0:
                    continue
                banner_upgrades -= 1
            await self.publish(guild, case, settings)
        await self.cleanup_rooms(guild)

    async def notification(self, guild, case, settings, target):
        """Duty mode mentions individual available staff, never the entire role."""
        if not settings["duty_only"]:
            return [], case.get("topic_role_id") or settings.get("ping_role_id")
        if not guild_modules.is_enabled(guild.id, "shifts"):
            return [], None
        shifts = [row for row in await team_operations.active_shifts(guild.id)
                  if not row["paused_at"] and row["user_id"] != case["user_id"]]
        role = settings.get("ping_role_id")
        def eligible(member):
            return (member is not None and not member.bot and self.staff(member, settings)
                    and target.permissions_for(member).view_channel
                    and (not role or any(r.id == role for r in member.roles))
                    and (not case.get("topic_role_id") or any(r.id == case["topic_role_id"] for r in member.roles)))
        recipients = {row["user_id"] for row in shifts if eligible(guild.get_member(row["user_id"]))}
        missing = [row["user_id"] for row in shifts if guild.get_member(row["user_id"]) is None][:75]
        if len(recipients) < 75 and missing:
            semaphore = asyncio.Semaphore(4)
            async def resolve(uid):
                async with semaphore:
                    try:
                        member = await asyncio.wait_for(guild.fetch_member(uid), timeout=5)
                        if eligible(member):
                            recipients.add(uid)
                    except (discord.HTTPException, asyncio.TimeoutError):
                        pass
            jobs = [asyncio.create_task(resolve(uid)) for uid in missing]
            _, pending = await asyncio.wait(jobs, timeout=8)
            for job in pending:
                job.cancel()
            await asyncio.gather(*jobs, return_exceptions=True)
        # Recheck shifts after member lookups so a completed shift or a new break cannot get pinged.
        current = {r["user_id"] for r in await team_operations.active_shifts(guild.id) if not r["paused_at"]}
        return [str(row["user_id"]) for row in shifts if row["user_id"] in recipients & current][:75], None

    async def publish(self, guild, case, settings):
        """Only the first delivery sends; all later states edit the saved message."""
        show_banner = support_queue.banner_enabled(settings)
        target = guild.get_channel(case["channel_id"])
        if target is None and hasattr(guild, "fetch_channel"):
            try:
                target = await guild.fetch_channel(case["channel_id"])
            except discord.HTTPException:
                target = None
        if isinstance(target, discord.TextChannel):
            if not case["message_id"] and case["send_attempted"]:
                recent_nonce = bool(case.get("delivery_nonce") and time.time() - case.get("delivery_started_at", 0) < 90)
                if not recent_nonce:
                    recovered, absent = await self.recover_delivery(target, case)
                    if recovered:
                        case = await db.update(case["id"], message_id=recovered)
                    elif absent:
                        case = await db.update(case["id"], send_attempted=0)
                    else:
                        self.retry[case["id"]] = time.time() + 60
                        self.errors[guild.id] = "Die Zustellung wird geprüft. Nachrichtenverlauf muss lesbar sein; es wird keine doppelte Nachricht gesendet."
                        return
            if not case["message_id"]:
                users, role_id = await self.notification(guild, case, settings, target) if case["status"] == "waiting" else ([], None)
                case = await db.update(case["id"], notification_ready=1, notify_users=json.dumps(users), notify_role_id=role_id)
            view = case_view(case, settings.get("ping_role_id"), show_banner=show_banner)
            delivered = False
            try:
                if case["message_id"]:
                    await target.get_partial_message(case["message_id"]).edit(view=view,
                        **artwork(show_banner, editing=True),
                        allowed_mentions=discord.AllowedMentions.none())
                elif case["status"] == "waiting":
                    # discord.py sends enforce_nonce=True when a nonce is set.
                    # Persist it before POST so short retries recover the same
                    # Discord message even if its response or DB update is lost.
                    nonce = case.get("delivery_nonce") or case["id"]
                    started_at = case.get("delivery_started_at", 0) if case["send_attempted"] else time.time()
                    case = await db.update(case["id"], send_attempted=1, delivery_nonce=nonce,
                                           delivery_started_at=started_at)
                    role = guild.get_role(case.get("notify_role_id"))
                    ping = role and case["status"] == "waiting"
                    users = [discord.Object(id=int(uid)) for uid in json.loads(case["notify_users"])] if case["status"] == "waiting" else []
                    msg = await target.send(view=view, nonce=nonce, **artwork(show_banner), allowed_mentions=discord.AllowedMentions(
                        everyone=False, users=users, roles=[role] if ping else []))
                    case = await db.update(case["id"], message_id=msg.id)
                else:
                    self.errors[guild.id] = "Message delivery could not be confirmed. No replacement is sent to avoid duplicates."
                await db.rendered(case)
                await db.presentation(case["id"], banner_visible=show_banner, banner_revision=advertising_banner.REVISION)
                if case["message_id"]:
                    self.errors.pop(guild.id, None)
                    self._faults.success(case["id"])
                    delivered = True
            except discord.NotFound:
                if not case["message_id"]:
                    await db.update(case["id"], send_attempted=0)
                    self.retry[case["id"]] = time.time() + 30
                    self.errors[guild.id] = "Der Benachrichtigungskanal ist nicht verfügbar. Bitte den eingestellten Kanal prüfen."
                    return
                # Deleted cards are not recreated behind the team's back.
                await db.rendered(case)
                await db.presentation(case["id"], banner_visible=show_banner, banner_revision=advertising_banner.REVISION)
                self.errors[guild.id] = "The original case message was deleted. It will not be recreated."
            except discord.Forbidden as error:
                if not case["message_id"]:
                    # A definitive 403 cannot have delivered a message. Retry after rights are fixed.
                    await db.update(case["id"], send_attempted=0)
                self.retry[case["id"]] = time.time() + 60
                if error.code == 50005:
                    self.errors[guild.id] = "Diese gespeicherte Fallnachricht gehört zu einem anderen Bot und kann nicht bearbeitet werden. Neue Fälle verwenden den aktuell eingestellten Kanal."
                elif bot_permissions.administrator(guild):
                    self.errors[guild.id] = f"Discord hat {'die Aktualisierung der Fallnachricht' if case['message_id'] else 'die neue Fallnachricht'} abgelehnt (Code {error.code}). Der Bot hat Administrator; zusätzliche Kanalrechte sind nicht erforderlich."
                else:
                    self.errors[guild.id] = "Check View Channel, Send Messages, Read Message History and Attach Files in the notification channel."
                if self._faults.failed(case["id"], ('forbidden',error.code)):
                    log.warning("Support case %s %s rejected: channel=%s HTTP=%s code=%s administrator=%s", case["id"],
                                'edit' if case["message_id"] else 'send', target.id, error.status, error.code, bot_permissions.administrator(guild))
            except discord.HTTPException as error:
                if not case["message_id"] and error.status in (400, 413, 429):
                    # These responses definitively refused the POST. A fixed
                    # payload/configuration must not leave the case stuck.
                    await db.update(case["id"], send_attempted=0)
                self.retry[case["id"]] = time.time() + 60
                self.errors[guild.id] = "The case message could not be updated. Please check the notification channel."
                if self._faults.failed(case["id"], (error.status,error.code)):
                    log.warning("Could not update support case %s: HTTP=%s code=%s", case["id"],error.status,error.code)
            except (OSError, asyncio.TimeoutError):
                self.retry[case["id"]] = time.time() + 5
                self.errors[guild.id] = "Die Verbindung beim Senden wurde unterbrochen. Die Zustellung wird ohne doppelte Nachricht erneut geprüft."
                if self._faults.failed(case["id"], "transport"):
                    log.warning("Support case %s delivery interrupted; nonce recovery scheduled", case["id"])
            finally:
                view.stop()  # Registered DynamicItems own the stable callbacks, not per-message views.
            if delivered and settings["notes_enabled"] and case["message_id"] and not case["notes_thread_id"] and case["status"] in ("waiting", "active"):
                await self.notes_thread(guild, target, case)
        else:
            if not case["message_id"] and case["status"] == "waiting":
                self.retry[case["id"]] = time.time() + 30
                self.errors[guild.id] = "Der eingestellte Benachrichtigungskanal ist nicht verfügbar. Die Nachricht wird nach Wiederherstellung gesendet."
                return
            await db.rendered(case)
            await db.presentation(case["id"], banner_visible=show_banner, banner_revision=advertising_banner.REVISION)
        if case["dm_message_id"] and (bool(case["dm_banner_visible"]) != show_banner
                                      or case.get("dm_banner_revision") != advertising_banner.REVISION):
            try:
                await self.edit_dm(case, settings=settings)
            except discord.NotFound:
                # A removed original is never replaced with another DM.
                await db.presentation(case["id"], dm_banner_visible=show_banner, dm_banner_revision=advertising_banner.REVISION)
            except discord.HTTPException:
                self.retry[case["id"]] = time.time() + 60
                log.info("Could not update support feedback banner for %s", case["id"])
        if case["status"] == "closed" and not case["dm_attempted"]:
            case = await db.update(case["id"], dm_attempted=1)
            view = rating_view(case, show_banner=show_banner)
            try:
                recipient = self.bot.get_user(case["user_id"]) or await self.bot.fetch_user(case["user_id"])
                msg = await recipient.send(view=view, **artwork(show_banner), allowed_mentions=discord.AllowedMentions.none())
                await db.update(case["id"], dm_channel_id=msg.channel.id, dm_message_id=msg.id)
                await db.presentation(case["id"], dm_banner_visible=show_banner, dm_banner_revision=advertising_banner.REVISION)
            except discord.HTTPException:
                log.info("Support feedback DM unavailable for case %s", case["id"])
            finally:
                view.stop()

    async def recover_delivery(self, target, case):
        """Bounded recovery only for unconfirmed sends, including legacy cases."""
        if not hasattr(target, "history"):
            return None, False
        try:
            messages = [message async for message in target.history(limit=100,
                after=datetime.fromtimestamp(case["created_at"] - 2, timezone.utc), oldest_first=True)]
        except (discord.HTTPException, OSError, asyncio.TimeoutError):
            return None, False
        author_id = getattr(getattr(self.bot, "user", None), "id", None)
        def identifies(components):
            for component in components:
                if isinstance(component, dict):
                    custom_id = component.get("custom_id", "")
                    if custom_id.startswith(f"cloudtix:sc:{case['id']}:"):
                        return True
                    if identifies(component.get("components", [])):
                        return True
            return False
        for message in messages:
            if author_id is None or getattr(getattr(message, "author", None), "id", None) != author_id:
                continue
            components = [part.to_dict() for part in getattr(message, "components", [])]
            if ((case.get("delivery_nonce") and str(getattr(message, "nonce", "")) == case["delivery_nonce"])
                    or identifies(components)):
                return message.id, False
        # A capped history is inconclusive; never send a replacement blindly.
        return None, author_id is not None and len(messages) < 100

    async def notes_thread(self, guild, target, case):
        try:
            # A message can have only one attached thread; its ID equals the message ID.
            thread = guild.get_thread(case["message_id"])
            if not thread:
                try:
                    thread = await self.bot.fetch_channel(case["message_id"])
                except discord.NotFound:
                    thread = await target.get_partial_message(case["message_id"]).create_thread(
                        name=f"{case['id']} · Support notes", auto_archive_duration=1440,
                        reason=f"CloudTIX support case {case['id']}")
            if isinstance(thread, discord.Thread) and thread.parent_id == target.id:
                await db.update(case["id"], notes_thread_id=thread.id)
        except discord.HTTPException as error:
            if not bot_permissions.allows(guild, "create_public_threads", "send_messages_in_threads", channel=target):
                self.errors[guild.id] = "Support notes need Create Public Threads and Send Messages in Threads."
            else:
                self.errors[guild.id] = f"Die Fallnachricht wurde gesendet, aber Discord hat den Notizthread abgelehnt (Code {error.code}). Der Notizthread wird erneut versucht."
            self.retry[case["id"]] = time.time() + 60
            # Keep this case dirty so the existing attached thread can be recovered.
            await db.update(case["id"], notes_thread_id=None)

    async def cleanup_rooms(self, guild):
        for case in await db.owned_rooms(guild.id):
            if time.time() < self.room_retry.get(case["id"], 0):
                continue
            channel = guild.get_channel(case["owned_voice_channel_id"])
            if channel is None:
                try:
                    channel = await guild.fetch_channel(case["owned_voice_channel_id"])
                except discord.NotFound:
                    await db.release_room(case["id"], case["owned_voice_channel_id"])
                    continue
                except discord.HTTPException:
                    self.room_retry[case["id"]] = time.time() + 60
                    continue
            if case["status"] in ("closed", "cancelled") and isinstance(channel, discord.VoiceChannel) and not channel.voice_states:
                try:
                    await channel.delete(reason=f"CloudTIX completed support case {case['id']}")
                    await db.release_room(case["id"], case["owned_voice_channel_id"])
                except discord.HTTPException:
                    self.room_retry[case["id"]] = time.time() + 60
                    log.warning("Could not remove empty support room for %s", case["id"])

    async def edit_dm(self, case, *, settings=None):
        if not case["dm_channel_id"] or not case["dm_message_id"]:
            return
        channel = self.bot.get_partial_messageable(case["dm_channel_id"])
        show_banner = support_queue.banner_enabled(settings or await self.cog.settings(case["guild_id"]))
        view = rating_view(case, show_banner=show_banner)
        try:
            await channel.get_partial_message(case["dm_message_id"]).edit(view=view,
                **artwork(show_banner, editing=True),
                allowed_mentions=discord.AllowedMentions.none())
            await db.presentation(case["id"], dm_banner_visible=show_banner, dm_banner_revision=advertising_banner.REVISION)
            case["dm_banner_visible"] = show_banner
            case["dm_banner_revision"] = advertising_banner.REVISION
        finally:
            view.stop()

    async def component(self, inter):
        cid = (inter.data or {}).get("custom_id", "")
        match = re.fullmatch(CASE_BUTTON_PATTERN, cid)
        if not match or inter.response.is_done():
            return
        action = match[2]
        # Acknowledge before SQLite reads or a queued voice move can use Discord's deadline.
        if action not in ("comment", "review", "transfer"):
            await inter.response.defer(ephemeral=True)
        case = await db.get(match[1])
        if not case:
            return await self.reply(inter, "en", "Supportfall nicht gefunden.", "Support case not found.", True)
        inter.extras["cloudtix_support_guild"] = case["guild_id"]
        rating = action.startswith("rate") or action == "review"
        language = case_language(case)
        expected = case["dm_message_id"] if rating else case["message_id"]
        if not inter.message or inter.message.id != expected:
            return await self.reply(inter, language, "Diese Nachricht gehört nicht zum Fall.", "This message does not belong to this case.", True)
        # Read authorization again at submission, not just when the modal opens.
        if rating:
            if inter.user.id != case["user_id"] or inter.guild or case["status"] != "closed":
                return await self.reply(inter, language, "Nur der Nutzer kann diesen Fall bewerten.", "Only the requester can rate this case.", True)
        else:
            if not inter.guild or inter.guild.id != case["guild_id"]:
                return
            settings = await self.cog.settings(case["guild_id"])
            if not await self.authorize(inter, case, settings, action):
                return
        if action in ("comment", "review"):
            await inter.response.send_modal(CaseComment(self, case, inter.user.id, review=rating))
            return
        if action == "transfer":
            view = TransferPicker(self, case, inter.user.id)
            await inter.response.send_message(view=view, ephemeral=True)
            return
        async with self.cog._locks.setdefault(case["guild_id"], asyncio.Lock()):
            case = await db.get(case["id"])
            if not case:
                return await self.reply(inter, language, "Supportfall nicht gefunden.", "Support case not found.", True)
            if rating:
                case = await db.update(case["id"], rating=int(action[-1]))
                try:
                    await self.edit_dm(case)
                except discord.HTTPException:
                    return await self.reply(inter, language, "Gespeichert. Die DM konnte nicht aktualisiert werden; versuche es erneut.", "Saved. The DM could not be updated; please try again.", True)
            else:
                settings = await self.cog.settings(case["guild_id"])
                if not await self.authorize(inter, case, settings, action):
                    return
                if action == "claim":
                    if not await self.claim(inter, case, settings, inter.user):
                        return
                elif action == "close":
                    await db.update(case["id"], status="closed", ended_at=time.time())
            guild = self.bot.get_guild(case["guild_id"])
            if guild:
                settings = await self.cog.settings(guild.id)
                await self.publish(guild, await db.get(case["id"]), settings)
        if rating:
            await inter.delete_original_response()
        else:
            await self.reply(inter, case_language(case), "Gespeichert.", "Saved.")

    async def authorize(self, inter, case, settings, action):
        lang = case_language(case)
        if inter.user.id == case["user_id"]:
            await self.reply(inter, lang, "Du kannst dich nicht selbst supporten\nDu kannst keine Aktionen bei eigenen Supportfällen ausführen.",
                             "You cannot support yourself\nYou cannot perform actions on your own support cases.", True)
            return False
        if (action == "claim" and case.get("topic_role_id") and not inter.user.guild_permissions.manage_guild
                and not inter.user.guild_permissions.administrator and not any(r.id == case["topic_role_id"] for r in inter.user.roles)):
            await self.reply(inter, lang, "Für diesen Fall benötigst du die passende Fachgebietsrolle.", "This case requires its specialty role.", True)
            return False
        if not self.staff(inter.user, settings):
            await self.reply(inter, lang, "Nur das Support-Team kann diese Aktion ausführen.", "Only the support team can perform this action.", True)
            return False
        if action != "comment" and (not settings["enabled"] or not guild_modules.is_enabled(case["guild_id"], "supportqueue")):
            await self.reply(inter, lang, "Der Support-Warteraum ist deaktiviert.", "The support waiting room is disabled.", True)
            return False
        expected = "waiting" if action == "claim" else "active"
        if action != "comment" and case["status"] != expected:
            await self.reply(inter, lang, "Der Status hat sich geändert. Nutze die aktualisierte Fallnachricht.", "The status changed. Please use the updated case message.", True)
            return False
        if action in ("close", "transfer") and inter.user.id != case["supporter_id"] and not inter.user.guild_permissions.manage_guild:
            await self.reply(inter, lang, "Nur der zuständige Supporter oder die Serverleitung kann das.", "Only the assigned supporter or server management can do this.", True)
            return False
        return True

    async def claim(self, inter, case, settings, supporter, transfer=False):
        guild = inter.guild
        source = guild.get_channel(settings["channel_id"])
        target = supporter.voice.channel if supporter.voice else None
        person = guild.get_member(case["user_id"])
        if person is None:
            try:
                person = await asyncio.wait_for(guild.fetch_member(case["user_id"]), timeout=10)
            except (discord.HTTPException, asyncio.TimeoutError):
                person = None
        error = None
        if not transfer and not support_queue.opening_state(settings)["is_open"]:
            error = ("Der Support ist geschlossen.", "Support is currently closed.")
        elif supporter.id == case["user_id"] or not self.staff(supporter, settings):
            error = ("Wähle ein anderes Support-Teammitglied.", "Select another support team member.")
        elif not isinstance(target, discord.VoiceChannel) or target == source:
            error = ("Der Supporter muss einen Support-Sprachkanal außerhalb des Warteraums betreten.", "The supporter must join a support voice channel outside the waiting room.")
        elif not person or not person.voice or person.voice.channel.id != (case["voice_channel_id"] if transfer else getattr(source, "id", None)):
            error = ("Der Nutzer ist nicht mehr im erwarteten Sprachkanal.", "The requester is no longer in the expected voice channel.")
        if error:
            await self.reply(inter, case_language(case), *error, True)
            return False
        try:
            target = await move_participants(guild, case, settings, supporter, person, transfer)
        except RoomError as exc:
            await self.reply(inter, case_language(case), exc.de, exc.en, True)
            return False
        except discord.HTTPException:
            await self.reply(inter, case_language(case), "Verschieben fehlgeschlagen. Bitte Kanalrechte prüfen.", "Could not move the user. Please check channel permissions.", True)
            return False
        await db.update(case["id"], status="active", supporter_id=supporter.id, voice_channel_id=target.id,
                        started_at=case["started_at"] or time.time())
        support_queue.clear_waiting(guild.id, person.id)
        return True


class CaseComment(discord.ui.Modal):
    def __init__(self, service, case, actor, review=False):
        language = case_language(case)
        super().__init__(title=tr(language, "Feedback" if review else "Kommentar hinzufügen", "Feedback" if review else "Add comment"), timeout=300)
        self.service, self.case_id, self.actor, self.review = service, case["id"], actor, review
        self.field = discord.ui.TextInput(label=tr(language, "Dein Text", "Your message"), style=discord.TextStyle.paragraph, max_length=500)
        self.add_item(self.field)

    async def on_submit(self, inter):
        if inter.user.id != self.actor:
            return
        await inter.response.defer(ephemeral=True)
        case = await db.get(self.case_id)
        if not case:
            return await self.service.reply(inter, "en", "Supportfall nicht gefunden.", "Support case not found.", True)
        inter.extras["cloudtix_support_guild"] = case["guild_id"]
        async with self.service.cog._locks.setdefault(case["guild_id"], asyncio.Lock()):
            case = await db.get(self.case_id)
            if not case:
                return await self.service.reply(inter, "en", "Supportfall nicht gefunden.", "Support case not found.", True)
            if self.review:
                if case["user_id"] != inter.user.id or case["status"] != "closed" or inter.guild:
                    return
                case = await db.update(case["id"], review=self.field.value.strip())
                try:
                    await self.service.edit_dm(case)
                except discord.HTTPException:
                    return await self.service.reply(inter, dm_preferences.language(inter.user.id), "Gespeichert. Bitte die DM erneut aktualisieren.", "Saved. Please update the DM again.", True)
            else:
                if not inter.guild or inter.guild.id != case["guild_id"]:
                    return
                settings = await self.service.cog.settings(case["guild_id"])
                if not await self.service.authorize(inter, case, settings, "comment"):
                    return
                notes = db.comments(case)
                if len(notes) >= 50:
                    return await self.service.reply(inter, case_language(case), "Maximal 50 Kommentare pro Fall.", "A case can contain up to 50 comments.", True)
                notes.append({"author": inter.user.id, "text": self.field.value.strip(), "time": time.time()})
                case = await db.update(case["id"], comments=json.dumps(notes))
            guild = self.service.bot.get_guild(case["guild_id"])
            if guild:
                await self.service.publish(guild, case, await self.service.cog.settings(guild.id))
        if self.review:
            await inter.delete_original_response()
        else:
            await self.service.reply(inter, case_language(case), "Gespeichert.", "Saved.")


class TransferPicker(discord.ui.LayoutView):
    def __init__(self, service, case, actor):
        super().__init__(timeout=180)
        self.service, self.case_id, self.actor = service, case["id"], actor
        picker = discord.ui.UserSelect(placeholder=tr(case_language(case), "Neuen Supporter auswählen", "Select the new supporter"), min_values=1, max_values=1)
        picker.callback = self.choose
        self.picker = picker
        box = discord.ui.Container(discord.ui.TextDisplay(tr(case_language(case), "### Supportfall übertragen", "### Transfer support case")))
        box.add_item(discord.ui.ActionRow(picker))
        self.add_item(box)

    async def choose(self, inter):
        if inter.user.id != self.actor:
            return
        await inter.response.defer(ephemeral=True)
        async with self.service.cog._locks.setdefault(inter.guild.id, asyncio.Lock()):
            case = await db.get(self.case_id)
            if not case:
                return await self.service.reply(inter, "en", "Supportfall nicht gefunden.", "Support case not found.", True)
            settings = await self.service.cog.settings(inter.guild.id)
            if not await self.service.authorize(inter, case, settings, "transfer"):
                return
            target = self.picker.values[0]
            if not isinstance(target, discord.Member):
                return await self.service.reply(inter, case_language(case), "Mitglied nicht gefunden.", "Member not found.", True)
            if not await self.service.claim(inter, case, settings, target, transfer=True):
                return
            await self.service.publish(inter.guild, await db.get(self.case_id), settings)
        await self.service.reply(inter, case_language(case), "Supportfall übertragen.", "Support case transferred.")
        self.stop()
