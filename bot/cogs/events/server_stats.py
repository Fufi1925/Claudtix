"""Keeps the statistic channels up to date.

An event only marks its server, and only if the server counts what changed. One
task per server collects these marks, so a raid does not become a hundred
requests. Discord allows two renames per channel in ten minutes; the task waits
for the next free moment and then writes the latest number. A check every ten
minutes catches missed events and ended Premium.

The rules are in utils/server_stats_service.py.
"""

from __future__ import annotations

import asyncio
import time

import discord
from discord.ext import commands, tasks

from core import Cog, universitybot
from utils import server_stats_service as service
from utils import server_stats_store as store
from utils.runtime_faults import Faults

COLLECT = 15          # seconds in which changes of one server are collected
BUSY = 60             # the same for presence and voice, which change all the time
LONGEST_PAUSE = 7200  # upper end of the growing pause for a channel Discord refuses


class ServerStats(Cog):
    # Unknown until the first read, so nothing is missed right after the start.
    _watch: dict[int, dict[str, set]] | None = None

    def __init__(self, client: universitybot):
        self.client = client
        self._prepare()
        from utils import guild_modules
        guild_modules.on_change("server-stats", self._switched)
        self.refresh_loop.start()

    def _prepare(self):
        """In-memory state only. Everything that has to survive a restart is in the store."""
        self._pending: dict[int, asyncio.Task] = {}
        self._dirty: dict[int, int] = {}
        self._locks: dict[int, asyncio.Lock] = {}
        self._faults = Faults()
        self._failures: dict[int, tuple[int, float]] = {}
        self._deleting: set[int] = set()
        self._asked: dict[int, float] = {}
        self.problems: dict[int, dict[str, str]] = {}

    def cog_unload(self):
        from utils import guild_modules
        guild_modules.off_change("server-stats", self._switched)
        self.refresh_loop.cancel()
        for task in self._pending.values():
            task.cancel()
        self._pending.clear()
        self._dirty.clear()

    def _switched(self, guild_id: int, enabled: bool) -> None:
        guild = self.client.get_guild(guild_id)
        if enabled and guild is not None:
            self.client.loop.call_soon_threadsafe(self.schedule, guild)

    # ── one server ──────────────────────────────────────────────────

    def _lock(self, guild_id: int) -> asyncio.Lock:
        return self._locks.setdefault(guild_id, asyncio.Lock())

    async def sync_guild(self, guild: discord.Guild) -> dict:
        async with self._lock(guild.id):
            return await self._sync_guild(guild)

    async def refresh_now(self, guild) -> dict:
        """Somebody asked for it: look again at channels that are in a pause, but not on every click."""
        if time.monotonic() < self._asked.get(guild.id, 0):
            return {}
        self._asked[guild.id] = time.monotonic() + 5
        for channel_id in self._watched(guild.id)["channels"]:
            self._failures.pop(channel_id, None)
        return await self.sync_guild(guild)

    async def configure(self, guild, body: dict, premium: bool, actor: str) -> dict:
        """Check, save and apply one change. Reading and writing share the lock."""
        async with self._lock(guild.id):
            plan = service.plan(guild, await store.load(guild.id), body, premium)
            if plan["new_category"]:
                from utils import guild_locale
                name = "📊 Statistiken" if guild_locale.language(guild.id) == "de" else "📊 Statistics"
                try:
                    plan["category"] = await guild.create_category(name, position=0, reason="CloudTIX: Kategorie für Statistiken")
                except discord.HTTPException as error:
                    self._report(("category", guild.id), error, "category")
                    raise service.StatsError("Discord hat die neue Kategorie abgelehnt. Wähle eine vorhandene.", "Discord refused the new category. Choose an existing one.", 502) from None
            await store.write(guild.id, switches=plan["switches"], styles=plan["styles"], custom=plan["custom"], options=plan["options"],
                              premium_by=plan["premium_by"], category=plan["category"] if plan["category"] is ... else getattr(plan["category"], "id", None), actor=actor)
            if plan["adopt"]:
                await self._adopt(guild, await store.load(guild.id), plan["adopt"])
            self._failures = {key: value for key, value in self._failures.items() if guild.get_channel(key) is None}
            result = await self._sync_guild(guild, direct=True)
            if plan["category"] is not ...:
                result["unmoved"] = await self._move_counters(guild)
            if plan["arrange"]:
                await self._arrange(guild)
            await self._read_watch()
            if result.get("retry_in"):
                self.schedule(guild)
        return {**result, "created_id": plan["created"]}

    async def _sync_guild(self, guild: discord.Guild, direct: bool = False) -> dict:
        from utils import guild_modules
        result = {"created": [], "deleted": [], "errors": [], "retry_in": 0, "waiting": False}
        # Without this check an outage would look like deleted channels.
        if getattr(guild, "unavailable", False) or not guild_modules.is_enabled(guild.id, "server-stats"):
            return result
        data = await store.load(guild.id)
        settings, options = data["settings"], data["options"]
        if not data["custom"] and not data["removed"] and not any(settings[f"{kind}_enabled"] or settings[f"{kind}_channel_id"] for kind in store.KINDS):
            self.problems.pop(guild.id, None)
            return result
        if guild.me is None:
            raise RuntimeError("Der Bot ist auf diesem Server noch nicht bereit.")
        rows, _ = await service.rows(self.client, guild, data)
        problems: dict[str, str] = {}
        category, free = store.category_of(guild, settings, data["custom"]), 0

        for entry in data["removed"]:
            if await self._remove(guild, f"custom:{entry['id']}", entry["channel_id"], data, result):
                await store.finish_custom_removal(guild.id, entry["id"])
        for row in rows:
            key, channel_id = row["key"], row["channel_id"]
            if row["state"] == "off":
                if channel_id and not await self._remove(guild, key, channel_id, data, result):
                    problems[key] = "channel_error"
                continue
            try:
                channel = await self._find(guild, channel_id)
            except discord.HTTPException:
                problems[key] = "blocked"  # Hidden is not deleted. Keep the ID instead of adding a second channel.
                result["errors"].append(channel_id)
                continue
            if channel is not None:
                wait = await self._update_counter(channel, row["label"], result["errors"], options, direct) if row["label"] else 0
                result["retry_in"] = min(filter(None, (result["retry_in"], wait)), default=0)
                free += not wait
                if channel.id in result["errors"]:
                    problems[key] = "blocked"
            elif channel_id and row["state"] != "active":
                await self._save_channel(guild.id, key, None)
            elif channel_id and options["on_deleted"] == "disable":
                await store.switch_off(guild.id, key)
                result["deleted"].append(key)
            elif row["state"] == "active" and row["label"]:
                # A paused statistic without a channel waits. An unknown number would be a wrong name.
                problem = await self._create(guild, key, row["label"], category, result)
                if problem:
                    problems[key] = problem
        self.problems[guild.id] = problems
        result["waiting"] = bool(result["retry_in"]) and not free
        if result["deleted"] or result["created"]:
            await self._read_watch()
        return result

    @staticmethod
    async def _find(guild, channel_id):
        """The channel, or None if Discord confirms that it is gone."""
        if not channel_id:
            return None
        channel = guild.get_channel(channel_id)
        if channel is None:
            try:
                channel = await guild.fetch_channel(channel_id)
            except (discord.NotFound, discord.InvalidData):
                return None
        return channel if isinstance(channel, discord.VoiceChannel) else None

    async def _save_channel(self, guild_id: int, key: str, channel_id: int | None) -> None:
        if key in store.KINDS:
            await store.set_channel(guild_id, key, channel_id)
        else:
            await store.set_custom_channel(guild_id, key.removeprefix("custom:"), channel_id)

    async def _create(self, guild, key: str, name: str, category, result: dict) -> str | None:
        if not guild.me.guild_permissions.manage_channels:
            return "no_manage"
        # Nobody uses these channels to talk. The bot needs Connect to rename a voice channel.
        overwrites = {guild.default_role: discord.PermissionOverwrite(connect=False),
                      guild.me: discord.PermissionOverwrite(view_channel=True, connect=True, manage_channels=True)}
        try:
            channel = await guild.create_voice_channel(name, **self._placement(category, overwrites), reason="CloudTIX: Statistikkanal angelegt")
        except discord.HTTPException as error:
            self._report(("create", guild.id, key), error, f"Kanal für {key}")
            result["errors"].append(key)
            return "channel_error"
        self._fault_log().success(("create", guild.id, key))
        await self._save_channel(guild.id, key, channel.id)
        result["created"].append(key)
        return None

    async def _remove(self, guild, key: str, channel_id, data: dict, result: dict) -> bool:
        """Delete our own channel, hand back one the server chose itself."""
        channel = guild.get_channel(channel_id) if channel_id else None
        if isinstance(channel, discord.VoiceChannel):
            try:
                if channel.id in data["adopted"]:
                    await self._hand_back(channel, data["adopted"][channel.id])
                else:
                    self._deleting.add(channel.id)
                    await channel.delete(reason="CloudTIX: Statistik ausgeschaltet")
            except discord.NotFound:
                pass
            except discord.HTTPException as error:
                self._deleting.discard(channel.id)
                result["errors"].append(channel.id)
                self._report(("channel", channel.id), error, f"Kanal {channel.id}")
                return False
            result["deleted"].append(key)
        if channel_id:
            if channel_id in data["adopted"]:
                await store.set_adopted(guild.id, channel_id, None)
            await self._save_channel(guild.id, key, None)
        return True

    # ── channels the server chose itself ────────────────────────────

    async def _adopt(self, guild, data: dict, wishes: dict) -> None:
        saved = {**{kind: data["settings"][f"{kind}_channel_id"] for kind in store.KINDS}, **{f"custom:{entry['id']}": entry["channel_id"] for entry in data["custom"]}}
        for key, channel in wishes.items():
            old = saved.get(key)
            if (channel.id if channel else None) == old or (channel is None and old not in data["adopted"]):
                continue  # Already there, or already a channel of its own.
            if not await self._remove(guild, key, old, data, {"deleted": [], "errors": []}):
                continue
            if channel is not None:
                before = {"name": channel.name, "connect": {str(getattr(target, "id", target)): rule.connect for target, rule in channel.overwrites.items() if rule.connect}}
                await store.set_adopted(guild.id, channel.id, before)
                await self._save_channel(guild.id, key, channel.id)

    async def _hand_back(self, channel, before: dict) -> None:
        """Name and join permissions as they were before the statistic."""
        for target, rule in list(channel.overwrites.items()):
            if target == channel.guild.me:
                continue
            allowed = (before.get("connect") or {}).get(str(target.id))
            if rule.connect is False and (allowed or target == channel.guild.default_role):
                rule.connect = allowed
                await channel.set_permissions(target, overwrite=rule, reason="CloudTIX: Kanal zurückgegeben")
        if before.get("name") and channel.name != before["name"]:
            await channel.edit(name=before["name"], reason="CloudTIX: Kanal zurückgegeben")

    # ── places ──────────────────────────────────────────────────────

    async def _move_counters(self, guild) -> int:
        """Move managed counters once after an explicit choice. Later manual moves stay."""
        data = await store.load(guild.id)
        category = store.category_of(guild, data["settings"], data["custom"])
        failed = 0
        for channel in store.counter_channels(guild, data["settings"], data["custom"]):
            if not isinstance(channel, discord.VoiceChannel) or channel.category_id == getattr(category, "id", None):
                continue
            try:
                await channel.edit(category=category, reason="CloudTIX: Kategorie der Server-Stats geändert")
            except discord.HTTPException as error:
                failed += 1
                self._report(("move", channel.id), error, f"Kanal {channel.id} verschieben")
        return failed

    async def _arrange(self, guild) -> None:
        """Put the channels of each category in the saved order, with one request per category."""
        data = await store.load(guild.id)
        pairs = [(kind, data["settings"][f"{kind}_channel_id"]) for kind in store.KINDS] + [(f"custom:{entry['id']}", entry["channel_id"]) for entry in data["custom"]]
        wanted = [channel for channel in map(guild.get_channel, filter(None, service.in_order(pairs, data["options"]["order"]))) if isinstance(channel, discord.VoiceChannel)]
        for category_id in {channel.category_id for channel in wanted}:
            ours = [channel for channel in wanted if channel.category_id == category_id]
            siblings = sorted((c for c in guild.channels if c.category_id == category_id and c.type in (discord.ChannelType.voice, discord.ChannelType.stage_voice)),
                              key=lambda c: (c.position, c.id))
            turn = iter(ours)
            goal = [next(turn) if channel in ours else channel for channel in siblings]
            if goal == siblings:
                continue
            try:
                # The same bulk request discord.py uses for channel.move().
                await guild._state.http.bulk_channel_update(guild.id, [{"id": channel.id, "position": index} for index, channel in enumerate(goal)],
                                                            reason="CloudTIX: Reihenfolge der Statistiken geändert")
            except discord.HTTPException as error:
                self._report(("order", guild.id), error, "order")

    @staticmethod
    def _placement(category, overwrites: dict) -> dict:
        """Create inside the category and keep its visibility, still nobody may join."""
        if category is None or len(category.channels) >= 50:
            return {"overwrites": overwrites}
        merged = {}
        for target, inherited in category.overwrites.items():
            copy = discord.PermissionOverwrite.from_pair(*inherited.pair())
            copy.manage_roles = None  # only administrators may pass this on
            if copy.connect:
                copy.connect = False
            merged[target] = copy
        for target, own in overwrites.items():
            merged.setdefault(target, discord.PermissionOverwrite()).update(**{k: v for k, v in own if v is not None})
        return {"overwrites": merged, "category": category}

    # ── names and access ────────────────────────────────────────────

    async def _update_counter(self, channel, wanted: str, errors: list, options: dict, direct: bool) -> float:
        """Seconds until Discord accepts the new name, 0 when nothing is left to do."""
        failures, until = self._failures.get(channel.id, (0, 0.0))
        if until > time.monotonic() and not direct:
            errors.append(channel.id)
            return 0
        try:
            wait = await self._rename_counter(channel, wanted, spacing=0 if direct else options["interval"] * 60, repair=options["auto_repair"])
        except (discord.HTTPException, RuntimeError) as error:
            # Keep the ID: inaccessible is different from deleted. One blocked
            # counter must not prevent the remaining channels from updating.
            errors.append(channel.id)
            self._failures[channel.id] = (failures + 1, time.monotonic() + min(LONGEST_PAUSE, 300 * 2 ** failures))
            self._report(("channel", channel.id), error, f"Kanal {channel.id}")
            return 0
        self._failures.pop(channel.id, None)
        self._fault_log().success(("channel", channel.id))
        return wait

    async def _rename_counter(self, channel, wanted: str, *, spacing: float = 0, repair: bool = True) -> float:
        """Keep the saved channel and its placement, even after a category move.

        A category permission sync can remove this bot's channel access. Repair
        only its own overwrite when Discord still permits managing permissions.
        Never change the category's overwrites or other members' permissions.
        """
        me = channel.guild.me
        permissions = channel.permissions_for(me)
        if not permissions.view_channel or not permissions.manage_channels:
            # VoiceChannel.permissions_for also clears manage_roles when
            # Connect is denied. Check the explicit overwrite permission
            # before that implicit voice-channel restriction instead.
            explicit = discord.abc.GuildChannel.permissions_for(channel, me)
            if not repair or not explicit.manage_roles:
                raise RuntimeError("Bot benötigt Kanalzugriff, Verbinden und Kanäle verwalten.")
            overwrite = channel.overwrites_for(me)
            overwrite.view_channel = True
            overwrite.manage_channels = True
            overwrite.connect = True
            await channel.set_permissions(
                me, overwrite=overwrite,
                reason="CloudTIX: Zugriff auf eigenen Statistikkanal nach Kategorieänderung wiederherstellen",
            )
        if repair:
            await self._protect_counter(channel)
        if channel.name == wanted:
            return 0
        from utils.discord_updates import rename_counter
        if await rename_counter(channel, wanted, reason="Server-Stats aktualisiert", spacing=spacing):
            return 0
        return max(1, await store.rename_wait(channel.id, spacing))

    async def _protect_counter(self, channel):
        """Only managed counters: deny member/role bypasses, preserve visibility."""
        guild = channel.guild
        me = guild.me
        targets = dict(channel.overwrites)
        targets.setdefault(guild.default_role, channel.overwrites_for(guild.default_role))
        for target, overwrite in targets.items():
            if getattr(target, "id", None) == me.id:
                continue
            if overwrite.connect is True or target == guild.default_role and overwrite.connect is not False:
                overwrite.connect = False
                await channel.set_permissions(target, overwrite=overwrite, reason="CloudTIX: Statistikkanal ist nur eine Anzeige")
        own = channel.overwrites_for(me)
        if own.connect is not True or own.view_channel is not True or own.manage_channels is not True:
            own.connect = own.view_channel = own.manage_channels = True
            await channel.set_permissions(me, overwrite=own, reason="CloudTIX: Bot-Zugriff zum Aktualisieren des Statistikkanals")
        # Administrator bypasses all Discord overwrites. Disconnect any
        # occupant, including admins and bots, instead of claiming otherwise.
        for member in list(channel.members):
            await self._remove_counter_member(member, channel)

    async def _remove_counter_member(self, member, channel):
        current = getattr(getattr(member, "voice", None), "channel", None)
        if current is None or current.id != channel.id:
            return
        try:
            await member.move_to(None, reason="CloudTIX: Statistikkanäle können nicht als Sprachkanäle verwendet werden")
        except discord.HTTPException as error:
            self._report(("counter-join", channel.id, member.id), error, f"Kanal {channel.id}, Mitglieder verschieben")

    def _fault_log(self) -> Faults:
        if not hasattr(self, "_faults"):
            self._faults = Faults()
        return self._faults

    def _report(self, key, error: Exception, what: str) -> None:
        """Say it once, and again only when it changed."""
        from database.resilience import report_unavailable, unavailable
        if unavailable(error):
            report_unavailable()
        elif self._fault_log().failed(key, (type(error).__name__, getattr(error, "status", None), str(error))):
            print(f"[server_stats] {what}: {error}")

    # ── when to look ────────────────────────────────────────────────

    def _watched(self, guild_id: int) -> dict[str, set]:
        return (self._watch or {}).get(guild_id) or {"needs": set(), "channels": set()}

    async def _read_watch(self) -> None:
        self._watch = await store.watched()

    def _counts(self, guild_id: int, *needs: str) -> bool:
        return self._watch is None or bool(self._watched(guild_id)["needs"].intersection(needs))

    def schedule(self, guild: discord.Guild, delay: int = COLLECT) -> None:
        """Mark a server. One task per server does the work, never two."""
        self._dirty[guild.id] = min(delay, self._dirty.get(guild.id, delay))
        old = self._pending.get(guild.id)
        if old is not None and not old.done():
            return
        self._pending[guild.id] = asyncio.create_task(self._work(guild))

    async def _work(self, guild) -> None:
        try:
            pause, waiting = 0, False
            while guild.id in self._dirty or pause:
                waited, goal = 0, pause or self._dirty.get(guild.id, COLLECT)
                # While Discord accepts no name at all, a new number only replaces
                # the one that is waiting. Otherwise it goes out after a minute.
                while waited < goal and not (pause and not waiting and waited >= BUSY and guild.id in self._dirty):
                    await asyncio.sleep(COLLECT)
                    waited += COLLECT
                self._dirty.pop(guild.id, None)
                if self.client.get_guild(guild.id) is None:
                    return  # Left, or another bot handles the server now.
                result = await self.sync_guild(guild)
                pause, waiting = result.get("retry_in", 0), result.get("waiting", False)
                self._fault_log().success(guild.id)
        except asyncio.CancelledError:
            return
        except Exception as error:
            self._report(guild.id, error, str(guild.id))
        finally:
            if self._pending.get(guild.id) is asyncio.current_task():
                self._pending.pop(guild.id, None)

    def _mark(self, guild, *needs: str, delay: int = COLLECT) -> None:
        if guild is not None and self._counts(guild.id, *needs):
            self.schedule(guild, delay)

    def _mark_main(self, *needs: str) -> None:
        """The support server also shows numbers of the whole bot."""
        if self._counts(store.MAIN_SUPPORT_GUILD_ID, *needs):
            guild = self.client.get_guild(store.MAIN_SUPPORT_GUILD_ID)
            if guild is not None:
                self.schedule(guild, BUSY)

    @commands.Cog.listener()
    async def on_member_join(self, member: discord.Member):
        self._mark(member.guild, "humans", "bots", "custom_members", "custom_joined")
        self._mark_main("global_users")

    @commands.Cog.listener()
    async def on_member_remove(self, member: discord.Member):
        self._mark(member.guild, "humans", "bots", "online", "custom_members", "custom_joined", "custom_online")
        self._mark_main("global_users")

    @commands.Cog.listener()
    async def on_guild_join(self, guild: discord.Guild):
        self._mark_main("global_servers", "global_users")

    @commands.Cog.listener()
    async def on_guild_remove(self, guild: discord.Guild):
        self._mark_main("global_servers", "global_users")

    @commands.Cog.listener()
    async def on_command_completion(self, ctx: commands.Context):
        self._mark_main("global_commands")

    @commands.Cog.listener()
    async def on_app_command_completion(self, interaction: discord.Interaction, command):
        self._mark_main("global_commands")

    @commands.Cog.listener()
    async def on_member_update(self, before: discord.Member, after: discord.Member):
        # A new nickname changes no number.
        if before.roles != after.roles:
            self._mark(after.guild, "member_roles")
        if before.premium_since != after.premium_since:
            self._mark(after.guild, "boosts")

    @commands.Cog.listener()
    async def on_guild_update(self, before: discord.Guild, after: discord.Guild):
        if before.premium_subscription_count != after.premium_subscription_count:
            self._mark(after, "boosts")

    @commands.Cog.listener()
    async def on_guild_emojis_update(self, guild, before, after):
        self._mark(guild, "custom_emojis")

    @commands.Cog.listener()
    async def on_guild_stickers_update(self, guild, before, after):
        self._mark(guild, "custom_stickers")

    @commands.Cog.listener()
    async def on_guild_role_create(self, role: discord.Role):
        self._mark(role.guild, "roles")

    @commands.Cog.listener()
    async def on_guild_role_delete(self, role: discord.Role):
        self._mark(role.guild, "roles", "member_roles")

    @commands.Cog.listener()
    async def on_guild_channel_create(self, channel: discord.abc.GuildChannel):
        self._mark(channel.guild, "channels")

    @commands.Cog.listener()
    async def on_guild_channel_delete(self, channel: discord.abc.GuildChannel):
        if channel.id in self._deleting:
            self._deleting.discard(channel.id)
            self._mark(channel.guild, "channels")
        elif self._watch is None or channel.id in self._watched(channel.guild.id)["channels"]:
            self.schedule(channel.guild)
        else:
            self._mark(channel.guild, "channels")

    @commands.Cog.listener()
    async def on_guild_channel_update(self, before, after):
        # Name-only edits include our own updates. Do not feed those back into
        # the scheduler. Moves and permission syncs need an immediate recheck.
        if before.category_id == after.category_id and before.overwrites == after.overwrites:
            return
        category = getattr(after, "type", None) == discord.ChannelType.category
        if self._watch is None or category and self._watched(after.guild.id)["channels"] or after.id in self._watched(after.guild.id)["channels"]:
            self.schedule(after.guild)

    @commands.Cog.listener()
    async def on_guild_role_update(self, before, after):
        if before.permissions != after.permissions and (self._watch is None or self._watched(after.guild.id)["channels"]):
            self.schedule(after.guild)

    @commands.Cog.listener()
    async def on_presence_update(self, before, after):
        if (str(before.status) == "offline") != (str(after.status) == "offline"):
            self._mark(after.guild, *(("custom_online",) if after.bot else ("online", "custom_online")), delay=BUSY)

    @commands.Cog.listener()
    async def on_voice_state_update(self, member, before, after):
        channel = after.channel
        if (before.channel is None) != (channel is None):
            self._mark(member.guild, "custom_voice", delay=BUSY)
        if channel is None or getattr(before.channel, "id", None) == channel.id:
            return
        from utils import bot_settings
        from utils.custom_bots import owns
        if not owns(member.guild.id, getattr(getattr(self.client, "user", None), "id", None)):
            return
        legacy = {bot_settings.get_int("stats_server_channel"), bot_settings.get_int("stats_user_channel")}
        ours = await store.manages_counter(member.guild.id, channel.id) if self._watch is None else channel.id in self._watched(member.guild.id)["channels"]
        if channel.id in legacy or ours:
            await self._remove_counter_member(member, channel)

    @tasks.loop(minutes=10)
    async def refresh_loop(self):
        from utils import guild_modules
        try:
            await self._read_watch()
        except Exception as error:
            self._report("watch", error, "watch")
            return
        for guild_id in list(self._watch or ()):
            guild = self.client.get_guild(guild_id)  # None while another bot handles this server.
            if guild is None or not guild_modules.is_enabled(guild_id, "server-stats") or guild_id in self._pending:
                continue
            try:
                if (await self.sync_guild(guild)).get("retry_in"):
                    self.schedule(guild)
                self._fault_log().success(guild.id)
            except Exception as error:
                self._report(guild.id, error, str(guild_id))
            await asyncio.sleep(0)

    @refresh_loop.before_loop
    async def before_refresh(self):
        await self.client.wait_until_ready()
