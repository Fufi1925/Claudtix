"""One-shot voice handoff between graceful restarts on the same host."""
import asyncio
import json
import logging
import os
from pathlib import Path
import tempfile
import time

import discord

LOG = logging.getLogger(__name__)
MAX_AGE = 20 * 60


def _path(bot):
    return Path(os.getenv("DATA_DIR") or "db") / f".voice-restart-{bot.user.id}.json"


def save(bot):
    if bot.user is None:
        return
    from wavelink import Player

    support = bot.get_cog("SupportQueue")
    sessions = []
    for voice in bot.voice_clients:
        channel = voice.channel
        connected = voice.connected if isinstance(voice, Player) else voice.is_connected()
        if channel is None or not connected:
            continue
        if isinstance(voice, Player):
            kind = "music"
        elif support and support._voices.get(channel.guild.id) is voice:
            kind = "supportqueue"
        else:
            kind = "voice"
        sessions.append([channel.guild.id, channel.id, kind])
    path = _path(bot)
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(mode="w", dir=path.parent, delete=False) as handle:
        temporary = Path(handle.name)
        try:
            json.dump({"at": time.time(), "sessions": sessions}, handle)
            handle.close()
            temporary.replace(path)
        finally:
            temporary.unlink(missing_ok=True)
    LOG.info("Voice restart snapshot saved: %d connected channels", len(sessions))


async def restore(bot):
    await bot.wait_until_ready()
    from utils import custom_bots, guild_modules

    path = _path(bot)
    seed_name = os.getenv("CLOUDTIX_VOICE_RESTART_SEED")
    seed = Path(seed_name) if seed_name else None
    claimed = path.with_suffix(".claimed")
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        try:
            path.replace(claimed)
        except FileNotFoundError:
            if seed is None:
                return
            try:
                seed.replace(claimed)
            except FileNotFoundError:
                return
        snapshot = json.loads(claimed.read_text())
        if snapshot.get("bot_id", bot.user.id) != bot.user.id:
            return
        if not 0 <= time.time() - snapshot["at"] <= MAX_AGE:
            return

        music = bot.get_cog("Music")
        support = bot.get_cog("SupportQueue")
        sessions = snapshot["sessions"]
        if music and any(kind in ("music", "auto") for _, _, kind in sessions):
            for _ in range(60):
                if music.music_ready():
                    break
                await asyncio.sleep(2)

        for guild_id, channel_id, kind in sessions:
            try:
                guild = bot.get_guild(guild_id)
                if (guild is None or guild.unavailable or guild.me is None or guild.voice_client
                        or not await custom_bots.owns_async(guild_id, bot.user.id)):
                    continue
                channel = guild.get_channel(channel_id)
                if not isinstance(channel, (discord.VoiceChannel, discord.StageChannel)):
                    continue
                permissions = channel.permissions_for(guild.me)
                if not (permissions.view_channel and permissions.connect and permissions.speak):
                    continue
                if kind == "auto":
                    kind = "music"
                    if support and guild_modules.is_enabled(guild_id, "supportqueue"):
                        settings = await support.settings(guild_id)
                        if settings["enabled"] and settings["channel_id"] == channel_id:
                            kind = "supportqueue"
                if kind == "music" and music and guild_modules.is_enabled(guild_id, "music"):
                    player, _ = await music._connect_to(channel, move=False)
                    if player is None or player.channel.id != channel_id:
                        LOG.warning("Voice restart join unavailable: guild=%s", guild_id)
                        continue
                elif kind == "supportqueue" and support and guild_modules.is_enabled(guild_id, kind):
                    settings = await support.settings(guild_id)
                    if not settings["enabled"] or settings["channel_id"] != channel_id:
                        continue
                    await support.reconcile(guild)
                    continue
                elif kind == "voice":
                    await channel.connect(timeout=15, reconnect=True, self_deaf=True)
                else:
                    continue
                LOG.info("Voice restart join complete: guild=%s channel=%s", guild_id, channel_id)
            except Exception as error:
                LOG.warning("Voice restart join failed: guild=%s error=%s", guild_id, type(error).__name__)
    except (OSError, ValueError, KeyError, TypeError) as error:
        LOG.warning("Voice restart snapshot unusable: %s", type(error).__name__)
    finally:
        claimed.unlink(missing_ok=True)
