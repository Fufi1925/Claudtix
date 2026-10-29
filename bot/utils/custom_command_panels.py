"""Durable custom-command controls, current callbacks and resumable repair."""
from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager
import hashlib
import json
import logging
import os
import re
import secrets
import time
from types import SimpleNamespace

import aiosqlite
import discord

from utils import custom_commands as store, custom_command_messages as messages, guild_modules
from utils.panels import StatusCard, embed_sections

log = logging.getLogger("custom_commands.panels")


def packed(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def action_key(action):
    value = str(action.get("id") or "") or packed(panel_snapshot(action))
    return hashlib.sha256(value.encode()).hexdigest()[:24]


def actions_in(items):
    for action in items or []:
        if not isinstance(action, dict):
            continue
        yield action
        for branch in ("then", "else"):
            yield from actions_in(action.get(branch, []))
        for button in action.get("buttons", []):
            yield from actions_in(button.get("actions", []))
        for menu in action.get("selects", []):
            for option in menu.get("options", []):
                yield from actions_in(option.get("actions", []))


def panel_snapshot(action):
    """Keep presentation for disabling old panels, never stale executable flows."""
    snapshot = {key: value for key, value in action.items()
                if not key.startswith("_") and key not in {"then", "else", "buttons", "selects"}}
    snapshot["buttons"] = [{key: value for key, value in button.items() if key != "actions"}
                           for button in action.get("buttons", [])]
    snapshot["selects"] = [{**{key: value for key, value in menu.items() if key != "options"},
        "options": [{key: value for key, value in option.items() if key != "actions"}
                    for option in menu.get("options", [])]} for menu in action.get("selects", [])]
    return snapshot


def resolve(entry, key):
    found = [action for action in actions_in((entry or {}).get("config", {}).get("actions", []))
             if action_key(action) == key]
    return found[0] if len(found) == 1 else None


@asynccontextmanager
async def connection():
    db = await store.connect()
    db.row_factory = aiosqlite.Row
    try:
        yield db
    finally:
        await db.close()


async def schema(db):
    await db.execute("""CREATE TABLE IF NOT EXISTS custom_command_panels (
        token TEXT PRIMARY KEY, guild_id INTEGER NOT NULL, channel_id INTEGER NOT NULL,
        message_id INTEGER, command_name TEXT NOT NULL, action_key TEXT NOT NULL,
        owner_id INTEGER NOT NULL,
        context_json TEXT NOT NULL, action_json TEXT NOT NULL,
        private INTEGER NOT NULL DEFAULT 0, dirty INTEGER NOT NULL DEFAULT 1,
        generation INTEGER NOT NULL DEFAULT 0, retry_at REAL NOT NULL DEFAULT 0,
        updated_at REAL NOT NULL, UNIQUE(channel_id,message_id))""")
    await db.execute("""CREATE INDEX IF NOT EXISTS custom_panel_work
        ON custom_command_panels(dirty,retry_at)""")
    await db.execute("""CREATE TABLE IF NOT EXISTS custom_command_panel_scans (
        guild_id INTEGER NOT NULL, channel_id INTEGER PRIMARY KEY,
        before_id INTEGER, done INTEGER NOT NULL DEFAULT 0,
        retry_at REAL NOT NULL DEFAULT 0)""")
    await db.execute("""CREATE TABLE IF NOT EXISTS custom_command_legacy_refs (
        message_id INTEGER PRIMARY KEY, guild_id INTEGER NOT NULL,
        channel_id INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0,
        retry_at REAL NOT NULL DEFAULT 0)""")
    await db.commit()


async def notice(interaction, de, en, tone="warning", *, title="Custom Command"):
    german = str(interaction.locale).startswith("de")
    kwargs = {"view": StatusCard(title, de if german else en, tone=tone),
              "ephemeral": True, "allowed_mentions": discord.AllowedMentions.none()}
    if interaction.response.is_done():
        await interaction.followup.send(**kwargs)
    else:
        await interaction.response.send_message(**kwargs)


class DurableButton(discord.ui.DynamicItem[discord.ui.Button],
                    template=r"cloudtix:custom:(?P<token>[a-f0-9]{24}):b:(?P<key>[a-f0-9]{16})"):
    def __init__(self, item, token, key):
        super().__init__(item)
        self.token, self.key = token, key

    @classmethod
    async def from_custom_id(cls, interaction, item, match):
        return cls(item, match["token"], match["key"])

    async def callback(self, interaction):
        await dispatch_dynamic(interaction, self.token, "buttons", self.key)


class DurableSelect(discord.ui.DynamicItem[discord.ui.Select],
                    template=r"cloudtix:custom:(?P<token>[a-f0-9]{24}):s:(?P<key>[a-f0-9]{16})"):
    def __init__(self, item, token, key):
        super().__init__(item)
        self.token, self.key = token, key

    @classmethod
    async def from_custom_id(cls, interaction, item, match):
        return cls(item, match["token"], match["key"])

    async def callback(self, interaction):
        await dispatch_dynamic(interaction, self.token, "selects", self.key)


async def dispatch_dynamic(interaction, token, kind, key):
    service = interaction.client.get_cog("CustomCommandsService")
    if service is None:
        return await notice(interaction, "Die Custom Commands werden gerade geladen. Bitte gleich erneut versuchen.",
                            "Custom commands are loading. Please try again shortly.")
    try:
        await service.panels.dispatch(interaction, token, kind, key)
    except Exception:
        log.exception("Persistent custom control failed (%s)", token)
        await notice(interaction, "Die Aktion konnte nicht abgeschlossen werden. Bitte erneut versuchen oder die Serverleitung informieren.",
                     "The action could not be completed. Please retry or contact your server team.", "error")


class PanelManager:
    def __init__(self, service):
        self.service, self.bot = service, service.bot
        self.task = None
        self.wake = asyncio.Event()
        self.busy = set()
        self.discovery_at = 0

    async def start(self):
        async with connection() as db:
            await schema(db)
            # New runtime: reconcile published controls once, then only on edits.
            await db.execute("UPDATE custom_command_panels SET dirty=1,generation=generation+1,retry_at=0 WHERE message_id IS NOT NULL")
            await db.commit()
        self.bot.add_dynamic_items(DurableButton, DurableSelect)
        self.task = asyncio.create_task(self.worker(), name="custom-command-panel-repair")

    def stop(self):
        if self.task:
            self.task.cancel()
            self.bot.remove_dynamic_items(DurableButton, DurableSelect)

    async def changed(self, guild_id=None):
        async with connection() as db:
            await db.execute("UPDATE custom_command_panels SET dirty=1,generation=generation+1,retry_at=0" +
                             (" WHERE guild_id=?" if guild_id else ""), (guild_id,) if guild_id else ())
            await db.commit()
            if guild_id:
                await db.execute("UPDATE custom_command_legacy_refs SET done=0,retry_at=0 WHERE guild_id=?", (guild_id,))
                await db.commit()
        self.wake.set()

    async def create(self, action, member, guild, channel, arguments, variables):
        token = secrets.token_hex(12)
        values = {str(k): (v if isinstance(v, (str, int, float, bool)) or v is None
                            else str(getattr(v, "mention", v))) for k, v in (variables or {}).items()}
        context = {"arguments": arguments, "variables": values, "render_channel_id": channel.id,
                   "user": {"id": member.id, "mention": member.mention,
                            "display_name": member.display_name}}
        async with connection() as db:
            if self.task is None:
                await schema(db)
            await db.execute("""INSERT INTO custom_command_panels
                (token,guild_id,channel_id,command_name,action_key,owner_id,context_json,action_json,updated_at)
                VALUES (?,?,?,?,?,?,?,?,?)""", (token, guild.id, channel.id,
                action["_panel_command"], action_key(action), member.id, packed(context),
                packed(panel_snapshot(action)), time.time()))
            await db.commit()
        return token

    async def bind(self, message, options):
        view = options.get("view")
        token = getattr(view, "_cloudtix_panel_token", None)
        if token is None or message is None:
            return
        # discord.py assigns ephemeral views a default timeout on send; the
        # global DynamicItems still dispatch after that local view disappears.
        view.timeout = None
        private = bool(getattr(getattr(message, "flags", None), "ephemeral", False))
        async with connection() as db:
            await db.execute("""UPDATE custom_command_panels SET channel_id=?,message_id=?,
                private=?,dirty=1,updated_at=? WHERE token=?""",
                (message.channel.id, message.id, int(private), time.time(), token))
            await db.commit()
        # DynamicItems own durable dispatch. Release temporary per-message
        # callback closures instead of retaining an unbounded number of views.
        if self.task is not None and hasattr(view, "stop"):
            view.stop()
        self.wake.set()

    async def current(self, record):
        async with connection() as db:
            entries = await store.list_all(db, record["guild_id"])
        entry = next((entry for entry in entries if entry["name"].lower() == record["command_name"].lower()), None)
        return entry, resolve(entry, record["action_key"])

    async def dispatch(self, interaction, token, kind, key):
        # Acknowledge before database/member fetches or action execution.
        if not interaction.response.is_done():
            await interaction.response.defer()
        async with connection() as db:
            row = await (await db.execute("SELECT * FROM custom_command_panels WHERE token=?", (token,))).fetchone()
        if row is None:
            return await notice(interaction, "Dieses Panel ist nicht mehr verfügbar.", "This panel is no longer available.")
        record = dict(row)
        # Sending and recording a Discord message cannot be one transaction.
        # Recover a crash in that small gap from the nonce already on the
        # bot-owned message, without replaying any configured action.
        if record["message_id"] is None and interaction.message.author.id == self.bot.user.id:
            same_guild = (interaction.guild_id == record["guild_id"] and interaction.channel_id == record["channel_id"])
            own_dm = interaction.guild_id is None and interaction.user.id == record["owner_id"]
            if same_guild or own_dm:
                await self.bind(interaction.message, {"view": SimpleNamespace(_cloudtix_panel_token=token)})
                record["message_id"] = interaction.message.id
                record["channel_id"] = interaction.channel_id
                record["private"] = int(interaction.message.flags.ephemeral)
        if (record["message_id"] != interaction.message.id or record["channel_id"] != interaction.channel_id
                or interaction.message.author.id != self.bot.user.id
                or (interaction.guild_id is not None and interaction.guild_id != record["guild_id"])):
            return await notice(interaction, "Dieses Bedienelement gehört nicht zu dieser Nachricht.", "This control does not belong to this message.")
        guild = self.bot.get_guild(record["guild_id"])
        if guild is None or not guild_modules.is_enabled(guild.id, "custom-commands"):
            return await notice(interaction, "Dieses Modul ist derzeit deaktiviert.", "This module is currently disabled.")
        context = json.loads(record["context_json"])
        if (record["private"] or interaction.guild_id is None) and interaction.user.id != context["user"]["id"]:
            return await notice(interaction, "Dieses Panel ist für einen anderen Nutzer bestimmt.", "This panel belongs to another user.")
        member = guild.get_member(interaction.user.id)
        if member is None:
            try:
                member = await guild.fetch_member(interaction.user.id)
            except discord.NotFound:
                return await notice(interaction, "Du bist kein Mitglied dieses Servers mehr.", "You are no longer a member of this server.")
        entry, action = await self.current(record)
        if action is None or not self.service._allowed(entry, member):
            return await notice(interaction, "Die Aktion wurde entfernt, deaktiviert oder du hast dafür keine Berechtigung.",
                                "The action was removed, disabled, or you do not have permission to use it.")
        if record["private"]:
            # A component click supplies a fresh interaction token, so even
            # an old ephemeral parent can refresh its menus in place now.
            try:
                await self.repair(record, live_interaction=interaction)
            except Exception:
                log.warning("Private panel display refresh will retry on its next click (message %s)", record["message_id"], exc_info=True)
        definitions = action.get(kind, [])
        found = [value for index, value in enumerate(definitions)
                 if messages.control_key(kind, value, index) == key]
        if len(found) != 1 or found[0].get("url"):
            return await notice(interaction, "Die Auswahl wurde geändert. Bitte verwende das aktualisierte Panel.",
                                "The selection has changed. Please use the updated panel.")
        definition = found[0]
        private = bool(definition.get("private_response"))
        if kind == "selects":
            selected = set(str(v) for v in (interaction.data or {}).get("values", []))
            valid = {str(option.get("value") or option.get("id")): option for option in definition.get("options", [])}
            if not selected.issubset(valid) or not max(0, int(definition.get("min_values", 1))) <= len(selected) <= max(1, int(definition.get("max_values", 1))):
                return await notice(interaction, "Diese Auswahl ist nicht mehr gültig.", "This selection is no longer valid.")
            actions = [step for option in definition.get("options", [])
                       if str(option.get("value") or option.get("id")) in selected for step in option.get("actions", [])]
            private = True
        else:
            actions = definition.get("actions", [])
        pending = (record["message_id"], interaction.user.id)
        if pending in self.busy:
            return await notice(interaction, "Deine vorherige Aktion läuft noch.", "Your previous action is still running.")
        self.busy.add(pending)
        try:
            origin_channel = guild.get_channel_or_thread(context.get("render_channel_id", 0)) or interaction.channel
            await self.service._component_dispatch(interaction, actions, guild, origin_channel,
                context.get("arguments", ""), context.get("variables", {}), force_private=private,
                command_name=entry["name"], member=member)
        finally:
            self.busy.discard(pending)

    async def repair(self, record, *, live_interaction=None):
        # Ephemeral messages cannot be fetched with a bot token; a fresh click
        # supplies a valid interaction webhook for updating the parent.
        if record["private"] and live_interaction is None:
            await self.mark_done(record)
            return
        if live_interaction is not None:
            channel, message = live_interaction.channel, live_interaction.message
            edit = live_interaction.edit_original_response
        else:
            channel = self.bot.get_channel(record["channel_id"]) or await self.bot.fetch_channel(record["channel_id"])
            message = await channel.fetch_message(record["message_id"])
            async def edit(**payload):
                from utils.discord_updates import message_update
                async with message_update(channel.id):
                    return await message.edit(**payload)
        if message.author.id != self.bot.user.id:
            raise ValueError("Stored panel is not owned by this bot")
        entry, action = await self.current(record)
        active = bool(action and entry.get("config", {}).get("enabled", True)
                      and guild_modules.is_enabled(record["guild_id"], "custom-commands"))
        action = dict(action or json.loads(record["action_json"]))
        context = json.loads(record["context_json"])
        guild = self.bot.get_guild(record["guild_id"])
        if guild is None:
            return
        owner = SimpleNamespace(**context["user"])
        origin_channel = guild.get_channel_or_thread(context.get("render_channel_id", 0)) or channel
        action["_panel_command"] = record["command_name"]
        kwargs = await self.service._reply_options(action, owner, guild, origin_channel,
            context.get("arguments", ""), context.get("variables", {}), panel_token=record["token"], include_files=False)
        view = kwargs.get("view")
        text = self.service._render(str((action.get("message") or {}).get("content", action.get("text", ""))),
                                    owner, guild, origin_channel, context.get("arguments", ""), context.get("variables", {}))
        if view is None and not message.flags.components_v2:
            await edit(content=text or None,
                embeds=kwargs.get("embeds", [kwargs["embed"]] if kwargs.get("embed") else []),
                view=None, allowed_mentions=discord.AllowedMentions.none())
            await self.mark_done(record, context=context, action=action)
            return
        if not active and view is not None:
            for child in view.walk_children():
                if hasattr(child, "disabled") and not getattr(child, "url", None):
                    child.disabled = True
        is_v2 = isinstance(view, discord.ui.LayoutView)
        if message.flags.components_v2 and not is_v2:
            blocks = [{"type": "text", "text": text}] if text else []
            for embed in kwargs.get("embeds", [kwargs["embed"]] if kwargs.get("embed") else []):
                title, sections, image, thumbnail = embed_sections(embed)
                blocks.extend({"type": "text", "text": value} for value in ([f"## {title}"] if title else []) + sections)
                blocks.extend({"type": "image", "url": url} for url in (thumbnail, image) if url)
            view = messages.build_view({"components_v2": True, "blocks": blocks or [{"type": "text", "text": "—"}]},
                action.get("buttons", []), action.get("selects", []), self.service._component_dispatch, panel_token=record["token"])
            if not active:
                for child in view.walk_children():
                    if hasattr(child, "disabled") and not getattr(child, "url", None): child.disabled = True
            is_v2 = True
        if context.pop("legacy", False):
            # The original invocation was never persisted by the old code.
            # Repair controls in place without inventing its rendered content.
            await edit(view=view, allowed_mentions=discord.AllowedMentions.none())
        else:
            await edit(content=None if is_v2 else text or None,
                embeds=[] if is_v2 else kwargs.get("embeds", [kwargs["embed"]] if kwargs.get("embed") else []),
                view=view, allowed_mentions=discord.AllowedMentions.none())
        if view is not None:
            view.stop()  # Routing continues through the global DynamicItems.
        await self.mark_done(record, context=context, action=action)

    async def mark_done(self, record, *, context=None, action=None):
        async with connection() as db:
            await db.execute("UPDATE custom_command_panels SET dirty=0,retry_at=0,updated_at=?,context_json=?,action_json=? WHERE token=? AND generation=?",
                (time.time(), packed(context) if context is not None else record["context_json"],
                 packed(panel_snapshot(action)) if action is not None else record["action_json"],
                 record["token"], record["generation"]))
            await db.commit()

    async def worker(self):
        await self.bot.wait_until_ready()
        while not self.bot.is_closed():
            self.wake.clear()
            try:
                scope, guilds = self.owned_sql()
                async with connection() as db:
                    rows = await (await db.execute("SELECT * FROM custom_command_panels WHERE dirty=1 AND message_id IS NOT NULL AND retry_at<=? AND " + scope + " LIMIT 40", (time.time(), *guilds))).fetchall()
                repaired = 0
                for row in rows:
                    record = dict(row)
                    try:
                        await self.repair(record)
                        repaired += 1
                    except discord.NotFound:
                        # Discord can hide inaccessible messages as not found.
                        # Retain routing/context instead of irreversibly losing
                        # a valid panel; a config edit also resets this retry.
                        async with connection() as db:
                            await db.execute("UPDATE custom_command_panels SET retry_at=? WHERE token=?", (time.time()+86400, record["token"])); await db.commit()
                    except Exception:
                        log.exception("Custom panel repair will retry (message %s)", record["message_id"])
                        async with connection() as db:
                            await db.execute("UPDATE custom_command_panels SET retry_at=? WHERE token=?", (time.time()+300, record["token"])); await db.commit()
                    await asyncio.sleep(.2)
                if rows:
                    log.info("Custom panels: reconciled %s/%s saved messages", repaired, len(rows))
                await self.discover()
                if len(rows) == 40:
                    self.wake.set()
            except asyncio.CancelledError:
                raise
            except Exception:
                log.exception("Custom panel maintenance will retry")
            try:
                await asyncio.wait_for(self.wake.wait(), timeout=30)
            except asyncio.TimeoutError:
                pass

    def owned_sql(self):
        ids = [guild.id for guild in self.bot.guilds]
        return ("guild_id IN (" + ",".join("?" for _ in ids) + ")", ids) if ids else ("0", [])

    async def discover(self):
        """Progressively find pre-registry panels, saving no user conversations."""
        if time.monotonic() >= self.discovery_at:
            self.discovery_at = time.monotonic()+600
            async with connection() as db:
                for gid, entries in list(self.service._commands.items()):
                    if not any(action.get("buttons") or action.get("selects") for entry in entries.values()
                               for action in actions_in(entry.get("config", {}).get("actions", []))):
                        continue
                    guild = self.bot.get_guild(gid)
                    if guild is None: continue
                    channels = list(guild.text_channels)+list(guild.threads)
                    await db.executemany("INSERT OR IGNORE INTO custom_command_panel_scans(guild_id,channel_id) VALUES (?,?)",
                                         [(gid, channel.id) for channel in channels])
                await db.commit()
            await self.import_known_refs()
        await self.discover_known_refs()
        scope, guilds = self.owned_sql()
        async with connection() as db:
            scans = await (await db.execute("SELECT * FROM custom_command_panel_scans WHERE done=0 AND retry_at<=? AND " + scope + " ORDER BY retry_at,channel_id LIMIT 5", (time.time(), *guilds))).fetchall()
        for scan in scans:
            try:
                channel = self.bot.get_channel(scan["channel_id"]) or await self.bot.fetch_channel(scan["channel_id"])
                batch = [message async for message in channel.history(limit=100,
                         before=discord.Object(scan["before_id"]) if scan["before_id"] else None)]
                if len(batch) == 100:
                    self.wake.set()
                for message in batch:
                    if message.author.id == self.bot.user.id and message.components:
                        await self.recover_legacy(message, scan["guild_id"])
                async with connection() as db:
                    await db.execute("UPDATE custom_command_panel_scans SET before_id=?,done=?,retry_at=? WHERE channel_id=?",
                        (batch[-1].id if batch else scan["before_id"], int(len(batch)<100), time.time()+1, scan["channel_id"]))
                    await db.commit()
            except Exception:
                log.warning("Legacy custom panel scan will retry (channel %s)", scan["channel_id"], exc_info=True)
                async with connection() as db:
                    await db.execute("UPDATE custom_command_panel_scans SET retry_at=? WHERE channel_id=?", (time.time()+900, scan["channel_id"])); await db.commit()
            await asyncio.sleep(.2)

    async def import_known_refs(self):
        # The emoji updater has already recorded many own messages, including
        # old panels outside the recent/active thread list. Prefer these IDs.
        from utils.panel_emojis import DB
        guild_ids = list(self.service._commands)
        if not guild_ids or not os.path.isfile(DB):
            return
        try:
            async with aiosqlite.connect(f"file:{DB}?mode=ro", uri=True) as source:
                query = "SELECT message_id,guild_id,channel_id FROM panel_refs WHERE guild_id IN (" + ",".join("?" for _ in guild_ids) + ")"
                refs = await (await source.execute(query, tuple(str(gid) for gid in guild_ids))).fetchall()
        except aiosqlite.OperationalError:
            return  # The optional older registry may not have been created yet.
        async with connection() as db:
            await db.executemany("INSERT OR IGNORE INTO custom_command_legacy_refs(message_id,guild_id,channel_id) VALUES (?,?,?)", refs)
            await db.commit()

    async def discover_known_refs(self):
        scope, guilds = self.owned_sql()
        async with connection() as db:
            refs = await (await db.execute("SELECT * FROM custom_command_legacy_refs WHERE done=0 AND retry_at<=? AND " + scope + " ORDER BY retry_at,message_id LIMIT 20", (time.time(), *guilds))).fetchall()
        for ref in refs:
            done, retry_at = 0, time.time()+300
            try:
                channel = self.bot.get_channel(ref["channel_id"]) or await self.bot.fetch_channel(ref["channel_id"])
                message = await channel.fetch_message(ref["message_id"])
                if message.author.id == self.bot.user.id and message.components:
                    await self.recover_legacy(message, ref["guild_id"])
                done, retry_at = 1, 0
            except discord.NotFound:
                done, retry_at = 1, 0
            except Exception:
                log.warning("Known custom panel recovery will retry (message %s)", ref["message_id"], exc_info=True)
            async with connection() as db:
                await db.execute("UPDATE custom_command_legacy_refs SET done=?,retry_at=? WHERE message_id=?", (done,retry_at,ref["message_id"]))
                await db.commit()
            await asyncio.sleep(.2)
        if len(refs) == 20:
            self.wake.set()

    async def recover_on_click(self, interaction):
        """Repair an unregistered old control on its first click, without
        intercepting working views or guessing another module's callbacks."""
        if not interaction.response.is_done():
            await interaction.response.defer()
        try:
            message = interaction.message
            async with connection() as db:
                row = await (await db.execute("SELECT * FROM custom_command_panels WHERE channel_id=? AND message_id=?", (interaction.channel_id, message.id))).fetchone()
            token = row["token"] if row else await self.recover_legacy(message, interaction.guild_id)
            if token:
                async with connection() as db:
                    record = await (await db.execute("SELECT * FROM custom_command_panels WHERE token=?", (token,))).fetchone()
                    if message.flags.ephemeral:
                        context = json.loads(record["context_json"])
                        context["user"] = {"id": interaction.user.id, "mention": interaction.user.mention,
                                           "display_name": interaction.user.display_name}
                        await db.execute("UPDATE custom_command_panels SET private=1,owner_id=?,context_json=? WHERE token=?", (interaction.user.id,packed(context),token))
                        await db.commit()
                action = json.loads(record["action_json"])
                wanted = str((interaction.data or {}).get("custom_id", ""))
                counters = {"buttons": 0, "selects": 0}
                def locate(items):
                    for item in items:
                        kind = "buttons" if item.get("type") == 2 else "selects" if item.get("type") == 3 else None
                        if kind:
                            index = counters[kind]
                            counters[kind] += 1
                            if item.get("custom_id") == wanted:
                                return kind, index
                        found = locate(item.get("components", []))
                        if found: return found
                        if item.get("accessory"):
                            found = locate([item["accessory"]])
                            if found: return found
                    return None
                found = locate([component.to_dict() for component in message.components])
                if found:
                    kind, index = found
                    definitions = action.get(kind, [])
                    if index < len(definitions):
                        await self.dispatch(interaction, token, kind, messages.control_key(kind, definitions[index], index))
                        return
            await notice(interaction, "Dieses alte Panel konnte keinem aktuellen Command eindeutig zugeordnet werden. Bitte die Serverleitung informieren.",
                         "This old panel could not be matched to one current command. Please contact your server team.", title="Panel")
        except Exception:
            log.exception("Legacy control recovery will retry (message %s)", interaction.message.id)
            await notice(interaction, "Das Panel konnte gerade nicht wiederhergestellt werden. Bitte erneut versuchen.",
                         "The panel could not be restored right now. Please try again.", "error")

    async def recover_legacy(self, message, guild_id):
        # Legacy controls used random 32-character IDs. Named controls from
        # other modules must never be adopted just because a label matches.
        raw = [component.to_dict() for component in message.components]
        ids = []
        def walk(items):
            for item in items:
                if item.get("custom_id"): ids.append(item["custom_id"])
                walk(item.get("components", []))
                if isinstance(item.get("accessory"), dict): walk([item["accessory"]])
        walk(raw)
        durable = {match[1] for value in ids if (match := re.fullmatch(r"cloudtix:custom:([a-f0-9]{24}):[bs]:[a-f0-9]{16}", value))}
        if len(durable) == 1:
            token = durable.pop()
            async with connection() as db:
                pending = await (await db.execute("SELECT guild_id,channel_id,message_id FROM custom_command_panels WHERE token=?", (token,))).fetchone()
            if pending and pending["message_id"] is None and pending["guild_id"] == guild_id and pending["channel_id"] == message.channel.id:
                await self.bind(message, {"view": SimpleNamespace(_cloudtix_panel_token=token)})
                self.wake.set()
            return
        if not ids or any(not re.fullmatch(r"[a-f0-9]{32}", value) for value in ids): return
        async with connection() as db:
            known = await (await db.execute("SELECT 1 FROM custom_command_panels WHERE channel_id=? AND message_id=?", (message.channel.id,message.id))).fetchone()
        if known: return
        candidates = []
        for entry in self.service._commands.get(guild_id, {}).values():
            for action in actions_in(entry.get("config", {}).get("actions", [])):
                if not (action.get("buttons") or action.get("selects")): continue
                async def unused(*args): pass
                view = messages.build_view(action.get("message", {}), action.get("buttons", []), action.get("selects", []), unused)
                if view is None or self.control_shape(view.to_components()) != self.control_shape(raw): continue
                template = str((action.get("message") or {}).get("content", action.get("text", "")))
                actual = message.content or ""
                captures = {}
                if not template and not actual:
                    # Require complete visual identity when text cannot identify a panel.
                    expected = action.get("message", {})
                    original = messages.snapshot(message)[0]
                    if expected.get("components_v2"):
                        if self.visual_blocks(expected.get("blocks", [])) != self.visual_blocks(original.get("blocks", [])): continue
                    elif expected.get("embeds"):
                        if [self.embed_identity(embed) for embed in expected["embeds"]] != [self.embed_identity(embed) for embed in original["embeds"]]: continue
                    elif action.get("embed", {}).get("enabled"):
                        if not message.embeds: continue
                        title = self.template_match(action["embed"].get("title", ""), message.embeds[0].title or "")
                        body = self.template_match(action["embed"].get("description", ""), message.embeds[0].description or "")
                        if title is None or body is None: continue
                        captures = {**title, **body}
                    elif original["embeds"] or original["blocks"]: continue
                elif not self.template_match(template, actual): continue
                candidates.append((entry, action, template, actual, captures))
        if len(candidates) != 1:
            if candidates: log.warning("Ambiguous legacy panel left unchanged (message %s)", message.id)
            return
        entry, action, template, actual, captures = candidates[0]
        captured = {**captures, **(self.template_match(template, actual) if template else {})}
        owner_id = re.fullmatch(r"<@!?(\d+)>", captured.get("user", ""))
        owner = SimpleNamespace(id=int(owner_id[1]) if owner_id else self.bot.user.id,
                                mention=owner_id[0] if owner_id else self.bot.user.mention,
                                display_name=captured.get("user_name", str(getattr(message.author, "display_name", message.author.name))))
        args = captured.get("args", "")
        variables = {key.removeprefix("option.").split(":")[0]: value for key, value in captured.items()
                     if key not in {"user", "user_name", "server", "channel", "args", "date", "_matched"}}
        action = {**action, "_panel_command": entry["name"]}
        token = await self.create(action, owner, message.guild, message.channel, args, variables)
        async with connection() as db:
            row = await (await db.execute("SELECT context_json FROM custom_command_panels WHERE token=?", (token,))).fetchone()
            context = {**json.loads(row[0]), "legacy": True}
            await db.execute("UPDATE custom_command_panels SET message_id=?,context_json=?,private=?,dirty=1 WHERE token=?", (message.id,packed(context),int(message.flags.ephemeral),token)); await db.commit()
        log.info("Legacy custom panel queued for recovery (message %s)", message.id)
        self.wake.set()
        return token

    @staticmethod
    def embed_identity(embed):
        # Discord adds proxy URLs, dimensions and provider metadata when an
        # imported embed is posted again. Compare only authored fields.
        result = {key: embed[key] for key in ("title", "description", "url", "color", "timestamp") if embed.get(key) is not None}
        result["fields"] = [(field.get("name", ""), field.get("value", ""), bool(field.get("inline"))) for field in embed.get("fields", [])]
        for key, fields in (("image", ("url",)), ("thumbnail", ("url",)),
                            ("author", ("name", "url", "icon_url")), ("footer", ("text", "icon_url"))):
            result[key] = {field: str(embed.get(key, {}).get(field, "")).split("?")[0] for field in fields if embed.get(key, {}).get(field)}
        return result

    @staticmethod
    def visual_blocks(blocks):
        # Discord renews attachment query signatures; separator serialization
        # also differed in older imports. Neither changes visual identity.
        return [(block.get("type"), block.get("text") if block.get("type") == "text"
                 else str(block.get("url", "")).split("?")[0]) for block in blocks]

    @staticmethod
    def control_shape(items):
        result = []
        for item in items:
            kind = item.get("type")
            if kind in (1, 9, 17):
                result.extend(PanelManager.control_shape(item.get("components", [])))
                if item.get("accessory"): result.extend(PanelManager.control_shape([item["accessory"]]))
            elif kind == 2:
                result.append((kind,item.get("label"),item.get("style"),item.get("url")))
            elif kind == 3:
                result.append((kind,item.get("placeholder"),tuple((o.get("label"),o.get("value")) for o in item.get("options", []))))
        return result

    @staticmethod
    def template_match(template, text):
        tokens = list(re.finditer(r"\{([^{}]+)\}", template))
        parts, position = [], 0
        for token in tokens:
            parts.extend((re.escape(template[position:token.start()]), "(.*?)")); position=token.end()
        parts.append(re.escape(template[position:]))
        match = re.fullmatch("".join(parts), text, re.S)
        if match is None: return None
        return {token[1]: value for token, value in zip(tokens, match.groups())} or {"_matched": True}
