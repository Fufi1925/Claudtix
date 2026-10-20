"""One compatible Sticky schema, payload format and effective permission check."""
from __future__ import annotations
from utils import message_colors

import asyncio
import json
import os
import re
from contextlib import asynccontextmanager
from urllib.parse import urlsplit

import aiosqlite
import discord

from utils import message_builder

DB_PATH = "db/stickymessages.db"
_schema_lock = asyncio.Lock()
_schema_ready = False
COLUMNS = {
    "id": "INTEGER", "guild_id": "INTEGER", "channel_id": "INTEGER",
    "message": "TEXT", "message_type": "TEXT DEFAULT 'plain'",
    "message_content": "TEXT", "embed_data": "TEXT", "payload_json": "TEXT",
    "last_message_id": "INTEGER", "enabled": "INTEGER DEFAULT 1",
    "delay_seconds": "INTEGER DEFAULT 2", "auto_delete_after": "INTEGER DEFAULT 0",
    "ignore_bots": "INTEGER DEFAULT 1", "ignore_commands": "INTEGER DEFAULT 1",
    "trigger_count": "INTEGER DEFAULT 1", "current_count": "INTEGER DEFAULT 0",
    "revision": "INTEGER DEFAULT 0",
}


async def ensure(db):
    global _schema_ready
    if _schema_ready:
        return
    async with _schema_lock:
        if _schema_ready:
            return
        await db.execute("PRAGMA busy_timeout=10000")
        await db.execute("CREATE TABLE IF NOT EXISTS sticky_messages (id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id INTEGER NOT NULL, channel_id INTEGER NOT NULL, UNIQUE(guild_id, channel_id))")
        columns = {row[1] for row in await (await db.execute("PRAGMA table_info(sticky_messages)")).fetchall()}
        for name, definition in COLUMNS.items():
            if name not in columns:
                await db.execute(f"ALTER TABLE sticky_messages ADD COLUMN {name} {definition}")
        # Retain both old dashboard text and existing command embeds/settings.
        await db.execute("UPDATE sticky_messages SET id=rowid WHERE id IS NULL")
        await db.execute("UPDATE sticky_messages SET message_content=message WHERE message_content IS NULL AND message IS NOT NULL")
        await db.execute("CREATE UNIQUE INDEX IF NOT EXISTS sticky_guild_channel ON sticky_messages(guild_id,channel_id)")
        await db.commit()
        _schema_ready = True


@asynccontextmanager
async def connection():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    async with aiosqlite.connect(DB_PATH, timeout=10) as db:
        db.row_factory = aiosqlite.Row
        await ensure(db)
        yield db


def payload_of(row) -> dict:
    row = dict(row)
    if row.get("payload_json"):
        try:
            value = json.loads(row["payload_json"])
            if isinstance(value, dict):
                return value
        except (ValueError, TypeError):
            pass
    if row.get("message_type") == "embed":
        try:
            embed = json.loads(row.get("embed_data") or "{}")
            if not isinstance(embed, dict):
                embed = {}
        except (ValueError, TypeError):
            embed = {}
        embed = dict(embed)
        embed["color"] = message_colors.hex_value(embed.get("color"), 0)
        if "footer" in embed and "footer_text" not in embed:
            embed["footer_text"] = embed.pop("footer")
        return {"kind": "embed", "embed": embed}
    return {"kind": "text", "content": row.get("message_content") or row.get("message") or ""}


def normalize_payload(raw) -> dict:
    if not isinstance(raw, dict):
        raise ValueError("Ungültige Nachrichtenvorlage.")
    def text(value, limit=4096):
        if not isinstance(value, str) or len(value) > limit:
            raise ValueError("Ein Textfeld ist ungültig oder zu lang.")
        return value
    def url(value):
        value = text(value, 2048).strip()
        parsed = urlsplit(value)
        if parsed.scheme not in ("https", "http") or not parsed.hostname or parsed.username or parsed.password:
            raise ValueError("Bitte einen gültigen HTTP- oder HTTPS-Link verwenden.")
        return value
    def colour(value):
        if not isinstance(value, str) or (value != "none" and not re.fullmatch(r"#[0-9a-fA-F]{6}", value)):
            raise ValueError("Bitte eine gültige Hex-Farbe eingeben.")
        return value
    kind = raw.get("kind", "text")
    out = {"kind": kind, "allow_mentions": raw.get("allow_mentions") is True}
    if kind == "text":
        out["content"] = text(raw.get("content", ""), 2000)
    elif kind == "embed":
        source = raw.get("embed")
        if not isinstance(source, dict):
            raise ValueError("Ungültige Embed-Vorlage.")
        embed = {}
        for key in ("title", "description", "footer_text", "author_name"):
            if source.get(key):
                embed[key] = text(source[key], {"title": 256, "description": 4096, "footer_text": 2048, "author_name": 256}[key])
        embed["color"] = colour(source.get("color", "#000000"))
        embed["timestamp"] = source.get("timestamp") is True
        for key in ("thumbnail", "image", "author_icon", "footer_icon"):
            if source.get(key):
                embed[key] = url(source[key])
        fields = source.get("fields", [])
        if not isinstance(fields, list) or len(fields) > 25:
            raise ValueError("Maximal 25 Embed-Felder sind möglich.")
        embed["fields"] = []
        for field in fields:
            if not isinstance(field, dict):
                raise ValueError("Ungültiges Embed-Feld.")
            embed["fields"].append({"name": text(field.get("name", ""), 256), "value": text(field.get("value", ""), 1024), "inline": field.get("inline") is True})
        out.update(embed=embed, content=text(raw.get("content", ""), 2000))
    elif kind == "v2":
        out["color"] = colour(raw.get("color", "#000000"))
        blocks = raw.get("blocks")
        if not isinstance(blocks, list) or not 1 <= len(blocks) <= 12:
            raise ValueError("Components v2 benötigt 1 bis 12 Bausteine.")
        clean, characters, components = [], 0, 1
        for block in blocks:
            if not isinstance(block, dict):
                raise ValueError("Ungültiger Baustein.")
            typ = block.get("type")
            if typ == "text":
                value = text(block.get("text", ""), 4000)
                characters += len(value)
                clean.append({"type": typ, "text": value}); components += 1
            elif typ == "divider":
                clean.append({"type": typ, "invisible": block.get("invisible") is True}); components += 1
            elif typ == "image":
                clean.append({"type": typ, "url": url(block.get("url", ""))}); components += 2
            elif typ == "buttons":
                buttons = block.get("buttons")
                if not isinstance(buttons, list) or not 1 <= len(buttons) <= 5:
                    raise ValueError("Pro Zeile sind 1 bis 5 Link-Knöpfe möglich.")
                items = []
                for button in buttons:
                    if not isinstance(button, dict):
                        raise ValueError("Ungültiger Link-Knopf.")
                    item = {"label": text(button.get("label", ""), 80), "url": url(button.get("url", ""))}
                    emoji = text(button.get("emoji", ""), 100).strip()
                    if emoji:
                        shorthand = re.fullmatch(r"<emoji:(\d{5,22})>", emoji)
                        if shorthand:
                            emoji = f"<:emoji:{shorthand[1]}>"
                        if not re.fullmatch(r"<a?:[A-Za-z0-9_]{1,32}:\d{5,22}>", emoji) and (emoji.isascii() or len(emoji) > 32 or "<" in emoji or ">" in emoji):
                            raise ValueError("Bitte ein gültiges Emoji für den Knopf auswählen.")
                        item["emoji"] = emoji
                    items.append(item)
                clean.append({"type": typ, "buttons": items}); components += 1 + len(items)
            else:
                raise ValueError("Unbekannter Components-v2-Baustein.")
        if characters > 4000 or components > 40:
            raise ValueError("Das Layout überschreitet 4.000 Textzeichen oder 40 Komponenten.")
        out["blocks"] = clean
    else:
        raise ValueError("Unbekanntes Nachrichtenformat.")
    problems = message_builder.validate(out)
    if problems:
        raise ValueError(" ".join(problems))
    if len(json.dumps(out)) > 50000:
        raise ValueError("Die Nachrichtenvorlage ist zu groß.")
    return out


def permissions_for(channel, me, payload=None) -> dict:
    # Explicitly accept Administrator, including cached/mock permission objects
    # with the single Administrator bit. Own messages need no Manage Messages.
    administrator = bool(me and me.guild_permissions.administrator)
    effective = channel.permissions_for(me) if me else None
    administrator = administrator or bool(effective and effective.administrator)
    missing = []
    if not administrator:
        for key, label in (("view_channel", "Kanal ansehen"), ("send_messages", "Nachrichten senden")):
            if not effective or not getattr(effective, key, False):
                missing.append(label)
        needs_embeds = payload and (payload.get("kind") == "embed" or any(b.get("type") == "image" for b in payload.get("blocks", [])))
        if needs_embeds and (not effective or not effective.embed_links):
            missing.append("Links einbetten")
    return {"administrator": administrator, "can_post": not missing, "can_embed": administrator or bool(effective and effective.embed_links), "missing_permissions": missing}


async def get(guild_id, channel_id):
    async with connection() as db:
        row = await (await db.execute("SELECT * FROM sticky_messages WHERE guild_id=? AND channel_id=?", (guild_id, channel_id))).fetchone()
    return dict(row) if row else None


async def list_entries(guild_id):
    async with connection() as db:
        rows = await (await db.execute("SELECT * FROM sticky_messages WHERE guild_id=? ORDER BY channel_id", (guild_id,))).fetchall()
    return [dict(row) for row in rows]


async def save(guild_id, channel_id, payload, settings):
    encoded = json.dumps(payload, ensure_ascii=False)
    legacy_type = "plain" if payload["kind"] == "text" else payload["kind"]
    async with connection() as db:
        await db.execute("INSERT INTO sticky_messages (guild_id,channel_id) VALUES (?,?) ON CONFLICT(guild_id,channel_id) DO NOTHING", (guild_id, channel_id))
        await db.execute("""UPDATE sticky_messages SET message_type=?, message_content=?, message=?, embed_data=?, payload_json=?,
          enabled=?, delay_seconds=?, auto_delete_after=?, ignore_bots=?, ignore_commands=?, trigger_count=?, current_count=0, revision=revision+1
          WHERE guild_id=? AND channel_id=?""", (legacy_type, payload.get("content", ""), payload.get("content", ""), json.dumps(payload.get("embed", {})), encoded,
          settings["enabled"], settings["delay_seconds"], settings["auto_delete_after"], settings["ignore_bots"], settings["ignore_commands"], settings["trigger_count"], guild_id, channel_id))
        await db.commit()


async def remove(guild_id, channel_id):
    async with connection() as db:
        row = await (await db.execute("SELECT last_message_id FROM sticky_messages WHERE guild_id=? AND channel_id=?", (guild_id, channel_id))).fetchone()
        await db.execute("DELETE FROM sticky_messages WHERE guild_id=? AND channel_id=?", (guild_id, channel_id))
        await db.commit()
    return None if row is None else int(row[0] or 0)
