"""Non-destructive guild restoration. Private identities never enter public templates."""
from __future__ import annotations

import asyncio
import json
from collections import defaultdict

import discord

REASON = "Sicherung: Fehlendes ergänzen und Berechtigungen auffrischen"


def _kind(obj):
    return int(getattr(getattr(obj, "type", None), "value", -1))


def _role_target(target):
    return isinstance(target, discord.Role) or (isinstance(target, discord.Object) and target.type is discord.Role)


def _preserved_overwrites(channel):
    # Public .overwrites omits members absent from the member cache. Preserve
    # the raw Discord entries too, using typed Snowflakes supported by discord.py.
    result = dict(channel.overwrites)
    known = {(t.id, _role_target(t)) for t in result}
    for raw in getattr(channel, "_overwrites", []):
        role = raw.type == 0
        if (raw.id, role) not in known:
            target = discord.Object(id=raw.id, type=discord.Role if role else discord.Member)
            result[target] = discord.PermissionOverwrite.from_pair(discord.Permissions(raw.allow), discord.Permissions(raw.deny))
    return result


def _overwrite_signature(mapping):
    return {(target.id, _role_target(target)): (overwrite.pair()[0].value, overwrite.pair()[1].value)
            for target, overwrite in mapping.items()}


def capture_identity(guild, payload):
    """Enrich the private backup, without changing the shared/public scanner."""
    roles = [r for r in reversed(guild.roles) if not r.is_default() and not r.managed]
    channels = [c for c in guild.channels if _kind(c) in (0, 2, 5, 13, 15)]
    media = [c for c in guild.channels if _kind(c) == 16]
    for channel in media:
        payload["channels"].append({"name": channel.name, "kind": "media", "category": getattr(channel.category, "name", None),
            "position": channel.position, "topic": getattr(channel, "topic", None), "nsfw": getattr(channel, "nsfw", False), "slowmode": getattr(channel, "slowmode_delay", 0)})
    channels.extend(media)
    for rows, objects in [(payload["roles"], roles), (payload["categories"], guild.categories),
                          (payload["channels"], channels)]:
        for row, obj in zip(rows, objects):
            row["id"] = str(obj.id)
            if hasattr(obj, "permissions"):
                row["permissions_value"] = str(obj.permissions.value)
                for field in ("secondary_colour", "tertiary_colour"):
                    colour = getattr(obj, field, None)
                    if colour is not None:
                        row[field] = int(colour.value)
                continue
            row["permissions_synced"] = bool(getattr(obj, "permissions_synced", False))
            row["category_id"] = str(obj.category_id) if getattr(obj, "category_id", None) else None
            if hasattr(obj, "topic"):
                row["topic"] = obj.topic
            row["overwrites"] = []
            for target, overwrite in _preserved_overwrites(obj).items():
                allow, deny = overwrite.pair()
                row["overwrites"].append({
                    "target_id": str(target.id),
                    "target_type": "role" if _role_target(target) else "member",
                    "role": ("@everyone" if target.id == guild.id else getattr(target, "name", "")) if _role_target(target) else "",
                    "allow": [key for key, value in overwrite if value is True],
                    "deny": [key for key, value in overwrite if value is False],
                    "allow_value": str(allow.value), "deny_value": str(deny.value),
                })
            for field in ("bitrate", "user_limit", "rtc_region", "default_auto_archive_duration", "default_thread_slowmode_delay"):
                if hasattr(obj, field):
                    row[field] = getattr(obj, field)
            for field in ("video_quality_mode", "default_sort_order", "default_layout"):
                value = getattr(obj, field, None)
                if value is not None:
                    row[field] = value.value
            if hasattr(obj, "available_tags"):
                row["available_tags"] = [{"name": tag.name, "moderated": tag.moderated,
                                           "emoji": str(tag.emoji) if tag.emoji else None}
                                          for tag in obj.available_tags]
            if getattr(obj, "default_reaction_emoji", None):
                row["default_reaction_emoji"] = str(obj.default_reaction_emoji)
    payload["_backup_identity"] = {
        "guild_id": str(guild.id),
        "default_role_permissions": str(guild.default_role.permissions.value),
        "roles": [{"id": str(r.id), "name": r.name, "managed": r.managed} for r in guild.roles],
    }


def permissions(row):
    if "permissions_value" in row:
        return discord.Permissions(int(row["permissions_value"]))
    return discord.Permissions(**{name: True for name in row.get("permissions", [])
                                  if hasattr(discord.Permissions, name)})


class Lookup:
    def __init__(self, objects, rows, same_guild, links):
        self.objects = list(objects)
        self.reserved = {str(r["id"]) for r in rows if same_guild and r.get("id")}
        self.reserved.update(str(links[str(r["id"])]) for r in rows if same_guild and r.get("id") and str(r["id"]) in links)
        self.used = set()
        self.same_guild, self.links = same_guild, links

    def find(self, row, predicate=lambda obj: True, identity_predicate=None):
        source = str(row.get("id", ""))
        if self.same_guild and source:
            match = next((o for o in self.objects if str(o.id) == source), None)
            if match is None and source in self.links:
                match = next((o for o in self.objects if o.id == self.links[source]), None)
            if match is not None:
                if not (identity_predicate or predicate)(match):
                    raise ValueError("gespeicherte ID gehört zu einer anderen Kanalart")
                self.used.add(match.id)
                return match
        candidates = [o for o in self.objects if o.name == row.get("name") and predicate(o)
                      and o.id not in self.used and str(o.id) not in self.reserved]
        if len(candidates) > 1:
            raise ValueError("Name ist mehrfach vorhanden; eindeutige Zuordnung fehlt")
        if candidates:
            self.used.add(candidates[0].id)
            return candidates[0]
        return None


async def fill(bot, guild, payload, *, refresh_permissions=False, settings=False,
               messages=False, progress=None, save_identity=None):
    from utils import backup_runner as runner
    report = runner.Bericht()
    updated = {"rollen": 0, "kategorien": 0, "kanaele": 0}
    retained = {"rollen": 0, "kategorien": 0, "kanaele": 0}
    identity = payload.get("_backup_identity", {})
    same_guild = str(identity.get("guild_id", guild.id)) == str(guild.id)
    links = payload.setdefault("_restore_ids", {})
    async def remember(row, target):
        if not row.get("id"):
            return
        source = str(row["id"])
        id_map[source] = target.id
        if links.get(source) != target.id:
            if save_identity:
                await save_identity(source, target.id)
            links[source] = target.id
    channel_map, id_map = {}, {}
    created_roles = []
    created_pairs = []
    def say(text):
        if progress:
            progress(text)
    async def write(call):
        try:
            return await call()
        finally:
            await asyncio.sleep(runner.PAUSE)
    def fail(label, exc):
        report.fehler_merken(f"{label}: {getattr(exc, 'text', None) or str(exc)}")
    # REST reads prevent a stale Discord cache from creating duplicates.
    say("Aktuelle Rollen und Kanäle werden eingelesen")
    roles = await guild.fetch_roles()
    channels = list(await guild.fetch_channels())
    default = next(r for r in roles if r.id == guild.id)
    bot_role_ids = {r.id for r in guild.me.roles}
    top = max((r for r in roles if r.id in bot_role_ids), key=lambda r: r.position)
    id_map[str(identity.get("guild_id", guild.id))] = guild.id
    # Existing managed roles may be referenced, but are never recreated or edited.
    for row in identity.get("roles", []):
        match = next((r for r in roles if same_guild and str(r.id) == row["id"]), None)
        if match:
            id_map[row["id"]] = match.id
    lookup = Lookup([r for r in roles if not r.is_default() and not r.managed],
                    payload.get("roles", []), same_guild, links)
    say("Fehlende Rollen werden ergänzt")
    for row in sorted(payload.get("roles", []), key=lambda r: int(r.get("position", 0))):
        role = None
        name = str(row.get("name", "")).strip()
        if not name or name == "@everyone":
            continue
        try:
            role = lookup.find(row)
            if role is None:
                colour = row.get("colour") or row.get("color")
                kwargs = dict(name=name, permissions=permissions(row), colour=discord.Colour(colour if isinstance(colour, int) else int(str(colour).lstrip("#"), 16)) if colour else discord.Colour.default(),
                              hoist=bool(row.get("hoist")), mentionable=bool(row.get("mentionable")), reason=REASON)
                for key in ("secondary_colour", "tertiary_colour"):
                    if key in row:
                        kwargs[key] = discord.Colour(int(row[key]))
                role = await write(lambda: guild.create_role(**kwargs))
                report.erstellt["rollen"] += 1
                created_roles.append((role, row))
                await remember(row, role)
            else:
                retained["rollen"] += 1
                if refresh_permissions and role.permissions != permissions(row):
                    if role.position >= top.position or role.managed:
                        raise ValueError("Rolle liegt auf/über der höchsten Bot-Rolle; Rechte können nicht geändert werden")
                    await write(lambda: role.edit(permissions=permissions(row), reason=REASON))
                    updated["rollen"] += 1
            # IDs also need mapping when an existing protected role cannot be edited.
            if row.get("id"):
                await remember(row, role)
        except (discord.HTTPException, ValueError, TypeError) as exc:
            if role is not None and row.get("id"):
                id_map[str(row["id"])] = role.id
            fail(f"Rolle „{name}“", exc)
        finally:
            role = None
    if refresh_permissions and "default_role_permissions" in identity:
        try:
            target = discord.Permissions(int(identity["default_role_permissions"]))
            if default.permissions != target:
                await write(lambda: default.edit(permissions=target, reason=REASON))
                updated["rollen"] += 1
        except (discord.HTTPException, ValueError) as exc:
            fail("@everyone", exc)
    if created_roles:
        fresh_roles = await guild.fetch_roles()
        top_position = max(r.position for r in fresh_roles if r.id in bot_role_ids)
        for role, row in created_roles:
            desired = int(row.get("position", 1))
            position = max(1, min(desired, top_position - 1))
            try:
                await write(lambda: role.edit(position=position, reason=REASON))
                if desired >= top_position:
                    report.fehler_merken(f"Rolle „{role.name}“: nur unterhalb der Bot-Rolle einsortiert; gespeicherte Position nicht erreichbar")
            except discord.HTTPException as exc:
                fail(f"Position von „{role.name}“", exc)
    # Name fallbacks are permitted only when unique, including legacy overwrites.
    all_roles = roles + [r for r, _ in created_roles]
    by_role_name = defaultdict(list)
    for r in all_roles:
        by_role_name[r.name].append(r)
    async def overwrites(row, existing=None):
        result = _preserved_overwrites(existing) if existing else {}
        invalid = False
        for entry in row.get("overwrites", []):
            try:
                target_id = entry.get("target_id")
                if entry.get("target_type") == "member":
                    if not same_guild:
                        raise ValueError("Mitgliedsrecht gehört zum Quellserver")
                    member_id = int(target_id)
                    target = guild.get_member(member_id) or discord.Object(id=member_id, type=discord.Member)
                elif target_id:
                    mapped = id_map.get(str(target_id))
                    target = next((r for r in all_roles if r.id == mapped), None)
                else:
                    name = entry.get("role") or entry.get("name")
                    matches = [default] if name == "@everyone" else by_role_name.get(name, [])
                    target = matches[0] if len(matches) == 1 else None
                if target is None:
                    raise ValueError("Zielrolle fehlt oder ist nicht eindeutig")
                if "allow_value" in entry:
                    overwrite = discord.PermissionOverwrite.from_pair(discord.Permissions(int(entry["allow_value"])), discord.Permissions(int(entry["deny_value"])))
                else:
                    fields = {name: False for name in entry.get("deny", []) if hasattr(discord.Permissions, name)}
                    fields.update({name: True for name in entry.get("allow", []) if hasattr(discord.Permissions, name)})
                    overwrite = discord.PermissionOverwrite(**fields)
                for current in list(result):
                    if current.id == target.id and _role_target(current) == _role_target(target):
                        del result[current]
                result[target] = overwrite
            except (discord.HTTPException, ValueError, TypeError) as exc:
                invalid = True
                fail(f"Rechte in „{row.get('name')}“", exc)
        if invalid:
            raise ValueError("Berechtigungsziele unvollständig; kein unsicherer Kanal wird angelegt/geändert")
        return result
    category_rights = {}
    categories = [c for c in channels if _kind(c) == 4]
    cat_lookup = Lookup(categories, payload.get("categories", []), same_guild, links)
    say("Fehlende Kategorien und Kanäle werden ergänzt")
    for row in sorted(payload.get("categories", []), key=lambda r: int(r.get("position", 0))):
        category = None
        rights = None
        try:
            category = cat_lookup.find(row)
            if category is None:
                rights = await overwrites(row)
                category = await write(lambda: guild.create_category(name=row["name"], overwrites=rights,
                    position=int(row.get("position", 0)), reason=REASON))
                report.erstellt["kategorien"] += 1
                channels.append(category)
                await remember(row, category)
            else:
                retained["kategorien"] += 1
                if refresh_permissions:
                    rights = await overwrites(row, category)
                    if _overwrite_signature(rights) != _overwrite_signature(_preserved_overwrites(category)):
                        changed = await write(lambda: category.edit(overwrites=rights, reason=REASON))
                        if changed is not None:
                            category = changed
                        updated["kategorien"] += 1
            category_rights[category.id] = rights if rights is not None else _preserved_overwrites(category)
            channel_map[str(row.get("id", ""))] = category
        except (discord.HTTPException, ValueError) as exc:
            fail(f"Kategorie „{row.get('name')}“", exc)
        if category is not None and row.get("id"):
            await remember(row, category)
    cat_names = defaultdict(list)
    resolved_cats = {c.id: c for c in channel_map.values()}
    for c in channels:
        c = resolved_cats.get(c.id, c)
        if _kind(c) == 4:
            cat_names[c.name].append(c)
    lookup = Lookup([c for c in channels if _kind(c) != 4], payload.get("channels", []), same_guild, links)
    for row in sorted(payload.get("channels", []), key=lambda r: int(r.get("position", 0))):
        channel = None
        try:
            parent = channel_map.get(str(row.get("category_id", "")))
            if row.get("category_id") and parent is None:
                raise ValueError("Gesicherte Kategorie konnte nicht wiederhergestellt werden")
            if not row.get("category_id") and row.get("category"):
                candidates = cat_names.get(row["category"], [])
                if len(candidates) != 1:
                    raise ValueError("Kategorie fehlt oder ist nicht eindeutig")
                parent = candidates[0]
            kind = row.get("kind", "text")
            kind_code = {"text": 0, "news": 5, "voice": 2, "stage": 13, "forum": 15, "media": 16}.get(kind)
            channel = lookup.find(row, lambda c: _kind(c) == kind_code and getattr(c, "category_id", None) == getattr(parent, "id", None),
                                  identity_predicate=lambda c: _kind(c) == kind_code)
            if channel is None:
                rights = dict(category_rights.get(parent.id, _preserved_overwrites(parent))) if parent is not None and row.get("permissions_synced") else await overwrites(row)
                method = {"text": guild.create_text_channel, "news": guild.create_text_channel,
                          "voice": guild.create_voice_channel, "stage": guild.create_stage_channel,
                          "forum": guild.create_forum, "media": guild.create_forum}.get(kind)
                if method is None:
                    raise ValueError("Kanalart wird nicht unterstützt")
                kwargs = dict(name=row["name"], category=parent, overwrites=rights,
                              position=int(row.get("position", 0)), nsfw=bool(row.get("nsfw")), reason=REASON)
                if kind in ("text", "news", "forum", "media"):
                    kwargs.update(topic=row.get("topic"), nsfw=bool(row.get("nsfw")), slowmode_delay=int(row.get("slowmode", 0)))
                if kind == "news":
                    kwargs["news"] = True
                for key in ("bitrate", "user_limit", "rtc_region", "default_auto_archive_duration", "default_thread_slowmode_delay"):
                    if key in row:
                        kwargs[key] = row[key]
                if "video_quality_mode" in row:
                    kwargs["video_quality_mode"] = discord.VideoQualityMode(row["video_quality_mode"])
                if kind in ("forum", "media"):
                    if kind == "media":
                        kwargs["media"] = True
                    for key, cls in [("default_sort_order", discord.ForumOrderType), ("default_layout", discord.ForumLayoutType)]:
                        if key in row:
                            kwargs[key] = cls(row[key])
                    if "available_tags" in row:
                        kwargs["available_tags"] = [discord.ForumTag(**tag) for tag in row["available_tags"]]
                    if row.get("default_reaction_emoji"):
                        kwargs["default_reaction_emoji"] = row["default_reaction_emoji"]
                channel = await write(lambda: method(**kwargs))
                report.erstellt["kanaele"] += 1
                created_pairs.append((row, channel))
            else:
                retained["kanaele"] += 1
                if refresh_permissions:
                    rights = await overwrites(row, channel)
                    if _overwrite_signature(rights) != _overwrite_signature(_preserved_overwrites(channel)):
                        await write(lambda: channel.edit(overwrites=rights, reason=REASON))
                        updated["kanaele"] += 1
            if row.get("id"):
                await remember(row, channel)
        except (discord.HTTPException, ValueError, TypeError) as exc:
            fail(f"Kanal „{row.get('name')}“", exc)
    if settings and payload.get("features"):
        say("Fehlende Dashboard-Einstellungen werden ergänzt")
        await fill_settings(bot, guild, payload, id_map, report,
                            {r.id for r in all_roles}, {c.id for c in channels} | {c.id for _, c in created_pairs})
    if messages:
        # Existing channels never receive duplicate history. New private backups
        # use source IDs; legacy names are accepted only when unambiguous.
        source_messages = payload.get("messages", {})
        counts = defaultdict(int)
        for row in payload.get("channels", []):
            counts[row.get("name")] += 1
        for row, target in created_pairs:
            key = str(row.get("id", ""))
            if key not in source_messages:
                key = row.get("name")
                if counts[key] > 1:
                    report.fehler_merken(f"Nachrichten in „{key}“: ältere Sicherung hat keine eindeutige Kanal-ID")
                    continue
            report.nachrichten += await runner._schreibe_nachrichten(
                guild, {target.name: source_messages.get(key, [])}, {target.name: target}, report, say)
    result = report.als_dict()
    result.update(modus="auffuellen", aufgefrischt=updated, erhalten=retained)
    return result


def _remap(value, ids, source_ids):
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, str)) and str(value) in ids:
        return str(ids[str(value)]) if isinstance(value, str) else ids[str(value)]
    if isinstance(value, (int, str)) and str(value) in source_ids:
        raise ValueError("Verweis auf eine nicht wiederhergestellte Rolle oder einen Kanal")
    if isinstance(value, dict):
        return {_remap(k, ids, source_ids): _remap(v, ids, source_ids) for k, v in value.items()}
    if isinstance(value, list):
        return [_remap(v, ids, source_ids) for v in value]
    if isinstance(value, str) and value[:1] in ("{", "["):
        try:
            parsed = json.loads(value)
        except ValueError:
            return value
        return json.dumps(_remap(parsed, ids, source_ids), ensure_ascii=False)
    return value


def _validate_references(value, field, role_ids, channel_ids):
    if isinstance(value, dict):
        for key, item in value.items():
            name = str(key)
            if field.lower().endswith(("_channels", "_roles", "_categories", "_ids")) or field.lower() in {"roles", "channels", "categories"}:
                name = field
            elif not any(word in name.lower() for word in ("role", "channel", "category")):
                name = field
            _validate_references(item, name, role_ids, channel_ids)
    elif isinstance(value, list):
        for item in value:
            _validate_references(item, field, role_ids, channel_ids)
    elif isinstance(value, str) and value[:1] in ("{", "["):
        try:
            parsed = json.loads(value)
        except ValueError:
            return
        _validate_references(parsed, field, role_ids, channel_ids)
    elif isinstance(value, (int, str)) and not isinstance(value, bool) and str(value).isdigit() and int(value):
        # Older snapshots have names but no source IDs. Never silently save a
        # reference to a deleted role/channel when it cannot be remapped.
        field = field.lower()
        reference = field.endswith(("_id", "_ids", "_roles", "_channels", "_categories")) or field in {"role", "roles", "channel", "channels", "category", "categories"}
        targets = (role_ids if "role" in field else channel_ids if "channel" in field or "category" in field else None) if reference else None
        if targets is not None and int(value) not in targets:
            raise ValueError("Rollen-/Kanalverweis nicht auflösbar; Eintrag bleibt unverändert")


def _missing_config(current, saved):
    """Only absent dictionary keys are filled; existing values/lists win."""
    result = dict(current)
    for key, value in saved.items():
        if key not in result:
            result[key] = value
        elif isinstance(result[key], dict) and isinstance(value, dict):
            result[key] = _missing_config(result[key], value)
    return result


async def fill_settings(bot, guild, payload, ids, report, role_ids, channel_ids):
    import aiosqlite
    from utils import template_scan
    source_ids = {str(r["id"]) for key in ("roles", "categories", "channels") for r in payload.get(key, []) if r.get("id")}
    for key, data in payload.get("features", {}).items():
        definition = template_scan.FEATURE_TABLES.get(key)
        if not definition or not isinstance(data, dict):
            continue
        _, path, tables = definition
        try:
            if key == "logging":
                cog = bot.get_cog("Logging") if bot else None
                if cog is None:
                    raise ValueError("Logging-Modul ist nicht geladen; Einstellungen nicht ergänzt")
                saved = _remap(data.get("config", {}), ids, source_ids)
                _validate_references(saved, "", role_ids, channel_ids)
                current = await cog._get_log_config(guild.id) or {}
                merged = _missing_config(current, saved)
                merged["guild_id"] = str(guild.id)
                if merged != current:
                    cog.config_cache[guild.id] = merged
                    try:
                        await cog._save_config()
                    except Exception:
                        if current:
                            cog.config_cache[guild.id] = current
                        else:
                            cog.config_cache.pop(guild.id, None)
                        raise
                report.einstellungen = True
                continue
            async with aiosqlite.connect(path) as db:
                await db.execute("BEGIN IMMEDIATE")
                for table, rows in (data.get("tables") or {}).items():
                    if table not in tables or table in template_scan.NEVER_EXPORT or not isinstance(rows, list):
                        continue
                    async with db.execute(f'PRAGMA table_info("{table}")') as cursor:
                        columns = {r[1] for r in await cursor.fetchall()}
                    for row in rows:
                        if not isinstance(row, dict) or not row:
                            continue
                        try:
                            values = {k: _remap(v, ids, source_ids) for k, v in row.items() if k in columns}
                            values["guild_id"] = guild.id
                            for field, value in values.items():
                                _validate_references(value, field, role_ids, channel_ids)
                            names = ','.join('"'+k.replace('"', '""')+'"' for k in values)
                            where = ' AND '.join('"'+k.replace('"', '""')+'" IS ?' for k in values)
                            async with db.execute(f'SELECT 1 FROM "{table}" WHERE {where} LIMIT 1', tuple(values.values())) as cursor:
                                if await cursor.fetchone():
                                    continue
                            # Unlike OR IGNORE, this does not hide NOT NULL or
                            # CHECK failures. Existing unique rows stay intact.
                            await db.execute(f'INSERT INTO "{table}" ({names}) VALUES ({",".join("?" for _ in values)}) ON CONFLICT DO NOTHING', tuple(values.values()))
                        except (ValueError, aiosqlite.Error) as exc:
                            report.fehler_merken(f"Einstellungen {key}/{table}: {exc}")
                await db.commit()
                report.einstellungen = True
        except (aiosqlite.Error, ValueError, OSError) as exc:
            report.fehler_merken(f"Einstellungen {key}: {exc}")
