#!/usr/bin/env python3
# ╔══════════════════════════════════════════════════════════════════╗
# ║   CloudTIX Status                                              ║
# ╚══════════════════════════════════════════════════════════════════╝

"""
A second, deliberately tiny bot that watches the main one.

Why it is a separate Railway service and not another thread in the main
container: a watcher that shares a container with the thing it watches
cannot report the failure that matters. When Railway restarts the
container, the deploy fails, or `restartPolicyMaxRetries = 5` is used
up, both processes die together -- and the outage goes unannounced,
which is precisely the case anybody builds a status bot for.

Two separate containers die separately. That is the whole point, and it
is the only reason this file exists rather than a cog in the main bot.

What it does:

  * Polls the main bot's ``/health`` endpoint over the public URL, the
    same way a stranger would reach it. Checking from inside would test
    a different thing than "is it reachable".
  * Keeps one Components V2 message in a status channel, edited in
    place rather than reposted, so the channel does not fill up.
  * Announces a change of state once, when it changes -- not every
    poll.

It keeps its own availability history; main-bot statistics and authorized
server counts are fetched from the main service. No customer records are copied.
"""

from __future__ import annotations

import asyncio
import math
import os
import re
import sys
import time
from pathlib import Path

import aiohttp
import discord

try:
    from gateway_presence import install as install_vr_presence
except ModuleNotFoundError as error:
    if error.name != "gateway_presence":
        raise
    # Local checkout: load the standalone helper without utils/__init__ or
    # any main-bot configuration/database imports. Docker copies this file.
    from runpy import run_path
    install_vr_presence = run_path(str(Path(__file__).resolve().parent.parent / "bot/utils/gateway_presence.py"))["install"]

import history
import component_history
from tls import main_ssl_context, prepare_local_tls, server_context
from view import HistoryView, IncidentView
from service_errors import MainServiceError
from lookup_requests import LookupRequests
from status_text import duration, timestamp

# The deployment copies this stdlib-only URL helper from the main bot.
# A checkout can import the same source directly.
try:
    from public_links import PUBLIC_WEBSITE_URL, normalize_public_url
except ModuleNotFoundError:
    from runpy import run_path
    _public_links = run_path(str(Path(__file__).resolve().parent.parent / "bot/utils/links.py"))
    PUBLIC_WEBSITE_URL = _public_links["PUBLIC_WEBSITE_URL"]
    normalize_public_url = _public_links["normalize_public_url"]

# ── Configuration, all from the environment ───────────────────────────

TOKEN = os.getenv("STATUS_BOT_TOKEN", "").strip()

# The main bot's public URL. Railway gives every service its own domain;
# this must be the *main* one, not this service's.
MAIN_URL = normalize_public_url(os.getenv("MAIN_BOT_URL"))

# Where the live status message lives.
STATUS_CHANNEL_ID = int(os.getenv("STATUS_CHANNEL_ID") or 0)

# The support guild. Used only to sanity-check the channel is ours.
HOME_GUILD_ID = int(os.getenv("HOME_GUILD_ID") or 1530378233579704370)


def _ids(rohwert: str) -> tuple[int, ...]:
    """Eine Liste von Server-IDs aus einer Variablen lesen.

    Getrennt wird an Komma, Leerzeichen oder Zeilenumbruch -- wer eine
    Liste in ein Railway-Feld tippt, benutzt irgendeins davon, und an
    einem einzelnen erlaubten Trennzeichen zu scheitern waere eine
    Fehlerquelle ohne Gegenwert.

    Alles, was keine Zahl ist, faellt still weg: eine ID mit einem
    vergessenen Anfuehrungszeichen soll nicht den ganzen Start
    verhindern.
    """
    gefunden: list[int] = []
    for stueck in re.split(r"[,\s]+", (rohwert or "").strip()):
        stueck = stueck.strip().strip('"').strip("'")
        if stueck.isdigit():
            wert = int(stueck)
            if wert and wert not in gefunden:
                gefunden.append(wert)
    return tuple(gefunden)


# ── Partner-Server ────────────────────────────────────────────────────
#
# Server, die den Status ebenfalls anzeigen duerfen. Auf ihnen ist
# `/status` fuer **jeden** benutzbar, und das Panel landet in dem Kanal,
# in dem der Befehl abgeschickt wurde -- nicht im STATUS_CHANNEL_ID des
# Support-Servers.
#
# Mehrere IDs durch Komma trennen:
#
#     PARTNER_SERVER="1530378233579704370,1530349205372145715"
#
# Diese Panels werden genauso live nachgefuehrt wie das eigene: der
# Hintergrundlauf aktualisiert bei jeder Runde alle bekannten Panels.
PARTNER_SERVER_IDS = _ids(os.getenv("PARTNER_SERVER", ""))

def _brand_name(value: str | None) -> str:
    raw = (value or "").strip()
    key = re.sub(r"[-\s]", "", raw.lower().replace("ä", "ae"))
    legacy = {
        "cloudtix", "universitybot", "universitaetsbot", "universitaetbot",
        "universiteitbot", "universiteitsbot", "unibot", "ub", "oskarbot",
        "universitybotx",
    }
    return "CloudTIX" if not raw or key in legacy else raw


BRAND = _brand_name(os.getenv("BRAND_NAME") or os.getenv("NEXT_PUBLIC_BRAND_NAME"))

# How often to look. Every 30s is frequent enough to be useful and slow
# enough that a brief restart does not trigger an alarm on its own.
POLL_SECONDS = int(os.getenv("STATUS_POLL_SECONDS") or 30)

# How many failed polls before it is called an outage. A single missed
# request is normal -- a deploy, a dropped connection, a slow response.
FAILURES_BEFORE_DOWN = int(os.getenv("STATUS_FAILURES_BEFORE_DOWN") or 3)

REQUEST_TIMEOUT = aiohttp.ClientTimeout(total=10)

# The status-page button and the shared CloudTIX banner use this origin.
WEBSITE_URL = normalize_public_url(os.getenv("WEBSITE_URL") or os.getenv("NEXTAUTH_URL"), origin_only=True) or PUBLIC_WEBSITE_URL

# The text command. Off unless STATUS_PREFIX is set, because reading
# messages needs the privileged Message Content intent and Discord
# refuses the login when the portal switch is off -- defaulting to on
# would strand anybody who has not flipped it.
# Who to ping when the main bot goes down. A role id, or "everyone".
# Empty means announce without pinging anybody.
ALERT_ROLE_ID = (os.getenv("STATUS_ALERT_ROLE_ID") or "").strip()

PREFIX = (os.getenv("STATUS_PREFIX") or "").strip()
PREFIX_COMMAND_ENABLED = bool(PREFIX)

GREEN = 0x3BA55D
AMBER = 0xFAA61A
RED = 0xED4245


def _retry_after(err: "discord.HTTPException") -> float:
    """
    How long Discord asked us to wait, in seconds.

    Prefers the Retry-After header, which is what Discord actually sends
    on a 429. Falls back to a fixed wait when it is missing or absurd --
    a header saying "wait eleven hours" is more likely a bug than an
    instruction, and sitting there for eleven hours helps nobody.
    """
    default = float(os.getenv("STATUS_RATELIMIT_WAIT") or 300)
    try:
        raw = err.response.headers.get("Retry-After")  # type: ignore[union-attr]
        if raw is None:
            return default
        seconds = float(raw)
    except Exception:  # noqa: BLE001
        return default

    # Clamp. Below a minute is pointless for a global block, and above
    # an hour we would rather be restarted by hand.
    return max(60.0, min(seconds, 3600.0))


def _duration(seconds: int) -> str:
    """A span in words: "3 minutes", "1 hour 20 minutes"."""
    return duration(seconds)


def _now() -> str:
    return timestamp(time.time())


class Health:
    """The last thing we managed to learn about the main bot."""

    def __init__(self) -> None:
        self.reachable = False
        self.bot_ready = False
        self.dashboard = "unknown"
        self.latency_ms: float | None = None
        self.status_code: int | None = None
        self.error: str | None = None
        self.checked_at = 0.0

    @property
    def state(self) -> str:
        """One of: online, starting, down."""
        if not self.reachable:
            return "down"
        if self.bot_ready and self.dashboard == "online":
            return "online"
        return "starting"


class StatusBot(discord.Client):
    def __init__(self) -> None:
        install_vr_presence()
        # Still almost nothing: no members, no presences, no reactions.
        #
        # message_content is the exception, and only when asked for.
        # It is a privileged intent -- Discord refuses the login outright
        # if the switch in the developer portal is off -- so turning it
        # on by default would break the bot for anyone who has not.
        # /status works without it; !status does not.
        intents = discord.Intents.none()
        intents.guilds = True
        if PREFIX_COMMAND_ENABLED:
            intents.message_content = True

        super().__init__(intents=intents)
        self.tree = discord.app_commands.CommandTree(self)
        self.session: aiohttp.ClientSession | None = None
        self.health = Health()
        self.components: dict = {}
        self.stats = None
        self.lookup_requests = LookupRequests()
        self._emoji_task = None
        self.consecutive_failures = 0
        self.state = "unknown"
        self.state_since = time.time()
        # Set by /wartung. While on, the panel says "planned
        # maintenance" instead of raising an alarm, and no outage
        # announcement goes out.
        self.maintenance = False
        self.maintenance_since = None
        self.maintenance_note = ""
        self.message: discord.Message | None = None
        self._task: asyncio.Task | None = None
        # Error counts are polled far less often than the health check.
        self._errors_cached = 0
        self._errors_checked = 0.0

    # ── lifecycle ────────────────────────────────────────────────

    async def start_monitoring(self) -> None:
        if self.session is None or self.session.closed:
            self.session = aiohttp.ClientSession()
        if self._task is None or self._task.done():
            self._task = asyncio.create_task(self.watch_loop())

    async def setup_hook(self) -> None:
        await self.start_monitoring()
        self.add_view(self.build_view())

        # /status works without any privileged intent, so it is always
        # registered -- it is the one that is certain to work.
        @self.tree.command(
            name="status",
            description="Check the status and refresh the panel",
        )
        async def status_command(interaction: discord.Interaction):
            # Ephemeral: the panel goes to the status channel, and the
            # confirmation is only of interest to whoever asked.
            await interaction.response.defer(ephemeral=True)

            guild = interaction.guild

            # Auf einem Partner-Server landet das Panel dort, wo der
            # Befehl kam -- der Partner hat keinen Zugriff auf unseren
            # Status-Kanal, und ein Panel im Support-Server nuetzt ihm
            # nichts. Auf dem eigenen Server bleibt alles wie gehabt.
            if guild is not None and self.is_partner_guild(guild.id) \
                    and guild.id != HOME_GUILD_ID:
                ok, note = await self.post_partner_panel(
                    interaction.channel, guild
                )
                await interaction.followup.send(note, ephemeral=True)
                return

            ok, note = await self.refresh_panel()
            await interaction.followup.send(note, ephemeral=True)

        @self.tree.command(
            name="history",
            description="Charts: availability, response time and outages",
        )
        @discord.app_commands.describe(
            hours="Chart window (1 to 168 hours, default 24)",
        )
        async def history_command(
            interaction: discord.Interaction,
            hours: int = 24,
        ):
            # Not ephemeral by default -- charts are the kind of thing
            # people want to show someone else. The live panel stays
            # where it is; this is a separate, one-off message.
            await interaction.response.defer()

            hours = max(1, min(168, hours))
            # 24 columns whatever the window: wider than that wraps on
            # a phone, which is where most people read this.
            slots = history.buckets(hours=hours, count=24)

            view = HistoryView(
                brand=BRAND,
                slots=slots,
                uptime=history.summary(),
                errors=history.error_summary(hours=hours),
                hours=hours,
                persistent=history.storage_is_persistent(),
            )
            await interaction.followup.send(view=view)

        @self.tree.command(
            name="maintenance",
            description="Enable or disable maintenance mode",
        )
        @discord.app_commands.describe(
            enabled="Show maintenance instead of outage alerts when enabled",
            reason="Shown in the panel, for example: database migration",
        )
        async def maintenance_command(
            interaction: discord.Interaction,
            enabled: bool,
            reason: str = "",
        ):
            # Only people who can manage the server. This changes what
            # every member sees, so it is not for everybody -- and the
            # status bot has no permission model of its own to lean on.
            member = interaction.user
            allowed = getattr(
                getattr(member, "guild_permissions", None), "manage_guild", False
            )
            if not allowed:
                await interaction.response.send_message(
                    "You need the Manage Server permission to do that.", ephemeral=True
                )
                return

            await interaction.response.defer(ephemeral=True)
            self.maintenance = bool(enabled)
            self.maintenance_since = time.time() if enabled else None
            self.maintenance_note = reason.strip()[:200]

            # Recorded like any other state change, so a planned window
            # does not count against uptime the way a real outage does.
            history.record("maintenance" if enabled else self.state)

            await self.publish()
            await self.set_presence()

            if enabled:
                note = "Maintenance mode is **enabled**. Outage alerts are paused."
                if self.maintenance_note:
                    note += f"\nReason: {self.maintenance_note}"
            else:
                note = "Maintenance mode is **disabled**. Normal monitoring has resumed."
            await interaction.followup.send(note, ephemeral=True)

        # Je Server einzeln registriert statt global: ein Server-Befehl
        # erscheint sofort, ein globaler kann eine hour brauchen.
        #
        # Die Partner-Server gehoeren dazu -- ohne diese Zeile gibt es
        # dort kein /status, und der ganze Rest laeuft ins Leere. Genau
        # so ein vergessener Eintrag hat in diesem Projekt schon
        # mehrfach dafuer gesorgt, dass etwas Fertiges unsichtbar blieb.
        ziele = list(dict.fromkeys(
            ([HOME_GUILD_ID] if HOME_GUILD_ID else []) + list(PARTNER_SERVER_IDS)
        ))
        for guild_id in ziele:
            guild = discord.Object(id=guild_id)
            self.tree.copy_global_to(guild=guild)
            try:
                await self.tree.sync(guild=guild)
            except discord.Forbidden:
                # Der Bot ist nicht auf dem Server oder hat dort keine
                # Befehlsrechte. Kein Grund, den Start abzubrechen.
                print(
                    f"[status] no access to guild {guild_id} — /status is "
                    "not available there."
                )
            except Exception as err:  # noqa: BLE001
                print(f"[status] could not register /status on {guild_id}: {err}")

        if PARTNER_SERVER_IDS:
            print(
                f"[status] partner servers: "
                f"{', '.join(str(g) for g in PARTNER_SERVER_IDS)}"
            )
        # Der öffentliche Webserver läuft bereits: main() startet ihn vor
        # dem Discord-Login. Dadurch bleiben /status.json und /history.json
        # selbst dann erreichbar, wenn Discord den Login verzögert oder
        # vorübergehend mit 429 ablehnt.

    async def close(self) -> None:
        tasks = [task for task in (self._task, self._emoji_task) if task]
        for task in tasks:
            task.cancel()
        if tasks:
            await asyncio.gather(*tasks, return_exceptions=True)
        if self.session and not self.session.closed:
            await self.session.close()
        await super().close()

    @staticmethod
    def report_storage() -> None:
        """
        Say at start-up where the history is going, and whether it will
        survive.

        Railway's own log line reports the *host* path of a mounted
        volume, which says nothing about where it landed inside the
        container. If the mount point is not exactly STATUS_DATA_DIR the
        bot writes into the container instead, the record is wiped on
        every deploy, and nothing anywhere mentions it -- the panel just
        quietly never shows an uptime figure.

        One line at boot is cheap and turns a silent misconfiguration
        into an obvious one.
        """
        path = history.DATA_DIR
        if os.getenv("STATUS_STORAGE_MODE") == "local":
            print(f"[status] local server storage: {path}; history survives ordinary server restarts while these files are retained")
            return
        if history.storage_is_persistent():
            print(f"[status] history is on a volume at {path} — it survives deploys")
            return

        exists = os.path.isdir(path)
        print(
            f"[status] history is NOT on a volume ({path}"
            + ("" if exists else ", which does not exist yet")
            + "). It will be wiped on the next deploy. Mount a Railway "
            f"volume at {path}, or set STATUS_DATA_DIR to where yours is."
        )

    async def load_emojis(self) -> None:
        if self._emoji_task and not self._emoji_task.done():
            return
        async def synchronize_collection():
            from emoji_sync import synchronize
            while not self.is_closed():
                try:
                    await asyncio.wait_for(synchronize(self), timeout=180)
                    return
                except asyncio.CancelledError:
                    raise
                except Exception as error:
                    print(f"[status] emoji sync deferred: {type(error).__name__}; retry in 60s")
                    await asyncio.sleep(60)
        self._emoji_task = asyncio.create_task(synchronize_collection())

    async def main_request(self, path):
        key = (os.getenv("DASHBOARD_API_KEY") or "").strip()
        if not MAIN_URL or not key or self.session is None:
            raise RuntimeError("The statistics connection is not configured yet.")
        async with self.session.get(f"{MAIN_URL}/api/v1/{path}", headers={"Authorization": f"Bearer {key}"}, timeout=REQUEST_TIMEOUT, ssl=main_ssl_context()) as response:
            try:
                payload = await response.json()
            except (ValueError, aiohttp.ContentTypeError):
                raise RuntimeError("The main bot did not return a valid statistics response.") from None
            if not isinstance(payload, dict):
                raise RuntimeError("The statistics response has an unexpected format.")
            if response.status != 200:
                detail = payload.get("detail")
                code = detail.get("code", "") if isinstance(detail, dict) else ""
                invite_url = detail.get("invite_url", "") if isinstance(detail, dict) else ""
                message = {
                    401: "The status service could not authenticate with the main bot.",
                    403: "You need the Manage Server permission in the server you are looking up.",
                    404: "The lookup service is currently unavailable.",
                    503: "The main bot is starting up. Please try again shortly.",
                }.get(response.status, "The server could not be looked up right now. Please try again later.")
                if code == "bot_not_in_guild":
                    message = "What a shame — CloudTIX isn't in this server yet. Why not invite it?"
                raise MainServiceError(response.status, message, code=code, invite_url=invite_url)
            return payload

    async def lookup_server(self, guild_id, actor_id):
        if self.session is None:
            raise MainServiceError(503, "The lookup service is starting. Please try again shortly.")
        try:
            proof = self.lookup_requests.issue(guild_id, actor_id)
        except RuntimeError as error:
            raise MainServiceError(429, str(error)) from None
        try:
            async with self.session.post(
                f"{WEBSITE_URL}/api/status/lookup", data=proof,
                headers={"Content-Type": "text/plain"},
                timeout=aiohttp.ClientTimeout(total=15), raise_for_status=False, allow_redirects=False,
            ) as response:
                payload = await response.json()
                if response.status != 200:
                    detail = payload.get("detail") if isinstance(payload, dict) else None
                    detail = detail if isinstance(detail, dict) else {}
                    raise MainServiceError(
                        response.status,
                        str(detail.get("message") or "The lookup service is unavailable. Please try again shortly."),
                        code=str(detail.get("code") or ""), invite_url=str(detail.get("invite_url") or ""),
                    )
                if not isinstance(payload, dict) or str(payload.get("id")) != str(guild_id):
                    raise ValueError("Unexpected lookup result")
                return payload
        except (aiohttp.ClientError, asyncio.TimeoutError, ValueError):
            raise MainServiceError(503, "The website lookup connection is unavailable. Please try again shortly.") from None
        finally:
            self.lookup_requests.discard(proof)

    async def on_ready(self) -> None:
        print(f"[status] logged in as {self.user}")
        await self.load_emojis()
        self.report_storage()
        if not MAIN_URL:
            print(
                "[status] Monitoring uses the website readiness proxy. "
                "Statistics and Server Lookup use the verified website connection; no MAIN_BOT_URL or DASHBOARD_API_KEY is needed here."
            )
        if not STATUS_CHANNEL_ID:
            print(
                "[status] STATUS_CHANNEL_ID is not set — the live message "
                "cannot be posted."
            )

    # ── commands ─────────────────────────────────────────────────

    async def refresh_panel(self) -> tuple[bool, str]:
        """
        Check now and rebuild the panel, wherever it belongs.

        Shared by both commands. They differ only in how the answer gets
        back to whoever asked; the work is identical, and the panel
        always lands in STATUS_CHANNEL_ID no matter which channel the
        command came from.
        """
        if not STATUS_CHANNEL_ID:
            return False, (
                "No status channel is configured (`STATUS_CHANNEL_ID`)."
            )

        channel = self.get_channel(STATUS_CHANNEL_ID)
        if channel is None:
            try:
                channel = await self.fetch_channel(STATUS_CHANNEL_ID)
            except Exception:
                return False, (
                    "I cannot access the configured status channel. Make sure "
                    "I am in the server and can view that channel."
                )

        health = await self.check()
        self.health = health

        if health.reachable:
            self.consecutive_failures = 0
        else:
            self.consecutive_failures += 1

        if self.consecutive_failures >= FAILURES_BEFORE_DOWN:
            new_state = "down"
        elif health.reachable:
            new_state = health.state
        else:
            new_state = self.state if self.state != "unknown" else "starting"

        if new_state != self.state:
            self.state = new_state
            self.state_since = time.time()

        # Posted fresh on purpose. Asking for the panel and having it
        # silently edited three thousand messages up the channel is not
        # what anybody means by "show me the status".
        old_message = self.message
        self.message = None
        await self.publish()

        if old_message is not None and self.message is not None:
            if old_message.id != self.message.id:
                try:
                    await old_message.delete()
                except Exception:
                    # An old panel left behind is untidy, not broken.
                    pass

        if self.message is None:
            return False, f"I cannot send messages in {channel.mention}."

        return True, f"Status refreshed: {self.message.jump_url}"

    async def on_message(self, message: discord.Message) -> None:
        if not PREFIX_COMMAND_ENABLED:
            return
        if message.author.bot or message.guild is None:
            return
        if HOME_GUILD_ID and message.guild.id != HOME_GUILD_ID:
            return
        if message.content.strip().lower() != f"{PREFIX}status":
            return

        ok, note = await self.refresh_panel()
        try:
            # A short reply where the command was typed, so the person
            # knows it worked even though the panel went elsewhere.
            await message.reply(note, mention_author=False,
                                delete_after=None if not ok else 15)
        except discord.Forbidden:
            pass
        except Exception as err:
            print(f"[status] could not reply to {PREFIX}status: {err}")

    # ── the check ────────────────────────────────────────────────

    async def check(self) -> Health:
        """
        Ask the main bot how it is, from outside.

        Deliberately over the public URL: that is the path a real user
        takes, so it also catches a container that is up but not
        serving.
        """
        health = Health()
        health.checked_at = time.time()

        if self.session is None:
            health.error = "Monitoring session is not ready"
            return health
        if not MAIN_URL:
            return await self.check_via_website()

        started = time.perf_counter()
        try:
            async with self.session.get(
                f"{MAIN_URL}/health", timeout=REQUEST_TIMEOUT, ssl=main_ssl_context()
            ) as response:
                health.status_code = response.status
                health.latency_ms = (time.perf_counter() - started) * 1000
                # /health answers 503 while starting, with a body that
                # still says what is going on. Reading it either way is
                # the difference between "starting" and "down".
                try:
                    payload = await response.json()
                except Exception:
                    payload = {}
                health.reachable = True
                health.bot_ready = bool(payload.get("bot_ready"))
                health.dashboard = str(payload.get("dashboard") or "unknown")
        except asyncio.TimeoutError:
            health.error = "Request timed out"
        except aiohttp.ClientError as err:
            health.error = type(err).__name__
        except Exception as err:  # noqa: BLE001 - a watcher must not die
            health.error = f"{type(err).__name__}: {err}"

        self.stats = None
        if health.reachable:
            try:
                self.stats = await self.main_request("bot/status-report")
            except Exception:
                pass
        return health

    async def check_via_website(self) -> Health:
        """Use the public, credential-free readiness proxy if no direct host is set."""
        health = Health()
        health.checked_at = time.time()
        health.proxy_components = {}
        self.stats = None
        stats_task = asyncio.create_task(self.website_metrics())
        started = time.perf_counter()
        try:
            async with self.session.get(f"{WEBSITE_URL}/api/health?backend=1", timeout=REQUEST_TIMEOUT) as response:
                value = await response.json()
                required = ("backend_reachable", "backend_ready", "backend_authenticated")
                if not all(isinstance(value.get(key), bool) for key in required):
                    raise ValueError("Readiness response is incomplete")
                checked = time.time()
                reachable = value["backend_reachable"]
                health.reachable = reachable
                health.bot_ready = value["backend_ready"]
                health.dashboard = "online"
                health.status_code = response.status
                health.latency_ms = round((time.perf_counter() - started) * 1000)
                health.proxy_components = {
                    "website": {"state": "operational", "checked_at": checked},
                    "server": {"state": "operational" if reachable else "down", "checked_at": checked},
                    "api": {"state": "operational" if value["backend_authenticated"] else "degraded" if reachable else "down", "checked_at": checked},
                    "bot": {"state": "operational" if value["backend_ready"] else "degraded" if reachable else "unknown", "checked_at": checked},
                }
        except Exception as err:
            health.error = type(err).__name__
            health.proxy_components = {"website": {"state": "down", "checked_at": time.time()}}
        finally:
            try:
                self.stats = await stats_task
            finally:
                if not stats_task.done():
                    stats_task.cancel()
                    await asyncio.gather(stats_task, return_exceptions=True)
        return health

    async def website_metrics(self) -> dict | None:
        """Read real aggregate metrics via the website's authenticated backend link."""
        try:
            async with self.session.get(f"{WEBSITE_URL}/api/status/metrics", timeout=REQUEST_TIMEOUT) as response:
                value = await response.json()
                metrics = value.get("metrics")
                if response.status != 200 or not isinstance(metrics, dict):
                    return None
                fields = ("servers", "users", "shards", "actions", "discord_latency_ms", "cpu_threads",
                          "memory_mb", "uptime_seconds", "accounts", "panel_actions", "captured_at")
                return {key: number for key in fields if isinstance(number := metrics.get(key), (int, float))
                        and not isinstance(number, bool) and math.isfinite(number) and number >= 0}
        except Exception:
            return None

    async def check_components(self, health: Health) -> dict:
        """Keep host transport, website, API authentication and Discord distinct."""
        checked_at = time.time()
        if hasattr(health, "proxy_components"):
            components = health.proxy_components
            if self.maintenance:
                components = {name: {**value, "state": "maintenance" if name != "website" else value["state"]} for name, value in components.items()}
            return components
        components = {
            "server": {"state": "unknown" if not MAIN_URL else "operational" if health.reachable else "down", "checked_at": health.checked_at, "latency_ms": health.latency_ms},
            "bot": {"state": "unknown" if not health.reachable else "operational" if health.bot_ready else "degraded", "checked_at": health.checked_at},
            "api": {"state": "operational" if self.stats is not None else "degraded" if health.reachable and os.getenv("DASHBOARD_API_KEY") else "unknown", "checked_at": checked_at},
            "website": {"state": "unknown", "checked_at": checked_at},
        }
        if self.session is not None and WEBSITE_URL:
            started = time.perf_counter()
            try:
                async with self.session.get(f"{WEBSITE_URL}/api/health", timeout=aiohttp.ClientTimeout(total=5)) as response:
                    try:
                        payload = await response.json()
                    except (ValueError, aiohttp.ContentTypeError):
                        payload = {}
                    components["website"] = {"state": "operational" if response.status == 200 and payload.get("status") == "ok" else "degraded", "checked_at": time.time(), "latency_ms": round((time.perf_counter() - started) * 1000)}
            except Exception:
                components["website"] = {"state": "down", "checked_at": time.time()}
        if self.maintenance:
            for component in ("server", "api", "bot"):
                components[component]["state"] = "maintenance"
        return components

    # ── the message ──────────────────────────────────────────────

    def build_view(self, partner_server: str = "") -> discord.ui.LayoutView:
        from view import StatusView

        return StatusView(
            brand=BRAND,
            state=self.state,
            health=self.health,
            since=self.maintenance_since if self.maintenance_since and self.maintenance else self.state_since,
            website=WEBSITE_URL,
            uptime=history.summary(),
            maintenance=self.maintenance,
            maintenance_note=self.maintenance_note,
            partner_server=partner_server,
            stats=self.stats,
            lookup=self.lookup_server,
            banner=f"{WEBSITE_URL}/banner_cloudtix_nur_wolken_weiss.gif",
        )

    # ── Panels auf Partner-Servern ───────────────────────────────

    def is_partner_guild(self, guild_id: int | None) -> bool:
        """Darf dieser Server ein eigenes Panel haben?"""
        return bool(guild_id) and int(guild_id) in PARTNER_SERVER_IDS

    async def post_partner_panel(
        self, channel: discord.abc.Messageable, guild: discord.Guild
    ) -> tuple[bool, str]:
        """Ein Panel in den Kanal setzen, in dem der Befehl kam.

        Anders als beim Support-Server landet es **hier** und nicht in
        STATUS_CHANNEL_ID -- das ist der ganze Sinn der Sache: der
        Partner hat keinen Zugriff auf unseren Kanal.

        Ein bereits vorhandenes Panel in demselben Kanal wird ersetzt,
        nicht ergaenzt. Sonst sammeln sich bei jedem Aufruf weitere an,
        und alle bis auf eins waeren tot.
        """
        # Erst pruefen, ob dort schon eins haengt.
        vorher = None
        for eintrag in history.all_panels():
            if eintrag["channel_id"] == channel.id:
                vorher = eintrag
                break

        try:
            neu = await channel.send(view=self.build_view(partner_server=guild.name))
        except discord.Forbidden:
            return False, "I cannot send messages in this channel."
        except Exception as err:  # noqa: BLE001
            return False, f"The panel could not be sent: {err}"

        history.remember_panel(guild.id, channel.id, neu.id)

        # Das alte weg -- erst jetzt, wenn das neue wirklich steht.
        if vorher is not None and vorher["message_id"] != neu.id:
            try:
                alt = await channel.fetch_message(vorher["message_id"])
                await alt.delete()
            except discord.NotFound:
                pass
            except Exception as err:  # noqa: BLE001
                print(f"[status] could not remove the old partner panel: {err}")

        return True, f"Status panel posted: {neu.jump_url}"

    async def refresh_partner_panels(self) -> None:
        """Alle Partner-Panels nachfuehren -- live, wie das eigene.

        Laeuft in derselben Runde wie die eigene Aktualisierung. Ein
        Panel, das nicht mehr erreichbar ist (Kanal geloescht, Bot
        rausgeworfen, Nachricht entfernt), wird vergessen statt bei
        jeder Runde erneut zu scheitern.
        """
        for eintrag in history.all_panels():
            guild = self.get_guild(eintrag["guild_id"])

            # Der Server hat den Partner-Status verloren: Panel weg.
            if not self.is_partner_guild(eintrag["guild_id"]):
                history.forget_panel(eintrag["channel_id"])
                continue

            channel = self.get_channel(eintrag["channel_id"])
            if channel is None:
                try:
                    channel = await self.fetch_channel(eintrag["channel_id"])
                except discord.NotFound:
                    history.forget_panel(eintrag["channel_id"])
                    continue
                except Exception:
                    # Vielleicht nur ein Aussetzer -- nicht vergessen.
                    continue

            name = guild.name if guild is not None else ""
            try:
                message = await channel.fetch_message(eintrag["message_id"])
                await message.edit(view=self.build_view(partner_server=name))
            except discord.NotFound:
                # Jemand hat das Panel geloescht. Kein neues aufdraengen:
                # wer es zurueck will, tippt /status.
                history.forget_panel(eintrag["channel_id"])
            except discord.Forbidden:
                history.forget_panel(eintrag["channel_id"])
                print(
                    f"[status] lost access to the panel in "
                    f"{eintrag['channel_id']} — forgotten."
                )
            except Exception as err:  # noqa: BLE001
                print(f"[status] could not refresh a partner panel: {err}")

    async def find_message(self) -> None:
        """
        Reuse the message from the last run instead of posting a new one.

        Without this every restart leaves another status message behind
        and the channel turns into a list of dead ones.
        """
        if not STATUS_CHANNEL_ID:
            return
        channel = self.get_channel(STATUS_CHANNEL_ID)
        if channel is None:
            try:
                channel = await self.fetch_channel(STATUS_CHANNEL_ID)
            except Exception as err:
                print(f"[status] cannot see the status channel: {err}")
                return

        guild = getattr(channel, "guild", None)
        if guild is not None and HOME_GUILD_ID and guild.id != HOME_GUILD_ID:
            print(
                f"[status] the status channel is on guild {guild.id}, not "
                f"{HOME_GUILD_ID}. Refusing to post there."
            )
            return

        # Das neueste eigene Panel weiterverwenden -- und jedes aeltere
        # wegraeumen.
        #
        # Vorher wurde beim ersten Treffer abgebrochen. Lagen schon zwei
        # tote Panels im Kanal (etwa nach einem Absturz mitten im
        # Senden), blieb das zweite fuer immer stehen: gefunden wurde
        # nur eins, geloescht wurde keins. Genau das hat der Nutzer
        # gemeldet.
        #
        # `history` liefert das Neueste zuerst, deshalb ist der erste
        # Treffer der richtige zum Behalten.
        veraltet: list[discord.Message] = []
        try:
            async for message in channel.history(limit=50):
                if message.author.id != self.user.id:
                    continue
                # Only recycle live panels. Incident cards and changelogs
                # are history and must survive restarts.
                pending = list(message.components)
                is_panel = False
                while pending:
                    component = pending.pop()
                    if getattr(component, "custom_id", None) == "cloudtix:status:server-lookup":
                        is_panel = True
                        break
                    pending.extend(getattr(component, "children", []))
                if not is_panel:
                    continue
                if self.message is None:
                    self.message = message
                else:
                    veraltet.append(message)
        except discord.Forbidden:
            print("[status] no permission to read the status channel history.")
            return
        except Exception as err:
            print(f"[status] could not look for an old message: {err}")
            return

        for leiche in veraltet:
            try:
                await leiche.delete()
            except discord.NotFound:
                pass
            except discord.Forbidden:
                print("[status] not allowed to delete an old panel.")
                break
            except Exception as err:
                print(f"[status] could not delete an old panel: {err}")

        if veraltet:
            print(f"[status] removed {len(veraltet)} stale panel(s).")

    async def publish(self) -> None:
        """
        Das Panel auf den neuesten Stand bringen.

        Bevorzugt wird bearbeitet. Geht das nicht, wird neu gesendet --
        und **die alte Nachricht muss dann weg**. Genau daran hing der
        gemeldete Fehler: "manchmal kommt ein neues Panel, das alte
        bleibt stehen".

        Das "manchmal" war ein fehlgeschlagenes `edit()`. Discord
        antwortet gelegentlich mit 500, oder die Verbindung bricht
        mitten im Aufruf weg. Der Code setzte dann `self.message = None`
        und sendete direkt darunter neu -- die alte Nachricht kannte
        danach niemand mehr. `refresh_panel()` raeumt zwar auf, aber es
        vergleicht nur seinen eigenen Merker mit dem Ergebnis; die
        zwischendurch verlorene Nachricht taucht dort nicht auf. Und der
        Hintergrundlauf ruft `refresh_panel()` gar nicht.

        Deshalb wird die verwaiste Nachricht hier geloescht, unmittelbar
        wo sie verloren geht -- nicht in einem Aufrufer, der es
        vielleicht tut.
        """
        if not STATUS_CHANNEL_ID:
            return

        view = self.build_view()

        # Was beim Bearbeiten verloren ging und noch im Kanal steht.
        verwaist: discord.Message | None = None

        if self.message is not None:
            try:
                await self.message.edit(view=view)
                return
            except discord.NotFound:
                # Schon weg -- nichts zu loeschen.
                self.message = None
            except discord.Forbidden:
                print("[status] not allowed to edit the status message.")
                return
            except Exception as err:
                print(f"[status] editing failed: {err}")
                # Sie existiert vermutlich noch. Merken, damit sie nach
                # dem Neusenden verschwindet.
                verwaist = self.message
                self.message = None

        channel = self.get_channel(STATUS_CHANNEL_ID)
        if channel is None:
            return
        try:
            self.message = await channel.send(view=view)
        except discord.Forbidden:
            print("[status] not allowed to post in the status channel.")
            return
        except Exception as err:
            print(f"[status] posting failed: {err}")
            return

        if verwaist is not None and verwaist.id != self.message.id:
            try:
                await verwaist.delete()
            except discord.NotFound:
                pass
            except Exception as err:
                # Ein liegengebliebenes Panel ist unschoen, kein Ausfall.
                print(f"[status] could not remove the stale panel: {err}")

    # ── the loop ─────────────────────────────────────────────────

    async def watch_loop(self) -> None:
        """
        The polling loop.

        Not called `loop`: discord.Client assigns the running event loop
        to `self.loop` during start-up, which replaces any method of
        that name. Calling it then raises
        "'_UnixSelectorEventLoop' object is not callable" -- which is
        exactly what happened on the first deploy.
        """
        panels_ready = False
        while not self.is_closed():
            try:
                health = await self.check()

                if health.reachable:
                    self.consecutive_failures = 0
                else:
                    self.consecutive_failures += 1

                self.health = health
                self.components = await self.check_components(health)
                await asyncio.to_thread(component_history.record, self.components)

                # A single miss is not an outage. Only call it down once
                # it has failed several times in a row, or a deploy of
                # the main service would read as a crash every time.
                if hasattr(health, "proxy_components") and "server" not in health.proxy_components:
                    new_state = "unknown"
                elif self.consecutive_failures >= FAILURES_BEFORE_DOWN:
                    new_state = "down"
                elif health.reachable:
                    new_state = health.state
                else:
                    new_state = self.state if self.state != "unknown" else "starting"

                if new_state != self.state:
                    print(f"[status] {self.state} -> {new_state}")
                    previous, previous_since = self.state, self.state_since
                    self.state = new_state
                    self.state_since = time.time()

                    # Written on change only. One row per poll would be
                    # 2,880 a day to record that nothing happened.
                    history.record(new_state, self.state_since)

                    if self.is_ready():
                        await self.announce(previous, new_state, previous_since)

                # A latency sample for the charts. Written on every
                # poll, but history.sample() only keeps one every few
                # minutes -- the caller does not have to track that,
                # because getting it wrong in one place would quietly
                # fill the database.
                if MAIN_URL or "server" in self.components:
                    history.sample(
                        health.latency_ms,
                        health.reachable,
                        errors=await self.command_errors(),
                    )

                if not self.is_ready():
                    await asyncio.sleep(POLL_SECONDS)
                    continue
                if not panels_ready:
                    await self.find_message()
                    panels_ready = True
                await self.publish()
                # Die Partner-Panels laufen im selben Takt mit -- der
                # Nutzer hat ausdruecklich "auch live aktualisieren"
                # verlangt. Ein eigener Timer waere eine zweite Stelle,
                # die man beim naechsten Umbau vergisst.
                await self.refresh_partner_panels()
                await self.set_presence()
            except asyncio.CancelledError:
                raise
            except Exception as err:  # noqa: BLE001
                # The watcher staying up matters more than any one pass.
                print(f"[status] poll failed: {type(err).__name__}: {err}")

            await asyncio.sleep(POLL_SECONDS)

    async def announce(self, previous: str, now: str, since: float) -> None:
        """
        Say something when the state changes for the worse or the better.

        Only two transitions are worth a message: into an outage, and
        out of one. Everything else -- online to starting during a
        deploy, starting to online afterwards -- is normal and would
        train people to ignore the channel.

        Silent during maintenance: an announced restart that announces
        itself again is noise, and the ping would wake somebody for a
        thing they scheduled.
        """
        if self.maintenance:
            return
        if not STATUS_CHANNEL_ID:
            return

        # "unknown -> down" happens when the watcher itself starts up
        # while the main bot is already down. Worth announcing. But
        # "unknown -> online" is just this service booting.
        if now != "down" and not (previous == "down" and now in ("online", "starting")):
            return

        channel = self.get_channel(STATUS_CHANNEL_ID)
        if channel is None:
            try:
                channel = await self.fetch_channel(STATUS_CHANNEL_ID)
            except Exception:  # noqa: BLE001
                return

        content, mentions = self.alert_mention()
        view = IncidentView(
            brand=BRAND, state=now, health=self.health,
            occurred_at=self.state_since, since=since,
            poll_seconds=POLL_SECONDS, failures=self.consecutive_failures,
            website=WEBSITE_URL,
            banner=f"{WEBSITE_URL}/banner_cloudtix_nur_wolken_weiss.gif",
            mention=content,
        )
        try:
            await channel.send(
                view=view,
                allowed_mentions=mentions,
            )
        except discord.Forbidden:
            print("[status] not allowed to post the outage notice.")
        except Exception as err:  # noqa: BLE001
            print(f"[status] could not announce: {err}")

    @staticmethod
    def alert_mention() -> tuple[str, discord.AllowedMentions]:
        """
        The ping, and permission for exactly that ping and nothing else.

        AllowedMentions is set explicitly rather than left to default:
        the announcement text is built here, but a future edit that puts
        a user name in it must not turn into an accidental ping.
        """
        if not ALERT_ROLE_ID:
            return "", discord.AllowedMentions.none()

        if ALERT_ROLE_ID.lower() == "everyone":
            return "@everyone", discord.AllowedMentions(
                everyone=True, roles=False, users=False
            )

        if ALERT_ROLE_ID.isdigit():
            return f"<@&{ALERT_ROLE_ID}>", discord.AllowedMentions(
                everyone=False,
                roles=[discord.Object(id=int(ALERT_ROLE_ID))],
                users=False,
            )

        print(
            f"[status] STATUS_ALERT_ROLE_ID={ALERT_ROLE_ID!r} is neither a "
            "role id nor 'everyone' — announcing without a ping."
        )
        return "", discord.AllowedMentions.none()

    async def command_errors(self) -> int:
        """
        How many failed commands the main bot has counted.

        Read from /admin/metrics, which needs the shared key -- the
        status service already has it for the send endpoint. Returns 0
        when it cannot be read, which is the honest default: an
        unreachable bot reports no errors because we cannot ask, not
        because there were none, and the chart says "no data" for
        that slot anyway.

        Cached briefly. The poll runs every 30 seconds and this figure
        does not need to be that fresh; hammering the main bot's admin
        API from a watcher would be its own small problem.
        """
        import time as _time

        now = _time.time()
        if now - self._errors_checked < 300:
            return self._errors_cached

        self._errors_checked = now

        key = (os.getenv("DASHBOARD_API_KEY") or "").strip()
        if not MAIN_URL or not key or self.session is None:
            return 0

        try:
            async with self.session.get(
                f"{MAIN_URL}/api/v1/admin/metrics",
                headers={"Authorization": f"Bearer {key}"},
                timeout=REQUEST_TIMEOUT,
                ssl=main_ssl_context(),
            ) as response:
                if response.status != 200:
                    # 403 means the feature flag is off, which is a
                    # choice rather than a fault. Not worth logging on
                    # every poll.
                    return 0
                payload = await response.json()
        except Exception:  # noqa: BLE001
            return 0

        errors = payload.get("command_errors") or {}
        try:
            self._errors_cached = sum(int(v) for v in errors.values())
        except Exception:  # noqa: BLE001
            self._errors_cached = 0
        return self._errors_cached

    async def set_presence(self) -> None:
        label = {
            "online": f"{BRAND}: all systems operational",
            "starting": f"{BRAND}: starting up",
            "down": f"{BRAND}: service disruption",
            "unknown": "checking…",
        }.get(self.state, "checking…")

        status = {
            "online": discord.Status.online,
            "starting": discord.Status.idle,
            "down": discord.Status.dnd,
        }.get(self.state, discord.Status.idle)

        try:
            await self.change_presence(
                status=status,
                activity=discord.CustomActivity(name=label[:128]),
            )
        except Exception:
            pass


# ══════════════════════════════════════════════════════════════════════
#  A tiny HTTP endpoint, so the dashboard can post through this bot
# ══════════════════════════════════════════════════════════════════════
#
# The point of the whole service is that it is still running when the
# main bot is not. A changelog that can only be sent through the main
# bot is useless in exactly the situation you need it -- "the bot is
# down" is the one announcement that cannot go out via the bot that is
# down.
#
# So this serves one route, guarded by the same shared key the dashboard
# already uses. It sends and does nothing else: no reads, no config, no
# database.

async def start_web(bot: "StatusBot") -> "aiohttp.web.AppRunner":
    from aiohttp import web

    key = (os.getenv("DASHBOARD_API_KEY") or "").strip()

    async def handle_send(request):
        if not key:
            return web.json_response(
                {"detail": "No API key is configured for this service."},
                status=503,
            )
        if request.headers.get("X-API-Key", "") != key:
            return web.json_response({"detail": "Not authorized."}, status=401)

        try:
            data = await request.json()
        except Exception:
            return web.json_response({"detail": "Invalid JSON."}, status=400)

        channel_id = str(data.get("channel_id") or "")
        if not channel_id.isdigit():
            return web.json_response(
                {"detail": "Please specify a channel."}, status=400
            )

        channel = bot.get_channel(int(channel_id))
        if channel is None:
            try:
                channel = await bot.fetch_channel(int(channel_id))
            except Exception:
                return web.json_response(
                    {"detail": "I cannot access this channel. Is the "
                               "status bot in the server?"},
                    status=404,
                )

        guild = getattr(channel, "guild", None)
        # Scoped to the support server on purpose. This endpoint posts
        # as a bot with no per-guild permission model behind it, so it
        # must not become a way to post anywhere it happens to be.
        if HOME_GUILD_ID and (guild is None or guild.id != HOME_GUILD_ID):
            return web.json_response(
                {"detail": "This bot may only post in the support server."},
                status=403,
            )

        try:
            from message_builder import build, validate
        except ImportError:
            return web.json_response(
                {"detail": "The message builder is unavailable in this service."},
                status=500,
            )

        problems = validate(data)
        if problems:
            return web.json_response({"detail": f"Invalid message configuration ({len(problems)} validation issues). Check the message fields and Discord component limits."}, status=400)

        kwargs = build(data)
        if not data.get("allow_mentions"):
            kwargs["allowed_mentions"] = discord.AllowedMentions.none()

        try:
            message = await channel.send(**kwargs)
        except discord.Forbidden:
            return web.json_response(
                {"detail": f"I cannot send messages in #{channel.name}."},
                status=403,
            )
        except discord.HTTPException as err:
            return web.json_response(
                {"detail": f"Discord rejected the message: {err}"}, status=400
            )

        return web.json_response({
            "status": "success",
            "result": f"Sent as {bot.user.name} in #{channel.name}.",
            "message_id": str(message.id),
            "url": message.jump_url,
        })

    async def handle_health(_request):
        return web.json_response({
            "status": "ok",
            "watching": MAIN_URL or None,
            "main_state": bot.state,
        })

    async def handle_public_status(_request):
        """
        The same figures the panel shows, as JSON, for the website.

        No key: it is the one endpoint that has to work for somebody who
        is not on the Discord server -- and, more to the point, when
        Discord itself is the thing that is broken. It exposes nothing
        that is not already visible in a public channel.

        CORS is open for the same reason. A status page nobody can read
        is not a status page.
        """
        health = bot.health
        return web.json_response(
            {
                "state": "maintenance" if bot.maintenance else bot.state,
                "since": int(bot.state_since),
                "maintenance": bot.maintenance,
                "maintenance_note": bot.maintenance_note,
                "brand": BRAND,
                "components": getattr(bot, "components", {}),
                "main": {
                    "reachable": health.reachable,
                    "bot_ready": health.bot_ready,
                    "dashboard": health.dashboard,
                    "latency_ms": (
                        round(health.latency_ms) if health.latency_ms else None
                    ),
                    "status_code": health.status_code,
                    "error": health.error,
                    "checked_at": int(health.checked_at or 0),
                },
                "uptime": history.summary(),
                # Wie lange schon aufgezeichnet wird. Ohne diese Angabe
                # kann die Website einen leeren 30-days-Graphen nicht
                # von einer Stoerung unterscheiden.
                "history_persistent": history.storage_is_persistent(),
                "storage_mode": os.getenv("STATUS_STORAGE_MODE", "volume"),
            },
            headers={
                "Access-Control-Allow-Origin": "*",
                "Cache-Control": "public, max-age=15",
            },
        )

    async def handle_public_history(request):
        """
        Der History als JSON, fuer die Graphen auf der Website.

        Getrennt von ``status.json``: der Zustand wird alle 30 seconds
        geholt, der History nur beim Wechsel des Zeitraums. Beides in
        eine Antwort zu packen hiesse, bei jeder Aktualisierung ein
        paar hundert Messpunkte mitzuschicken, die sich nicht geaendert
        haben.

        Ohne Schluessel, aus demselben Grund wie ``status.json``: eine
        Status page, die niemand lesen kann, ist keine.
        """
        try:
            hours = int(request.query.get("hours", "24"))
        except (TypeError, ValueError):
            hours = 24
        # Nicht mehr als aufbewahrt wird -- sonst zeichnet die Website
        # eine Achse ueber Wochen, die es nie gab.
        hours = max(1, min(hours, history.KEEP_DAYS * 24))

        # Bei 24 hours eine Saeule je hour, bei laengeren Zeitraeumen
        # nicht mehr: 30 days waeren 720 Saeulen auf einem Handybildschirm.
        count = 24 if hours <= 24 else (28 if hours <= 24 * 7 else 30)

        return web.json_response(
            {
                "hours": hours,
                "components": await asyncio.to_thread(component_history.daily, max(1, (hours + 23) // 24)),
                "slots": history.buckets(hours=hours, count=count),
                "uptime": history.summary(),
                "errors": history.error_summary(hours=hours),
                "persistent": history.storage_is_persistent(),
                "storage_mode": os.getenv("STATUS_STORAGE_MODE", "volume"),
                "keep_days": history.KEEP_DAYS,
            },
            headers={
                "Access-Control-Allow-Origin": "*",
                # Etwas laenger als der Zustand: der History aendert
                # sich hoechstens im Takt der Messungen.
                "Cache-Control": "public, max-age=60",
            },
        )

    async def handle_lookup_request(request):
        # The random capability is issued only inside a real Discord interaction.
        # Single-use consumption binds the website to that actor and target.
        proof = bot.lookup_requests.consume(request.match_info["proof"])
        return web.json_response(proof or {"detail": "Lookup request expired"},
                                 status=200 if proof else 404,
                                 headers={"Cache-Control": "no-store"})

    tls_context = server_context()
    app = web.Application()
    if tls_context and os.getenv("STATUS_PUBLIC_URL"):
        async def certificate_lifecycle(_app):
            async def renew_certificates():
                while True:
                    await asyncio.sleep(12 * 3600)
                    try:
                        files = await asyncio.to_thread(prepare_local_tls, Path(history.DATA_DIR), os.environ["STATUS_PUBLIC_URL"])
                        tls_context.load_cert_chain(files["certificate"], files["key"])
                    except Exception as err:
                        print(f"[status] TLS renewal will retry ({type(err).__name__})")
            task = asyncio.create_task(renew_certificates())
            yield
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)
        app.cleanup_ctx.append(certificate_lifecycle)
    app.router.add_post("/send", handle_send)
    app.router.add_get("/health", handle_health)
    app.router.add_get("/status.json", handle_public_status)
    app.router.add_get("/history.json", handle_public_history)
    app.router.add_post("/lookup-request/{proof}", handle_lookup_request)

    runner = web.AppRunner(app)
    await runner.setup()
    port = int(os.getenv("PORT") or 8080)
    site = web.TCPSite(runner, "0.0.0.0", port, ssl_context=tls_context)
    await site.start()
    print(f"[status] send endpoint listening on {port}")
    return runner


async def run_service() -> int:
    """Webserver und Discord-Verbindung mit getrennten Lebenszyklen.

    Früher wurde der HTTP-Server erst in ``setup_hook`` gestartet. Fehlte der
    Token oder blockierte Discord den Login mit 429, beendete sich der Prozess
    mit Code 0. Railway zeigte dann dauerhaft 502 und die Website konnte auch
    den bereits gespeicherten History nicht mehr lesen.

    Der öffentliche Server startet jetzt zuerst. Ein Discord-Problem darf die
    Status- und Historysendpunkte nicht mit abschalten.
    """
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    bot = StatusBot()

    try:
        await bot.start_monitoring()
        runner = await start_web(bot)
    except Exception as err:  # noqa: BLE001
        print(f"[status] public web server failed to start: {type(err).__name__}")
        await bot.close()
        return 1

    try:
        if not TOKEN:
            print(
                "[status] STATUS_BOT_TOKEN is not set. The public status API "
                "and monitoring remain online; Discord messages are disabled."
            )
            await asyncio.Event().wait()
            return 0

        while True:
            try:
                await bot.start(TOKEN, reconnect=True)
                return 0
            except discord.LoginFailure:
                # Die Konfiguration lässt sich ohne Redeploy nicht ändern. API und
                # vorhandener History bleiben trotzdem erreichbar statt 502 zu
                # liefern.
                print("[status] Discord refused the token; public API stays online.")
                await asyncio.sleep(300)
            except discord.HTTPException as err:
                if err.status != 429:
                    raise
                wait = _retry_after(err)
                print(
                    f"[status] Discord is rate limiting the login (429). "
                    f"Public API stays online; retrying in {int(wait)}s."
                )
                await asyncio.sleep(wait)
            except asyncio.CancelledError:
                raise
            except Exception as err:  # noqa: BLE001
                print(
                    f"[status] Discord connection failed: {type(err).__name__}: "
                    f"{err}; public API stays online, retrying in 60s."
                )
                await asyncio.sleep(60)
    finally:
        if runner is not None:
            await runner.cleanup()
        await bot.close()


def main() -> int:
    try:
        return asyncio.run(run_service())
    except KeyboardInterrupt:
        return 0


if __name__ == "__main__":
    raise SystemExit(main())
