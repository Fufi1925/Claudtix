"""Native Discord support voice queue, opening hours and persistent team panel."""
from __future__ import annotations

import asyncio
from collections import OrderedDict
import importlib.util
import logging
import shutil
import time

import aiosqlite
import discord
from discord.ext import commands, tasks

from core import Cog
from database.resilience import report_unavailable, unavailable
from utils import emoji, guild_modules, bot_permissions
from utils import support_audio as audio
from utils import support_queue as store
from utils import support_cases
from utils.support_case_service import SupportCases
from utils.support_case_views import CASE_BUTTON_PATTERN
from utils.voice_traffic import MeteredVoiceClient, VoiceTraffic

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
        discord.ui.TextDisplay(f"## {emoji.TICKET} {title}\n{text}"))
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
        self._refresh_tasks = {}
        self._view = None
        self.cases = SupportCases(self)
        self._audio_traffic = OrderedDict()

    async def cog_load(self):
        self._connection = await aiosqlite.connect(store.DB_PATH)
        await store.ensure_schema(self._connection)
        await support_cases.setup()
        self.client.add_dynamic_items(SupportCaseButton)
        self._view = card("Support", "", button=True)
        for item in self._view.walk_children():
            if isinstance(item, discord.ui.Button) and item.custom_id == "cloudtix:supportqueue:take":
                item.callback = self._take
        self.client.add_view(self._view)
        self.maintain.start()

    async def cog_unload(self):
        self.client.remove_dynamic_items(SupportCaseButton)
        self.maintain.cancel()
        tasks_to_stop = list(self._loops.values())
        tasks_to_stop.extend(self._refresh_tasks.values())
        if self.maintain.get_task():
            tasks_to_stop.append(self.maintain.get_task())
        for task in tasks_to_stop:
            task.cancel()
        await asyncio.gather(*tasks_to_stop, return_exceptions=True)
        self._audio_traffic.clear()
        if self._view:
            self._view.stop()
        if self._connection:
            await self._connection.close()
        store.reset()

    async def settings(self, guild_id):
        return await store.get(self._connection, guild_id)

    def diagnostics(self, guild_id):
        voice = self._voices.get(guild_id)
        traffic = getattr(voice, "traffic", None) or self._audio_traffic.get(guild_id)
        deps = all(importlib.util.find_spec(n) for n in ("nacl", "davey")) and bool(shutil.which("ffmpeg"))
        return {"dependencies_ready": deps,
                "voice_traffic": (traffic or VoiceTraffic()).snapshot(),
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

    def schedule_refresh(self, guild_id):
        """Settings save returns promptly while Discord updates in the background."""
        running = self._refresh_tasks.get(guild_id)
        if running and not running.done():
            return
        async def apply():
            try:
                await self.refresh(guild_id)
            except Exception:
                LOGGER.exception("Support settings refresh failed for guild %s", guild_id)
            finally:
                self._refresh_tasks.pop(guild_id, None)
        self._refresh_tasks[guild_id] = asyncio.create_task(apply())

    @tasks.loop(seconds=10)
    async def maintain(self):
        epoch = store.settings_epoch()
        try:
            records = await store.get_many(self._connection, [guild.id for guild in self.client.guilds])
            case_guilds = await support_cases.maintenance_guilds()
        except asyncio.CancelledError:
            raise
        except Exception as error:
            # tasks.loop must survive a storage outage; retry on its next tick
            # without generating another failing query for every guild.
            if unavailable(error):
                report_unavailable()
            else:
                LOGGER.exception("Support settings snapshot failed; retrying next cycle")
            return
        for guild in self.client.guilds:
            try:
                await self.reconcile(guild, snapshot=(epoch, records.get(guild.id), guild.id not in case_guilds))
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

    async def reconcile(self, guild, *, snapshot=None):
        lock = self._locks.setdefault(guild.id, asyncio.Lock())
        async with lock:
            # Awaiting the guild lock may overlap a dashboard save. A changed
            # epoch always discards the snapshot. Voice/event reads never use it.
            snapshot_current = snapshot and snapshot[0] == store.settings_epoch()
            record = snapshot[1] if snapshot_current else None
            cases_absent = bool(snapshot_current and len(snapshot) > 2 and snapshot[2])
            if record is None:
                record = await self.settings(guild.id)
            else:
                # Server-language saves use their own store, not support.save.
                # Delivery language is an immediate memory read, never part of
                # a settings snapshot that can outlive that separate save.
                from utils import guild_locale
                record = {**record, "language": guild_locale.language(guild.id)}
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
            if not present:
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
            # Never-used guilds need no per-guild case/history/room scans.
            # A waiting member, a settings change, stored history/owned room,
            # or a direct voice event always takes the complete fresh path.
            if not cases_absent or present:
                await self.cases.reconcile(guild, record, present, enabled, opened)
            await self._retire_panel(guild, record)

    async def handle_case_interaction(self, interaction):
        if interaction.type == discord.InteractionType.component:
            try:
                await self.cases.component(interaction)
            except Exception:
                LOGGER.exception("Support case interaction failed")
                try:
                    await self.cases.reply(interaction, "en", "Aktion fehlgeschlagen. Bitte erneut versuchen.",
                                           "The action failed. Please try again.", True)
                except discord.HTTPException:
                    pass

    async def _play(self, guild, channel):
        current_task = asyncio.current_task()
        voice = None
        try:
            if not bot_permissions.allows(guild, "view_channel", "connect", "speak", channel=channel):
                raise RuntimeError("Dem Bot fehlen Kanal ansehen, Verbinden oder Sprechen im Warteraum.")
            if not self.diagnostics(guild.id)["dependencies_ready"]:
                raise RuntimeError("Voice-Pakete oder FFmpeg fehlen. Aktuellen Container neu deployen.")
            if guild.voice_client is not None:
                raise RuntimeError("Der Bot nutzt bereits einen anderen Sprachkanal. Zuerst die Musikwiedergabe dort beenden.")
            self._status[guild.id] = {"state": "connecting", "detail": "Verbindung zu Discord wird aufgebaut."}
            def voice_factory(client, target):
                nonlocal voice
                traffic = self._audio_traffic.setdefault(guild.id, VoiceTraffic())
                self._audio_traffic.move_to_end(guild.id)
                while len(self._audio_traffic) > 512:
                    self._audio_traffic.popitem(last=False)
                voice = MeteredVoiceClient(client, target, traffic=traffic)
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
            if getattr(voice, 'reconnect_failed', False):
                raise RuntimeError("Die Voice-Verbindung wurde geschlossen. Ein neuer Versuch folgt nach einer Pause.")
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

    async def _retire_panel(self, guild, record):
        """Disable the previous aggregate panel once; cases replace notification spam."""
        message_id = record.get("panel_message_id")
        if not message_id or self._panel_fingerprints.get(guild.id) == message_id or time.time() < self._panel_retry.get(guild.id, 0):
            return
        channel = guild.get_channel(record.get("panel_channel_id"))
        if not isinstance(channel, discord.TextChannel):
            return
        from utils.support_case_views import response_view
        view = response_view(record["language"],
                             "Supportfälle werden jetzt einzeln angezeigt. Nutze Übernehmen direkt am Fall.",
                             "Support cases are now shown individually. Use Take case on the case message.")
        try:
            await channel.get_partial_message(message_id).edit(view=view, allowed_mentions=discord.AllowedMentions.none())
            self._panel_fingerprints[guild.id] = message_id
        except discord.NotFound:
            self._panel_fingerprints[guild.id] = message_id
        except discord.HTTPException:
            self._panel_retry[guild.id] = time.time() + 120
            LOGGER.warning("Could not retire old support overview in guild %s", guild.id)
        finally:
            view.stop()

    async def _take(self, interaction):
        record = await self.settings(interaction.guild_id) if interaction.guild_id else {"language": "en"}
        await self.cases.reply(interaction, record["language"],
                               "Nutze Übernehmen direkt an der neuen Supportfall-Nachricht.",
                               "Use Take case directly on the new support case message.")


class SupportCaseButton(discord.ui.DynamicItem[discord.ui.Button], template=CASE_BUTTON_PATTERN):
    """Restore the callback from a stable ID, including messages sent before restart."""

    @classmethod
    async def from_custom_id(cls, interaction, item, match):
        return cls(item)

    async def callback(self, interaction):
        cog = interaction.client.get_cog("SupportQueue")
        if cog:
            await cog.handle_case_interaction(interaction)
        elif not interaction.response.is_done():
            from utils.panels import StatusCard
            await interaction.response.send_message(view=StatusCard(
                "Support is starting", "Please try again in a moment.", tone="info"), ephemeral=True)
