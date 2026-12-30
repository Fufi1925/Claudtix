"""Beta Ticket-KI des offiziellen CloudTIX Support-Servers.

Der Cog verbindet Tickets mit `support_ai_engine`. Auf jedem anderen Server
bricht jeder Einstieg vor dem ersten Datenbankzugriff ab. Ist die Beta aus,
antwortet dort wie bisher die normale Ticket-KI.
"""
from __future__ import annotations

import asyncio
import json
import logging
import re
import time
from types import SimpleNamespace

import discord
from discord.ext import commands, tasks

from utils import guild_locale, guild_modules, support_ai_context as context_info, support_ai_engine as engine, support_ai_guides as guides, support_ai_knowledge as knowledge
from utils import support_ai_language as language, support_ai_media as media_reader, support_ai_store as store, support_ai_views as views
from utils.official_server import OFFICIAL_SUPPORT_GUILD_ID, is_official
from utils.ticket_cards import Panel

log = logging.getLogger(__name__)
SETTLE_SECONDS = 1.6
CLOSE_AFTER_CONFIRM = 180
ACTIVE = ("active", "ask", "solved")


class SupportAI(commands.Cog, name="Support AI"):
    def __init__(self, bot):
        self.bot = bot
        self._tickets: dict[int, dict] = {}
        self._loaded_at = 0.0
        self._load_lock = asyncio.Lock()
        self._pending: dict[int, list] = {}
        self._workers: dict[int, asyncio.Task] = {}
        self._mention_locks: dict[int, asyncio.Lock] = {}
        self._tasks: set[asyncio.Task] = set()
        self._unclear: dict[int, int] = {}
        self._images: dict[int, dict] = {}

    async def cog_load(self):
        self.housekeeping.start()

    def cog_unload(self):
        self.housekeeping.cancel()
        for task in [*self._tasks, *self._workers.values()]:
            task.cancel()

    # ── Hilfen ──────────────────────────────────────────────────────

    @property
    def tickets(self):
        return self.bot.get_cog("Ticket System")

    def background(self, coroutine):
        task = asyncio.create_task(coroutine)
        self._tasks.add(task)

        def finished(done):
            self._tasks.discard(done)
            if not done.cancelled() and done.exception():
                log.warning("Support AI background task failed (%s)", type(done.exception()).__name__)
        task.add_done_callback(finished)
        return task

    async def open_tickets(self) -> dict[int, dict]:
        """Offene Tickets des Support-Servers, hoechstens einmal pro Minute gelesen."""
        if time.monotonic() - self._loaded_at > 60 and self.tickets:
            async with self._load_lock:
                if time.monotonic() - self._loaded_at > 60:
                    rows = await asyncio.to_thread(self.tickets.db.fetchall, "SELECT channel_id,creator_id,category_db_id,ticket_number FROM open_tickets WHERE guild_id=? AND closed_at IS NULL", (OFFICIAL_SUPPORT_GUILD_ID,))
                    self._tickets = {int(row["channel_id"]): dict(row) for row in rows}
                    self._loaded_at = time.monotonic()
        return self._tickets

    async def ticket_row(self, channel_id: int) -> dict | None:
        row = await asyncio.to_thread(self.tickets.db.fetchone, "SELECT * FROM open_tickets WHERE channel_id=?", (channel_id,))
        return dict(row) if row and is_official(row["guild_id"]) else None

    async def is_staff(self, member, category_id) -> bool:
        if not hasattr(member, "guild_permissions"):
            return False
        from cogs.commands.ticket_workflow import is_staff
        return await asyncio.to_thread(is_staff, self.tickets, member, category_id)

    def allowed_category(self, settings, category_id) -> bool:
        return not settings["category_ids"] or int(category_id or 0) in settings["category_ids"]

    async def category_name(self, guild_id, category_id) -> str:
        row = await asyncio.to_thread(self.tickets.db.fetchone, "SELECT name FROM ticket_categories WHERE guild_id=? AND category_id=?", (guild_id, category_id or 0))
        return str(row["name"]) if row else ""

    async def collect(self, guild, user_id, *, server_id="", deep=False, member=None) -> dict:
        # Kurznamen der Bereiche stammen aus dem Wissen, deshalb zuerst laden.
        await asyncio.to_thread(knowledge.load, (await store.settings())["knowledge_version"])
        return await context_info.collect(self.bot, guild, user_id, server_id=server_id, deep=deep, member=member)

    async def refresh_snapshot(self, guild, state: dict, *, server_id: str | None = None, deep=False) -> dict:
        snapshot = await self.collect(guild, int(state["creator_id"]), server_id=state["server_id"] if server_id is None else server_id, deep=deep)
        await store.update(state["channel_id"], server_id=snapshot["server_id"], snapshot=json.dumps(snapshot, ensure_ascii=False), snapshot_at=snapshot["collected_at"])
        return snapshot

    # ── Neues Ticket ────────────────────────────────────────────────

    async def opened(self, channel, creator, answers, category_id):
        """Vom Ticket-System nach dem Anlegen aufgerufen; blockiert es nicht."""
        if not is_official(channel.guild.id):
            return
        settings = await store.settings()
        row = await self.ticket_row(channel.id)
        if not row:
            return
        self._tickets[channel.id] = {"channel_id": channel.id, "creator_id": creator.id, "category_db_id": category_id, "ticket_number": row["ticket_number"]}
        category = await self.category_name(channel.guild.id, category_id)
        written = [f"{answer.get('label', '')}: {answer.get('value')}" for answer in answers or [] if str(answer.get("value") or "").strip()]
        text = "\n".join(written)
        code = language.detect(" ".join(str(answer.get("value") or "") for answer in answers or []), guild_locale.language(channel.guild.id), sticky=False)
        state = await store.open_ticket(channel.id, creator.id, number=row["ticket_number"], category=category, language=code)
        snapshot = None
        if settings["support_info"]:
            try:
                snapshot = await self.refresh_snapshot(channel.guild, state)
                await self.post_information(channel, settings, snapshot)
            except Exception as error:
                log.warning("Support information failed (%s)", type(error).__name__)
        buttons = ["info"] if settings["support_info"] else []
        if snapshot and len(snapshot["servers"]) > 1:
            buttons.insert(0, "server")
        attachments = [item for answer in answers or [] for item in answer.get("attachments") or []]
        if settings["enabled"] and self.allowed_category(settings, category_id):
            if settings["answer_opening"] and (text or attachments):
                message = SimpleNamespace(content=text, attachments=attachments, author=creator, channel=channel, guild=channel.guild, id=0)
                await self.answer(channel, [message], opening=buttons)
            else:
                view, _ = views.card(language.say(code, "greet"), code, buttons=views.controls(code, *buttons, "team"), footer=language.say(code, "privacy"))
                await channel.send(view=view, allowed_mentions=discord.AllowedMentions.none())
        elif settings["support_info"]:
            view, _ = views.card(f"**{language.say(code, 'title')}**", code, buttons=views.controls(code, *buttons), footer=language.say(code, "privacy"), marked=False)
            await channel.send(view=view, allowed_mentions=discord.AllowedMentions.none())

    async def post_information(self, channel, settings, snapshot):
        target = self.internal_channel(channel.guild, settings, int(snapshot["user"]["id"]))
        if target:
            view = views.support_information(snapshot, None)
            view.children[0].add_item(discord.ui.ActionRow(discord.ui.Button(label="Zum Ticket", url=channel.jump_url)))
            await target.send(view=view, allowed_mentions=discord.AllowedMentions.none())

    def internal_channel(self, guild, settings, creator_id: int):
        """Nur Kanaele, die weder @everyone noch die betroffene Person sehen kann."""
        channel = guild.get_channel(int(settings["info_channel_id"])) if settings["info_channel_id"] else None
        if channel is None or channel.permissions_for(guild.default_role).view_channel:
            return None
        member = guild.get_member(creator_id)
        if member and channel.permissions_for(member).view_channel and not member.guild_permissions.manage_guild:
            return None
        return channel

    # ── Nachrichten ─────────────────────────────────────────────────

    @commands.Cog.listener()
    async def on_message(self, message: discord.Message):
        if message.guild is None or not is_official(message.guild.id) or message.author.bot or message.webhook_id:
            return
        settings = store.cached()
        if settings is not None and not settings["enabled"] and time.monotonic() - store._settings_at < 300:
            return
        try:
            known = await self.open_tickets()
            if message.channel.id not in known or not await store.active(message.guild.id):
                return
            await self.incoming(message, known[message.channel.id])
        except Exception as error:
            log.warning("Support AI could not handle a message (%s)", type(error).__name__)

    async def incoming(self, message, info):
        channel = message.channel
        if int(info["creator_id"]) != message.author.id:
            if await self.is_staff(message.author, info["category_db_id"]):
                # Ein Mensch hilft: die KI schweigt, bis das Team sie wieder freigibt.
                self.cancel(channel.id)
                if await store.update(channel.id, status="human", asked_at=0, warned_at=0, only_status=(*ACTIVE, "escalated"), events=("taken_over",)):
                    log.info("Support AI paused after a team reply")
                role = "staff"
            else:
                role = "guest"
            if self.mentioned(message):
                self.background(self.consult(message, info, role))
            return
        if not message.content.strip() and not message.attachments:
            return
        self._pending.setdefault(channel.id, []).append(message)
        if channel.id not in self._workers or self._workers[channel.id].done():
            self._workers[channel.id] = self.background(self.work(channel))

    # ── Erwaehnung durch andere ─────────────────────────────────────

    def mention_pattern(self, guild) -> str:
        role = getattr(guild, "self_role", None)
        return rf"<@!?{self.bot.user.id}>" + (rf"|<@&{role.id}>" if role else "")

    def mentioned(self, message) -> bool:
        """Nur eine geschriebene Erwaehnung zaehlt, nicht der automatische Ping einer Antwort."""
        return bool(re.search(self.mention_pattern(message.guild), message.content or ""))

    async def takes(self, message) -> bool:
        """Gehoert diese Erwaehnung der KI? Dann loest sie weder Befehl noch Praefix-Hinweis aus."""
        guild = getattr(message, "guild", None)
        if guild is None or not is_official(guild.id) or message.author.bot or not self.mentioned(message):
            return False
        try:
            info = (await self.open_tickets()).get(message.channel.id)
            if not info or int(info["creator_id"]) == message.author.id or not await store.active(guild.id):
                return False
            return await self.may_consult(message.channel) is not None
        except Exception as error:
            log.warning("Support AI could not check a mention (%s)", type(error).__name__)
            return False

    async def may_consult(self, channel) -> dict | None:
        """Wie may_answer, aber auch in uebernommenen und uebergebenen Tickets."""
        row, settings = await self.ticket_row(channel.id), await store.settings()
        if (not row or row["closed_at"] or not settings["enabled"] or not guild_modules.is_enabled(channel.guild.id, "tickets")
                or not self.allowed_category(settings, row["category_db_id"])):
            return None
        return row

    async def consult(self, message, info, role):
        """Beantwortet genau diese Frage. Der Zustand des Tickets bleibt unveraendert."""
        channel, guild, author = message.channel, message.guild, message.author
        async with self._mention_locks.setdefault(channel.id, asyncio.Lock()):
            if not await self.may_consult(channel):
                return
            settings, state = await store.settings(), await store.ticket(channel.id) or {}
            text = re.sub(self.mention_pattern(guild), " ", message.content).strip(" ,:;-\n")
            attachments, skip = list(message.attachments), {message.id}
            quoted = getattr(getattr(message, "reference", None), "resolved", None)
            if not text and not attachments and quoted is not None and not getattr(getattr(quoted, "author", None), "bot", True):
                # Nur eine Erwaehnung als Antwort: die zitierte Nachricht ist die Frage.
                text, attachments = quoted.content.strip(), list(quoted.attachments)
                skip.add(quoted.id)
            code = language.detect(text, state.get("language") or guild_locale.language(guild.id), sticky=False)
            if not text and not attachments:
                return await self.reply_to(message, language.say(code, "greet"), code)
            if not engine.within_limit(author.id, settings["hourly_limit"]):
                return await self.reply_to(message, language.say(code, "later"), code)
            async with channel.typing():
                history = await self.history(channel, int(info["creator_id"]), skip)
                media = await self.read_media(attachments, settings) if attachments else None
                # Angaben zum Server des Erstellers nur, wenn das Team fragt.
                snapshot = json.loads(state["snapshot"]) if role == "staff" and state.get("snapshot") else None
                try:
                    reply = await engine.respond(text, history=history, snapshot=snapshot, previous_language=code, media=media, version=settings["knowledge_version"],
                                                 use_guides=settings["send_guides"], mobile=bool(getattr(author, "is_on_mobile", lambda: False)()), asker=role)
                except engine.Unavailable as error:
                    await store.event("error", 0, error.code)
                    return await self.reply_to(message, language.say(code, "later"), code)
            if not await self.may_consult(channel):
                return
            sent = await self.reply_to(message, reply.text, reply.language, idents=reply.guides, footer=language.say(reply.language, "footer") if reply.used_model else "")
            await store.event(reply.action, reply.milliseconds)
            if sent:
                await store.event("guide", sent)

    async def reply_to(self, message, text, code, *, idents=(), footer="") -> int:
        view, files, count = await self.build(text, code, idents, footer)
        options = {"files": files} if files else {}
        if hasattr(message, "to_reference"):
            options["reference"] = message.to_reference(fail_if_not_exists=False)
        await message.channel.send(view=view, **options, allowed_mentions=discord.AllowedMentions.none())
        return count

    async def build(self, text, code, idents, footer, buttons=()):
        """Antwortkarte mit Bildanleitungen; ein fehlendes Bild verhindert keine Antwort."""
        images = []
        for ident in idents:
            try:
                images.append(await asyncio.to_thread(guides.render, ident))
            except Exception as error:
                log.info("Support guide skipped (%s)", type(error).__name__)
        if images:
            footer = " · ".join(guides.caption(ident, code != "de") for ident in idents) + ("\n-# " + footer if footer else "")
        view, files = views.card(text, code, buttons=buttons, images=images, footer=footer)
        return view, files, len(images)

    async def read_media(self, attachments, settings) -> dict:
        await asyncio.to_thread(knowledge.load, settings["knowledge_version"])
        areas = sorted({row["title"] for row in knowledge.ready(settings["knowledge_version"]).entries.values() if row["kind"] == "feature" and row["audience"] == "public"})
        media = await media_reader.read(attachments, areas, engine.ask_vision, images_allowed=settings["read_images"])
        if media["images"]:
            await store.event("image", media["images"])
        return media

    # ── Antworten an den Ersteller ──────────────────────────────────

    def cancel(self, channel_id):
        self._pending.pop(channel_id, None)
        worker = self._workers.pop(channel_id, None)
        if worker and not worker.done():
            worker.cancel()

    async def work(self, channel):
        """Je Ticket laeuft genau ein Vorgang; schnelle Folgenachrichten werden gebuendelt."""
        try:
            while self._pending.get(channel.id):
                await asyncio.sleep(SETTLE_SECONDS)
                batch = self._pending.pop(channel.id, [])
                if batch:
                    await self.answer(channel, batch[-6:])
        finally:
            self._pending.pop(channel.id, None)

    async def may_answer(self, channel, state) -> dict | None:
        """Direkt vor dem Senden erneut geprueft: das Team hat immer Vorrang."""
        row = await self.ticket_row(channel.id)
        settings = await store.settings()
        if (not row or row["closed_at"] or row["is_claimed"] or not settings["enabled"] or not guild_modules.is_enabled(channel.guild.id, "tickets")
                or not self.allowed_category(settings, row["category_db_id"])):
            return None
        fresh = await store.ticket(channel.id)
        return row if fresh and fresh["status"] in ACTIVE else None

    async def history(self, channel, creator_id, before) -> list[engine.Turn]:
        """Nur dieser Kanal, nur fuer diese Antwort; nichts davon wird gespeichert."""
        rows = []
        try:
            async with asyncio.timeout(6):
                async for item in channel.history(limit=40, oldest_first=False):
                    if item.id in before:
                        continue
                    text, own = views.message_text(item)
                    text = text.strip()
                    if not text and not item.attachments:
                        continue
                    if item.author.id == creator_id:
                        rows.append(engine.Turn("user", (text or "[Bild gesendet]")[:1500]))
                    elif own and item.author.id == self.bot.user.id:
                        rows.append(engine.Turn("assistant", text[:1500]))
                    elif not item.author.bot:
                        rows.append(engine.Turn("staff", text[:800]))
                    if len(rows) >= 14:
                        break
        except (discord.HTTPException, TimeoutError):
            pass
        return rows[::-1]

    async def answer(self, channel, batch, *, opening: list[str] | None = None):
        author, guild = batch[-1].author, channel.guild
        info = self._tickets.get(channel.id, {})
        state = await store.ticket(channel.id)
        if state is None or state["closed_at"]:
            state = await store.open_ticket(channel.id, author.id, number=info.get("ticket_number") or 0, category=await self.category_name(guild.id, info.get("category_db_id")), language=guild_locale.language(guild.id))
            if state["closed_at"]:  # Wieder geoeffnet: das Gespraech geht weiter.
                await store.update(channel.id, status="active", closed_at=0, asked_at=0, warned_at=0)
                state = await store.ticket(channel.id)
        if not await self.may_answer(channel, state):
            return
        settings = await store.settings()
        text = "\n".join(message.content.strip() for message in batch if message.content.strip())
        attachments = [item for message in batch for item in message.attachments]
        if state["asked_at"] or state["status"] != "active":
            await store.update(channel.id, status="active", asked_at=0, warned_at=0)
        code = language.detect(text, state["language"], sticky=bool(state["answers"]))
        async with channel.typing():
            history = await self.history(channel, author.id, {message.id for message in batch}) if opening is None else []
            if state["answers"] >= settings["max_answers"]:
                return await self.escalate(channel, state, "limit", code, history + [engine.Turn("user", text)], text=language.say(code, "limit"))
            if not engine.within_limit(author.id, settings["hourly_limit"]):
                return await self.escalate(channel, state, "limit", code, history + [engine.Turn("user", text)], text=language.say(code, "limit"))
            media = None
            if attachments:
                media = await self.read_media(attachments, settings)
                self._images[channel.id] = {"errors": media["errors"], "urls": [getattr(item, "url", "") for item in attachments if str(getattr(item, "content_type", "") or "").startswith("image/")][:3]}
                while len(self._images) > 200:
                    self._images.pop(next(iter(self._images)))
            snapshot = json.loads(state["snapshot"]) if state["snapshot"] else None
            if settings["support_info"] and (snapshot is None or time.time() - snapshot["collected_at"] > 900):
                try:
                    snapshot = await self.refresh_snapshot(guild, state)
                except Exception as error:
                    log.info("Support snapshot unavailable (%s)", type(error).__name__)
            try:
                reply = await engine.respond(text, history=history, snapshot=snapshot, previous_language=state["language"], media=media, version=settings["knowledge_version"],
                                             subject=state["category"] if opening is not None else "", use_guides=settings["send_guides"], mobile=bool(getattr(author, "is_on_mobile", lambda: False)()))
            except engine.Unavailable as error:
                await store.event("error", 0, error.code)
                return await self.escalate(channel, state, "outage", code, history + [engine.Turn("user", text)], text=language.say(code, "outage"))
        if self._pending.get(channel.id) and reply.action in ("answer", "clarify") and opening is None:
            # Waehrenddessen kam mehr dazu: alles zusammen beantworten.
            self._pending[channel.id][:0] = batch
            return
        await self.deliver(channel, state, reply, history + [engine.Turn("user", text)], opening)

    async def deliver(self, channel, state, reply, history, opening):
        code = reply.language
        if reply.action == "clarify":
            self._unclear[channel.id] = self._unclear.get(channel.id, 0) + 1
            if self._unclear[channel.id] > 3:
                reply.action, reply.reason = "escalate", "no_solution"
        elif reply.action == "answer":
            self._unclear.pop(channel.id, None)
        if reply.action == "escalate":
            return await self.escalate(channel, state, reply.reason, code, history, text=reply.text, cause=reply.cause)
        if not await self.may_answer(channel, state):
            return
        names = list(opening or [])
        if reply.action == "solved":
            names = ["yes", "no"]
        elif opening is not None or reply.action == "clarify" and self._unclear.get(channel.id, 0) > 1 or state["answers"] in (2, 5, 9):
            names.append("team")
        footer = language.say(code, "privacy") if opening is not None else language.say(code, "footer") if reply.used_model else ""
        view, files, count = await self.build(reply.text, code, reply.guides, footer, views.controls(code, *names))
        await channel.send(view=view, **({"files": files} if files else {}), allowed_mentions=discord.AllowedMentions.none())
        kind = {"answer": "cached" if reply.cached else "answer", "smalltalk": "smalltalk", "off_topic": "off_topic", "clarify": "clarify", "solved": "smalltalk"}[reply.action]
        events = [(kind, reply.milliseconds)] + [("guide", count)] * bool(count)
        await store.update(channel.id, add_answers=1, language=code, status="ask" if reply.action == "solved" else "active", asked_at=int(time.time()), warned_at=0, events=events, only_status=ACTIVE)

    # ── Uebergabe ───────────────────────────────────────────────────

    async def escalate(self, channel, state, reason, code, history, *, text="", cause=""):
        """Hoechstens einmal je Ticket: der Statuswechsel entscheidet, wer senden darf."""
        if not await self.may_answer(channel, state):
            return False
        if not await store.update(channel.id, status="escalated", language=code, asked_at=0, warned_at=0, only_status=ACTIVE, events=(("escalated", 0, reason),)):
            return False
        settings = await store.settings()
        row = await self.ticket_row(channel.id)
        pings, roles = "", []
        if settings["ping_team"] and row and not row["is_claimed"]:
            from cogs.commands.ticket_workflow import staff_ids
            roles = [role for role in (channel.guild.get_role(ident) for ident in await asyncio.to_thread(staff_ids, self.tickets, channel.guild.id, row["category_db_id"])) if role]
            pings = " ".join(role.mention for role in roles)
        body = (text or language.say(code, "human")).strip()
        waiting = language.say(code, "escalated")
        if reason != "outage" and waiting not in body:
            body += "\n\n" + waiting
        view, _ = views.card(body, code, buttons=views.controls(code, "resume", "info"))
        await channel.send(view=view, allowed_mentions=discord.AllowedMentions.none())
        if pings:
            await channel.send(pings, allowed_mentions=discord.AllowedMentions(everyone=False, users=False, roles=roles))
        self.background(self.report(channel, state, reason, history, cause, settings))
        return True

    async def report(self, channel, state, reason, history, cause, settings):
        images = self._images.get(channel.id, {})
        summary = await engine.summarize(history, images.get("errors")) if reason != "outage" else engine.fallback_summary(history)
        report = {**summary, "reason": reason, "reason_label": engine.REASONS.get(reason, reason), "cause": summary["cause"] or cause, "at": int(time.time()),
                  "screenshots": [url for url in images.get("urls", []) if url]}
        # Bildadressen laufen bei Discord ab und werden deshalb nicht gespeichert.
        saved = {key: value for key, value in report.items() if key != "screenshots"} | {"screenshots": len(report["screenshots"])}
        await store.update(channel.id, escalation=json.dumps(saved, ensure_ascii=False))
        target = self.internal_channel(channel.guild, settings, int(state["creator_id"]))
        if target:
            user = context_info.person(channel.guild, int(state["creator_id"]))
            await target.send(view=views.report_card(report, channel, user), allowed_mentions=discord.AllowedMentions.none())

    # ── Knoepfe ─────────────────────────────────────────────────────

    @commands.Cog.listener()
    async def on_interaction(self, interaction: discord.Interaction):
        if interaction.type != discord.InteractionType.component:
            return
        ident = str((interaction.data or {}).get("custom_id") or "")
        if not ident.startswith("sai_") or not is_official(interaction.guild_id) or interaction.response.is_done():
            return
        try:
            await self.press(interaction, ident.removeprefix("sai_"))
        except discord.HTTPException as error:
            log.info("Support AI button failed (%s)", type(error).__name__)

    async def deny(self, interaction, de, en):
        english = str(interaction.locale) != "de"
        sender = interaction.followup.send if interaction.response.is_done() else interaction.response.send_message
        view = Panel("CloudTIX Support", en if english else de)
        view._university_dm_custom_copy = True  # Schon in der Sprache der Person.
        await sender(view=view, ephemeral=True)

    async def press(self, interaction, name):
        channel = interaction.channel
        await interaction.response.defer(ephemeral=name in ("info", "refresh", "server", "pick"), thinking=name in ("info", "server"))
        row, state = await self.ticket_row(interaction.channel_id), await store.ticket(interaction.channel_id)
        if name in ("info", "refresh"):
            return await self.show_information(interaction, row, state, refresh=name == "refresh")
        if not row or not state or row["closed_at"]:
            return await self.deny(interaction, "Dieses Ticket ist nicht mehr offen.", "This ticket is no longer open.")
        if interaction.user.id != int(row["creator_id"]):
            return await self.deny(interaction, "Das kann nur die Person, die das Ticket geöffnet hat.", "Only the person who opened this ticket can do that.")
        code = state["language"] or guild_locale.language(interaction.guild_id)
        if name == "server":
            available = context_info.servers(self.bot, interaction.user.id)
            if not available:
                return await self.deny(interaction, "Ich finde keinen Server mit CloudTIX, den du verwaltest.", "I can't find a server with CloudTIX that you manage.")
            return await interaction.followup.send(view=views.server_menu(code, available, state["server_id"]), ephemeral=True)
        if name == "pick":
            chosen = str(((interaction.data or {}).get("values") or [""])[0])
            available = {item["id"]: item for item in context_info.servers(self.bot, interaction.user.id)}
            if chosen not in available:
                return await self.deny(interaction, "Diesen Server verwaltest du nicht.", "You do not manage this server.")
            await self.refresh_snapshot(interaction.guild, state, server_id=chosen)
            return await interaction.edit_original_response(view=Panel("CloudTIX Support", f"✓ {discord.utils.escape_markdown(available[chosen]['name'])}"))
        if name.startswith("rate_"):
            score = int(name[-1])
            if state["rating"]:
                return
            await store.update(channel.id, rating=score, events=(("rating", score),))
            view, _ = views.card(language.say(code, "rated"), code, marked=False)
            return await interaction.message.edit(view=view)
        if not await store.active(interaction.guild_id):
            return await self.deny(interaction, "Die KI ist gerade ausgeschaltet. Das Team hilft dir hier weiter.", "The AI is currently switched off. The team will help you here.")
        if row["is_claimed"] or state["status"] == "human":
            return await self.deny(interaction, "Das Team kümmert sich bereits um dein Ticket.", "The team is already taking care of your ticket.")
        if name == "team":
            history = await self.history(channel, int(row["creator_id"]), set())
            if not await self.escalate(channel, state, "user_request", code, history):
                await self.deny(interaction, "Das Team ist schon informiert.", "The team has already been notified.")
        elif name == "yes":
            await self.solved(channel, state, code)
        elif name in ("no", "resume"):
            if await store.update(channel.id, status="active", asked_at=0, warned_at=0, only_status=(*ACTIVE, "escalated")):
                view, _ = views.card(language.say(code, "reopened"), code)
                await channel.send(view=view, allowed_mentions=discord.AllowedMentions.none())

    async def show_information(self, interaction, row, state, *, refresh):
        category = row["category_db_id"] if row else 0
        if not await self.is_staff(interaction.user, category):
            return await self.deny(interaction, "Diese Angaben sind nur für das Support-Team sichtbar.", "This information is only visible to the support team.")
        creator = int(row["creator_id"]) if row else int(state["creator_id"]) if state else 0
        if not creator:
            return await self.deny(interaction, "Zu diesem Ticket gibt es keine Angaben mehr.", "There is no information left for this ticket.")
        if state is None:
            state = await store.open_ticket(interaction.channel_id, creator, number=row["ticket_number"] if row else 0)
        snapshot = json.loads(state["snapshot"]) if state["snapshot"] else None
        if refresh or snapshot is None:
            snapshot = await self.refresh_snapshot(interaction.guild, state, deep=refresh)
        view = views.support_information(snapshot, state)
        if refresh and interaction.message and interaction.message.flags.ephemeral:
            return await interaction.edit_original_response(view=view)
        await interaction.followup.send(view=view, ephemeral=True)

    # ── Abschluss ───────────────────────────────────────────────────

    async def solved(self, channel, state, code):
        if not await store.update(channel.id, status="solved", asked_at=int(time.time()), only_status=("active", "ask"), events=("solved",)):
            return
        settings = await store.settings()
        preferences = await asyncio.to_thread(self.tickets.preferences, channel.guild.id, (await self.ticket_row(channel.id))["category_db_id"])
        closes = not preferences["staff_only_close"]
        text = language.say(code, "done", time=f"<t:{int(time.time()) + CLOSE_AFTER_CONFIRM}:R>") if closes else language.say(code, "staff_close")
        view, _ = views.card(text, code)
        await channel.send(view=view, allowed_mentions=discord.AllowedMentions.none())
        if settings["ask_rating"]:
            view, _ = views.card(language.say(code, "rate"), code, buttons=views.rating_row(), marked=False)
            await channel.send(view=view, allowed_mentions=discord.AllowedMentions.none())
        self.background(self.finish_summary(channel, state))
        if closes:
            self.background(self.close_later(channel))

    async def finish_summary(self, channel, state):
        summary = await engine.summarize(await self.history(channel, int(state["creator_id"]), set()))
        text = " ".join(part for part in (summary["problem"], summary["outcome"]) if part)
        if text:
            await store.update(channel.id, summary=text[:600])

    async def close_later(self, channel):
        await asyncio.sleep(CLOSE_AFTER_CONFIRM)
        state = await store.ticket(channel.id)
        if state and state["status"] == "solved":
            await self.close(channel)

    async def close(self, channel) -> bool:
        """Schliesst ueber den normalen Ticket-Ablauf, damit Archiv, Bewertung und Transkript gleich bleiben."""
        row = await self.ticket_row(channel.id)
        if not row or row["closed_at"] or row["is_claimed"]:
            return False
        from cogs.commands.ticket import TicketActionsView

        async def nothing(*args, **kwargs):
            return None
        interaction = SimpleNamespace(guild=channel.guild, guild_id=channel.guild.id, user=channel.guild.me, channel=channel, channel_id=channel.id, message=None, extras={}, data={"custom_id": "t_close"},
                                      response=SimpleNamespace(defer=nothing, is_done=lambda: True), followup=SimpleNamespace(send=nothing))
        view = TicketActionsView(self.tickets, channel.id, row["category_db_id"])
        view._closing_answers = []
        lock = self.tickets._action_locks.setdefault(channel.id, asyncio.Lock())
        if lock.locked():
            return False
        async with lock:
            await view._close(interaction, None)
        return True

    async def closed(self, channel_id):
        self.cancel(channel_id)
        self._tickets.pop(channel_id, None)
        self._images.pop(channel_id, None)
        self._unclear.pop(channel_id, None)
        self._mention_locks.pop(channel_id, None)
        await store.update(channel_id, closed_at=int(time.time()), asked_at=0, warned_at=0)

    @commands.Cog.listener()
    async def on_guild_channel_delete(self, channel):
        if is_official(channel.guild.id) and isinstance(channel, discord.TextChannel):
            self.cancel(channel.id)
            known = self._tickets.pop(channel.id, None)
            if known or await store.ticket(channel.id):
                await store.forget(channel.id)

    @tasks.loop(minutes=5)
    async def housekeeping(self):
        guild = self.bot.get_guild(OFFICIAL_SUPPORT_GUILD_ID)
        if guild is None or self.tickets is None:
            return
        try:
            settings = await store.settings(fresh=True)
            if self.housekeeping.current_loop % 144 == 0:
                await store.purge()
            if not settings["enabled"]:
                return
            now = int(time.time())
            for state in await store.states():
                channel = guild.get_channel(int(state["channel_id"]))
                if channel is None or not state["asked_at"]:
                    continue
                idle = now - state["asked_at"]
                if state["status"] == "solved" and idle > CLOSE_AFTER_CONFIRM + 60:
                    # Nach einem Neustart fehlt die laufende Wartezeit.
                    row = await self.ticket_row(channel.id)
                    if row and not (await asyncio.to_thread(self.tickets.preferences, guild.id, row["category_db_id"]))["staff_only_close"]:
                        await self.close(channel)
                elif settings["auto_close"] and state["status"] in ("active", "ask") and state["answers"]:
                    await self.idle_ticket(channel, state, settings, idle, now)
        except Exception as error:
            log.warning("Support AI housekeeping failed (%s)", type(error).__name__)

    async def idle_ticket(self, channel, state, settings, idle, now):
        """Erst ein Hinweis, dann fruehestens eine Stunde spaeter schliessen."""
        limit = settings["auto_close_hours"] * 3600
        grace = max(3600, limit // 6)
        if not await self.may_answer(channel, state):
            return
        if not state["warned_at"] and idle >= limit - grace:
            code = state["language"] or "en"
            view, _ = views.card(language.say(code, "closing", time=f"<t:{now + grace}:R>"), code, buttons=views.controls(code, "yes", "no"), marked=False)
            await channel.send(f"<@{state['creator_id']}>", allowed_mentions=discord.AllowedMentions(everyone=False, roles=False, users=[discord.Object(int(state["creator_id"]))]))
            await channel.send(view=view, allowed_mentions=discord.AllowedMentions.none())
            await store.update(channel.id, warned_at=now)
        elif state["warned_at"] and now - state["warned_at"] >= grace:
            await self.finish_summary(channel, state)
            if await self.close(channel):
                await store.event("auto_closed")

    @housekeeping.before_loop
    async def before_housekeeping(self):
        await self.bot.wait_until_ready()


async def setup(bot):
    await bot.add_cog(SupportAI(bot))
