"""Owner-managed music-only identities. Credentials are encrypted and write-only."""
from __future__ import annotations

import sqlite3
import time
import urllib.parse

import discord

from utils import custom_bots as credentials

LIMIT = 10
PREFIX = "?"


class Conflict(ValueError):
    pass


def rows():
    with credentials.connection() as db:
        return [dict(row) for row in db.execute("SELECT * FROM music_bots ORDER BY application_id")]


def public(row):
    permissions = discord.Permissions(view_channel=True, send_messages=True, embed_links=True,
        attach_files=True, read_message_history=True, connect=True, speak=True,
        use_external_emojis=True)
    if "set_voice_channel_status" in discord.Permissions.VALID_FLAGS:
        permissions.update(set_voice_channel_status=True)
    query = urllib.parse.urlencode({"client_id": row["application_id"], "permissions": permissions.value,
                                   "scope": "bot"})
    return {"application_id": row["application_id"], "bot_name": row["bot_name"],
            "enabled": bool(row["enabled"]), "prefix": PREFIX,
            "invite_url": "https://discord.com/oauth2/authorize?" + query}


def add(application_id, bot_name, token, actor):
    encrypted = credentials.encrypt(token)
    with credentials.connection() as db:
        # Acquire the native SQLite write lock before reading the capacity.
        # The managed PostgreSQL adapter already holds its authoritative lease.
        db.execute("UPDATE music_bots SET revision=revision WHERE 0")
        if db.execute("SELECT 1 FROM music_bots WHERE application_id=?", (application_id,)).fetchone():
            raise Conflict("already_added")
        if db.execute("SELECT 1 FROM custom_bots WHERE application_id=?", (application_id,)).fetchone():
            raise Conflict("custom_bot_identity")
        if db.execute("SELECT COUNT(*) FROM music_bots").fetchone()[0] >= LIMIT:
            raise Conflict("limit_reached")
        try:
            db.execute("INSERT INTO music_bots(application_id,bot_name,token_encrypted,created_by,updated_at,revision) VALUES (?,?,?,?,?,?)",
                       (application_id, bot_name[:80], encrypted, actor, time.time(), time.time_ns()))
        except sqlite3.IntegrityError:
            raise Conflict("already_added") from None
    return public({"application_id": application_id, "bot_name": bot_name[:80], "enabled": True})


def update(application_id, enabled):
    with credentials.connection() as db:
        return db.execute("UPDATE music_bots SET enabled=?,revision=revision+1,updated_at=? WHERE application_id=?",
                          (int(enabled), time.time(), application_id)).rowcount == 1


def remove(application_id):
    with credentials.connection() as db:
        db.execute("DELETE FROM music_bots WHERE application_id=?", (application_id,))
