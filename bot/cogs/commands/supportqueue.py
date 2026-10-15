"""Native Discord support voice queue, opening hours and persistent team panel."""
from __future__ import annotations

import asyncio
import importlib.util
import logging
import shutil
import time

import aiosqlite
import discord
from discord.ext import commands, tasks

from core import Cog
from utils import emoji, guild_modules
from utils import support_audio as audio
from utils import support_queue as store

LOGGER = logging.getLogger("universitybot.supportqueue")
if not LOGGER.handlers:
    handler = logging.StreamHandler()
    handler.setFormatter(logging.Formatter("[supportqueue] %(levelname)s %(message)s"))
    LOGGER.addHandler(handler)
LOGGER.setLevel(logging.INFO)


def humans(channel):
    """Voice states survive an incomplete member cache after a reconnect."""
    if not isinstance(channel, discord.VoiceChannel):
        return set()
    return {uid for uid in channel.voice_states if uid != channel.guild.me.id
            and not getattr(channel.guild.get_member(uid), "bot", False)}


def card(title, text, *, button=False, channel=None):
    view = discord.ui.LayoutView(timeout=None)
    container = discord.ui.Container(
        discord.ui.TextDisplay(f"## {emoji.TICKET} {title}\n{text}"), accent_colour=0x151515)
    if button:
        row = discord.ui.ActionRow()
        take = discord.ui.Button(label="Support übernehmen", style=discord.ButtonStyle.secondary,
                                 custom_id="cloudtix:supportqueue:take", emoji=emoji.TICKET)
        row.add_item(take)
        if channel:
            row.add_item(discord.ui.Button(label="Warteraum öffnen", style=discord.ButtonStyle.link,
                                          url=f"https://discord.com/channels/{channel.guild.id}/{channel.id}"))
        container.add_item(discord.ui.Separator())
        container.add_item(row)
    view.add_item(container)
    return view


class SupportQueue(Cog):
    def __init__(self, client):
        self.client = client
        self._connection = None
        self._loops = {}
        self._voices = {}
        self._locks = {}
        self._status = {}
        self._retry_at = {}
        self._panel_fingerprints = {}
        self._panel_retry = {}
        self._notice_at = {}
        self._was_open = {}
        self._view = None

    async def cog_load(self):
        self._connection = await aiosqlite.connect(store.DB_PATH)
        await store.ensure_schema(self._connection)
        self._view = card("Support", "", button=True)
        for item in self._view.walk_children():
            if isinstance(item, discord.ui.Button) and item.custom_id == "cloudtix:supportqueue:take":
                item.callback = self._take
        self.client.add_view(self._view)
        self.maintain.start()

    async def cog_unload(self):
        self.maintain.cancel()
        tasks_to_stop = list(self._loops.values())
        for task in tasks_to_stop:
            task.cancel()
        await asyncio.gather(*tasks_to_stop, return_exceptions=True)
        if self._view:
            self._view.stop()
        if self._connection:
            await self._connection.close()
        store.reset()

    async def settings(self, guild_id):
        return await store.get(self._connection, guild_id)

    def diagnostics(self, guild_id):
        voice = self._voices.get(guild_id)
        deps = all(importlib.util.find_spec(n) for n in ("nacl", "davey")) and bool(shutil.which("ffmpeg"))
        return {"dependencies_ready": deps,
                "connected": bool(voice and voice.is_connected()),
                "playing": bool(voice and voice.is_playing()),
                **self._status.get(guild_id, {"state": "idle", "detail": "Bereit, sobald jemand wartet."})}

    async def refresh(self, guild_id, *, reconnect=False):
        if reconnect:
            task = self._loops.get(guild_id)
            if task:
                task.cancel()
                await asyncio.gather(task, return_exceptions=True)
            self._retry_at.pop(guild_id, None)
        guild = self.client.get_guild(guild_id)
        if guild:
            await self.reconcile(guild)
        return self.diagnostics(guild_id)

    @tasks.loop(seconds=10)
    async def maintain(self):
        for guild in self.client.guilds:
            try:
                await self.reconcile(guild)
            except Exception:
                LOGGER.exception("Reconcile failed for guild %s", guild.id)

    @maintain.before_loop
    async def before_maintain(self):
        await self.client.wait_until_ready()

    @commands.Cog.listener()
    async def on_voice_state_update(self, member, before, after):
        if before.channel == after.channel:
            return
        try:
            await self.reconcile(member.guild)
        except Exception:
            LOGGER.exception("Voice update failed for guild %s", member.guild.id)

    async def reconcile(self, guild):
        lock = self._locks.setdefault(guild.id, asyncio.Lock())
        async with lock:
            record = await self.settings(guild.id)
            enabled = record["enabled"] and guild_modules.is_enabled(guild.id, "supportqueue")
            channel = guild.get_channel(record.get("channel_id")) if enabled else None
            present = humans(channel)
            previous = store.waiting(guild.id)
            for uid in previous.keys() - present:
                store.clear_waiting(guild.id, uid)
            for uid in present - previous.keys():
                store.mark_waiting(guild.id, uid)
            state = store.opening_state(record)
            opened = state["is_open"]
            just_opened = opened and self._was_open.get(guild.id) is False
            self._was_open[guild.id] = opened
            if not present:
                # Preserve the anti-ping cooldown across short disconnects.
                self._notice_at.pop(guild.id, None)
                task = self._loops.get(guild.id)
                if task:
                    task.cancel()
                    await asyncio.gather(task, return_exceptions=True)
                self._status[guild.id] = {"state": "idle" if enabled else "disabled",
                    "detail": "Niemand wartet." if enabled else "Warteraum ist ausgeschaltet."}
            else:
                task = self._loops.get(guild.id)
                if (not task or task.done()) and time.time() >= self._retry_at.get(guild.id, 0):
                    self._loops[guild.id] = asyncio.create_task(self._play(guild, channel))
                staff = record.get("staff_role_id")
                staff_present = any(any(r.id == staff for r in getattr(guild.get_member(uid), "roles", []))
                                    for uid in present) if staff else False
                if opened and not staff_present:
                    new = bool(present - previous.keys()) or just_opened or guild.id not in self._notice_at
                    if new and store.may_ping(guild.id):
                        if await self._notify(guild, record, channel):
                            store.mark_pinged(guild.id)
                            self._notice_at[guild.id] = time.time()
                    elif not new and store.due_for_reminder(guild.id):
                        if await self._notify(guild, record, channel, reminder=True):
                            store.mark_reminded(guild.id)
            await self._update_panel(guild, record, channel, state, enabled)

    async def _play(self, guild, channel):
        current_task = asyncio.current_task()
        voice = None
        try:
            perms = channel.permissions_for(guild.me)
            if not (perms.view_channel and perms.connect and perms.speak):
                raise RuntimeError("Dem Bot fehlen Kanal ansehen, Verbinden oder Sprechen im Warteraum.")
            if not self.diagnostics(guild.id)["dependencies_ready"]:
                raise RuntimeError("Voice-Pakete oder FFmpeg fehlen. Aktuellen Container neu deployen.")
            if guild.voice_client is not None:
                raise RuntimeError("Der Bot nutzt bereits einen anderen Sprachkanal. Zuerst die Musikwiedergabe dort beenden.")
            self._status[guild.id] = {"state": "connecting", "detail": "Verbindung zu Discord wird aufgebaut."}
            def voice_factory(client, target):
                nonlocal voice
                voice = discord.VoiceClient(client, target)
                self._voices[guild.id] = voice
                return voice
            # Retain the instance even when connect() is cancelled during its handshake.
            await channel.connect(cls=voice_factory, timeout=20, reconnect=True, self_deaf=True)
            while voice.is_connected() and voice.channel.id == channel.id and humans(channel):
                record = await self.settings(guild.id)
                if not record["enabled"] or record["channel_id"] != channel.id or not guild_modules.is_enabled(guild.id, "supportqueue"):
                    break
                mode = "open" if store.opening_state(record)["is_open"] else "closed"
                path = audio.selected(guild.id, record, mode)
                if not path.is_file():
                    raise RuntimeError("Die Audiodatei fehlt im Container.")
                source = discord.PCMVolumeTransformer(discord.FFmpegPCMAudio(str(path),
                    before_options="-nostdin -protocol_whitelist file,pipe", options="-vn -sn -dn -t 600"),
                    volume=record["volume"] / 100)
                finished = asyncio.get_running_loop().create_future()
                loop = asyncio.get_running_loop()
                def done(error, future=finished, event_loop=loop):
                    def complete():
                        if not future.done():
                            future.set_result(error)
                    event_loop.call_soon_threadsafe(complete)
                try:
                    voice.play(source, after=done)
                    self._status[guild.id] = {"state": mode, "detail": "Wartemusik läuft." if mode == "open" else "Geschlossen-Ansage läuft."}
                    while not finished.done() and voice.is_connected() and humans(channel):
                        await asyncio.sleep(1)
                        updated = await self.settings(guild.id)
                        next_mode = "open" if store.opening_state(updated)["is_open"] else "closed"
                        if (not updated["enabled"] or updated["channel_id"] != channel.id or next_mode != mode
                            or audio.selected(guild.id, updated, next_mode) != path
                            or not guild_modules.is_enabled(guild.id, "supportqueue")):
                            break
                        source.volume = updated["volume"] / 100
                    if finished.done() and finished.result():
                        raise RuntimeError("Discord konnte die Audiospur nicht übertragen.")
                finally:
                    voice.stop()
                    source.cleanup()
                # Small gap between complete tracks; the whole waiting track is preserved.
                await asyncio.sleep(1)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            LOGGER.warning("Voice failed for guild %s: %s", guild.id, exc)
            self._status[guild.id] = {"state": "error", "detail": str(exc) if isinstance(exc, RuntimeError)
                else "Discord-Verbindung fehlgeschlagen. Kanalrechte, Voice-Pakete und Netzwerk prüfen."}
            self._retry_at[guild.id] = time.time() + 30
        finally:
            if voice:
                # connect() may already have cleaned up after a timeout. Never
                # remove a newer music connection from Discord's guild registry.
                if guild.voice_client is voice:
                    try:
                        await asyncio.wait_for(voice.disconnect(force=True), timeout=10)
                    except Exception:
                        LOGGER.warning("Voice disconnect failed for guild %s", guild.id)
                        if guild.voice_client is voice:
                            voice.cleanup()
                else:
                    voice.stop()
                if self._voices.get(guild.id) is voice:
                    self._voices.pop(guild.id, None)
            if self._loops.get(guild.id) is current_task:
                self._loops.pop(guild.id, None)

    async def _notify(self, guild, record, channel, reminder=False):
        target = guild.get_channel(record.get("notify_channel_id"))
        if not isinstance(target, discord.TextChannel):
            return False
        role = guild.get_role(record.get("staff_role_id"))
        waiting = store.waiting(guild.id)
        text = f"> **{len(waiting)} Person(en)** warten in {channel.mention}.\n"
        text += "Öffne den Support-Überblick und übernimm die nächste Person."
        if role:
            text += f"\n{role.mention}"
        try:
            await target.send(view=card("Support-Erinnerung" if reminder else "Jemand wartet im Support", text),
                              allowed_mentions=discord.AllowedMentions(everyone=False, users=False,
                                                                       roles=[role] if role else []))
            return True
        except discord.HTTPException:
            LOGGER.warning("Cannot notify support team in guild %s", guild.id)
            return False

    async def _update_panel(self, guild, record, channel, state, enabled):
        target = guild.get_channel(record.get("notify_channel_id"))
        if time.time() < self._panel_retry.get(guild.id, 0):
            return
        if record.get("panel_message_id") and record.get("panel_channel_id") != getattr(target, "id", None):
            old_channel = guild.get_channel(record.get("panel_channel_id"))
            if isinstance(old_channel, discord.TextChannel):
                try:
                    await old_channel.get_partial_message(record["panel_message_id"]).edit(
                        view=card("Support-Überblick verschoben" if target else "Support-Überblick beendet",
                                  f"Weiter in {target.mention}." if target else "Der Teamkanal wurde entfernt."))
                except discord.HTTPException:
                    pass
            await store.save(self._connection, guild.id, panel_channel_id=None, panel_message_id=None)
            record = {**record, "panel_channel_id": None, "panel_message_id": None}
            self._panel_fingerprints.pop(guild.id, None)
        if not isinstance(target, discord.TextChannel):
            return
        waiting = store.waiting(guild.id)
        status = "Geöffnet" if state["is_open"] else "Geschlossen"
        if not enabled:
            status = "Deaktiviert"
        change = f"\nNächster Wechsel: <t:{int(state['next_change'])}:F>" if state["next_change"] else ""
        people = "\n".join(f"> <@{uid}> · seit <t:{int(since)}:R>" for uid, since in sorted(waiting.items(), key=lambda p: p[1])[:8])
        text = f"**{status}** · {state['timezone']}\n{channel.mention if channel else 'Kein aktiver Warteraum'}{change}\n\n"
        text += f"**{len(waiting)} warten**\n{people or 'Die Warteschlange ist leer.'}"
        fingerprint = (text, target.id, enabled)
        if self._panel_fingerprints.get(guild.id) == fingerprint:
            return
        panel = card("Dein Support-Überblick", text, button=enabled, channel=channel)
        # Also bind during the HTTP update; the registered global view handles later clicks.
        for item in panel.walk_children():
            if isinstance(item, discord.ui.Button) and item.custom_id == "cloudtix:supportqueue:take":
                item.callback = self._take
        try:
            message_id = record.get("panel_message_id") if record.get("panel_channel_id") == target.id else None
            if message_id:
                try:
                    await target.get_partial_message(message_id).edit(view=panel, allowed_mentions=discord.AllowedMentions.none())
                except discord.NotFound:
                    message_id = None
            if not message_id:
                if not enabled:
                    return
                msg = await target.send(view=panel, allowed_mentions=discord.AllowedMentions.none())
                await store.save(self._connection, guild.id, panel_channel_id=target.id, panel_message_id=msg.id)
            self._panel_fingerprints[guild.id] = fingerprint
        except discord.HTTPException:
            self._panel_retry[guild.id] = time.time() + 120
            LOGGER.warning("Cannot update support panel in guild %s", guild.id)
        finally:
            # All cards share the stable global handler. Do not retain per-message
            # callbacks bound to an old cog after an extension reload.
            panel.stop()

    async def _take(self, interaction):
        await interaction.response.defer(ephemeral=True)
        guild = interaction.guild
        if guild is None or not isinstance(interaction.user, discord.Member):
            return
        async with self._locks.setdefault(guild.id, asyncio.Lock()):
            record = await self.settings(guild.id)
            member = interaction.user
            role = record.get("staff_role_id")
            allowed = member.guild_permissions.manage_guild or any(r.id == role for r in member.roles)
            target = member.voice.channel if member.voice else None
            source = guild.get_channel(record.get("channel_id"))
            if not allowed:
                text = "Nur das Support-Team kann Personen übernehmen."
            elif not record["enabled"] or not guild_modules.is_enabled(guild.id, "supportqueue"):
                text = "Der Support-Warteraum ist deaktiviert."
            elif not store.opening_state(record)["is_open"]:
                text = "Der Support ist gerade geschlossen."
            elif not isinstance(target, discord.VoiceChannel) or target == source:
                text = "Betritt zuerst deinen Support-Sprachkanal außerhalb des Warteraums."
            elif not target.permissions_for(guild.me).move_members:
                text = "Dem Bot fehlt Mitglieder verschieben im Zielkanal."
            else:
                queue = sorted(store.waiting(guild.id).items(), key=lambda p: p[1])
                person = next((guild.get_member(uid) for uid, _ in queue if uid in humans(source)
                               and uid != member.id and guild.get_member(uid)), None)
                if not person:
                    text = "Gerade wartet niemand, der übernommen werden kann."
                else:
                    try:
                        await person.move_to(target, reason=f"Support übernommen von {member.id}")
                        store.clear_waiting(guild.id, person.id)
                        text = f"{person.display_name} wurde in deinen Support-Kanal verschoben."
                    except discord.HTTPException:
                        text = "Verschieben fehlgeschlagen. Kanalrechte und Mitglieder verschieben prüfen."
        await interaction.followup.send(text, ephemeral=True, allowed_mentions=discord.AllowedMentions.none())
