#!/usr/bin/env python3
"""Offline regression: scan all bot guilds in bounded pages without Discord login."""
import ast
import asyncio
from pathlib import Path
from types import SimpleNamespace

ROOT = Path(__file__).resolve().parents[2]
source = (ROOT / "bot/api/routes/personal_voice.py").read_text(encoding="utf-8")
parsed = ast.parse(source)
node = next(n for n in parsed.body
            if isinstance(n, ast.AsyncFunctionDef) and n.name == "_all_sound_page")

class HTTPException(Exception):
    pass

guild_ids = [str(100000000000000000 + i) for i in range(130)]
source_rows = ([{"id": "default", "name": "Discord-Standardsounds"}] +
               [{"id": guild_id, "name": f"Server {i}"} for i, guild_id in enumerate(guild_ids)])
invalid = guild_ids[63]
active = 0
peak = 0
visited = []

async def catalog(bot, guild, *, source_guild_id, refresh=False):
    global active, peak
    active += 1
    peak = max(peak, active)
    try:
        assert active <= 4, "Too many parallel Discord soundboard requests"
        visited.append(source_guild_id)
        await asyncio.sleep(.001)
        if source_guild_id == invalid:
            raise HTTPException("Server unavailable")
        sound = SimpleNamespace(id=source_guild_id, name="Sound " + source_guild_id)
        return [(sound, "default" if source_guild_id == "default" else "external")]
    finally:
        active -= 1

def source_list(bot, guild):
    return source_rows

def sound_info(sound, kind):
    return {"id": str(sound.id), "name": sound.name, "source": kind}

globals_for_test = {
    "asyncio": asyncio, "HTTPException": HTTPException,
    "_sound_sources": source_list,
    "_sound_catalog": catalog,
    "_sound_info": sound_info,
}
exec(compile(ast.Module(body=[node], type_ignores=[]), "<sound-page>", "exec"), globals_for_test)
page = globals_for_test["_all_sound_page"]

async def verify():
    cursor = 0
    sounds = []
    failures = 0
    pages = 0
    while True:
        response = await page(None, None, cursor=cursor)
        pages += 1
        assert response["scanned_sources"] >= cursor
        assert response["total_sources"] == 131
        assert response["scanned_sources"] <= 131
        assert response["unavailable_sources"] <= 1
        sounds.extend(response["sounds"])
        failures += response["unavailable_sources"]
        next_cursor = response["next_cursor"]
        if next_cursor is None:
            break
        assert int(next_cursor) > cursor
        assert int(next_cursor) - cursor <= 8
        cursor = int(next_cursor)
    assert pages == 17, pages
    assert len(visited) == 131, len(visited)
    assert len(set(visited)) == 131, "All sources should be scanned exactly once"
    assert failures == 1, failures
    assert len(sounds) == 130, len(sounds)
    assert all(item["source_guild_id"] == item["id"] for item in sounds)
    assert all(item["source_name"] for item in sounds)
    assert all(item["source_guild_id"] != invalid for item in sounds)
    assert peak <= 4
    print("personal voice soundboard: 130 guilds paginated with isolated errors")

if __name__ == "__main__":
    asyncio.run(verify())
