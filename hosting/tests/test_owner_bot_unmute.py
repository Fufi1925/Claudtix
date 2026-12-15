#!/usr/bin/env python3
"""Offline: private bot voice unmute works without a running Discord bot."""
import asyncio
import importlib.util
from pathlib import Path
import sys
import types
from unittest.mock import AsyncMock
from types import SimpleNamespace

ROOT = Path(__file__).resolve().parents[2]
discord = types.ModuleType("discord")
discord.HTTPException = type("HTTPException", (Exception,), {})
discord.ClientException = type("ClientException", (Exception,), {})
discord.Forbidden = type("Forbidden", (discord.HTTPException,), {})
discord.Permissions = SimpleNamespace(VALID_FLAGS=set())
sys.modules["discord"] = discord
owner_commands = types.ModuleType("utils.owner_commands")
owner_commands.is_owner_actor = lambda author: author.id == 42
sys.modules["utils.owner_commands"] = owner_commands
spec = importlib.util.spec_from_file_location("owner_voice_tested", ROOT / "bot/utils/owner_voice.py")
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
assert module.is_command("nmute -bot")
assert module.is_command(">voice-all-unlock")
assert not module.is_bot_unmute_command("nmute -someone")

async def check():
    member = SimpleNamespace(voice=SimpleNamespace(channel=SimpleNamespace(id=4),
                            self_mute=True, self_deaf=True, mute=False, deaf=False, suppress=False),
                             edit=AsyncMock())
    guild = SimpleNamespace(id=1, me=member, change_voice_state=AsyncMock())
    message = SimpleNamespace(author=SimpleNamespace(id=42, bot=False), guild=guild,
                              content="nmute -bot", add_reaction=AsyncMock(), reply=AsyncMock())
    bot = SimpleNamespace(get_prefix=AsyncMock(return_value=["n"]))
    assert await module.handle_message(message, bot)
    guild.change_voice_state.assert_awaited_once_with(
        channel=member.voice.channel, self_mute=False, self_deaf=False)
    member.edit.assert_not_awaited()
    message.add_reaction.assert_awaited_once_with("✅")
    message.add_reaction.reset_mock()
    guild.change_voice_state.reset_mock()
    member.voice.mute = True
    member.voice.self_deaf = False
    member.voice.self_mute = False
    await module.handle_message(message, bot)
    member.edit.assert_awaited_once()
    guild.change_voice_state.assert_not_awaited()
    message.author.id = 77
    member.edit.reset_mock()
    message.add_reaction.reset_mock()
    assert await module.handle_message(message, bot)
    member.edit.assert_not_awaited()
    message.add_reaction.assert_not_awaited()
    message.author.id = 42
    bot.get_prefix = AsyncMock(return_value=["!"])
    assert await module.handle_message(message, bot)
    message.add_reaction.assert_not_awaited()
    bot.get_prefix = AsyncMock(return_value=["n"])
    member.voice = None
    await module.handle_message(message, bot)
    message.reply.assert_awaited()
    message.add_reaction.assert_not_awaited()
    assert "self_deaf=False" in (ROOT / "bot/cogs/commands/music.py").read_text(encoding="utf-8")

asyncio.run(check())
print("owner bot unmute: offline checks passed")
