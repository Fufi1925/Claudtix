#!/usr/bin/env python3
"""Offline regression: CloudTIX music uses Wavelink ManagedVoicePlayer, not VoiceClient."""
import ast
from pathlib import Path
from types import SimpleNamespace

ROOT = Path(__file__).resolve().parents[2]
source = (ROOT / "bot/api/routes/personal_voice.py").read_text(encoding="utf-8")
parsed = ast.parse(source)
helper = next(node for node in parsed.body
              if isinstance(node, ast.FunctionDef) and node.name == "_bot_voice_channel")
scope = {}
exec(compile(ast.Module(body=[helper], type_ignores=[]), "<voice-helper>", "exec"), scope)
channel = scope["_bot_voice_channel"]
talk = SimpleNamespace(id=333333333333333333)
different = SimpleNamespace(id=444444444444444444)

# Wavelink's public .connected property is a bool; no .is_connected() method.
player = SimpleNamespace(channel=talk, connected=True)
guild = SimpleNamespace(voice_client=player, me=SimpleNamespace(voice=None))
assert channel(guild) is talk

# The Discord gateway voice state wins over a possibly stale Wavelink channel.
guild.me.voice = SimpleNamespace(channel=different)
assert channel(guild) is different

# No player is necessary when a bot voice state already reports presence.
guild.voice_client = None
assert channel(guild) is different

guild.me.voice = None
guild.voice_client = SimpleNamespace(channel=talk, connected=False)
assert channel(guild) is None
guild.voice_client = SimpleNamespace(channel=talk, is_connected=lambda: True)
assert channel(guild) is talk
guild.voice_client = SimpleNamespace(channel=talk, is_connected=lambda: False)
assert channel(guild) is None

# Both metadata endpoints and playback must use the shared safe channel probe.
for route_name in ("personal_voice_sound_sources", "personal_voice_sounds",
                   "personal_voice_play_sound"):
    route = next(node for node in parsed.body if isinstance(node, ast.AsyncFunctionDef)
                 and node.name == route_name)
    assert any(isinstance(n, ast.Call) and isinstance(n.func, ast.Name) and
               n.func.id == "_bot_voice_channel" for n in ast.walk(route)), route_name
assert "voice.is_connected()" not in source
print("personal voice soundboard: ManagedVoicePlayer checks passed")
