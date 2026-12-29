"""Sprachkanäle mit aktuellen Mitgliederzahlen.

Aktualisiert ereignisgesteuert, aber gebündelt: Bei einem Raid sollen nicht
hundert Kanaländerungen in derselben Sekunde an Discord gehen. Ein
zehnminütiger Abgleich korrigiert verpasste Gateway-Ereignisse und erstellt
versehentlich gelöschte aktivierte Kanäle neu.
"""

from __future__ import annotations

import asyncio
from collections import OrderedDict
import time

import discord
from discord.ext import commands, tasks

from core import Cog, universitybot
from utils import command_stats
from utils import server_stats_store as store
from utils.runtime_faults import Faults


class ServerStats(Cog):
    def __init__(self, client: universitybot):
        self.client = client
        self._pending: dict[int, asyncio.Task] = {}
        self._dirty: set[int] = set()
        self._locks: dict[int, asyncio.Lock] = {}
        self._faults = Faults()
        self._rename_after = OrderedDict()
        self.refresh_loop.start()

    def cog_unload(self):
        self.refresh_loop.cancel()
        for task in self._pending.values():
            task.cancel()
        self._pending.clear()
        self._dirty.clear()

    @staticmethod
    def counts(guild: discord.Guild) -> dict[str, int]:
        members = list(getattr(guild, "members", ()) or ())
        bots = sum(1 for member in members if member.bot)
        humans = len(members) - bots
        # Mit aktiviertem Members-Intent ist der Cache vollständig und gibt
        # zugleich die einzige belastbare Aufteilung Mensch/Bot her. Die
        # Boost-Zahl kommt direkt aus dem Guild-Objekt von Discord.
        boosts = int(getattr(guild, "premium_subscription_count", 0) or 0)
        online = sum(
            1 for member in members
            if not member.bot and str(getattr(member, "status", "offline")) != "offline"
        )
        # @everyone ist technisch eine Rolle, wird Nutzern aber nicht als
        # eigene Serverrolle angezeigt und deshalb nicht mitgezählt.
        roles = max(0, len(getattr(guild, "roles", ()) or ()) - 1)
        channels = len(getattr(guild, "channels", ()) or ())
        return {
            "humans": humans,
            "bots": bots,
            "boosts": boosts,
            "online": online,
            "roles": roles,
            "channels": channels,
        }

    async def global_counts(self) -> dict[str, int]:
        """Botweite Live-Zahlen, ausschließlich für den Main-Support-Server."""
        from utils.global_stats import global_counts
        return await global_counts(self.client)

    async def sync_guild(self, guild: discord.Guild) -> dict:
        async with self._locks.setdefault(guild.id, asyncio.Lock()):
            return await self._sync_guild(guild)

    async def configure_guild(self, guild, updates, custom, actor, styles=None, move=False, category_id=None):
        async with self._locks.setdefault(guild.id, asyncio.Lock()):
            await store.save(guild.id, updates)
            if custom is not None:
                await store.save_custom(guild.id, custom, actor)
            if styles is not None:
                await store.save_styles(guild.id, styles, actor)
            if move:
                await store.set_category(guild.id, category_id)
            result = await self._sync_guild(guild)
            if move:
                result["unmoved"] = await self._move_counters(guild)
            return result

    async def _move_counters(self, guild) -> int:
        """Move managed counters once after an explicit choice. Later manual moves stay."""
        settings = await store.get(guild.id)
        custom = await store.custom_entries(guild.id)
        category = store.category_of(guild, settings, custom)
        failed = 0
        for channel in store.counter_channels(guild, settings, custom):
            if not isinstance(channel, discord.VoiceChannel) or channel.category_id == getattr(category, "id", None):
                continue
            try:
                await channel.edit(category=category, reason="CloudTIX: Kategorie der Server-Stats geändert")
            except discord.HTTPException as exc:
                failed += 1
                print(f"[server_stats] Kanal {channel.id}: Verschieben fehlgeschlagen ({type(exc).__name__})")
        return failed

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

    async def _rename_counter(self, channel, wanted: str) -> None:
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
            if not explicit.manage_roles:
                raise RuntimeError("Statistikkanal: Bot benötigt Kanalzugriff, Verbinden und Kanäle verwalten; die Kategorie verweigert diese Rechte.")
            overwrite = channel.overwrites_for(me)
            overwrite.view_channel = True
            overwrite.manage_channels = True
            overwrite.connect = True
            await channel.set_permissions(
                me, overwrite=overwrite,
                reason="CloudTIX: Zugriff auf eigenen Statistikkanal nach Kategorieänderung wiederherstellen",
            )
        await self._protect_counter(channel)
        if channel.name != wanted:
            # Discord permits very few channel renames in a rolling window.
            # Gateway bursts keep the latest count; periodic refresh retries
            # it without holding a task inside Discord's long 429 sleep.
            if not hasattr(self, "_rename_after"):
                self._rename_after = OrderedDict()
            now = time.monotonic()
            recent = [stamp for stamp in self._rename_after.get(channel.id, ()) if now - stamp < 610]
            if len(recent) >= 2:
                return
            self._rename_after[channel.id] = [*recent, now]
            self._rename_after.move_to_end(channel.id)
            while len(self._rename_after) > 4096:
                self._rename_after.popitem(last=False)
            from utils.discord_updates import rename_counter
            await rename_counter(channel, wanted, reason="Server-Stats aktualisiert")

    async def _protect_counter(self,channel):
        """Only managed counters: deny member/role bypasses, preserve visibility."""
        guild=channel.guild;me=guild.me
        targets=dict(channel.overwrites)
        targets.setdefault(guild.default_role,channel.overwrites_for(guild.default_role))
        for target,overwrite in targets.items():
            if getattr(target,'id',None)==me.id:continue
            if overwrite.connect is True or target==guild.default_role and overwrite.connect is not False:
                overwrite.connect=False
                await channel.set_permissions(target,overwrite=overwrite,reason='CloudTIX: Statistikkanal ist nur eine Anzeige')
        own=channel.overwrites_for(me)
        if own.connect is not True or own.view_channel is not True or own.manage_channels is not True:
            own.connect=True;own.view_channel=True;own.manage_channels=True
            await channel.set_permissions(me,overwrite=own,reason='CloudTIX: Bot-Zugriff zum Aktualisieren des Statistikkanals')
        # Administrator bypasses all Discord overwrites. Disconnect any
        # occupant, including admins and bots, instead of claiming otherwise.
        for member in list(channel.members):await self._remove_counter_member(member,channel)

    async def _remove_counter_member(self,member,channel):
        current=getattr(getattr(member,'voice',None),'channel',None)
        if current is None or current.id!=channel.id:return
        try:await member.move_to(None,reason='CloudTIX: Statistikkanäle können nicht als Sprachkanäle verwendet werden')
        except discord.HTTPException as error:
            if not hasattr(self,'_faults'):self._faults=Faults()
            if self._faults.failed(('counter-join',channel.id,member.id),(type(error).__name__,getattr(error,'status',None))):
                print(f'[server_stats] Statistikkanal {channel.id}: Mitglieder verschieben erforderlich ({type(error).__name__})')

    async def _update_counter(self, channel, wanted: str, errors: list) -> None:
        if not hasattr(self, '_faults'):
            self._faults = Faults()
        try:
            await self._rename_counter(channel, wanted)
            self._faults.success(('channel', channel.id))
        except (discord.HTTPException, RuntimeError) as exc:
            # Keep the ID: inaccessible is different from deleted. One blocked
            # counter must not prevent the remaining channels from updating.
            errors.append(channel.id)
            key = ('channel', channel.id)
            if self._faults.failed(key, (type(exc).__name__, getattr(exc, 'status', None), str(exc))):
                print(f"[server_stats] Kanal {channel.id}: {exc}")

    async def _sync_guild(self, guild: discord.Guild) -> dict:
        from utils import feature_gates, guild_modules, guild_locale
        if not guild_modules.is_enabled(guild.id, "server-stats"):
            return {"counts": self.counts(guild), "created": [], "deleted": []}
        settings = await store.get(guild.id)
        styles = await store.counter_styles(guild.id)
        defaults = store.default_styles(guild_locale.language(guild.id))
        premium_actors = {}
        counts = self.counts(guild)
        is_main_support = guild.id == store.MAIN_SUPPORT_GUILD_ID
        kinds = store.KINDS if is_main_support else store.LOCAL_KINDS
        if is_main_support:
            counts.update(await self.global_counts())
        created: list[str] = []
        deleted: list[str] = []
        errors: list[int] = []
        custom = await store.custom_entries(guild.id, include_deleted=True)
        if not custom and not any(settings.get(f"{kind}_enabled") or settings.get(f"{kind}_channel_id") for kind in kinds):
            return {"counts": counts, "created": created, "deleted": deleted, "errors": errors}

        me = guild.me
        if me is None:
            raise RuntimeError("Der Bot ist auf diesem Server noch nicht bereit.")

        # Niemand soll diese Zähler als normale Sprachkanäle verwenden.
        # Der Bot braucht eine eigene Connect-Ausnahme zum Umbenennen.
        overwrites = {
            guild.default_role: discord.PermissionOverwrite(connect=False),
            # Voice-channel renames require Connect even though the bot never
            # joins these counters. Preserve the lock for everyone else.
            guild.me: discord.PermissionOverwrite(view_channel=True, connect=True, manage_channels=True),
        }

        category = store.category_of(guild, settings, custom)

        for kind in kinds:
            enabled = settings[f"{kind}_enabled"]
            saved_id = settings[f"{kind}_channel_id"]
            channel = guild.get_channel(saved_id) if saved_id else None
            if channel is not None and not isinstance(channel, discord.VoiceChannel):
                channel = None

            if not enabled:
                if channel is not None:
                    try:
                        await channel.delete(reason="Server-Stats im Dashboard deaktiviert")
                    except discord.NotFound:
                        pass
                    except discord.HTTPException as exc:
                        errors.append(channel.id)
                        print(f"[server_stats] Kanal {channel.id}: {exc}")
                        continue
                    deleted.append(kind)
                if saved_id:
                    await store.set_channel(guild.id, kind, None)
                continue

            # Beim Kanal-Zähler gehört der Zählerkanal selbst zur späteren
            # Gesamtzahl. Vor dem Erstellen rechnen wir ihn deshalb bereits ein.
            if kind == "channels":
                counts[kind] = len(guild.channels) + (1 if channel is None else 0)
            style = styles.get(kind)
            if style:
                actor = style["configured_by"]
                if actor not in premium_actors:
                    premium_actors[actor] = feature_gates.has_premium_access(guild.id, actor)
                if not premium_actors[actor]:
                    style = None
            wanted = store.custom_channel_name(style or defaults[kind], counts[kind])
            if channel is None:
                if not me.guild_permissions.manage_channels:
                    raise RuntimeError("Dem Bot fehlt das Recht „Kanäle verwalten“ zum Erstellen eines Statistikkanals.")
                channel = await guild.create_voice_channel(
                    wanted,
                    **self._placement(category, overwrites),
                    reason="Server-Stats im Dashboard aktiviert",
                )
                await store.set_channel(guild.id, kind, channel.id)
                created.append(kind)
            else:
                await self._update_counter(channel, wanted, errors)

        role_counts = None
        for entry in custom:
            channel = guild.get_channel(entry["channel_id"]) if entry["channel_id"] else None
            if channel is not None and not isinstance(channel, discord.VoiceChannel):
                channel = None
            premium = feature_gates.has_premium_access(guild.id, entry["configured_by"])
            role = guild.get_role(entry["role_id"])
            active = entry["enabled"] and not entry["deleted"] and premium and role is not None
            if not active:
                if channel is not None:
                    try:
                        await channel.delete(reason="CloudTIX: Rollen-Zähler deaktiviert oder nicht verfügbar")
                    except discord.NotFound:
                        pass
                    except discord.HTTPException as exc:
                        errors.append(channel.id)
                        print(f"[server_stats] Kanal {channel.id}: {exc}")
                        continue
                    deleted.append(f"custom:{entry['id']}")
                if entry["channel_id"]:
                    await store.set_custom_channel(guild.id, entry["id"], None)
                if entry["deleted"]:
                    await store.finish_custom_removal(guild.id, entry["id"])
                continue
            if role_counts is None:
                role_counts = await store.role_counts(guild)
            wanted = store.custom_channel_name(entry, role_counts[role.id])
            if channel is None:
                if not me.guild_permissions.manage_channels:
                    raise RuntimeError("Dem Bot fehlt das Recht „Kanäle verwalten“ zum Erstellen eines Statistikkanals.")
                channel = await guild.create_voice_channel(wanted, **self._placement(category, overwrites),
                    reason="CloudTIX: Eigener Premium-Rollen-Zähler")
                await store.set_custom_channel(guild.id, entry["id"], channel.id)
                created.append(f"custom:{entry['id']}")
            else:
                await self._update_counter(channel, wanted, errors)

        return {"counts": counts, "created": created, "deleted": deleted, "errors": errors}

    def schedule(self, guild: discord.Guild) -> None:
        self._dirty.add(guild.id)
        old = self._pending.get(guild.id)
        if old is not None and not old.done():
            return

        async def later():
            try:
                # Bündelt schnelle Join-/Leave-Wellen in eine Änderung.
                while guild.id in self._dirty:
                    await asyncio.sleep(15)
                    self._dirty.discard(guild.id)
                    await self.sync_guild(guild)
                    self._faults.success(guild.id)
            except asyncio.CancelledError:
                return
            except Exception as exc:
                from database.resilience import unavailable, report_unavailable
                if unavailable(exc):
                    report_unavailable()
                elif self._faults.failed(guild.id,(type(exc).__name__,str(exc))):
                    print(f"[server_stats] {guild.id}: {exc}")
            finally:
                if self._pending.get(guild.id) is asyncio.current_task():
                    self._pending.pop(guild.id, None)

        self._pending[guild.id] = asyncio.create_task(later())

    def schedule_main_support(self) -> None:
        guild = self.client.get_guild(store.MAIN_SUPPORT_GUILD_ID)
        if guild is not None:
            self.schedule(guild)

    @commands.Cog.listener()
    async def on_member_join(self, member: discord.Member):
        self.schedule(member.guild)
        self.schedule_main_support()

    @commands.Cog.listener()
    async def on_member_remove(self, member: discord.Member):
        self.schedule(member.guild)
        self.schedule_main_support()

    @commands.Cog.listener()
    async def on_guild_join(self, guild: discord.Guild):
        self.schedule_main_support()

    @commands.Cog.listener()
    async def on_guild_remove(self, guild: discord.Guild):
        self.schedule_main_support()

    @commands.Cog.listener()
    async def on_command_completion(self, ctx: commands.Context):
        self.schedule_main_support()

    @commands.Cog.listener()
    async def on_app_command_completion(self, interaction: discord.Interaction, command):
        self.schedule_main_support()

    @commands.Cog.listener()
    async def on_member_update(self, before: discord.Member, after: discord.Member):
        # Boost- und Rollenänderungen betreffen Zähler. Andere Änderungen
        # wie ein neuer Nickname benötigen keinen Abgleich.
        if before.premium_since != after.premium_since or before.roles != after.roles:
            self.schedule(after.guild)

    @commands.Cog.listener()
    async def on_guild_role_create(self, role: discord.Role):
        self.schedule(role.guild)

    @commands.Cog.listener()
    async def on_guild_role_delete(self, role: discord.Role):
        self.schedule(role.guild)

    @commands.Cog.listener()
    async def on_guild_channel_create(self, channel: discord.abc.GuildChannel):
        self.schedule(channel.guild)

    @commands.Cog.listener()
    async def on_guild_channel_delete(self, channel: discord.abc.GuildChannel):
        self.schedule(channel.guild)

    @commands.Cog.listener()
    async def on_guild_channel_update(self, before, after):
        # Name-only edits include our own updates. Do not feed those back into
        # the scheduler. Moves and permission syncs need an immediate recheck.
        if (before.category_id != after.category_id
                or before.overwrites != after.overwrites):
            self.schedule(after.guild)

    @commands.Cog.listener()
    async def on_guild_role_update(self, before, after):
        if before.permissions != after.permissions:
            self.schedule(after.guild)

    @commands.Cog.listener()
    async def on_presence_update(self, before, after):
        if not after.bot and (str(before.status) == "offline") != (str(after.status) == "offline"):
            self.schedule(after.guild)

    @commands.Cog.listener()
    async def on_voice_state_update(self,member,before,after):
        channel=after.channel
        if channel is None or getattr(before.channel,'id',None)==channel.id:return
        from utils.custom_bots import owns
        if not owns(member.guild.id,getattr(getattr(self.client,'user',None),'id',None)):return
        from utils import bot_settings
        legacy={bot_settings.get_int('stats_server_channel'),bot_settings.get_int('stats_user_channel')}
        if channel.id in legacy or await store.manages_counter(member.guild.id,channel.id):await self._remove_counter_member(member,channel)

    @tasks.loop(minutes=10)
    async def refresh_loop(self):
        from utils import guild_modules
        for guild_id in await store.enabled_guild_ids():
            if not guild_modules.is_enabled(guild_id, "server-stats"):
                continue
            guild = self.client.get_guild(guild_id)
            if guild is None:
                continue
            try:
                await self.sync_guild(guild)
                self._faults.success(guild.id)
            except Exception as exc:
                from database.resilience import unavailable, report_unavailable
                if unavailable(exc):
                    report_unavailable()
                elif self._faults.failed(guild.id,(type(exc).__name__,str(exc))):
                    print(f"[server_stats] Abgleich {guild_id}: {exc}")
            await asyncio.sleep(0)

    @refresh_loop.before_loop
    async def before_refresh(self):
        await self.client.wait_until_ready()
