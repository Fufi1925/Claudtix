"""Portable configuration adapters; no member history or application credentials."""

from __future__ import annotations

import asyncio
import json


async def ensure_storage(key, guild_id):
    """Initialize current schemas before importing into a previously unused module."""
    import aiosqlite

    if key in {"activity-check", "shifts"}:
        from utils import team_operations

        async with team_operations.connection():
            pass
    elif key == "sticky":
        from utils import sticky_messages

        async with sticky_messages.connection():
            pass
    elif key == "server-stats":
        from utils import server_stats_store

        await server_stats_store.get(guild_id)
    elif key == "custom-commands":
        from utils import custom_commands

        db = await custom_commands.connect()
        await db.close()
    elif key == "applications":
        from utils import application_store

        async with aiosqlite.connect(application_store.APP_DB) as db:
            await application_store.ensure_schema(db)
            await db.commit()
    elif key == "tickets":
        from api.ticket_panels import ensure_schema

        async with aiosqlite.connect("db/ticket.db") as db:
            await ensure_schema(db)
            await db.commit()
    elif key == "supportqueue":
        from utils import support_queue

        async with aiosqlite.connect(support_queue.DB_PATH) as db:
            await support_queue.ensure_schema(db)
    elif key == "invites":
        from utils import invite_service

        await asyncio.to_thread(invite_service.load, 0)
    elif key in {"booster", "jail"}:
        from utils import extras_store, template_scan

        ensure = {
            "booster": extras_store.boost_ensure,
            "jail": extras_store.jail_ensure,
        }[key]
        async with aiosqlite.connect(template_scan.FEATURE_TABLES[key][1]) as db:
            await ensure(db)
    elif key in {"customroles", "j2c"}:
        from utils import voice_store, template_scan

        ensure = {
            "customroles": voice_store.customrole_ensure,
            "j2c": voice_store.j2c_ensure,
        }[key]
        async with aiosqlite.connect(template_scan.FEATURE_TABLES[key][1]) as db:
            await ensure(db)
    elif key in {"teamlist", "teamupdate", "verification"}:
        from utils import teamlist_store, team_update_store, verify_store

        store = {
            "teamlist": teamlist_store,
            "teamupdate": team_update_store,
            "verification": verify_store,
        }[key]
        async with aiosqlite.connect(store.DB_PATH) as db:
            await store.ensure_schema(db)


async def decode_media(row):
    from utils.teamlist_media import decode_upload

    raw = row.get("data")
    if isinstance(raw, dict) and set(raw) == {"_template_image"}:
        image = await asyncio.to_thread(
            decode_upload, {"data_url": raw["_template_image"], "name": row.get("name")}
        )
        # Never trust dimensions, MIME or digest from a shared template.
        return {**row, **image}
    if raw is not None:
        raise ValueError("Ungültige Bilddaten in der Vorlage.")
    return row


def prepare_row(key, table, row, *, premium):
    """Runtime identifiers never cross servers; plan limits remain effective."""
    from utils import template_scan

    row = {k: v for k, v in row.items() if k not in template_scan.DROP_COLUMNS}
    # Integer AUTOINCREMENT identities are local; string custom-counter IDs are not.
    if table != "server_stats_custom" and isinstance(row.get("id"), int):
        row.pop("id", None)
    if key in {"activity-check", "shifts"} and table == "team_tool_settings":
        if row.get("kind") != key:
            raise ValueError(
                "Diese Team-Einstellungen gehören nicht zur gewählten Funktion."
            )
    if table == "server_stats":
        from utils import server_stats_store

        row.pop("category_id", None)
        for kind in server_stats_store.GLOBAL_KINDS:
            row[f"{kind}_enabled"] = 0
            row[f"{kind}_channel_id"] = None
        if not premium:
            for kind in server_stats_store.PREMIUM_KINDS:
                row[f"{kind}_enabled"] = 0
    if table == "server_stats_custom":
        from utils import server_stats_store

        row["channel_id"] = None
        if row.get("source", "members") in server_stats_store.PREMIUM_SOURCES and not premium:
            raise ValueError("Online-Statistiken benötigen Premium auf dem Zielserver.")
        # Without its role a statistic would suddenly count everybody.
        if row.get("role_id") is None or row["role_id"] and "filters" in row and not server_stats_store.read_filters(row["filters"])["roles"]:
            raise ValueError("Die gezählte Rolle einer Statistik gibt es auf diesem Server nicht.")
    if table == "server_stats_styles" and not premium:
        raise ValueError("Eigene Zählertexte benötigen Premium auf dem Zielserver.")
    if table == "support_queue" and not premium:
        row["show_banner"] = 1
    if table == "support_queue":
        # Audio identifiers are local to a guild, including in older templates.
        row.update(audio_open="{}", audio_closed="{}")
    if table == "sticky_messages":
        from utils import sticky_messages

        payload = json.loads(row.get("payload_json") or "null")
        if isinstance(payload, dict):
            row["payload_json"] = json.dumps(
                sticky_messages.normalize_payload(payload), ensure_ascii=False
            )
    return row


async def import_logging(guild, block, bot, resolve, references=None):
    if bot is None or bot.get_cog("Logging") is None:
        raise ValueError("Das Logging-Modul ist gerade nicht geladen.")
    config = resolve(block.get("config") or {})
    if not isinstance(config, dict):
        raise ValueError("Ungültige Logging-Einstellungen.")
    channels = config.get("log_channels") or {}
    created = {int(c.id) for c in (references or {}).get("channel", {}).values()}
    channels = {
        key: value
        for key, value in channels.items()
        if value and (int(value) in created or guild.get_channel(int(value)))
    }
    enabled = {
        key: bool(value) and key in channels
        for key, value in (config.get("log_enabled") or {}).items()
    }
    await bot.get_cog("Logging")._save_log_config(
        guild.id,
        channels,
        enabled,
        ignore_channels=[int(v) for v in config.get("ignore_channels", []) if v],
        ignore_roles=[int(v) for v in config.get("ignore_roles", []) if v],
        ignore_users=[],
        auto_delete_duration=config.get("auto_delete_duration"),
    )


async def write_row(db, table, row, identities, *, premium):
    """Map local panel identities without touching another server's rows."""
    if table == "ticket_preferences":
        parent = {"panel": "ticket_panels", "category": "ticket_categories"}.get(
            row.get("scope")
        )
        mapped = identities.get(parent, {}).get(row.get("object_id"))
        if mapped is None:
            raise ValueError(
                "Die zugehörigen Ticket-Einstellungen konnten keinem Panel zugeordnet werden."
            )
        row["object_id"] = mapped
    primary = {
        "app_panels": "panel_id",
        "ticket_panels": "panel_id",
        "app_categories": "category_id",
        "ticket_categories": "category_id",
    }.get(table)
    source_id = row.pop(primary, None) if primary else None
    if table in {"app_categories", "ticket_categories"} and row.get("panel_id"):
        parent = "app_panels" if table == "app_categories" else "ticket_panels"
        mapped = identities.get(parent, {}).get(row["panel_id"])
        if mapped is None:
            raise ValueError(
                "Die zugehörige Panel-Konfiguration konnte nicht übernommen werden."
            )
        row["panel_id"] = mapped

    identity = ["guild_id", "name"] if primary else []
    if table in {"app_categories", "ticket_categories"}:
        identity.append("panel_id")
    if table == "teamlist_groups":
        primary, identity = "id", ["guild_id", "role_id"]
    if identity:
        condition = " AND ".join(f"{column} IS ?" for column in identity)
        existing = await (
            await db.execute(
                f"SELECT {primary} FROM {table} WHERE {condition} LIMIT 1",
                tuple(row.get(column) for column in identity),
            )
        ).fetchone()
        if existing:
            # UPDATE preserves already published panel/message references.
            await db.execute(
                f"UPDATE {table} SET {', '.join(f'{column}=?' for column in row)} "
                f"WHERE {primary}=? AND guild_id=?",
                (*row.values(), existing[0], row["guild_id"]),
            )
            identities.setdefault(table, {})[source_id] = existing[0]
            return
        if table == "app_panels":
            from utils.application_store import MAX_PANELS

            count = (
                await (
                    await db.execute(
                        "SELECT COUNT(*) FROM app_panels WHERE guild_id=?",
                        (row["guild_id"],),
                    )
                ).fetchone()
            )[0]
            if count >= MAX_PANELS:
                raise ValueError("Das Limit für Bewerbungs-Panels ist erreicht.")
        if table == "app_categories":
            from utils.application_store import MAX_CATEGORIES

            count = (
                await (
                    await db.execute(
                        "SELECT COUNT(*) FROM app_categories WHERE guild_id=? AND panel_id=?",
                        (row["guild_id"], row["panel_id"]),
                    )
                ).fetchone()
            )[0]
            if count >= MAX_CATEGORIES:
                raise ValueError("Das Limit für Bewerbungskategorien ist erreicht.")
    if table == "server_stats_custom":
        from utils.server_stats_store import FREE_CUSTOM_COUNTERS, MAX_CUSTOM_COUNTERS

        count = (
            await (
                await db.execute(
                    "SELECT COUNT(*) FROM server_stats_custom WHERE guild_id=? AND deleted=0",
                    (row["guild_id"],),
                )
            ).fetchone()
        )[0]
        existing = await (
            await db.execute(
                "SELECT 1 FROM server_stats_custom WHERE guild_id=? AND id=?",
                (row["guild_id"], row["id"]),
            )
        ).fetchone()
        if not existing and count >= (MAX_CUSTOM_COUNTERS if premium else FREE_CUSTOM_COUNTERS):
            raise ValueError("Das Limit für eigene Statistiken ist erreicht.")
    if table == "custom_commands":
        from utils.custom_commands import (
            FREE_MAX_COMMANDS,
            PREMIUM_MAX_COMMANDS,
            valid_name,
        )

        if not valid_name(row.get("name", "")):
            raise ValueError("Ungültiger Name für einen eigenen Befehl.")
        count = (
            await (
                await db.execute(
                    "SELECT COUNT(*) FROM custom_commands WHERE guild_id=?",
                    (row["guild_id"],),
                )
            ).fetchone()
        )[0]
        existing = await (
            await db.execute(
                "SELECT 1 FROM custom_commands WHERE guild_id=? AND name=? COLLATE NOCASE",
                (row["guild_id"], row["name"]),
            )
        ).fetchone()
        if not existing and count >= (
            PREMIUM_MAX_COMMANDS if premium else FREE_MAX_COMMANDS
        ):
            raise ValueError("Das Limit für eigene Befehle ist erreicht.")
    cursor = await db.execute(
        f"INSERT OR REPLACE INTO {table} ({', '.join(row)}) VALUES ({', '.join('?' for _ in row)})",
        tuple(row.values()),
    )
    if primary and source_id is not None:
        identities.setdefault(table, {})[source_id] = cursor.lastrowid
    if table == "teamlist_images":
        await db.execute(
            "UPDATE teamlist SET image_key=? WHERE guild_id=?",
            (row["digest"], row["guild_id"]),
        )


async def refresh_runtime(bot, guild_id, keys):
    """Invalidate live caches after committing settings, without sending panels."""
    if not bot:
        return
    if "sticky" in keys:
        cog = bot.get_cog("StickyMessageListener")
        if cog and hasattr(cog, "refresh"):
            await cog.refresh(guild_id)
    if "server-stats" in keys:
        cog, guild = bot.get_cog("ServerStats"), bot.get_guild(guild_id)
        if cog and guild:
            cog.schedule(guild)
    if "custom-commands" in keys:
        cog = bot.get_cog("CustomCommandsService")
        if cog:
            await cog.refresh(guild_id, sync_slash=False)
            cog.schedule_slash_sync(guild_id)
