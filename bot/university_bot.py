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

import os
import sys
import json
import subprocess
if os.getenv("CLOUDTIX_HOSTING_PROFILE") == "wispbyte":
    from hosted_lifecycle import track_sqlite_connections
    _close_hosted_storage = track_sqlite_connections()
# Install before custom-worker supervision or any cog can open a database.
# The pre-start command has already completed the atomic first import.
from database.runtime import install_if_enabled
install_if_enabled()
# os.system("")

import asyncio
import logging
import traceback
from threading import Thread
from datetime import datetime
import random
import time

# Hosted credentials never appear in argv, logs or persisted environment files.
if os.getenv("CUSTOM_BOT_WORKER") == "true":
    os.environ["TOKEN"] = json.loads(sys.stdin.readline(2048))["token"]
    _custom_parent_pid = os.getppid()

    def _watch_custom_parent():
        import sqlite3
        while os.getppid() == _custom_parent_pid:
            time.sleep(2)
            try:
                with sqlite3.connect("file:db/custom_bots.db?mode=ro", uri=True, timeout=.5) as db:
                    row = db.execute("SELECT runtime_id FROM custom_bots WHERE guild_id=?", (os.environ["CUSTOM_BOT_GUILD_ID"],)).fetchone()
                if not row or row[0] != os.environ["CUSTOM_BOT_RUNTIME_ID"]:
                    os._exit(0)
            except Exception:
                # Also survive a transient PostgreSQL outage; the parent-PID
                # watchdog must keep running even if its lease query fails.
                pass
        os._exit(0)  # Also covers a parent exit during emoji synchronization.

    Thread(target=_watch_custom_parent, daemon=True).start()

import aiohttp
import aiosqlite
import discord
from discord import Spotify
from discord.ext import commands, tasks

# Create db/, jsondb/ and the JSON files before anything else runs, because
# utils.Tools opens db/prefix.db at import time.
#
# This is loaded straight from its file rather than with `import
# utils.bootstrap`. Importing the submodule would execute utils/__init__.py,
# which imports Tools -> core -> back into utils, and that circular chain
# fails while utils is still half-initialised.
def _load_standalone(name: str):
    """Load one module straight from its file, without touching utils/."""
    import importlib.util
    import os

    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "utils", f"{name}.py")
    spec = importlib.util.spec_from_file_location(f"_{name}", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


# Storage first, bootstrap second, and the order matters: bootstrap
# creates db/ and jsondb/ if they are missing, so if it ran first it
# would create them in the image and storage would then have to move
# directories that were made a moment earlier.
def _prepare_storage():
    storage = _load_standalone("storage")
    if storage.is_persistent():
        for line in storage.prepare():
            print(f"[storage] {line}")
        print(f"[storage] data lives in {storage.data_dir()}")
        from database.runtime import enabled as authoritative_postgres
        if authoritative_postgres():
            print("[storage] PostgreSQL ist verbindlicher Datenbankspeicher; lokale Datenbankdateien sind Caches.")
        elif not storage.looks_mounted():
            print(
                "[storage] WARNING: DATA_DIR is set but nothing is mounted "
                "there. Kein separater Mount erkannt; ohne PostgreSQL muss "
                "der Hoster die lokalen Dateien dauerhaft bereitstellen. "
                f"Speicherpfad: {storage.data_dir()}."
            )
    else:
        print(
            "[storage] DATA_DIR is not set — the databases sit next to the "
            "code and will be lost on the next deploy."
        )


def _run_bootstrap():
    _load_standalone("bootstrap")


_prepare_storage()
_run_bootstrap()

# Resolve real application-emoji IDs before imports copy constants into cogs.
# The deployed bot already has TOKEN; no dashboard or user token is involved.
from dotenv import load_dotenv
load_dotenv()
try:
    asyncio.run(_load_standalone("application_emojis").sync_from_token(os.getenv("TOKEN", "")))
except Exception as emoji_error:
    # Emoji availability must never prevent the bot itself from starting.
    logging.warning("CloudTIX emoji synchronization unavailable (%s); using available fallbacks",
                    type(emoji_error).__name__)

from core import Context
from core.Cog import Cog
from core.universitybot import universitybot
from utils.Tools import *
from utils.config import *
from utils.emoji import SUCCESS, ERROR, TICK, CROSS, REACTION_TEST_EMOJIS
from utils.sync_emojis import run_sync

import cogs


os.environ["JISHAKU_NO_DM_TRACEBACK"] = "False"
os.environ["JISHAKU_HIDE"] = "True"
os.environ["JISHAKU_NO_UNDERSCORE"] = "True"
os.environ["JISHAKU_FORCE_PAGINATOR"] = "True"

from dotenv import load_dotenv
load_dotenv()
TOKEN = os.getenv("TOKEN")

# --- Configuration ---
# These used to be hardcoded channel IDs pointing at somebody else's server,
# which silently did nothing on every other deployment. They now come from
# utils/bot_settings.py and are editable in the dashboard; an environment
# variable of the same name still takes precedence.
from utils import bot_settings


def _stats_channels() -> tuple[int, int]:
    return (
        bot_settings.get_int("stats_server_channel"),
        bot_settings.get_int("stats_user_channel"),
    )


def _guild_log_channel() -> int:
    return bot_settings.get_int("guild_log_channel")


client = universitybot()
tree = client.tree

# --- Background Task for Stats ---
async def update_stats():
    """A background task to update server and user stats in channel names."""
    await client.wait_until_ready()
    await bot_settings.load()

    while not client.is_closed():
        interval = max(60, bot_settings.get_int("stats_interval", 600))
        try:
            server_channel_id, user_channel_id = _stats_channels()

            # Nothing configured yet — skip quietly instead of spamming errors.
            if server_channel_id or user_channel_id:
                fleet = client._connection.guilds
                servers = len(fleet)
                users = sum(
                    guild.member_count for guild in fleet
                    if guild.member_count is not None
                )

                server_channel = client.get_channel(server_channel_id) if server_channel_id else None
                user_channel = client.get_channel(user_channel_id) if user_channel_id else None

                from utils import server_stats_store
                from utils.discord_updates import rename_counter
                for channel, wanted in ((server_channel, f"Servers: {servers}"), (user_channel, f"Users: {users}")):
                    if channel is None:
                        continue
                    stats_cog=client.get_cog('ServerStats')
                    if stats_cog is not None and isinstance(channel,discord.VoiceChannel):
                        await stats_cog._protect_counter(channel)
                    if channel.name == wanted:continue
                    # The configurable statistics feature owns its channel's
                    # label. The legacy global counter must not rename it back.
                    if await server_stats_store.manages_counter(channel.guild.id, channel.id):
                        continue
                    await rename_counter(channel, wanted, reason="Globale Bot-Statistik aktualisiert")

        except Exception as e:
            print(f"Error updating stats: {e}")

        await asyncio.sleep(interval)

# Ob die Slash-Befehle in diesem Prozess schon angemeldet wurden.
#
# `on_ready` feuert bei jedem Reconnect, Discord erlaubt aber nur
# wenige globale Command-Syncs pro Tag. Ohne diesen Riegel laeuft ein
# Bot mit wackliger Verbindung ins Rate-Limit -- und hat dann gar keine
# Slash-Befehle mehr.
_COMMANDS_SYNCED = False


# --- Event Handlers ---
@client.event
async def on_ready():
    await client.wait_until_ready()
    
    print("""
        \033[1;31m
 ██████╗ ██████╗ ██████╗ ███████╗██╗  ██╗
██╔════╝██╔═══██╗██╔══██╗██╔════╝╚██╗██╔╝
██║     ██║   ██║██║  ██║█████╗   ╚███╔╝ 
██║     ██║   ██║██║  ██║██╔══╝   ██╔██╗ 
╚██████╗╚██████╔╝██████╔╝███████╗██╔╝ ██╗
 ╚═════╝ ╚═════╝ ╚═════╝ ╚══════╝╚═╝  ╚═╝
        \033[0m
       """)
    print("Loaded & Online!")
    print(f"Logged in as: {client.user}")
    print(f"Connected to: {len(client.guilds)} guilds")
    print(f"Connected to: {len(client.users)} users")

    # ------------------------------------------------------------------
    # Slash-Befehle anmelden.
    #
    # Drei Sachen waren hier falsch, und zusammen hiessen sie: es gibt
    # keine / -Befehle, nur Prefix.
    #
    #  1. Der Sync lief *nach* `run_sync(TOKEN)`. Dieser Emoji-Abgleich
    #     ersetzt den Prozess per os.execv, sobald er emoji.py
    #     angefasst hat -- alles danach wird dann nie erreicht. Der
    #     Sync steht jetzt davor.
    #
    #  2. `on_ready` feuert bei *jedem* Reconnect erneut, nicht nur
    #     beim Start. Discord erlaubt aber nur wenige globale
    #     Command-Syncs pro Tag; ein Bot, der ein paarmal die
    #     Verbindung verliert, laeuft ins Rate-Limit und synct dann gar
    #     nicht mehr. Der Riegel unten laesst es genau einmal pro
    #     Prozess zu.
    #
    #  3. Ein Fehlschlag wurde mit `print` abgelegt und verschwand
    #     zwischen tausend Zeilen Startausgabe. Jetzt geht er als
    #     Fehler ins Log, mit Traceback.
    # ------------------------------------------------------------------
    global _COMMANDS_SYNCED
    if not _COMMANDS_SYNCED:
        _COMMANDS_SYNCED = True
        try:
            from utils.command_catalog import guard_sync
            await guard_sync(client.tree)
            synced = await client.tree.sync()
            print(
                f"Synced {len(list(client.commands))} prefix commands and "
                f"{len(synced)} slash commands"
            )
            if not synced:
                # Kein Absturz, aber fast immer ein Fehler: ohne
                # angemeldete Befehle ist das / -Menue leer.
                logging.warning(
                    "Der Command-Tree ist leer -- es wurden keine "
                    "Slash-Befehle angemeldet."
                )
        except Exception:
            # Beim naechsten Reconnect noch einmal versuchen: ein
            # einzelner Aussetzer soll den Bot nicht dauerhaft ohne
            # Slash-Befehle lassen.
            _COMMANDS_SYNCED = False
            logging.exception("Slash-Befehle konnten nicht angemeldet werden")

    # Erst danach die Emojis: dieser Aufruf kann den Prozess neu
    # starten, und dann waere der Sync oben uebersprungen worden.
    if not os.getenv("CUSTOM_BOT_GUILD_ID"):
        await run_sync(TOKEN)
        asyncio.create_task(update_stats())


@client.event
async def on_guild_join(guild: discord.Guild):
    # Log when the bot joins a server
    log_channel_id = _guild_log_channel()
    log_channel = client.get_channel(log_channel_id) if log_channel_id else None
    if log_channel:
        await log_channel.send(f"{BRAND_NAME} has been added to the server: **{guild.name}** (ID: `{guild.id}`)", allowed_mentions=discord.AllowedMentions.none())

async def apply_nickname_rules(member: discord.Member):
    """Compatibility hook; all edits run through the shared nickname service."""
    from utils import nickname_rules
    return await nickname_rules.apply_member(client, member)


client.apply_nickname_rules = apply_nickname_rules

@client.event
async def on_command_completion(context: commands.Context) -> None:
    if context.guild:
        try:
            async with aiosqlite.connect("db/settings.db") as db:
                await db.execute('''
                    CREATE TABLE IF NOT EXISTS guild_extra_settings (
                        guild_id INTEGER PRIMARY KEY,
                        delete_command_messages INTEGER DEFAULT 0,
                        mention_prefix_response INTEGER DEFAULT 1,
                        same_voice_only INTEGER DEFAULT 1
                    )
                ''')
                async with db.execute("SELECT delete_command_messages FROM guild_extra_settings WHERE guild_id = ?", (context.guild.id,)) as cursor:
                    row = await cursor.fetchone()
            if row and row[0]:
                try:
                    await context.message.delete()
                except Exception:
                    pass
        except Exception:
            pass

    if context.author.id in OWNER_IDS:
        return

    full_command_name = context.command.qualified_name
    split = full_command_name.split("\n")
    executed_command = str(split[0])
    webhook_url = bot_settings.get("command_log_webhook") or CMD_WEBHOOK_URL

    # Without this guard discord.Webhook.from_url(None) raises on *every*
    # command when CMD_WEBHOOK_URL is not configured.
    if not webhook_url:
        return

    async with aiohttp.ClientSession() as session:
        webhook = discord.Webhook.from_url(webhook_url, session=session)

        embed_color = 0xFF0000
        embed = discord.Embed(color=embed_color)
        avatar_url = context.author.display_avatar.url

        embed.set_author(name=f"Cmd Executed: {executed_command}", icon_url=avatar_url)
        embed.set_thumbnail(url=avatar_url)

        if context.guild is not None:
            embed.add_field(name="User", value=f"{context.author.mention} (`{context.author.id}`)", inline=False)
            embed.add_field(name="Server", value=f"{context.guild.name} (`{context.guild.id}`)", inline=False)
            embed.add_field(name="Channel", value=f"{context.channel.mention} (`{context.channel.id}`)", inline=False)
        else:
            embed.add_field(name="User (DM)", value=f"{context.author.mention} (`{context.author.id}`)", inline=False)
        
        embed.timestamp = discord.utils.utcnow()
        embed.set_footer(text=f"{BRAND_NAME} Development™ ❤️", icon_url=client.user.display_avatar.url)
        
        try:
            await webhook.send(view=from_embed(embed), allowed_mentions=discord.AllowedMentions.none())
        except Exception as e:
            print(f'Command log webhook failed: {e}')


# --- Utility Commands ---
@client.command(name='spotify')
async def spotify(ctx: Context, user: discord.Member = None):
    """Shows what a user is listening to on Spotify."""
    user = user or ctx.author
    spotify_activity = next((activity for activity in user.activities if isinstance(activity, Spotify)), None)

    if not spotify_activity:
        return await ctx.send(f"{user.name} is not listening to Spotify.")
    
    embed = discord.Embed(
        title=f"{user.name}'s Spotify",
        description=f"**Listening to:** {spotify_activity.title}",
        color=0x1DB954 # Spotify Green
    )
    embed.set_thumbnail(url=spotify_activity.album_cover_url)
    embed.add_field(name="Artist", value=spotify_activity.artist)
    embed.add_field(name="Album", value=spotify_activity.album)
    embed.set_footer(text=f"Song started at {spotify_activity.created_at.strftime('%H:%M')}")
    await ctx.send(view=from_embed(embed))


@client.command(name='makeinvite', aliases=['createinvite', 'makeinv'])
@commands.is_owner()
async def make_invite(ctx: Context, guild_id: int = None):
    """Creates an invite for a specified server (owner only)."""
    if guild_id is None:
        return await ctx.send("Please provide a Guild ID.")
        
    guild = client.get_guild(guild_id)
    if not guild:
        return await ctx.send("Invalid Guild ID. I am not in that server.")

    if guild.system_channel and guild.system_channel.permissions_for(guild.me).create_instant_invite:
        try:
            invite = await guild.system_channel.create_invite(max_age=0, max_uses=0, unique=True, reason="Owner requested invite.")
            return await ctx.send(f"Invite for **{guild.name}**:\n{invite.url}")
        except Exception:
            pass

    for channel in guild.text_channels:
        if channel.permissions_for(guild.me).create_instant_invite:
            try:
                invite = await channel.create_invite(max_age=0, max_uses=0, unique=True, reason="Owner requested invite.")
                return await ctx.send(f"Invite for **{guild.name}** (from #{channel.name}):\n{invite.url}")
            except Exception:
                continue
                
    await ctx.send(f"I don't have 'Create Instant Invite' permission in any channel in **{guild.name}**.")


# --- Webhook Management Commands ---
@client.command(name='create_hook', aliases=['makehook'])
@commands.has_permissions(administrator=True)
async def create_hook(ctx: Context, *, name: str = None):
    from utils.webhook_admin import create
    await create(ctx, name)


@client.command(name='delete_hook', aliases=['delhook'])
@commands.has_permissions(administrator=True)
async def delete_hook(ctx: Context, webhook_id: str = None):
    """Delete a webhook by its non-secret ID, only in this server channel."""
    from utils.webhook_admin import delete
    await delete(ctx, webhook_id)


@client.command(name='list_hooks', aliases=['hooks'])
@commands.has_permissions(administrator=True)
async def list_hooks(ctx: Context):
    """Lists all webhooks in the current channel."""
    try:
        webhooks = await ctx.channel.webhooks()
        if not webhooks:
            return await ctx.send("No webhooks found in this channel.")

        embed = discord.Embed(title=f"Webhooks in #{ctx.channel.name}", color=0xFF0000)
        description = "\n".join([f"**Name:** {wh.name} | **ID:** `{wh.id}`" for wh in webhooks])
        embed.description = description
        await ctx.send(view=from_embed(embed), allowed_mentions=discord.AllowedMentions.none())
    except discord.Forbidden:
        await ctx.send("I don't have permission to view webhooks in this channel.")


# --- Game Command ---
@client.command()
async def reaction(ctx: Context):
    """See how fast you can react to the correct emoji."""
    from utils.emoji import REACTION_TEST_EMOJIS
    emojis = list(REACTION_TEST_EMOJIS)
    correct_emoji = random.choice(emojis)
    random.shuffle(emojis)
    
    embed = discord.Embed(
        title="Reaction Test",
        description="I will show an emoji in a few seconds. Get ready to click it!",
        color=0xFF0000
    )
    message = await ctx.send(view=from_embed(embed))
    
    for emoji in emojis:
        await message.add_reaction(emoji)
        
    await asyncio.sleep(random.uniform(2.0, 7.0))
    
    embed.description = f"**GET THE {correct_emoji} EMOJI!**"
    await message.edit(view=from_embed(embed))
    start_time = time.time()

    def check(reaction, user):
        return (
            reaction.message.id == message.id
            and str(reaction.emoji) == correct_emoji
            and user == ctx.author
        )

    try:
        reaction, user = await client.wait_for("reaction_add", timeout=15.0, check=check)
        end_time = time.time()
        reaction_time = end_time - start_time
        
        embed.description = f"{user.mention} got the {correct_emoji} in **{reaction_time:.2f} seconds**!"
        await message.edit(view=from_embed(embed))
    except asyncio.TimeoutError:
        embed.description = "Timeout! You were too slow."
        await message.edit(view=from_embed(embed))


# ---API Server for Dashboard Backend ---
import uvicorn
from threading import Thread
from api.server import create_app
from api.dependencies import set_bot, set_bot_loop
from utils.panels import from_embed

fastapi_app = create_app()
fastapi_app.state.bot = client
set_bot(client)

API_ENABLED = os.getenv("API_ENABLED", "true").strip().lower() == "true"
API_PORT = int(os.getenv("PORT", os.getenv("API_PORT", "8000")))
_hosted_api_server = None
_hosted_api_thread = None

from utils.security_keys import api_bind_host

def run_api():
    global _hosted_api_server
    socket = os.getenv("CUSTOM_BOT_SOCKET")
    if os.getenv("CLOUDTIX_HOSTING_PROFILE") == "wispbyte":
        _hosted_api_server = uvicorn.Server(uvicorn.Config(fastapi_app, proxy_headers=False,
            host=api_bind_host(), port=API_PORT,
            ssl_certfile=os.getenv("CLOUDTIX_API_SSL_CERTFILE"),
            ssl_keyfile=os.getenv("CLOUDTIX_API_SSL_KEYFILE"),
            log_level="warning", access_log=False, timeout_graceful_shutdown=8))
        _hosted_api_server.run()
    elif socket:
        uvicorn.run(fastapi_app, proxy_headers=False, uds=socket, log_level="warning", access_log=False)
    else:
        uvicorn.run(fastapi_app, proxy_headers=False, host=api_bind_host(), port=API_PORT, log_level="warning")

def keep_alive():
    global _hosted_api_thread
    if not API_ENABLED:
        print(f"\033[33m◈ API+Dashboard Server: Disabled via API_ENABLED=false\033[0m")
        return
    print(f"\033[32m◈ API+Dashboard Server: Starting on port {API_PORT}\033[0m")
    server = Thread(target=run_api, daemon=True)
    _hosted_api_thread = server
    server.start()

keep_alive()


# --- Main Bot Execution ---
# Exit code the wrapper script understands as "do not restart quickly".
RATE_LIMIT_EXIT_CODE = 75


async def main():
    async with client:
        # The API thread must know which loop discord.py lives on, otherwise
        # every dashboard action that touches Discord fails with
        # "RuntimeError: Timeout context manager should be used inside a task".
        from utils import io_threads
        io_threads.install("cloudtix-bot-io")
        set_bot_loop(asyncio.get_running_loop())
        if os.getenv("CLOUDTIX_HOSTING_PROFILE") == "wispbyte" and API_ENABLED:
            from hosted_lifecycle import wait_for_api_startup
            await wait_for_api_startup(lambda: _hosted_api_server, lambda: _hosted_api_thread)
        # The authorized emoji cleanup runs independently of gateway login and
        # resumes through Discord rate limits without holding up health checks.
        if not os.getenv("CUSTOM_BOT_GUILD_ID"):
            emoji_cleanup = asyncio.create_task(
                _load_standalone("application_emojis").cleanup_retired_from_token(TOKEN),
                name="cloudtix-emoji-retirement",
            )
            emoji_cleanup.add_done_callback(
                lambda task: logging.error("CloudTIX emoji cleanup failed (%s)", type(task.exception()).__name__)
                if not task.cancelled() and task.exception() else None
            )

        # os.system("clear")  # disabled for container
        if not os.getenv("CUSTOM_BOT_GUILD_ID"):
            if os.getenv("ENABLE_JISHAKU", "false").strip().lower() == "true":
                if not client.owner_ids:
                    raise RuntimeError("ENABLE_JISHAKU requires explicitly configured OWNER_IDS")
                await client.load_extension("jishaku")

        # Login rate limits are per IP and get WORSE with every attempt, so
        # retrying fast is actively harmful. The old loop tried five times
        # with 1-16s backoff, gave up, and start.sh restarted it after five
        # seconds — roughly 65 login attempts in nine minutes, which kept the
        # block alive indefinitely.
        max_retries = 3
        base_wait = 60

        for attempt in range(max_retries):
            try:
                await client.start(TOKEN)
                return
            except discord.HTTPException as exc:
                if os.getenv("CUSTOM_BOT_WORKER") == "true":
                    # The supervisor owns retries and communicates the wait
                    # to the dashboard; do not sleep invisibly during setup.
                    raise
                if exc.status != 429:
                    raise

                # Discord tells us how long to wait; trust it when present.
                retry_after = 0.0
                try:
                    payload = exc.response.headers if exc.response is not None else {}
                    retry_after = float(payload.get("Retry-After", 0))
                except Exception:
                    retry_after = 0.0

                wait_time = max(retry_after, base_wait * (2 ** attempt))
                wait_time = min(wait_time, 900) + random.random() * 5

                if attempt == max_retries - 1:
                    break

                print(
                    f"⏳ Login rate limited by Discord (429). "
                    f"Waiting {wait_time / 60:.1f} minutes before retry "
                    f"{attempt + 2}/{max_retries}."
                )
                await asyncio.sleep(wait_time)

        print(
            "\n"
            "❌ Could not log in: Discord is rate limiting this IP.\n"
            "\n"
            "   Retrying immediately makes it worse, so the process now stops.\n"
            "   Common causes:\n"
            "     • the container restarted many times in a row\n"
            "     • several instances running with the same token\n"
            "     • the token was reset while an instance was still running\n"
            "\n"
            "   What to do: stop the service, wait 15-30 minutes, start it once.\n"
            "   If it persists, reset the bot token in the Discord developer portal.\n"
        )
        # Signals start.sh to back off instead of restarting after 5 seconds.
        sys.exit(RATE_LIMIT_EXIT_CODE)

if __name__ == "__main__":
    if os.getenv("CLOUDTIX_HOSTING_PROFILE") == "wispbyte":
        from hosted_lifecycle import run_with_shutdown
        async def stop_hosted_api():
            if _hosted_api_server:
                _hosted_api_server.should_exit = True
            if _hosted_api_thread:
                await asyncio.to_thread(_hosted_api_thread.join, 10)
        asyncio.run(run_with_shutdown(main, stop_hosted_api, _close_hosted_storage))
    else:
        asyncio.run(main())
