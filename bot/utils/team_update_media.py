"""Private per-template artwork; links are never downloaded by the server."""
from __future__ import annotations

import asyncio
import io

from utils.teamlist_media import decode_upload, image_url

SLOTS = ("thumbnail", "image")


async def ensure_schema(db):
    await db.execute("""CREATE TABLE IF NOT EXISTS team_template_images (
        guild_id INTEGER NOT NULL, action TEXT NOT NULL, slot TEXT NOT NULL,
        source TEXT NOT NULL, url TEXT NOT NULL DEFAULT '',
        digest TEXT, mime TEXT, extension TEXT, name TEXT, data BLOB,
        PRIMARY KEY (guild_id, action, slot))""")


async def metadata(db, guild_id):
    # Never include uploaded bytes in normal dashboard/settings responses.
    async with db.execute("""SELECT action,slot,source,url,digest,name
            FROM team_template_images WHERE guild_id=?""", (guild_id,)) as cursor:
        rows = await cursor.fetchall()
    return {(row[0], row[1]): dict(zip(
        ("source", "url", "digest", "name"), tuple(row)[2:])) for row in rows}


async def prepare(raw):
    if not isinstance(raw, dict) or set(raw) - set(SLOTS):
        raise ValueError("Ungültige Bild-Einstellungen.")
    result = {}
    for slot, value in raw.items():
        if not isinstance(value, dict) or value.get("source") not in {"none", "url", "upload"}:
            raise ValueError("Ungültige Bildquelle.")
        source = value["source"]
        url = image_url(value.get("url", "")) if source == "url" else ""
        if source == "url" and not url:
            raise ValueError("Bitte einen direkten HTTPS-Link zu einem Bild oder GIF verwenden.")
        upload = await asyncio.to_thread(decode_upload, value["upload"]) if source == "upload" and "upload" in value else None
        result[slot] = (source, url, upload)
    return result


async def save(db, guild_id, action, prepared):
    for slot, (source, url, upload) in prepared.items():
        if source == "upload" and upload is None:
            async with db.execute("SELECT data FROM team_template_images WHERE guild_id=? AND action=? AND slot=?",
                                  (guild_id, action, slot)) as cursor:
                old = await cursor.fetchone()
            if not old or not old[0]:
                raise ValueError("Bitte ein Bild oder GIF hochladen.")
            continue  # An unchanged upload stays private in the database.
        await db.execute("""INSERT OR REPLACE INTO team_template_images
            (guild_id,action,slot,source,url,digest,mime,extension,name,data)
            VALUES (?,?,?,?,?,?,?,?,?,?)""", (guild_id, action, slot, source, url,
            *(upload.get(key) if upload else None for key in ("digest", "mime", "extension", "name", "data"))))


async def get_image(db, guild_id, action, slot, digest):
    async with db.execute("""SELECT data,mime,extension FROM team_template_images
            WHERE guild_id=? AND action=? AND slot=? AND digest=? AND source='upload'""",
            (guild_id, action, slot, digest)) as cursor:
        return await cursor.fetchone()


async def discord_media(guild_id, action, template):
    import discord
    from utils import db_paths, team_update_store as store

    urls, files = {}, []
    try:
        async with db_paths.connect(store.DB_PATH) as db:
            await store.ensure_schema(db)
            for slot in SLOTS:
                value = template.get("media", {}).get(slot, {})
                if value.get("source") == "url":
                    urls[slot] = value["url"]
                elif value.get("source") == "upload":
                    row = await get_image(db, guild_id, action, slot, value.get("digest", ""))
                    if row:
                        filename = f"team-update-{slot}.{row[2]}"
                        files.append(discord.File(io.BytesIO(row[0]), filename=filename))
                        urls[slot] = f"attachment://{filename}"
        return urls, files
    except Exception:
        for file in files:
            file.close()
        raise
