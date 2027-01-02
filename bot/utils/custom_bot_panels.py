"""Move persisted interactive panels between bot identities without replaying actions."""
from __future__ import annotations

import asyncio
import hashlib
import json
import io
import os
import re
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


# Shown permanently, also when they only contain text or a link.
DISPLAY = re.compile(r"panel|teamlist|sticky|honeypot|mc_status|verification_config|guild_setup|discord_control")
# discord.py invents 32 hex digits for short-lived menus. Nothing can revive them.
TEMPORARY = re.compile(r"[a-f0-9]{32}")
STORES = ("rr.db", "j2c_data.db")
SKIPPED = {Path(store.DB).name, "panel_emoji_refs.db"}


def _message_columns(columns):
    """Message column with the channel column that belongs to it."""
    for column in sorted(columns):
        if column == "message_id" or column.endswith("_message_id"):
            prefix = column[:-len("message_id")]
            yield column, next((name for name in (prefix + "channel_id", "channel_id", "panel_channel_id", "control_channel_id") if name in columns), None)
        elif column == "sticky_message" and "sticky_channel" in columns:
            yield column, "sticky_channel"


def _references(guild_id):
    """Saved messages of one server: message -> channel, permanence and where its ID is stored."""
    found, ticket_channels = {}, set()

    def add(mid, cid, display):
        if str(mid or "").isdigit() and str(cid or "").isdigit():
            entry = found.setdefault(str(mid), {"channel": str(cid), "display": False, "places": []})
            entry["display"] = entry["display"] or display
            return entry

    for path in [*sorted(Path("db").glob("*.db")), *map(Path, STORES)]:
        if path.name in SKIPPED or not path.exists():
            continue
        with closing(sqlite3.connect(path, timeout=15)) as db:
            for (table,) in db.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall():
                columns = {row[1] for row in db.execute(f"PRAGMA table_info({_quote(table)})")}
                if "guild_id" not in columns:
                    continue
                # Finished giveaways stay where they are.
                running = table == "Giveaway" and "ended" in columns
                for column, channel in _message_columns(columns):
                    if channel is None:
                        continue
                    for mid, cid in db.execute(f"SELECT {_quote(column)},{_quote(channel)} FROM {_quote(table)} WHERE guild_id=? AND {_quote(column)} IS NOT NULL AND ({'COALESCE(ended,0)' if running else '0'})=0", (guild_id,)):
                        entry = add(mid, cid, bool(DISPLAY.search(table)) or column == "panel_message_id")
                        if entry:
                            entry["places"].append((str(path), table, column))
            if path.name == "applications.db" and {"applications", "app_panels"} <= {row[0] for row in db.execute("SELECT name FROM sqlite_master")}:
                # Open applications are decided in the results channel.
                for mid, cid in db.execute("""SELECT a.message_id,COALESCE(NULLIF(c.results_channel_id,0),p.results_channel_id) FROM applications a
                        JOIN app_categories c ON c.category_id=a.category_id JOIN app_panels p ON p.panel_id=c.panel_id
                        WHERE a.guild_id=? AND a.status='open' AND a.message_id IS NOT NULL""", (guild_id,)):
                    entry = add(mid, cid, False)
                    if entry:
                        entry["places"].append((str(path), "applications", "message_id"))
            if path.name == "ticket.db" and db.execute("SELECT 1 FROM sqlite_master WHERE name='open_tickets'").fetchone():
                ticket_channels.update(str(row[0]) for row in db.execute("SELECT channel_id FROM open_tickets WHERE guild_id=? AND closed_at IS NULL", (guild_id,)))
    from utils import panel_emojis
    if ticket_channels and Path(panel_emojis.DB).exists():
        # Buttons inside open tickets have no table of their own.
        with closing(sqlite3.connect(panel_emojis.DB, timeout=15)) as db:
            for channel in sorted(ticket_channels):
                for (mid,) in db.execute("SELECT message_id FROM panel_refs WHERE channel_id=?", (channel,)):
                    add(mid, channel, False)
    _add_linked_rows(guild_id, found)
    return found


def _add_linked_rows(guild_id, found):
    """Entries, winners and logs name a message without its channel. They move along."""
    known = {place for entry in found.values() for place in entry["places"]}
    for path in [*sorted(Path("db").glob("*.db")), *map(Path, STORES)]:
        if path.name in SKIPPED or not path.exists():
            continue
        with closing(sqlite3.connect(path, timeout=15)) as db:
            for (table,) in db.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall():
                columns = {row[1] for row in db.execute(f"PRAGMA table_info({_quote(table)})")}
                for column in columns:
                    place = (str(path), table, column)
                    if place in known or column != "message_id" and not column.endswith("_message_id"):
                        continue
                    where, values = (" AND guild_id=?", (guild_id,)) if "guild_id" in columns else ("", ())
                    for (mid,) in db.execute(f"SELECT DISTINCT {_quote(column)} FROM {_quote(table)} WHERE {_quote(column)} IS NOT NULL{where}", values):
                        if str(mid) in found:
                            found[str(mid)]["places"].append(place)


def _usable_controls(components):
    """A button or menu that the bot still answers after a restart."""
    if isinstance(components, list):
        return any(_usable_controls(item) for item in components)
    if not isinstance(components, dict):
        return False
    custom_id = components.get("custom_id")
    if custom_id and not components.get("disabled") and not TEMPORARY.fullmatch(str(custom_id)):
        return True
    return any(_usable_controls(value) for value in components.values() if isinstance(value, (list, dict)))


def _replace_references(old_id, new_id, locations):
    """IDs are globally unique. Only replace explicit message reference fields."""
    for path, table, column in locations:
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
    target = str(bot.user.id)
    allowed = {str(i) for i in previous_ids if i} - {target}
    found = await asyncio.to_thread(_references, int(guild_id))
    from utils import extras_store
    counting = await asyncio.to_thread(extras_store.counting_get, int(guild_id))
    counting_message = str(counting.get("rules_message") or "")
    if counting_message.isdigit() and str(counting.get("rules_channel") or "").isdigit():
        found[counting_message] = {"channel": str(counting["rules_channel"]), "display": True, "places": []}
    # A previous switch may have stopped between Discord send and DB updates.
    with store.connection() as db:
        for mid, cid in db.execute("SELECT old_message_id,channel_id FROM custom_bot_panel_moves WHERE guild_id=? AND target_bot_id=? AND state<>'done'",
                                   (str(guild_id), target)):
            found.setdefault(str(mid), {"channel": str(cid), "display": False, "places": []})
    # Panels first, then the newest controls.
    order = sorted(found.items(), key=lambda item: (not item[1]["display"], -int(item[0])))
    report = {"moved": 0, "failed": 0, "skipped": 0}
    mapping = {}
    checked_channels = {}
    try:
        await _move(bot, guild_id, target, allowed, order, counting_message, report, mapping, checked_channels)
    finally:
        # Also after the time limit: moved controls have to work at once.
        _refresh_memory(bot, mapping)
        _write_report(guild_id, report)
    role_panels = getattr(bot.get_cog("ReactionRoles"), "engine", None)
    if role_panels and mapping:
        # A copy comes without reactions. This bot adds its own.
        with migration_access():
            await role_panels.moved(int(guild_id), mapping)
    return report


def _write_report(guild_id, report):
    with store.connection() as db:
        db.execute("UPDATE custom_bots SET panel_report=? WHERE guild_id=?", (json.dumps(report), str(guild_id)))


async def _move(bot, guild_id, target, allowed, order, counting_message, report, mapping, checked_channels):
    from utils import extras_store
    with migration_access():
        for mid, entry in order:
            cid = entry["channel"]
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
                    if old.get("author", {}).get("id") not in allowed or not (entry["display"] or _usable_controls(old.get("components"))):
                        report["skipped"] += 1
                        continue
                    # Journal before sending; enforce_nonce makes a short retry idempotent.
                    nonce = hashlib.sha256(f"custom:{guild_id}:{mid}:{target}".encode()).hexdigest()[:24]
                    with store.connection() as db:
                        db.execute("INSERT OR IGNORE INTO custom_bot_panel_moves(guild_id,old_message_id,channel_id,target_bot_id) VALUES (?,?,?,?)",
                                   (str(guild_id), mid, cid, target))
                    # Find a send made before a crash even after nonce retention expired.
                    recent = await bot.http.logs_from(int(cid), limit=100) if journal else []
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
                await asyncio.to_thread(_replace_references, mid, new_id, entry["places"])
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
