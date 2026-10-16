"""Move persisted interactive panels between bot identities without replaying actions."""
from __future__ import annotations

import asyncio
import hashlib
import json
import io
import os
import time
import sqlite3
from contextlib import closing
from pathlib import Path
from urllib.parse import urlparse

import aiohttp
import discord
from discord.http import Route

from utils import custom_bots as store
from utils.custom_bot_scope import migration_access


def _quote(value):
    return '"' + value.replace('"', '""') + '"'


def _locations(guild_id, wanted):
    if not wanted:
        return {}
    locations = {}
    for path in [*Path("db").glob("*.db"), Path("rr.db")]:
        if path.name == Path(store.DB).name or not path.exists():
            continue
        with closing(sqlite3.connect(path, timeout=15)) as db:
            for (table,) in db.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall():
                columns = {r[1] for r in db.execute(f"PRAGMA table_info({_quote(table)})")}
                for column in columns:
                    if column != "message_id" and not column.endswith("_message_id"):
                        continue
                    where, values = f"{_quote(column)} IS NOT NULL", []
                    if "guild_id" in columns:
                        where += " AND guild_id=?"
                        values.append(str(guild_id))
                    for (value,) in db.execute(f"SELECT DISTINCT {_quote(column)} FROM {_quote(table)} WHERE {where}", values):
                        if str(value) in wanted:
                            locations.setdefault(str(value), []).append((str(path), table, column))
    return locations


def _replace_references(old_id, new_id, locations):
    """IDs are globally unique. Only replace explicit message reference fields."""
    for path, table, column in locations.get(str(old_id), []):
        with closing(sqlite3.connect(path, timeout=15)) as db:
            try:
                db.execute(f"UPDATE {_quote(table)} SET {_quote(column)}=? WHERE {_quote(column)}=?", (str(new_id), str(old_id)))
            except sqlite3.IntegrityError:
                if table not in ("panel_refs", "custom_command_legacy_refs"):
                    raise
                # Send-time registration may already have inserted the new ID.
                db.execute(f"DELETE FROM {_quote(table)} WHERE {_quote(column)}=?", (str(old_id),))
            db.commit()


async def _send_copy(bot, channel_id, old, payload):
    """Reupload owned attachments; old signed CDN URLs must not outlive their source."""
    attachments = old.get("attachments", [])
    if not attachments:
        return await bot.http.request(Route("POST", "/channels/{channel_id}/messages", channel_id=int(channel_id)), json=payload)
    if sum(int(a.get("size", 0)) for a in attachments) > 25 * 1024 * 1024:
        raise ValueError("The panel attachments exceed the transfer limit.")
    files, substitutions = [], {}
    async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=40)) as session:
        for attachment in attachments:
            url = attachment.get("url", "")
            parsed = urlparse(url)
            if parsed.scheme != "https" or parsed.hostname not in ("cdn.discordapp.com", "media.discordapp.net"):
                raise ValueError("Unexpected attachment host.")
            async with session.get(url, allow_redirects=False) as response:
                if response.status != 200:
                    raise ValueError("Panel attachment is unavailable.")
                data = bytearray()
                async for chunk in response.content.iter_chunked(65536):
                    data.extend(chunk)
                    if len(data) > 25 * 1024 * 1024:
                        raise ValueError("Panel attachment is too large.")
            name = str(attachment["filename"])
            files.append(discord.File(io.BytesIO(data), filename=name, description=attachment.get("description")))
            substitutions[url] = "attachment://" + name
            substitutions[attachment.get("proxy_url", url)] = "attachment://" + name

    def rewrite(value):
        if isinstance(value, str):
            return substitutions.get(value, value)
        if isinstance(value, list):
            return [rewrite(item) for item in value]
        if isinstance(value, dict):
            return {key: rewrite(item) for key, item in value.items()}
        return value

    payload = rewrite(payload)
    payload["attachments"] = [{"id": i, "filename": file.filename, "description": file.description} for i, file in enumerate(files)]
    form = [{"name": "payload_json", "value": json.dumps(payload)}]
    form.extend({"name": f"files[{i}]", "value": file.fp, "filename": file.filename, "content_type": "application/octet-stream"} for i, file in enumerate(files))
    try:
        return await bot.http.request(Route("POST", "/channels/{channel_id}/messages", channel_id=int(channel_id)), form=form, files=files)
    finally:
        for file in files:
            file.close()


def _refresh_memory(bot, mapping):
    """Persistent views and common cog caches retain message IDs in memory."""
    views = bot._connection._view_store
    for name in ("_views", "_synced_message_views"):
        registry = getattr(views, name, {})
        for old, new in mapping.items():
            if old in registry:
                registry[new] = registry.pop(old)
                view = registry[new]
                if hasattr(view, "_cache_key"):
                    view._cache_key = new

    def replace(value, depth=0):
        if depth > 7:
            return value
        if isinstance(value, int) and value in mapping:
            return mapping[value]
        if isinstance(value, str) and value.isdigit() and int(value) in mapping:
            return str(mapping[int(value)])
        if isinstance(value, dict):
            for key, item in list(value.items()):
                new_key = replace(key, depth + 1)
                value.pop(key)
                value[new_key] = replace(item, depth + 1)
        elif isinstance(value, list):
            value[:] = [replace(item, depth + 1) for item in value]
        elif isinstance(value, tuple):
            return tuple(replace(item, depth + 1) for item in value)
        return value

    for cog in bot.cogs.values():
        for name, value in list(vars(cog).items()):
            if isinstance(value, (dict, list, tuple)):
                setattr(cog, name, replace(value))


async def migrate(bot, guild_id, previous_ids):
    from utils import panel_emojis
    target = str(bot.user.id)
    allowed = {str(i) for i in previous_ids if i} - {target}
    refs, _ = await asyncio.to_thread(panel_emojis.stored_refs)
    refs = {(mid, cid) for mid, cid, gid in refs if gid == str(guild_id)}
    from utils import extras_store
    counting = await asyncio.to_thread(extras_store.counting_get, int(guild_id))
    counting_message = str(counting.get("rules_message") or "")
    if counting_message.isdigit() and str(counting.get("rules_channel") or "").isdigit():
        refs.add((counting_message, str(counting["rules_channel"])))
    # A previous switch may have stopped between Discord send and DB updates.
    with store.connection() as db:
        refs.update((r[0], r[1]) for r in db.execute(
            "SELECT old_message_id,channel_id FROM custom_bot_panel_moves WHERE guild_id=? AND target_bot_id=? AND state<>'done'",
            (str(guild_id), target)))
    locations = await asyncio.to_thread(_locations, guild_id, {mid for mid, _ in refs})
    display_panels = {mid for mid, values in locations.items() if any(
        table.startswith("teamlist") or table == "sticky_messages" for _, table, _ in values)}
    display_panels.add(counting_message)
    report = {"moved": 0, "failed": 0, "skipped": 0}
    mapping = {}
    checked_channels = {}
    with migration_access():
        for mid, cid in sorted(refs):
            try:
                bot.custom_bot_handover_progress = time.time()
                if store.WORKER:
                    current = store.get(guild_id)
                    if not current or current["runtime_id"] != os.environ.get("CUSTOM_BOT_RUNTIME_ID"):
                        raise RuntimeError("Custom Bot worker was superseded.")
                if cid not in checked_channels:
                    channel = await bot.http.get_channel(int(cid))
                    checked_channels[cid] = str(channel.get("guild_id", "")) == str(guild_id)
                if not checked_channels[cid]:
                    report["skipped"] += 1
                    continue
                with store.connection() as db:
                    journal = db.execute("SELECT new_message_id,state FROM custom_bot_panel_moves WHERE guild_id=? AND old_message_id=? AND target_bot_id=?",
                                         (str(guild_id), mid, target)).fetchone()
                new_id = str(journal[0]) if journal and journal[0] else None
                if new_id:
                    replacement = await bot.http.get_message(int(cid), int(new_id))
                    if str(replacement.get("author", {}).get("id")) != target:
                        report["failed"] += 1
                        continue
                if not new_id:
                    old = await bot.http.get_message(int(cid), int(mid))
                    if old.get("author", {}).get("id") not in allowed or (not old.get("components") and mid not in display_panels):
                        report["skipped"] += 1
                        continue
                    # Journal before sending; enforce_nonce makes a short retry idempotent.
                    nonce = hashlib.sha256(f"custom:{guild_id}:{mid}:{target}".encode()).hexdigest()[:24]
                    with store.connection() as db:
                        db.execute("INSERT OR IGNORE INTO custom_bot_panel_moves(guild_id,old_message_id,channel_id,target_bot_id) VALUES (?,?,?,?)",
                                   (str(guild_id), mid, cid, target))
                    # Find a send made before a crash even after nonce retention expired.
                    recent = await bot.http.logs_from(int(cid), limit=100)
                    sent = next((m for m in recent if str(m.get("nonce", "")) == nonce
                                 and str(m.get("author", {}).get("id")) == target), None)
                    if sent is None:
                        from utils.panel_emojis import normalize
                        payload = {k: old[k] for k in ("content", "embeds", "components") if old.get(k)}
                        payload = normalize(payload)
                        if old.get("flags", 0) & (1 << 15):
                            payload["flags"] = 1 << 15
                            payload.pop("content", None)
                            payload.pop("embeds", None)
                        payload.update(nonce=nonce, enforce_nonce=True, allowed_mentions={"parse": []})
                        sent = await _send_copy(bot, cid, old, payload)
                    new_id = str(sent["id"])
                    with store.connection() as db:
                        db.execute("UPDATE custom_bot_panel_moves SET new_message_id=?,state='sent' WHERE guild_id=? AND old_message_id=? AND target_bot_id=?",
                                   (new_id, str(guild_id), mid, target))
                await asyncio.to_thread(_replace_references, mid, new_id, locations)
                if mid == counting_message:
                    await asyncio.to_thread(extras_store.counting_save, int(guild_id), {"rules_message": int(new_id)})
                mapping[int(mid)] = int(new_id)
                # Delete only the confirmed source after the new reference is durable.
                try:
                    await bot.http.delete_message(int(cid), int(mid))
                except discord.NotFound:
                    pass
                with store.connection() as db:
                    db.execute("UPDATE custom_bot_panel_moves SET state='done' WHERE guild_id=? AND old_message_id=? AND target_bot_id=?",
                               (str(guild_id), mid, target))
                report["moved"] += 1
            except discord.NotFound:
                report["skipped"] += 1
            except (discord.HTTPException, sqlite3.Error, ValueError, OSError, aiohttp.ClientError, TimeoutError):
                report["failed"] += 1
            await asyncio.sleep(.15)
    _refresh_memory(bot, mapping)
    with store.connection() as db:
        db.execute("UPDATE custom_bots SET panel_report=? WHERE guild_id=?", (json.dumps(report), str(guild_id)))
    return report
