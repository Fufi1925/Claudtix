"""Settings and review message references in the existing RP database."""
import json
import time

from utils.rp_store import connection

DEFAULTS = {
    "enabled": False, "channel_id": None, "team_role_ids": [],
    "sticky_title": "", "sticky_text": "", "review_title": "", "review_text": "",
    "reaction_emoji_id": None,
}
REVIEW_LIFETIME = 86400


async def settings(guild_id):
    async with connection() as db:
        row = await (await db.execute(
            "SELECT config, sticky_channel, sticky_message FROM discord_control_settings WHERE guild_id=?",
            (str(guild_id),),
        )).fetchone()
    if row:
        return DEFAULTS | json.loads(row["config"]), row["sticky_channel"], row["sticky_message"]
    return DEFAULTS.copy(), None, None


async def save(guild_id, config):
    async with connection() as db:
        await db.execute("""
            INSERT INTO discord_control_settings(guild_id, config) VALUES(?, ?)
            ON CONFLICT(guild_id) DO UPDATE SET config=excluded.config
        """, (str(guild_id), json.dumps(config)))
        await db.commit()


async def set_sticky(guild_id, channel_id, message_id):
    async with connection() as db:
        await db.execute(
            "UPDATE discord_control_settings SET sticky_channel=?, sticky_message=? WHERE guild_id=?",
            (str(channel_id) if channel_id else None, str(message_id) if message_id else None, str(guild_id)),
        )
        await db.commit()


async def configured():
    async with connection() as db:
        rows = await (await db.execute(
            "SELECT guild_id, config, sticky_channel, sticky_message FROM discord_control_settings"
        )).fetchall()
    return {int(row["guild_id"]): (json.loads(row["config"]), row["sticky_channel"], row["sticky_message"]) for row in rows}


async def review(guild_id, source_id):
    async with connection() as db:
        return await (await db.execute("""
            SELECT * FROM discord_control_reviews WHERE guild_id=? AND source_id=?
        """, (str(guild_id), str(source_id)))).fetchone()


async def record(guild_id, source_id, channel_id, card_id, content_hash):
    async with connection() as db:
        await db.execute("""
            INSERT INTO discord_control_reviews(guild_id,source_id,channel_id,card_id,content_hash,expires_at)
            VALUES(?,?,?,?,?,?)
        """, (str(guild_id), str(source_id), str(channel_id), str(card_id), content_hash, time.time() + REVIEW_LIFETIME))
        await db.commit()


async def close(guild_id, source_id):
    async with connection() as db:
        await db.execute(
            "UPDATE discord_control_reviews SET closed=1 WHERE guild_id=? AND source_id=?",
            (str(guild_id), str(source_id)),
        )
        await db.commit()


async def expire():
    async with connection() as db:
        await db.execute("DELETE FROM discord_control_reviews WHERE expires_at<?", (time.time(),))
        await db.commit()
