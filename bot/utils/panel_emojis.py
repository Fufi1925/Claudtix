"""Keep bot-owned panel artwork current without rebuilding views or callbacks.

Only known CloudTIX emoji names/IDs and leading feature markers are changed.
The registry remembers channel/message IDs, never message bodies. Existing
stored panel references are discovered read-only from the feature databases.
"""
from __future__ import annotations

import asyncio
import ast
import copy
from contextlib import closing
import hashlib
import json
import logging
import os
from pathlib import Path
import re
import sqlite3
import sys
import time

import aiosqlite
import discord

from utils import application_emojis as applications
from utils import emoji as icons
from utils.runtime_faults import Faults

LOG = logging.getLogger("cloudtix.panel-emojis")
DB = "db/panel_emoji_refs.db"
_scan_after = None
_scan_faults = Faults()
CUSTOM = re.compile(r"<a?:([A-Za-z0-9_]{1,32}):(\d{5,22})>")
MANUAL_NAMES = {entry["name"] for entry in applications.MANIFEST["emojis"]
                if entry.get("manual_only", False)}
_names = {}
_ids = {}
_fallbacks = {}
_unicode = {}
_revision = ""
_DESIGN = ":mono-components-v2-1"
_EMOJI = re.compile("(?<!\u200d)(?:" + "|".join(sorted(map(re.escape, applications.AUTOMATIC["unicode"]), key=len, reverse=True))
                    + ")[\ufe0f\U0001f3fb-\U0001f3ff]*(?!\u200d)") if applications.AUTOMATIC["unicode"] else None


def refresh_mapping():
    """Adopt new IDs after retries; old imports remain mapped at send time."""
    global _names, _ids, _fallbacks, _unicode, _revision
    collection = applications.load_collection()
    previous = {name: getattr(icons, name, None) for entry in applications.MANIFEST["emojis"] for name in entry["constants"]}
    icons.EMOJIS = collection
    applications.apply_constants(vars(icons), collection)
    # Keep the public compatibility aliases defined after the manifest overlay
    # in emoji.py. In particular CHECK must remain a checkmark, not a cross.
    for alias, target in {"CHECKMARK": "TICK", "CHECK": "TICK", "OK": "TICK",
                          "CROSS_MARK": "CROSS", "FAIL": "ERROR", "NOT_OK": "ERROR",
                          "Developer": "ACTIVE_DEVELOPER"}.items():
        setattr(icons, alias, getattr(icons, target))
    current = {name: getattr(icons, name, None) for name in previous}
    # Native emoji constants copied by `from utils.emoji import ...` must also
    # change after a delayed upload. Match both the symbol and its old value.
    for module_name, module in list(sys.modules.items()):
        if module is None or not module_name.startswith(("cogs.", "utils.", "core.", "games.", "api.")):
            continue
        for name, old in previous.items():
            if isinstance(vars(module).get(name), str) and vars(module)[name] == old:
                vars(module)[name] = current[name]
    names, ids, fallbacks = {}, {}, {}
    for entry in applications.MANIFEST["emojis"]:
        candidates = [getattr(icons, key, None) for key in entry["constants"]]
        candidates += [collection.get(entry.get("replaces", "")), collection.get(entry["key"])]
        replacement = next((value for value in candidates if isinstance(value, str) and CUSTOM.fullmatch(value)), None)
        if replacement:
            names[entry["name"]] = replacement
            # Versioned player artwork keeps its meaning when the design changes.
            # Only exact prior managed names are remapped; user-picked icons stay.
            for old_name in entry.get("previous_names", []):
                if re.fullmatch(r"ct_player_[a-z_]+_[a-f0-9]{6}", old_name):
                    names[old_name] = replacement
            # Prefer the first neutral meaning for ambiguous fallbacks. Help
            # labels below resolve specific categories such as voice/J2C.
            if not applications._retired(entry) and not entry.get("manual_only", False):
                fallbacks.setdefault(entry["fallback"], replacement)
    tree = ast.parse(Path(icons.__file__).read_text())
    for node in tree.body:
        if not isinstance(node, ast.Assign) or not isinstance(node.value, ast.Constant) or not isinstance(node.value.value, str):
            continue
        old = CUSTOM.fullmatch(node.value.value)
        if not old:
            continue
        for target in node.targets:
            name = getattr(target, "id", "")
            replacement = getattr(icons, "VERIFICATION" if name == "THUNDER" else name, None)
            if isinstance(replacement, str) and CUSTOM.fullmatch(replacement):
                ids[old[2]] = replacement
                names[old[1]] = replacement
    _unicode = {symbol: collection[target] for symbol, target in applications.AUTOMATIC["unicode"].items()
                if CUSTOM.fullmatch(collection.get(target, ""))}
    _names, _ids, _fallbacks = names, ids, fallbacks
    from utils.links import dashboard_url
    _revision = hashlib.sha256((json.dumps(collection, sort_keys=True) + ':public-links-v2:' + dashboard_url() + _DESIGN).encode()).hexdigest()


def replace_custom(text):
    return CUSTOM.sub(lambda match: _ids.get(match[2], _names.get(match[1], match[0]) if match[1].startswith("ct_") else match[0]), str(text))


def _plain(symbol):
    return re.sub("[\ufe0f\U0001f3fb-\U0001f3ff]", "", str(symbol))


def replace_unicode(text):
    """Plain emojis become app emojis. Code and links are never touched."""
    if not _unicode or _EMOJI is None:
        return text
    text = re.sub("([0-9])\ufe0f\u20e3", "\\1\u20e3", text)
    parts = re.split(r"(`+[^`]*`+|https?://\S+)", text)
    for index in range(0, len(parts), 2):
        parts[index] = _EMOJI.sub(lambda m: _unicode.get(_plain(m[0]), m[0]), parts[index])
    return "".join(parts)


def ready():
    """All artwork the bot uses by itself is available on Discord."""
    collection = applications.load_collection()
    return all(CUSTOM.fullmatch(str(collection.get(target, ""))) for target in applications.AUTOMATIC_TARGETS)


def text_markers(text):
    """Preserve prose/code; change managed markup and leading feature icons."""
    lines, fenced = [], False
    for line in str(text).splitlines(keepends=True):
        if line.lstrip().startswith("```"):
            fenced = not fenced
            lines.append(line)
            continue
        if fenced:
            lines.append(line)
            continue
        line = replace_custom(line)
        # Covers headings and the feature list shown in the help screenshots.
        match = re.match(r"^(\s*(?:>{1,3}\s*|#{1,3}\s+)?(?:\*\*|__)?)(<a?:\w+:\d+>|[^\w\s`*<>]{1,8})(\s+(?:`»`\s*)?)(.*?)(\r?\n)?$", line)
        if match:
            custom = CUSTOM.fullmatch(match[2])
            if custom and (custom[1] in MANUAL_NAMES or custom[1].startswith("ct_help_")):
                lines.append(replace_unicode(line))
                continue
            if custom and custom[2] not in _ids and not (custom[1].startswith("ct_") and custom[1] in _names):
                lines.append(replace_unicode(line))
                continue
            label = CUSTOM.sub("", match[4]).replace("**", "").replace("__", "").strip()
            label = re.sub(r"\s+🆕.*$", "", label).strip()
            # Help rows sometimes have a trailing NEW custom emoji.
            marker = icons.help_category_emoji(label)
            if marker is None:
                marker = _fallbacks.get(match[2])
            if isinstance(marker, str) and CUSTOM.fullmatch(marker):
                line = f"{match[1]}{marker}{match[3]}{match[4]}{match[5] or ''}"
        if CUSTOM.fullmatch(str(getattr(icons, "NEW", ""))):
            line = line.replace("🆕", icons.NEW)
        lines.append(replace_unicode(line))
    return "".join(lines)


def emoji_payload(value, label=""):
    if not isinstance(value, dict):
        return value
    old = f"<{'a' if value.get('animated') else ''}:{value.get('name') or 'emoji'}:{value['id']}>" if value.get("id") else value.get("name", "")
    if value.get("id") and str(value["id"]) not in _ids and not (str(value.get("name", "")).startswith("ct_") and value.get("name") in _names):
        return value
    replacement = (replace_custom(old) if value.get("name") in MANUAL_NAMES or str(value.get("name")).startswith("ct_help_")
                   else icons.help_category_emoji(label) or replace_custom(old))
    if replacement == old:
        replacement = _unicode.get(_plain(old)) or _fallbacks.get(old, old)
    match = CUSTOM.fullmatch(str(replacement))
    return {"id": match[2], "name": match[1], "animated": str(replacement).startswith("<a:")} if match else value


def _control(node):
    """Discord shows app emojis in labels only through the emoji field."""
    label = node.get("label")
    if isinstance(label, str) and node.get("type") in (None, 2) and _EMOJI and ("value" in node or node.get("type") == 2):
        found = _EMOJI.match(label.strip())
        if found and _unicode.get(_plain(found[0])):
            rest = label.strip()[found.end():].strip()
            if not node.get("emoji"):
                node["emoji"] = emoji_payload({"name": found[0]})
            if rest:
                node["label"] = rest
            elif node.get("type") == 2:
                node.pop("label")
    if isinstance(node.get("placeholder"), str) and _EMOJI:
        node["placeholder"] = _EMOJI.sub("", node["placeholder"]).strip() or node["placeholder"]


def normalize(payload, own=False):
    """Work on serialized payloads; callback IDs, roles and URLs stay intact."""
    result = copy.deepcopy(payload)
    if own:
        # An owner's emojis stay. Only artwork Discord no longer has is renewed.
        def renew(node):
            if isinstance(node, list):
                return [renew(item) for item in node]
            if isinstance(node, dict):
                emoji = node.get("emoji")
                value = {key: item if key in ("url", "custom_id", "emoji") else renew(item) for key, item in node.items()}
                if isinstance(emoji, dict) and emoji.get("name") in applications.RETIRED_NAMES:
                    value["emoji"] = emoji_payload(emoji)
                return value
            if isinstance(node, str):
                return CUSTOM.sub(lambda m: _names.get(m[1], m[0]) if m[1] in applications.RETIRED_NAMES else m[0], node)
            return node
        return renew(result)
    before = _text_size(result)
    from utils.links import migrate_public_links
    def support_controls(node):
        if isinstance(node, list):
            return any(support_controls(child) for child in node)
        if isinstance(node, dict):
            if re.fullmatch(r"cloudtix:sc:S-[A-F0-9]{10}:(?:claim|close|transfer|comment|review|rate[1-5])", str(node.get("custom_id", ""))):
                return True
            return any(support_controls(child) for child in node.values() if isinstance(child, (list, dict)))
        return False
    is_support_card = support_controls(result)

    def walk(node):
        if isinstance(node, list):
            for child in node:
                walk(child)
        elif isinstance(node, dict):
            _control(node)
            if "emoji" in node:
                node["emoji"] = emoji_payload(node["emoji"], node.get("label", ""))
            for key, value in list(node.items()):
                if isinstance(value, str) and key in ("url", "proxy_url", "content", "description", "title", "text", "value", "name"):
                    # Links in existing bot panels and registered DMs migrate
                    # together with freshly sent messages. Callback IDs stay intact.
                    value = node[key] = migrate_public_links(value)
                if key in ("content", "description", "title", "text", "value", "name") and isinstance(value, str):
                    # Component IDs/select values and attachment names are
                    # identifiers, not editable message prose.
                    if (key == "value" and "label" in node) or (key == "name" and ("id" in node or "filename" in node)):
                        continue
                    node[key] = text_markers(value)
                    if is_support_card and key == "content":
                        # Repair only the exact generated case detail lines.
                        # Mentions, prose and deliberately selected custom art
                        # are never globally replaced by their Unicode shape.
                        for symbol, constant, label, mention in (
                            (r"#\ufe0f?\u20e3", "PANEL_CHANNEL", "Kanal|Channel", r"<#\d+>"),
                            ("@", "PANEL_USER", "Nutzer|User", r"<@\d+>"),
                        ):
                            replacement = getattr(icons, constant, "")
                            if CUSTOM.fullmatch(replacement):
                                pattern = rf"(?m)^(• ){symbol}( \*\*(?:{label}):\*\* {mention})"
                                node[key] = re.sub(pattern, lambda m: m[1] + replacement + m[2], node[key])
                elif isinstance(value, (list, dict)) and key != "emoji":
                    walk(value)
    walk(result)
    if _text_size(result) > 4000 >= before:
        # App emojis need more characters. A long text stays complete instead.
        return copy.deepcopy(payload)
    return result


def _text_size(node):
    if isinstance(node, list):
        return sum(map(_text_size, node))
    if not isinstance(node, dict):
        return 0
    own = len(str(node.get("content") or "")) if node.get("type") == 10 else 0
    return own + sum(_text_size(value) for value in node.values() if isinstance(value, (list, dict)))


async def schema(db):
    await db.execute("""CREATE TABLE IF NOT EXISTS panel_refs (
        message_id TEXT PRIMARY KEY, channel_id TEXT NOT NULL, guild_id TEXT,
        revision TEXT DEFAULT '', attempts INTEGER DEFAULT 0, retry_at REAL DEFAULT 0)""")
    await db.execute("""CREATE TABLE IF NOT EXISTS panel_channels (
        channel_id TEXT PRIMARY KEY, revision TEXT DEFAULT '', retry_at REAL DEFAULT 0)""")
    await db.commit()


async def remember(channel_id, message_id, guild_id=None):
    if not str(channel_id or "").isdigit() or not str(message_id or "").isdigit():
        return
    async with aiosqlite.connect(DB, timeout=30) as db:
        await schema(db)
        await db.execute("INSERT OR IGNORE INTO panel_refs (message_id,channel_id,guild_id) VALUES (?,?,?)",
                         (str(message_id), str(channel_id), str(guild_id) if guild_id else None))
        await db.commit()


def stored_refs():
    """Read only channel/message reference columns, never stored user content."""
    global _scan_after
    refs, channels = set(), set()
    deadline = time.monotonic() + 30
    quote = lambda name: '"' + name.replace('"', '""') + '"'
    paths = sorted(path for path in Path("db").glob("*.db") if path.name != Path(DB).name)
    if _scan_after is not None:
        paths = [p for p in paths if p.name > _scan_after]+[p for p in paths if p.name <= _scan_after]
    for path in paths:
        try:
            with closing(sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True, timeout=1)) as db:
                db.set_progress_handler(lambda: int(time.monotonic() > deadline), 1000)
                tables = [row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")]
                for table in tables:
                    columns = {row[1] for row in db.execute(f"PRAGMA table_info({quote(table)})")}
                    for channel in sorted(c for c in columns if c == "channel_id" or c.endswith("_channel_id")):
                        for (cid,) in db.execute(f"SELECT DISTINCT {quote(channel)} FROM {quote(table)} WHERE {quote(channel)} IS NOT NULL"):
                            if str(cid or "").isdigit():
                                channels.add(str(cid))
                    for message in sorted(c for c in columns if c == "message_id" or c.endswith("_message_id")):
                        prefix = message[:-len("message_id")]
                        channel = next((c for c in (prefix + "channel_id", "channel_id", "panel_channel_id", "control_channel_id") if c in columns), None)
                        if not channel:
                            continue
                        fields = [quote(channel), quote(message), quote("guild_id") if "guild_id" in columns else "NULL"]
                        for cid, mid, gid in db.execute(f"SELECT {','.join(fields)} FROM {quote(table)} WHERE {quote(message)} IS NOT NULL"):
                            if str(cid or "").isdigit() and str(mid or "").isdigit():
                                refs.add((str(mid), str(cid), str(gid) if gid else None))
            _scan_faults.success(path.name)
        except sqlite3.Error as error:
            if time.monotonic() < deadline and _scan_faults.failed(path.name,(type(error).__name__,getattr(error,'sqlite_errorcode',None))):
                LOG.warning("Panel reference scan skipped an unavailable database: %s (%s)", path.name,type(error).__name__)
        if time.monotonic() > deadline:
            # Continue AFTER the last attempted database next time. Always
            # starting at the first file starved references near the end.
            _scan_after = path.name
            if _scan_faults.failed('budget','continuing'):
                LOG.info("Panel reference discovery continues with the next database on its next sweep")
            break
    else:
        _scan_after = None
        _scan_faults.success('budget')
    return refs, channels


def _actor_scope(bot):
    ids = [str(guild.id) for guild in bot.guilds]
    from utils.custom_bots import WORKER
    clause = "guild_id IN (" + ",".join("?" for _ in ids) + ")" if ids else "0"
    return ("(" + clause + " OR guild_id IS NULL)", ids) if not WORKER else (clause, ids)


async def discover_recent(bot):
    """Find unregistered older help menus in configured feature channels.

    Discord has no bot-author-only history endpoint. Read at most the latest
    50 messages per configured channel once per artwork revision, retaining
    only own panel IDs. Never scan arbitrary guild conversation history.
    """
    design_revision = hashlib.sha256(applications.NEUTRAL_PACK.read_bytes() + _revision.encode()).hexdigest()
    owned_channels = {str(channel.id) for guild in bot.guilds for channel in [*guild.text_channels, *guild.threads]}
    async with aiosqlite.connect(DB, timeout=30) as db:
        async with db.execute("SELECT channel_id FROM panel_channels WHERE revision<>? AND retry_at<=?",
                              (design_revision, time.time())) as cursor:
            channels = [row for row in await cursor.fetchall() if str(row[0]) in owned_channels][:20]
        for (cid,) in channels:
            try:
                channel = bot.get_channel(int(cid)) or await bot.fetch_channel(int(cid))
                if hasattr(channel, "history"):
                    async for message in channel.history(limit=50):
                        if message.author.id == bot.user.id and (message.components or message.embeds):
                            await db.execute("INSERT OR IGNORE INTO panel_refs (message_id,channel_id,guild_id) VALUES (?,?,?)",
                                             (str(message.id), cid, str(message.guild.id) if message.guild else None))
                await db.execute("UPDATE panel_channels SET revision=? WHERE channel_id=?", (design_revision, cid))
            except (discord.NotFound, discord.Forbidden, AttributeError):
                await db.execute("UPDATE panel_channels SET revision=? WHERE channel_id=?", (design_revision, cid))
            except discord.HTTPException:
                await db.execute("UPDATE panel_channels SET retry_at=? WHERE channel_id=?", (time.time() + 300, cid))
            await db.commit()
            await asyncio.sleep(.3)


async def refresh_panels(bot, guild_id=None, protected=None):
    actor_scope, actor_ids = _actor_scope(bot)
    async with aiosqlite.connect(DB, timeout=30) as db:
        await schema(db)
        selected_guild = " AND guild_id=?" if guild_id else ""
        async with db.execute("SELECT message_id,channel_id,guild_id,attempts FROM panel_refs WHERE revision<>? AND retry_at<=? AND " + actor_scope + selected_guild + " ORDER BY retry_at LIMIT 100",
                              (_revision, time.time(), *actor_ids, *([str(guild_id)] if guild_id else []))) as cursor:
            rows = await cursor.fetchall()
        updated = 0
        for mid, cid, gid, attempts in rows:
            try:
                channel = bot.get_channel(int(cid)) or await bot.fetch_channel(int(cid))
                if gid and str(getattr(getattr(channel, "guild", None), "id", "")) != gid:
                    await db.execute("UPDATE panel_refs SET revision=? WHERE message_id=?", (_revision, mid))
                    await db.commit()
                    continue
                message = await channel.fetch_message(int(mid))
                if message.author.id != bot.user.id:
                    # Stored references may point at a user's task/message.
                    await db.execute("UPDATE panel_refs SET revision=? WHERE message_id=?", (_revision, mid))
                    await db.commit()
                    continue
                old = {"components": [component.to_dict() for component in message.components],
                       "embeds": [embed.to_dict() for embed in message.embeds]}
                if not old["components"] and not old["embeds"]:
                    await db.execute("UPDATE panel_refs SET revision=? WHERE message_id=?", (_revision, mid))
                    await db.commit()
                    continue
                if message.content:
                    old["content"] = message.content
                from utils import message_style
                art = {item.get("custom_id", "") for item in message_style._walk(old["components"])}
                custom = any(str(key).startswith("cloudtix:custom:") for key in art)
                new = normalize(old, custom)
                locale_guild = gid or getattr(getattr(channel, "guild", None), "id", None)
                if locale_guild:
                    from utils import guild_i18n, guild_locale
                    copy_values = set((protected or {}).get(str(mid), ()))
                    view_store = getattr(getattr(bot, "_connection", None), "_view_store", None)
                    for item in getattr(view_store, "_views", {}).get(int(mid), {}).values():
                        copy_values.update(guild_i18n.protect(getattr(item, "view", None)))
                    new = guild_i18n.payload(new, guild_locale.language(locale_guild), copy_values)
                new, classic = message_style.convert({**new, "flags": message.flags.value}, edit=False, dm=not locale_guild)
                new.pop("flags", None)
                if classic is not None and new.get("components"):
                    # An embed becomes a card. Discord needs both old parts cleared.
                    new = {"content": None, "embeds": [], "components": new["components"], "flags": message_style.V2}
                if new != old:
                    patch = {key: value for key, value in new.items() if value != old.get(key)}
                    patch["allowed_mentions"] = {"parse": []}
                    # Raw edit preserves the existing view/callback store.
                    from discord.http import Route
                    from utils.discord_updates import message_update
                    async with message_update(int(cid)):
                        await bot.http.request(Route("PATCH", "/channels/{channel_id}/messages/{message_id}",
                                                    channel_id=int(cid), message_id=int(mid)), json=patch)
                    updated += 1
                await db.execute("UPDATE panel_refs SET revision=?,attempts=0,retry_at=0 WHERE message_id=?", (_revision, mid))
            except discord.NotFound:
                await db.execute("UPDATE panel_refs SET revision=? WHERE message_id=?", (_revision, mid))
            except discord.HTTPException as error:
                if error.status == 400:
                    # Emoji markup can be longer than Unicode. Keep the
                    # original message if Discord's size/shape limits reject it.
                    LOG.warning("Panel emoji update rejected by Discord; original preserved (channel %s, message %s)", cid, mid)
                    await db.execute("UPDATE panel_refs SET revision=? WHERE message_id=?", (_revision, mid))
                else:
                    await db.execute("UPDATE panel_refs SET attempts=attempts+1,retry_at=? WHERE message_id=?", (time.time() + min(3600, 60 * 2 ** min(attempts, 6)), mid))
            except AttributeError:
                await db.execute("UPDATE panel_refs SET attempts=attempts+1,retry_at=? WHERE message_id=?", (time.time() + min(3600, 60 * 2 ** min(attempts, 6)), mid))
            await db.commit()
            await asyncio.sleep(.3)
        if updated:
            LOG.debug("Panel emojis: checked %s saved panels, updated %s", len(rows), updated)
        return len(rows)


async def worker(bot):
    await bot.wait_until_ready()
    await asyncio.sleep(10)
    discovered_at = 0
    started = time.monotonic()
    while not bot.is_closed():
        try:
            active = [entry for entry in applications.MANIFEST["emojis"] if not applications._retired(entry)]
            collection = applications.load_collection()
            if any(not CUSTOM.fullmatch(str(collection.get(e["key"], ""))) for e in active):
                try:
                    await applications.sync_from_token(os.getenv("TOKEN", ""), reset_verification=False)
                except Exception as error:
                    LOG.warning("Emoji upload will resume (%s)", type(error).__name__)
                finally:
                    refresh_mapping()
            if time.monotonic() - discovered_at > 600:
                refs, channels = await asyncio.to_thread(stored_refs)
                async with aiosqlite.connect(DB, timeout=30) as db:
                    await schema(db)
                    await db.executemany("INSERT OR IGNORE INTO panel_refs (message_id,channel_id,guild_id) VALUES (?,?,?)", refs)
                    await db.executemany("INSERT OR IGNORE INTO panel_channels (channel_id) VALUES (?)", [(cid,) for cid in channels])
                    await db.commit()
                discovered_at = time.monotonic()
            # Old panels change once, after every new emoji is on Discord. After
            # ten minutes a missing upload no longer holds the others back.
            if ready() or time.monotonic() - started > 600:
                await discover_recent(bot)
                await refresh_panels(bot)
        except asyncio.CancelledError:
            raise
        except Exception as error:
            LOG.warning("Panel emoji synchronization will retry (%s)", type(error).__name__)
        await asyncio.sleep(60)


def install(bot):
    if getattr(bot, "_cloudtix_panel_emoji_task", None):
        return
    refresh_mapping()
    original = bot.http.request
    pending_refs = set()

    def own():
        from utils import message_style
        return message_style.mode() == "own"

    def panel_payload(value):
        if not isinstance(value, dict):
            return False
        body = value.get("data", value)
        if not isinstance(body, dict):
            return False
        from utils.links import migrate_public_links
        content = body.get("content")
        return bool(body.get("components") or body.get("embeds") or
                    isinstance(content, str) and migrate_public_links(content) != content)

    def form_payload(form):
        updated = []
        for part in form:
            if part.get("name") == "payload_json":
                value = json.loads(part["value"])
                if panel_payload(value):
                    part = dict(part, value=json.dumps(normalize(value, own())))
            updated.append(part)
        return updated

    async def register(result):
        message = result if isinstance(result, dict) and "channel_id" in result else None
        if isinstance(result, dict) and isinstance(result.get("resource"), dict):
            message = result["resource"].get("message", message)
        if message and (int(message.get("flags") or 0) & 64) == 0 and (message.get("components") or message.get("embeds")):
            try:
                await remember(message.get("channel_id"), message.get("id"), message.get("guild_id"))
            except Exception as error:
                LOG.warning("Could not register panel reference (%s)", type(error).__name__)

    def queue_registration(result):
        # Return the Discord response immediately so discord.py can register
        # callbacks before anyone presses a newly visible button.
        task = asyncio.create_task(register(result), name="cloudtix-panel-reference")
        pending_refs.add(task)
        task.add_done_callback(pending_refs.discard)

    async def request(route, **kwargs):
        managed = route.method in ("POST", "PATCH") and ("/messages" in route.path or "/callback" in route.path)
        payload = kwargs.get("json")
        form = kwargs.get("form")
        if managed and panel_payload(payload):
            kwargs["json"] = normalize(payload, own())
        elif managed and form:
            kwargs["form"] = form_payload(form)
        result = await original(route, **kwargs)
        # Only actual Discord message objects can become registry references;
        # never interaction tokens, webhook URLs or ephemeral messages.
        if managed:
            queue_registration(result)
        return result

    bot.http.request = request
    # discord.py sends interaction responses/followups through its webhook
    # adapter, bypassing HTTPClient.request. Cover that route as well.
    from discord.webhook.async_ import async_context
    adapter = async_context.get()
    original_adapter = adapter.request

    async def webhook_request(route, *args, **kwargs):
        managed = route.method in ("POST", "PATCH")
        if managed and panel_payload(kwargs.get("payload")):
            kwargs["payload"] = normalize(kwargs["payload"], own())
        if managed and kwargs.get("multipart"):
            kwargs["multipart"] = form_payload(kwargs["multipart"])
        result = await original_adapter(route, *args, **kwargs)
        if managed:
            queue_registration(result)
        return result

    adapter.request = webhook_request

    async def on_message(message):
        if bot.user and message.author.id == bot.user.id and (message.components or message.embeds):
            try:
                await remember(message.channel.id, message.id, message.guild.id if message.guild else None)
            except Exception as error:
                LOG.warning("Could not register posted panel (%s)", type(error).__name__)

    bot.add_listener(on_message)
    bot._cloudtix_panel_emoji_task = asyncio.create_task(worker(bot), name="cloudtix-panel-emojis")
    original_close = bot.close

    async def close():
        bot._cloudtix_panel_emoji_task.cancel()
        await asyncio.gather(bot._cloudtix_panel_emoji_task, return_exceptions=True)
        bot.http.request = original
        adapter.request = original_adapter
        bot.remove_listener(on_message)
        if pending_refs:
            done, pending = await asyncio.wait(pending_refs, timeout=5)
            for task in pending:
                task.cancel()
            await asyncio.gather(*pending, return_exceptions=True)
        await original_close()

    bot.close = close
