"""Up to ten lightweight music clients, one owner and player per voice channel."""
from __future__ import annotations

import asyncio
from collections import OrderedDict
from dataclasses import dataclass
import fcntl
import logging
from pathlib import Path
import time

import discord
from discord.ext import commands

from utils import music_bots as store, custom_bots as credentials, guild_locale, guild_modules

LOG = logging.getLogger("cloudtix.music-bots")


def text(guild_id, de, en):
    return de if guild_locale.language(guild_id) == "de" else en


@dataclass
class Worker:
    revision: int
    client: object = None
    task: object = None
    error: str = ""
    retry_at: float = 0


class MusicBotManager:
    def __init__(self, main):
        self.main = main
        self.workers = {}
        self.decisions = OrderedDict()
        self.pending = {}
        self.retry_after = OrderedDict()
        self.wake = asyncio.Event()
        self.task = None
        self.leader = None
        self.closed = False

    def start(self):
        self.task = asyncio.create_task(self.run(), name="additional-music-bots")

    def acquire(self):
        handle = open(Path(credentials.DB).resolve().parent / "music_bot_supervisor.lock", "a")
        try:
            fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            handle.close()
            return False
        self.leader = handle
        return True

    def available(self, guild_id):
        return [(application_id, worker.client) for application_id, worker in sorted(self.workers.items())
                if worker.client and worker.client.is_ready() and not worker.client.is_closed()
                and worker.client.get_guild(guild_id) is not None]

    def handles(self, message):
        """The main bot yields only known ?music commands when a pool is present."""
        if not message.guild or not message.content.startswith(store.PREFIX):
            return False
        command = message.content[len(store.PREFIX):].split(maxsplit=1)
        return bool(command and any(bot.get_command(command[0].lower()) for _, bot in self.available(message.guild.id)))

    def peer_message(self, message, own_id):
        author = getattr(message, "author", None)
        if not getattr(author, "bot", False) or getattr(author, "id", None) == own_id:
            return False
        return str(author.id) in self.workers or author.id == getattr(getattr(self.main, "user", None), "id", None)

    def claim(self, message_id, guild_id, voice_id):
        """No awaits: gateway events from different clients cannot reserve a slot twice."""
        now = time.monotonic()
        while self.decisions and (next(iter(self.decisions.values()))[0] < now or len(self.decisions) > 2048):
            self.decisions.popitem(last=False)
        key = (guild_id, message_id)
        if key in self.decisions:
            return self.decisions[key][1]
        self.pending = {key: value for key, value in self.pending.items() if value["until"] > now}
        candidates = self.available(guild_id)
        if not candidates:
            return None
        selected = None
        if voice_id:
            for application_id, bot in candidates:
                vc = bot.get_guild(guild_id).voice_client
                reserved = self.pending.get((guild_id, application_id))
                if (vc and getattr(getattr(vc, "channel", None), "id", None) == voice_id
                        or reserved and reserved["voice"] == voice_id):
                    selected = application_id
                    break
            if selected is None:
                for application_id, bot in candidates:
                    vc = bot.get_guild(guild_id).voice_client
                    if vc is None and (guild_id, application_id) not in self.pending:
                        selected = application_id
                        break
        problem = "" if selected else "join_voice" if not voice_id else "all_busy"
        decision = (selected or candidates[0][0], problem)
        self.decisions[key] = (now + 120, decision)
        if selected:
            reservation = self.pending.setdefault((guild_id, selected), {"voice": voice_id, "messages": set(), "until": now + 120})
            reservation["messages"].add(message_id)
            reservation["until"] = now + 120
        return decision

    def finish(self, application_id, guild_id, message_id):
        key = (guild_id, application_id)
        if key in self.pending:
            self.pending[key]["messages"].discard(message_id)
            if not self.pending[key]["messages"]:
                del self.pending[key]

    def public_state(self, row):
        if not row["enabled"]:
            return {"status": "disabled", "guild_count": 0, "players": 0}
        worker = self.workers.get(row["application_id"])
        if not worker or worker.revision != row["revision"]:
            return {"status": "starting", "guild_count": 0, "players": 0}
        client = worker.client
        if worker.error:
            return {"status": "error", "error_code": worker.error, "retry_at": worker.retry_at,
                    "guild_count": 0, "players": 0}
        online = bool(client and client.is_ready() and not client.is_closed())
        return {"status": "online" if online else "starting", "guild_count": len(client.guilds) if online else 0,
                "players": len(client.voice_clients) if online else 0,
                "lavalink_ready": bool(online and client.get_cog("ExtraMusic").music_ready())}

    async def stop(self, application_id):
        worker = self.workers.pop(application_id)
        if worker.client:
            try:
                async with asyncio.timeout(20):
                    await worker.client.close()
            except Exception as error:
                LOG.warning("Music bot shutdown: application=%s error=%s", application_id, type(error).__name__)
        if worker.task and not worker.task.done():
            worker.task.cancel()
        if worker.task:
            await asyncio.gather(worker.task, return_exceptions=True)
        self.pending = {key: value for key, value in self.pending.items() if key[1] != application_id}

    async def launch(self, row, worker):
        from discord.webhook.async_ import async_context, AsyncWebhookAdapter
        # Main-bot panel normalization wraps its webhook adapter. Each extra
        # client's gateway/callback tasks inherit an independent adapter instead.
        adapter = AsyncWebhookAdapter()
        context_token = async_context.set(adapter)
        try:
            client = create_client(self, row["application_id"])
            worker.client = client
            client.install_music_payload_adapter(adapter)
            token = await asyncio.to_thread(credentials.decrypt, row["token_encrypted"])
            async with client:
                await client.start(token, reconnect=True)
        except asyncio.CancelledError:
            raise
        except Exception as error:
            if isinstance(error, discord.LoginFailure):
                worker.error = "invalid_token"
            elif isinstance(error, discord.PrivilegedIntentsRequired):
                worker.error = "message_content_missing"
            elif isinstance(error, ValueError):
                worker.error = "encryption_unavailable"
            else:
                worker.error = "connection_failed"
            delay = 300
            if isinstance(error, discord.HTTPException) and error.status == 429:
                worker.error = "rate_limited"
                try:
                    delay = max(300, min(86400, float(error.response.headers.get("Retry-After", 300))))
                except (TypeError, ValueError, AttributeError):
                    pass
            worker.retry_at = time.time() + delay
            if worker.error == "rate_limited":
                self.retry_after[row["application_id"]] = worker.retry_at
                while len(self.retry_after) > 128:
                    self.retry_after.popitem(last=False)
            LOG.warning("Music bot: application=%s error=%s", row["application_id"], worker.error)
        finally:
            async_context.reset(context_token)
            if not worker.error:
                worker.error = "connection_failed"
                worker.retry_at = time.time() + 300

    async def reconcile(self):
        desired = {row["application_id"]: row for row in await asyncio.to_thread(store.rows) if row["enabled"]}
        for application_id, worker in list(self.workers.items()):
            row = desired.get(application_id)
            if row is None or row["revision"] != worker.revision:
                await self.stop(application_id)
        for application_id, row in desired.items():
            worker = self.workers.get(application_id)
            if worker and worker.task and (not worker.task.done() or time.time() < worker.retry_at):
                continue
            retry_at = self.retry_after.get(application_id, 0)
            if retry_at > time.time():
                self.workers[application_id] = Worker(row["revision"], error="rate_limited", retry_at=retry_at)
                continue
            self.retry_after.pop(application_id, None)
            if worker:
                await self.stop(application_id)
            worker = Worker(row["revision"])
            self.workers[application_id] = worker
            worker.task = asyncio.create_task(self.launch(row, worker), name=f"music-bot-{application_id}")

    async def run(self):
        try:
            await self.main.wait_until_ready()
            await asyncio.to_thread(store.rows)  # Ensure the managed schema before opening the lock.
            while not self.closed:
                if self.leader is None and not self.acquire():
                    await asyncio.sleep(2)
                    continue
                self.wake.clear()
                try:
                    await self.reconcile()
                except Exception as error:
                    LOG.warning("Music bot supervisor will retry (%s)", type(error).__name__)
                try:
                    await asyncio.wait_for(self.wake.wait(), 5)
                except TimeoutError:
                    pass
        finally:
            for application_id in list(self.workers):
                await self.stop(application_id)
            if self.leader:
                self.leader.close()
                self.leader = None

    async def close(self):
        self.closed = True
        self.wake.set()
        if self.task:
            self.task.cancel()
            await asyncio.gather(self.task, return_exceptions=True)


def create_client(manager, application_id):
    from cogs.commands.music import Music, MusicControlView
    from core.Context import Context
    from utils.cv2 import CV2
    from utils.application_emojis import MANIFEST, ASSETS, AUTOMATIC
    from utils import music_cards as cards
    import re
    fallback = {entry["name"]: entry["fallback"] for entry in MANIFEST["emojis"]
                if not entry.get("manual_only") or entry["key"].startswith("mono_")}
    # Every older icon points to its counterpart in the current pack.
    by_key = {entry["key"]: entry for entry in MANIFEST["emojis"]}
    current = {by_key[key]["name"]: by_key[target]["name"] for key, target in AUTOMATIC["keys"].items()}
    custom = re.compile(r"<a?:([A-Za-z0-9_]+):[0-9]+>")

    owned = {}

    async def sync_controls(client):
        import hashlib
        used = {item[0] for item in cards.ACTIONS.values()} | {key for key in AUTOMATIC["keys"] if key.startswith(("sound_", "player_"))}
        wanted = {AUTOMATIC["keys"].get(key, key) for key in used} | {"mono_" + key for key in ("yes", "no", "info", "warning", "music")}
        try:
            existing = {e.name:e for e in await client.fetch_application_emojis()}
            for entry in MANIFEST["emojis"]:
                if entry["key"] not in wanted:
                    continue
                name = entry["name"]
                item = existing.get(name)
                if item is None:
                    image = (ASSETS / entry["file"]).read_bytes()
                    if hashlib.sha256(image).hexdigest() != entry["sha256"]:
                        continue
                    item = await client.create_application_emoji(name=name,image=image)
                owned[name] = str(item.id)
            LOG.info("Music panel emojis ready: %d/%d",len(owned),len(wanted))
        except Exception as exc:
            LOG.warning("Music panel emoji sync incomplete: %d/%d (%s)",len(owned),len(wanted),type(exc).__name__)

    def replace_icon(match):
        name = current.get(match[1], match[1])
        if name in owned:
            return f"<:{name}:{owned[name]}>"
        return fallback.get(match[1],match[0])

    def own_components(value):
        # App-owned emoji IDs of the main bot cannot be used by a different app.
        # Guild/user-selected emoji and the optional manual artwork remain intact.
        if isinstance(value, str):
            return custom.sub(replace_icon, value)
        if isinstance(value, list):
            return [own_components(item) for item in value]
        if isinstance(value, dict):
            result = {key: item if key in {"custom_id", "url"} else own_components(item) for key, item in value.items()}
            if isinstance(result.get("emoji"), dict) and result["emoji"].get("name") in fallback:
                old = result["emoji"]["name"]
                name = current.get(old, old)
                result["emoji"] = {"name":name,"id":owned[name]} if name in owned else {"name":fallback[old]}
            return result
        return value

    class ExtraControls(MusicControlView):
        def to_components(self):
            return own_components(super().to_components())

    class ExtraMusic(Music):
        control_view_class = ExtraControls

        @commands.command(name="help")
        async def music_help(self, ctx):
            await ctx.send(view=CV2("**Music**\n`?play <Titel / link>` · `?pause` · `?resume` · `?skip` · `?stop` · `?queue`\n" +
                text(ctx.guild.id, "Ein Bot pro Sprachkanal. Zwischen Titel-Anfragen liegen mindestens 10 Sekunden.",
                     "One bot per voice channel. Wait at least 10 seconds between track requests.")))


        def music_ready(self):
            from utils import lavalink_config
            return any(lavalink_config.connected(node.status) and getattr(node, "transport_alive", True)
                       for node in self._runtime.nodes)

        async def _settings_for(self, guild_id):
            settings = dict(await super()._settings_for(guild_id))
            # Only the main bot owns dashboard autostart and the fixed home room.
            settings.update(channel_id=None, autostart=False, autostart_playlist=None)
            return settings

    class MusicClient(commands.Bot):
        def __init__(self):
            intents = discord.Intents.none()
            intents.guilds = intents.voice_states = intents.guild_messages = intents.message_content = True
            super().__init__(command_prefix=store.PREFIX, intents=intents, help_command=None,
                case_insensitive=True, allowed_mentions=discord.AllowedMentions.none())
            self.music_node_namespace = "music-" + application_id
            self.music_pool = manager
            original = self.http.request
            async def request(route, **kwargs):
                if route.method in ("POST", "PATCH") and "/messages" in route.path:
                    if isinstance(kwargs.get("json"), dict):
                        kwargs["json"] = own_components(kwargs["json"])
                    if kwargs.get("form"):
                        kwargs["form"] = self.music_forms(kwargs["form"])
                return await original(route, **kwargs)
            self.http.request = request
            from utils import guild_delivery
            guild_delivery.install(self)

        @staticmethod
        def music_forms(parts):
            import json
            return [dict(part, value=json.dumps(own_components(json.loads(part["value"]))))
                    if part.get("name") == "payload_json" else part for part in parts]

        def install_music_payload_adapter(self, adapter):
            original = adapter.request
            async def request(route, *args, **kwargs):
                from utils import advertising_banner, guild_delivery
                kwargs = guild_delivery.transform(route, kwargs, bot=self)
                if isinstance(kwargs.get("payload"), dict):
                    kwargs["payload"] = own_components(kwargs["payload"])
                if kwargs.get("multipart"):
                    kwargs["multipart"] = self.music_forms(kwargs["multipart"])
                async def send(target, **packet):
                    return await original(target, *args, **packet)
                guild_id = getattr(route, "guild_id", None) or guild_locale.current_guild()
                return await advertising_banner.request(send, route, guild_id=guild_id, **kwargs)
            adapter.request = request

        async def setup_hook(self):
            await self.add_cog(ExtraMusic(self))
            self.control_sync = asyncio.create_task(sync_controls(self))
            original = self._connection._view_store.dispatch_view
            def dispatch(component_type, custom_id, interaction):
                if guild_modules.is_enabled(interaction.guild_id, "music"):
                    return original(component_type, custom_id, interaction)
                asyncio.create_task(cards.send(interaction,"access",
                    text(interaction.guild_id, "Das Musikmodul ist deaktiviert.", "The music module is disabled."),initial=True))
            self._connection._view_store.dispatch_view = dispatch

        async def on_message(self, message):
            if message.author.bot or message.guild is None:
                return
            ctx = await self.get_context(message, cls=Context)
            if not ctx.valid:
                return
            if ctx.command.name == "help":
                # Help is available outside voice; still only one bot replies.
                voice_id = None
            else:
                voice_id = getattr(getattr(getattr(message.author, "voice", None), "channel", None), "id", None)
            decision = manager.claim(message.id, message.guild.id, voice_id)
            if not decision or decision[0] != application_id:
                return
            try:
                if not await guild_modules.get_enabled(message.guild.id, "music"):
                    await ctx.send(view=CV2(text(message.guild.id, "Das Musikmodul ist deaktiviert.", "The music module is disabled.")))
                    return
                if decision[1] and ctx.command.name != "help":
                    await ctx.send(view=CV2(text(message.guild.id,
                        "Tritt zuerst einem Sprachkanal bei." if decision[1] == "join_voice" else "Alle Musikbots sind belegt. Warte oder lade einen weiteren Musikbot ein.",
                        "Join a voice channel first." if decision[1] == "join_voice" else "All music bots are busy. Wait or invite another music bot.")))
                    return
                await self.invoke(ctx)
            finally:
                manager.finish(application_id, message.guild.id, message.id)

        async def on_command_error(self, ctx, error):
            if isinstance(error, commands.MissingRequiredArgument):
                message = text(ctx.guild.id, "Nutze `?play <Titel oder Link>`.", "Use `?play <track or link>`." )
            elif isinstance(error, commands.CommandOnCooldown):
                message = text(ctx.guild.id, "Bitte kurz warten und erneut versuchen.", "Please wait a moment and try again.")
            elif isinstance(error, commands.CheckFailure):
                message = text(ctx.guild.id, "Dieser Musikbefehl ist hier nicht erlaubt.", "This music command is not allowed here.")
            else:
                LOG.warning("Music command: application=%s error=%s", application_id, type(error).__name__)
                message = text(ctx.guild.id, "Musikaktion fehlgeschlagen. Prüfe Rechte und die Musikserver-Verbindung.", "Music action failed. Check permissions and the music server connection.")
            await ctx.send(view=CV2(message))

        async def on_error(self, event_method, *args, **kwargs):
            LOG.warning("Music event failed: application=%s event=%s", application_id, event_method)

        async def close(self):
            task = getattr(self,"control_sync",None)
            if task:
                task.cancel()
                await asyncio.gather(task,return_exceptions=True)
            cog = self.get_cog("ExtraMusic")
            if cog:
                for player in list(self.voice_clients):
                    try:
                        async with asyncio.timeout(3):
                            await cog._set_voice_status(player, None)
                    except Exception:
                        pass
            await super().close()

    return MusicClient()
