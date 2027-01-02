# ╔══════════════════════════════════════════════════════════════════╗
# ║                                                                  ║
# ║   ░█▀▀░█▀█░█▀▄░█▀▀░█░█   ░█▀▄░█▀▀░█░█░█▀▀                     ║
# ║   ░█░░░█░█░█░█░█▀▀░▄▀▄   ░█░█░█▀▀░▀▄▀░▀▀█                     ║
# ║   ░▀▀▀░▀▀▀░▀▀░░▀▀▀░▀░▀   ░▀▀░░▀▀▀░░▀░░▀▀▀                     ║
# ║                                                                  ║
# ║            © 2026 CloudTIX Devs — All Rights Reserved              ║
# ║                                                                  ║
# ║   discord  ──  https://discord.gg/F3TedBAVZT                      ║
# ║   website  ──  https://cloudtix.vercel.app                              ║
# ║   github   ──  https://github.com/Fufi1925/Claudtix                    ║
# ║                                                                  ║
# ╚══════════════════════════════════════════════════════════════════╝

from __future__ import annotations
from discord.ext import commands, tasks
import discord
import aiohttp
import json
import asyncio
import os
import random
import typing
from typing import List
import aiosqlite
from utils.config import OWNER_IDS, BotName
from utils import getConfig, updateConfig
from .Context import Context
from colorama import Fore, Style, init
import importlib
import inspect

init(autoreset=True)

# Corrected the extensions list
extensions: List[str] = [
    "cogs"
]

class universitybot(commands.AutoShardedBot):
    # Availability is independent of the Discord VR client properties sent
    # at IDENTIFY. Discord has no separate Status.vr value.
    PRESENCE_STATUS = discord.Status.online

    def __init__(self, *arg, **kwargs):
        from utils.owner_commands import install as install_owner_authority
        install_owner_authority()
        from utils.gateway_presence import install
        install()
        intents = discord.Intents.all()
        intents.presences = True
        intents.members = True
        super().__init__(command_prefix=self.get_prefix,
                         case_insensitive=True,
                         intents=intents,
                         status=self.PRESENCE_STATUS,
                         strip_after_prefix=True,
                         owner_ids=OWNER_IDS,
                         allowed_mentions=discord.AllowedMentions(
                             everyone=False, replied_user=False, roles=False),
                         sync_commands_debug=True,
                         sync_commands=True,
                         shard_count=1)
        self.status_index = 0
        self.status_list = []
        # No-prefix caches, populated by _load_no_prefix_state().
        self._np_users: set[int] = set()
        self._np_roles: set[tuple[int, int]] = set()
        self._np_loaded = False
        from utils.custom_bot_scope import install_http_guard
        install_http_guard(self)
        # Only used inside a custom bot's own process, see take_over().
        self.custom_bot_active = asyncio.Event()
        self._deferred_ready = []

    async def is_owner(self, user):
        # discord.py otherwise falls back to Discord application/team owners.
        return user.id in OWNER_IDS

    @property
    def guilds(self):
        from utils import custom_bots
        from utils.custom_bot_scope import sees_every_server
        if sees_every_server():
            return super().guilds
        return [guild for guild in super().guilds if custom_bots.owns(guild.id, getattr(self.user, "id", None))]

    def get_guild(self, guild_id):
        from utils import custom_bots
        from utils.custom_bot_scope import sees_every_server
        if sees_every_server():
            return super().get_guild(guild_id)
        return super().get_guild(guild_id) if custom_bots.owns(guild_id, getattr(self.user, "id", None)) else None

    def get_channel(self, channel_id):
        from utils import custom_bots
        from utils.custom_bot_scope import sees_every_server
        if sees_every_server():
            return super().get_channel(channel_id)
        channel = super().get_channel(channel_id)
        guild = getattr(channel, "guild", None)
        return channel if not guild or custom_bots.owns(guild.id, getattr(self.user, "id", None)) else None

    async def fetch_channel(self, channel_id, /):
        from utils import custom_bots
        from utils.custom_bot_scope import InactiveGuild
        channel = await super().fetch_channel(channel_id)
        guild = getattr(channel, "guild", None)
        if guild:
            self.custom_channel_guilds = getattr(self, "custom_channel_guilds", {})
            self.custom_channel_guilds[int(channel_id)] = guild.id
            if not await custom_bots.owns_async(guild.id, getattr(self.user, "id", None)):
                raise InactiveGuild("This server is handled by another bot.")
        return channel

    async def close(self):
        if not getattr(self, "_voice_restart_closing", False):
            self._voice_restart_closing = True
            from utils import voice_restart
            restore = getattr(self, "_voice_restart_task", None)
            if restore and not restore.done():
                restore.cancel()
                await asyncio.gather(restore, return_exceptions=True)
            if self.is_ready():
                try:
                    voice_restart.save(self)
                except OSError as error:
                    voice_restart.LOG.warning("Sprachverbindungen konnten nicht für den Neustart gespeichert werden: %s", type(error).__name__)
        voice_stats = self.get_cog("VoiceStats")
        if voice_stats:
            try:
                await voice_stats.shutdown()
            except Exception:
                import logging
                logging.getLogger(__name__).exception("Voice Stats could not checkpoint during shutdown")
        music_manager = getattr(self, "music_bots", None)
        if music_manager:
            await music_manager.close()
            self.music_bots = None
        routing = getattr(self, "custom_routing_refresh", None)
        if routing:
            routing.cancel()
            try:
                await routing
            except asyncio.CancelledError:
                pass
            self.custom_routing_refresh = None
        manager = getattr(self, "custom_bots", None)
        if manager:
            await manager.close()
            self.custom_bots = None
        try:
            await super().close()
        finally:
            from utils.http_clients import close_provider_clients
            await close_provider_clients()

    def _schedule_event(self, coro, event_name, *args, **kwargs):
        """Do not dispatch a disabled module's listeners for this guild.

        This is the central runtime half of the dashboard switch. It covers
        member/message/voice/reaction listeners without requiring dozens of
        fragile copies of the same database check in individual cogs.
        """
        from utils import bot_duties, custom_bots, guild_modules
        from utils.custom_bot_scope import event_guild

        if custom_bots.WORKER:
            if event_name == "on_guild_remove":
                return None  # A kicked custom bot must not erase the shared server settings.
            if event_name == "on_ready" and not self.custom_bot_active.is_set():
                # Startup work belongs to the moment this bot takes over.
                self._deferred_ready.append(coro)
                return None
        duty = bot_duties.for_event(coro, args)
        assigned_guild = event_guild(args)
        bot_id = getattr(self.user, "id", None)
        if assigned_guild and not bot_duties.responsible(assigned_guild, bot_id, duty):
            # The custom bot reads commands here. Music stays with this bot.
            if custom_bots.WORKER or event_name not in ("on_message", "on_message_edit") or coro != getattr(self, event_name):
                return None
            if event_name == "on_message_edit" and args[0].content == args[1].content:
                return None
            coro, duty = self._on_music_message, bot_duties.MUSIC
            args = args[-1:]

        if event_name == "on_interaction" and args and args[0].extras.get("university_module_blocked"):
            return None

        if event_name == 'on_message' and args:
            from utils.owner_voice import is_command as is_owner_voice_command
            if is_owner_voice_command(args[0].content) and coro != self.on_message:
                return None
            from utils.private_shift_reset import is_command
            if args[0].guild is None and is_command(args[0].content) and coro != self.on_message:
                return None
            from utils.system_self_test import TRIGGER, authorized
            if authorized(args[0].author.id) and args[0].content.strip().casefold() == TRIGGER and coro != self.on_message:
                return None

        if event_name == 'on_message_edit' and args:
            from utils.owner_voice import is_command as is_owner_voice_command
            if any(is_owner_voice_command(message.content) for message in args[:2]):
                return None

        if event_name == 'on_message' and args and args[0].guild is None:
            from utils.dm_delivery import is_language_command, is_page_test_command, is_all_dms_command
            if coro != self.on_message and (
                is_language_command(args[0].content)
                or is_page_test_command(args[0].content)
                or is_all_dms_command(args[0].content)
            ):
                return None

        guild_id = guild_modules.guild_id_from_event(args)
        module = guild_modules.module_for_callable(coro)
        if guild_id is not None and module and not guild_modules.is_enabled(guild_id, module):
            return None
        with bot_duties.scope(duty):
            return super()._schedule_event(coro, event_name, *args, **kwargs)

    async def wait_until_ready(self):
        """Background jobs of a custom bot start when it takes over, not before."""
        await super().wait_until_ready()
        from utils import custom_bots
        if custom_bots.WORKER:
            await self.custom_bot_active.wait()

    async def take_over(self):
        """The supervisor switched this server to the custom bot."""
        if self.custom_bot_active.is_set():
            return
        self.custom_bot_active.set()
        waiting, self._deferred_ready = self._deferred_ready, []
        for listener in waiting:
            self._schedule_event(listener, "on_ready")

    async def invoke(self, ctx, /):
        """Run a command only on the bot that has its duty on this server."""
        from utils import bot_duties, custom_bots
        duty = bot_duties.for_command(ctx.command)
        if ctx.command is not None and ctx.guild is not None and not await custom_bots.responsible_async(
                ctx.guild.id, getattr(self.user, "id", None), duty):
            return
        with bot_duties.scope(duty):
            await super().invoke(ctx)

    async def _on_music_message(self, message):
        """Music commands on a server whose regular commands another bot runs."""
        from utils import bot_duties
        if message.author.bot or message.guild is None:
            return
        music_manager = getattr(self, "music_bots", None)
        if music_manager and music_manager.handles(message):
            return
        ctx = await self.get_context(message, cls=Context)
        if ctx.command is not None and bot_duties.for_command(ctx.command) == bot_duties.MUSIC:
            await self.invoke(ctx)

    async def setup_hook(self):
        setup_started = asyncio.get_running_loop().time()
        print("[CloudTIX] Bereite Bot-Dienste vor …", flush=True)
        # Global admin feature flags must be available before the first command
        # or listener runs, otherwise the safety gates would be bypassed during
        # startup.
        from utils import feature_flags
        from utils import feature_gates
        from utils import bot_settings
        from utils import guild_modules
        from utils.feature_services import FeatureServices, start_deadlock_watchdog
        from utils import bot_duties, custom_bots
        from utils.custom_bot_runtime import prepare_worker

        if not custom_bots.WORKER:
            from utils import gateway_health
            gateway_health.install(self)

        if not custom_bots.WORKER:
            from utils.custom_bot_runtime import CustomBotManager
            self.custom_bots = CustomBotManager(self)
            await self.custom_bots.reserve()
        await prepare_worker(self)
        await asyncio.to_thread(custom_bots.initialize_assignments)
        self.custom_routing_refresh = asyncio.create_task(
            custom_bots.refresh_assignments(), name="custom-bot-routing-refresh"
        )

        # Archive each deployed revision even when nobody opens the tester tab.
        from utils import changelog
        try:
            await asyncio.to_thread(changelog.sync)
        except Exception as exc:
            import logging
            logging.getLogger(__name__).warning("[Archiv] Aktualisierung fehlgeschlagen: %s", exc)

        await bot_settings.load()
        await feature_flags.load()
        await guild_modules.load()
        from utils.branding import sync_discord_branding
        await sync_discord_branding(self)
        from utils import interaction_notices
        interaction_notices.install(self)
        self._install_interaction_routing()
        from utils import dm_delivery
        dm_delivery.install(self)
        from utils import panel_emojis
        panel_emojis.install(self)
        from utils import guild_locale, guild_delivery
        await asyncio.to_thread(guild_locale.initialize)
        from utils import guild_owner
        await asyncio.to_thread(guild_owner.initialize)
        self.add_listener(guild_owner.member_left, 'on_member_remove')
        guild_delivery.install(self)
        from utils import moderation_notices
        moderation_notices.install(self)
        feature_gates.setup_gates(self)

        # Per-guild behaviour settings (disabled commands, cooldowns,
        # moderation guards) are enforced by their own global check.
        from cogs.events.guild_settings_enforcement import guild_settings_check
        self.add_check(guild_settings_check)
        self.add_check(guild_modules.command_check)

        # Prefix and application commands use different check pipelines.
        # Wrap the tree's existing global check rather than replacing it.
        original_interaction_check = self.tree.interaction_check

        async def module_interaction_check(interaction: discord.Interaction) -> bool:
            duty = bot_duties.for_command(self._command_of(interaction))
            if interaction.guild_id and not await custom_bots.responsible_async(interaction.guild_id, self.user.id, duty):
                await interaction_notices.other_bot(interaction, self)
                return False
            bot_duties.enter(duty)
            if not await original_interaction_check(interaction):
                return False
            if interaction.guild_id is None:
                return True
            from utils.owner_commands import is_owner_actor
            if is_owner_actor(interaction.user):
                return True
            module = guild_modules.command_module(getattr(interaction, "command", None))
            if not guild_modules.is_enabled(interaction.guild_id, module):
                await interaction_notices.notify(interaction, module)
                return False
            return True

        self.tree.interaction_check = module_interaction_check
        from utils import dashboard_roles
        try:
            await dashboard_roles.load()
        except Exception as exc:
            print(f"[Dashboard] Rollen konnten nicht vorgeladen werden: {exc}")
        await feature_gates.refresh_blacklist()
        await feature_gates.refresh_premium_guilds()

        print("[Module] Lade Bot-Funktionen …", flush=True)
        await self.load_extensions()
        await self._load_no_prefix_state()

        if not custom_bots.WORKER:
            self.feature_services = FeatureServices(self)
            self.feature_services.record_expected_extensions(extensions)
            self.feature_services.start()
            start_deadlock_watchdog()
            self.custom_bots.start()
            from utils.music_bot_runtime import MusicBotManager
            self.music_bots = MusicBotManager(self)
            self.music_bots.start()
        else:
            parent = os.getppid()

            async def parent_watchdog():
                while os.getppid() == parent:
                    await asyncio.sleep(2)
                await self.close()

            self.custom_parent_watchdog = asyncio.create_task(parent_watchdog())

            async def refresh_shared_policy():
                while not self.is_closed():
                    await asyncio.sleep(30)
                    for refresh in (feature_flags.load, guild_modules.load, dashboard_roles.load,
                                    bot_settings.load, feature_gates.refresh_blacklist,
                                    feature_gates.refresh_premium_guilds):
                        try:
                            await refresh()
                        except Exception:
                            pass

            self.custom_policy_refresh = asyncio.create_task(refresh_shared_policy())

        self._count_failed_slash_commands()
        self._install_event_error_reporter()

        # Der CloudTIX-Hauptbot zeigt keine Discord-Aktivität im Profil.
        # Eigene Bots behalten ihre bisherige Statusrotation.
        if os.getenv("CUSTOM_BOT_GUILD_ID") or os.getenv("CUSTOM_BOT_WORKER") == "true":
            self.status_task.start()
        self.np_refresh_task.start()
        from utils import voice_restart
        self._voice_restart_task = asyncio.create_task(voice_restart.restore(self), name="voice-restart-restore")
        # Nur der Hauptbot trägt die CloudTIX-Bio, eigene Bots behalten ihre.
        if not os.getenv("CUSTOM_BOT_GUILD_ID") and os.getenv("CUSTOM_BOT_WORKER") != "true":
            from utils import app_bio
            self._bio_task = asyncio.create_task(app_bio.update_from_bot(self), name="cloudtix-bio")
        # Das Nachtmodus-Modul gibt es nicht mehr. Was es noch gesperrt hat, wird geöffnet.
        from utils import retired_nightmode
        self._nightmode_task = asyncio.create_task(retired_nightmode.finish(self), name="retired-nightmode")
        # Auch die Sprachrollen gibt es nicht mehr. Wer gerade eine trägt, gibt sie zurück.
        from utils import retired_voice_roles
        self._voice_roles_task = asyncio.create_task(retired_voice_roles.finish(self), name="retired-voice-roles")
        elapsed = asyncio.get_running_loop().time() - setup_started
        print(f"[Discord] {len(self.cogs)} Module in {elapsed:.1f} s geladen. Verbinde mit Discord …", flush=True)

    def _command_of(self, interaction):
        """discord.py resolves the command after the global check, so look it up here."""
        data = interaction.data or {}
        kind = discord.AppCommandType(data.get("type", 1))
        for guild in (discord.Object(int(data["guild_id"])) if data.get("guild_id") else None, None):
            command = self.tree.get_command(data.get("name", ""), guild=guild, type=kind)
            if command is not None:
                return command
        return None

    def _install_interaction_routing(self):
        """Buttons, menus and forms run on the responsible bot only.

        Discord sends a click to the bot that posted the message. Panels from
        before a switch therefore get an answer that names the current bot.
        """
        from utils import bot_duties, interaction_notices
        views = self._connection._view_store
        view_dispatch, modal_dispatch = views.dispatch_view, views.dispatch_modal

        def route(interaction, duty, dispatch):
            if interaction.guild_id and not bot_duties.responsible(interaction.guild_id, self.user.id, duty):
                interaction.extras["university_module_blocked"] = True
                views.add_task(asyncio.create_task(interaction_notices.other_bot(interaction, self)))
                return
            with bot_duties.scope(duty):
                dispatch()

        def dispatch_view(component_type, custom_id, interaction):
            route(interaction, bot_duties.for_component(views, component_type, custom_id, interaction),
                  lambda: view_dispatch(component_type, custom_id, interaction))

        def dispatch_modal(custom_id, interaction, *args, **kwargs):
            modal = views._modals.get(custom_id)
            route(interaction, bot_duties.for_callable(type(modal)) if modal is not None else bot_duties.REGULAR,
                  lambda: modal_dispatch(custom_id, interaction, *args, **kwargs))

        views.dispatch_view, views.dispatch_modal = dispatch_view, dispatch_modal

    def _count_failed_slash_commands(self):
        """Fehlgeschlagene Slash-Befehle in die Statistik aufnehmen.

        Fuer Prefix-Befehle gibt es `on_command_error` als ganz normales
        Ereignis; ein Cog kann es abonnieren. Fuer Slash-Befehle gibt es
        das nicht: `CommandTree._dispatch_error` ruft `tree.on_error`
        direkt auf und dispatcht **kein** Ereignis. Ein Listener namens
        `on_app_command_error` waere toter Code -- er wuerde nie laufen.

        Deshalb wird der vorhandene Handler hier umschlossen statt
        ersetzt: erst zaehlen, dann das Original aufrufen. Wuerde er
        ueberschrieben, verschwaende die Fehlerausgabe von discord.py,
        und ein kaputter Slash-Befehl fiele niemandem mehr auf.
        """

        from utils import command_stats
        from utils.feature_services import record_command_error

        tree = self.tree
        # Zweimal einhaengen doppelt jeden Zaehler. `setup_hook` laeuft
        # zwar nur einmal, aber ein Reload dieses Moduls im Betrieb
        # nicht -- der Riegel kostet nichts.
        if getattr(tree, "_usage_counter_installed", False):
            return

        original = tree.on_error

        async def on_error(interaction, error):
            try:
                from utils import command_errors
                await command_errors.respond(interaction, error)
            except (discord.HTTPException, discord.InteractionResponded, AttributeError):
                # Expired responses must not suppress the incident report.
                pass
            try:
                command = getattr(interaction, "command", None)
                name = (
                    getattr(command, "qualified_name", "")
                    or getattr(command, "name", "")
                )
                if name:
                    command_stats.record(
                        f"/{name}",
                        interaction.guild.id if interaction.guild else None,
                        failed=True,
                    )
                    record_command_error(f"/{name}", type(error).__name__)
            except Exception:
                # Buchhaltung darf die Fehlerbehandlung nie verschlucken.
                pass

            try:
                from utils import support_operations
                expected = (
                    discord.app_commands.CheckFailure,
                    discord.app_commands.CommandOnCooldown,
                    discord.app_commands.TransformerError,
                )
                if not isinstance(error, expected):
                    original_error = getattr(error, "original", error)
                    command = getattr(interaction, "command", None)
                    name = getattr(command, "qualified_name", "") or getattr(command, "name", "") or "unknown"
                    await support_operations.report_error(
                        self, f"slash:/{name}", original_error,
                        guild_id=interaction.guild_id,
                        user_id=getattr(interaction.user, "id", None),
                    )
            except Exception:
                # Auch die Fehlerzentrale darf Discords normalen Handler nie
                # verhindern.
                pass

            await original(interaction, error)

        tree.on_error = on_error
        tree._usage_counter_installed = True

    def _install_event_error_reporter(self):
        """Wrap discord.py's real event error hook for the support centre.

        A Cog listener named ``on_error`` is never dispatched when another
        listener crashes; discord.py calls ``Bot.on_error`` directly. Wrapping
        that method is therefore the only reliable interception point, while
        calling the original preserves the host's full traceback output.
        """
        if getattr(self, "_support_event_error_installed", False):
            return
        original = self.on_error

        async def on_error(event_method, *args, **kwargs):
            try:
                import sys
                import traceback
                from utils import support_operations
                exc_type, exc, tb = sys.exc_info()
                if exc is not None:
                    guild_id = None
                    for arg in args:
                        guild = getattr(arg, "guild", None)
                        if guild is not None:
                            guild_id = guild.id
                            break
                    await support_operations.report_error(
                        self, f"event:{event_method}", exc, guild_id=guild_id,
                        trace="".join(traceback.format_exception(exc_type, exc, tb)),
                    )
            except Exception:
                pass
            await original(event_method, *args, **kwargs)

        self.on_error = on_error
        self._support_event_error_installed = True

    async def load_extensions(self):
        from utils.feature_services import runtime

        for extension in extensions:
            try:
                await self.load_extension(extension)
                print(Fore.GREEN + Style.BRIGHT + f"[Module] Geladen: {extension}")
            except Exception as e:
                from utils.custom_bots import WORKER
                if WORKER or os.getenv("CLOUDTIX_HOSTING_PROFILE") == "wispbyte":
                    # A hosted bot must not continue with a half-loaded feature
                    # set. The entry point reports a safe startup error code.
                    raise
                print(f"{Fore.RED}{Style.BRIGHT}[Module] Fehler beim Laden von {extension}: {e}")
                # Remembered so module_load_guard can report it and
                # cog_auto_recovery can retry the load later.
                if extension not in runtime.failed_extensions:
                    runtime.failed_extensions.append(extension)

   
    @tasks.loop(seconds=30)
    async def status_task(self):
        await self.wait_until_ready()
        from utils import bot_settings
        if not bot_settings.get_bool("status_rotation", True) and self.status_index > 0:
            return
        from utils.custom_bots import WORKER
        guilds = self.guilds if WORKER else self._connection.guilds
        if not guilds:
            return

        guild = guilds[0]  # Use first available guild for prefix
        try:
            config = await getConfig(guild.id)
            prefix = config.get("prefix", ">")
        except Exception:
            prefix = ">"

        user_count = sum(g.member_count or 0 for g in guilds)
        guild_count = len(guilds)
        channel_count = sum(len(g.channels) for g in guilds)
        shard_count = self.shard_count or 1
        from api.metrics import latency_milliseconds
        latency = latency_milliseconds(self.latency, 0)
        latency_ms = int(latency) if latency is not None else "—"

        P = discord.ActivityType.playing
        W = discord.ActivityType.watching
        L = discord.ActivityType.listening
        C = discord.ActivityType.competing

        # Emoji live in the activity name; Discord renders them fine there.
        # Entries are (type, text) and are shuffled once per full cycle so
        # the sequence is not identical every time round.
        self.status_list = [
    
       (P, f"🛡️ {prefix}help • Ultimativer Server-Schutz"),
      (W, "🚨 24/7 Anti-Nuke System aktiv"),
      (L, "🤖 Intelligenter Automod-Filter"),
      (W, "🔎 Audit-Logs & Live-Tracking"),
      (P, "🔐 Sichere Verifizierung aktiv"),
      (W, f"👥 {user_count:,} User weltweit".replace(",", ".")),
      (W, f"🌍 {guild_count} Server im Netzwerk"),
      (W, f"💬 {channel_count:,} überwachte Kanäle".replace(",", ".")),
      (W, f"📊 {prefix}stats • Bot-Metriken"),
      (W, f"🛰️ Shard {shard_count} • Ping: {latency_ms}ms"),
      (W, f"📊 {prefix}stats • Bot-Metriken"),
      (L, "🎵 High-Quality Audio & Musik"),
      (P, "🎮 12+ Minispiele » /games"),
      (W, f"📈 Globales Levelsystem » {prefix}rank"),
      (C, "🏆 Kampf um das Leaderboard"),
      (P, "🎉 Exklusive Giveaways"),
      (W, "🎫 Ticket-System & 24/7 Support"),
      (P, f"⚙️ Web-Dashboard » {prefix}dashboard"),
    ]

        # Reshuffle whenever a full pass is done, so the order varies.
        if self.status_index % len(self.status_list) == 0:
            random.shuffle(self.status_list)

        current = self.status_list[self.status_index % len(self.status_list)]
        # Den Status jedes Mal mitschicken, nicht nur die Tätigkeit.
        #
        # Der Kommentar hier behauptete jahrelang, diese Schleife lasse
        # den Online-Status in Ruhe. Das stimmt nicht: discord.py setzt
        # bei `status=None` hart auf `Status.online` (siehe
        # Client.change_presence -- "if status is None: status =
        # Status.online"). Der erste Tick nach dem Start hat das im
        # Konstruktor gesetzte "Nicht stören" also überschrieben, und
        # danach stand der Bot dauerhaft auf grün.
        try:
            await self.change_presence(
                status=self.PRESENCE_STATUS,
                activity=discord.Activity(type=current[0], name=current[1]),
            )
        except discord.HTTPException:
            # A rate limited presence update is not worth crashing the loop
            # over; the next tick simply tries again.
            pass
        self.status_index += 1

    async def send_raw(self, channel_id: int, content: str, **kwargs) -> typing.Optional[discord.Message]:
        await self.http.send_message(channel_id, content, **kwargs)

    async def invoke_help_command(self, ctx: Context) -> None:
        return await ctx.send_help(ctx.command)

    async def fetch_message_by_channel(self, channel: discord.TextChannel, messageID: int) -> typing.Optional[discord.Message]:
        async for msg in channel.history(limit=1, before=discord.Object(messageID + 1), after=discord.Object(messageID - 1)):
            return msg

    async def _load_no_prefix_state(self):
        """
        Load the no-prefix allowlist into memory.

        get_prefix() runs on every single message. Querying db/np.db twice per
        message (once for users, once for roles) meant opening the database
        file several thousand times a minute on an active bot. The tables are
        tiny and change rarely, so they are cached and refreshed periodically.
        """
        users: set[int] = set()
        roles: set[tuple[int, int]] = set()

        try:
            async with aiosqlite.connect('db/np.db') as db:
                await db.execute('''
                    CREATE TABLE IF NOT EXISTS np (
                        id INTEGER PRIMARY KEY
                    )
                ''')
                await db.execute('''
                    CREATE TABLE IF NOT EXISTS np_roles (
                        guild_id INTEGER NOT NULL,
                        role_id INTEGER NOT NULL,
                        PRIMARY KEY (guild_id, role_id)
                    )
                ''')
                await db.commit()

                async with db.execute("SELECT id FROM np") as cursor:
                    users = {int(row[0]) async for row in cursor}

                async with db.execute("SELECT guild_id, role_id FROM np_roles") as cursor:
                    roles = {(int(row[0]), int(row[1])) async for row in cursor}
        except Exception as exc:
            print(f"[Befehle] Cache für Befehle ohne Präfix konnte nicht aktualisiert werden: {exc}")
            return

        self._np_users = users
        self._np_roles = roles
        self._np_loaded = True

    def invalidate_no_prefix_cache(self):
        """Force the next get_prefix() call to reload the no-prefix tables."""
        self._np_loaded = False

    @tasks.loop(seconds=60)
    async def np_refresh_task(self):
        await self._load_no_prefix_state()

    async def _is_no_prefix(self, message: discord.Message) -> bool:
        from utils import guild_modules
        if message.guild and not guild_modules.is_enabled(message.guild.id, "noprefix"):
            return False
        if not self._np_loaded:
            await self._load_no_prefix_state()

        if message.author.id in self._np_users:
            return True

        if message.guild is None or not self._np_roles:
            return False

        guild_id = message.guild.id
        return any(
            (guild_id, role.id) in self._np_roles
            for role in getattr(message.author, 'roles', [])
        )

    async def get_prefix(self, message: discord.Message):
        no_prefix = await self._is_no_prefix(message)

        if message.guild:
            data = await getConfig(message.guild.id)
            prefix = data["prefix"]
            from utils import custom_bots
            # Members may also mention the custom bot in front of a music command.
            partner = custom_bots.active_bot(message.guild.id)
            extra = [f"<@{partner}> ", f"<@!{partner}> "] if partner and not custom_bots.WORKER else []
            if no_prefix:
                return extra + commands.when_mentioned_or(prefix, '')(self, message)
            return extra + commands.when_mentioned_or(prefix)(self, message)

        if no_prefix:
            return commands.when_mentioned_or('?', '')(self, message)
        return commands.when_mentioned_or('')(self, message)

    async def on_message(self, message: discord.Message):
        if message.author.bot:
            return
        from utils.owner_voice import handle_message as handle_owner_voice
        if await handle_owner_voice(message, self):
            return
        from utils.slash_sync import handle_message as handle_slash_sync
        if await handle_slash_sync(message, self):
            return
        from utils.private_shift_reset import handle_message as handle_shift_reset
        if await handle_shift_reset(message, self):
            return
        # Exact private maintenance trigger, independent of server prefix,
        # no-prefix plans and ordinary command/module configuration.
        from utils.system_self_test import TEST_SERVER_ID, TEST_SERVER_TRIGGER, TRIGGER
        trigger = message.content.strip().casefold()
        if trigger == TRIGGER:
            tester = self.get_cog('SystemSelfTest')
            if tester is not None:
                await tester.start_for(message)
            return
        if message.guild is not None and message.guild.id == TEST_SERVER_ID and trigger == TEST_SERVER_TRIGGER:
            tester = self.get_cog('SystemSelfTest')
            if tester is not None:
                await tester.check_test_server(message)
            return
        if message.guild is None:
            from utils.dm_delivery import handle_message, handle_page_test_message, handle_all_dms_message
            if await handle_all_dms_message(message, self):
                return
            if await handle_page_test_message(message):
                return
            if await handle_message(message):
                return
        # In Tickets des Support-Servers ist eine Erwaehnung eine Frage an die KI.
        support = self.get_cog("Support AI") if message.guild else None
        if support is not None and await support.takes(message):
            return
        if message.guild and self.user and self.user in message.mentions and message.content.strip() in {self.user.mention, f"<@!{self.user.id}>"}:
            try:
                enabled = True
                async with aiosqlite.connect('db/settings.db') as db:
                    await db.execute('''
                        CREATE TABLE IF NOT EXISTS guild_extra_settings (
                            guild_id INTEGER PRIMARY KEY,
                            delete_command_messages INTEGER DEFAULT 0,
                            mention_prefix_response INTEGER DEFAULT 1,
                            same_voice_only INTEGER DEFAULT 1
                        )
                    ''')
                    async with db.execute("SELECT mention_prefix_response FROM guild_extra_settings WHERE guild_id = ?", (message.guild.id,)) as cursor:
                        row = await cursor.fetchone()
                        if row is not None:
                            enabled = bool(row[0])
                if enabled:
                    config = await getConfig(message.guild.id)
                    await message.channel.send(f"My prefix here is `{config.get('prefix', '>')}`")
            except Exception:
                pass
        music_manager = getattr(self, "music_bots", None)
        if music_manager and music_manager.handles(message):
            return
        await self.process_commands(message)

    async def on_message_edit(self, before, after):
        music_manager = getattr(self, "music_bots", None)
        if music_manager and music_manager.handles(after):
            return
        from utils.owner_voice import is_command as is_owner_voice_command
        if is_owner_voice_command(after.content) or is_owner_voice_command(before.content):
            return
        ctx: Context = await self.get_context(after, cls=Context)
        if before.content != after.content:
            if after.guild is None or after.author.bot:
                return
            if ctx.command is None:
                return
            if type(ctx.channel) == "public_thread":
                return
            await self.invoke(ctx)

def setup_bot():
    intents = discord.Intents.all()
    bot = universitybot(intents=intents)
    return bot
