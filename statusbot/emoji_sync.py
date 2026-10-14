"""Copy the main bot's active bundled artwork into this application's emoji set."""
from __future__ import annotations

import asyncio
import hashlib
import json
import os
from pathlib import Path

ASSETS = Path(__file__).resolve().parent / "assets/emojis/cloudtix"
if not ASSETS.exists():
    ASSETS = Path(__file__).resolve().parents[1] / "bot/assets/emojis/cloudtix"


def collection():
    retirement = ASSETS / "retirement.json"
    retired = json.loads(retirement.read_text()) if retirement.exists() else {}
    entries = []
    for relative in ("emojis.json", "discord-color/emojis.json", "discord-utility/emojis.json", "bot-gray/emojis.json", "bot-color/emojis.json", "neutral/emojis.json"):
        path = ASSETS / relative
        if path.exists():
            entries.extend(json.loads(path.read_text())["emojis"])
    return [entry for entry in entries if entry["key"] not in retired.get("retired_keys", []) and entry["name"] not in retired.get("names", [])]


async def synchronize(bot):
    import emojis
    import discord
    entries = collection()
    owned = {emoji.name: emoji for emoji in await bot.fetch_application_emojis()}
    emojis.adopt({name: (emoji.id, emoji.animated) for name, emoji in owned.items()})
    if os.getenv("CLOUDTIX_EMOJI_SYNC", "true").strip().lower() == "false":
        return
    for entry in entries:
        if entry["name"] in owned:
            continue
        image = (ASSETS / entry["file"]).read_bytes()
        if hashlib.sha256(image).hexdigest() != entry["sha256"]:
            print(f"[status] emoji checksum mismatch: {entry['key']}")
            continue
        try:
            emoji = await bot.create_application_emoji(name=entry["name"], image=image)
        except discord.HTTPException as error:
            print(f"[status] emoji upload interrupted: HTTP {error.status}; will resume")
            raise
        owned[emoji.name] = emoji
        emojis.adopt({name: (value.id, value.animated) for name, value in owned.items()})
        await asyncio.sleep(.2)
    print(f"[status] main-bot emoji collection ready: {sum(e['name'] in owned for e in entries)}/{len(entries)}")
