"""Sprachkanäle mit aktuellen Mitgliederzahlen.

Aktualisiert ereignisgesteuert, aber gebündelt: Bei einem Raid sollen nicht
hundert Kanaländerungen in derselben Sekunde an Discord gehen. Ein
zehnminütiger Abgleich korrigiert verpasste Gateway-Ereignisse und erstellt
versehentlich gelöschte aktivierte Kanäle neu.
"""

from __future__ import annotations

import asyncio

import discord
from discord.ext import commands, tasks

from core import Cog, universitybot
from utils import command_stats
from utils import server_stats_store as store


class ServerStats(Cog):
    def __init__(self, client: universitybot):
        self.client = client
        self._pending: dict[int, asyncio.Task] = {}
        self._dirty: set[int] = set()
        self._locks: dict[int, asyncio.Lock] = {}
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

    async def configure_guild(self, guild, updates, custom, actor, styles=None):
        async with self._locks.setdefault(guild.id, asyncio.Lock()):
            await store.save(guild.id, updates)
            if custom is not None:
                await store.save_custom(guild.id, custom, actor)
            if styles is not None:
                await store.save_styles(guild.id, styles, actor)
            return await self._sync_guild(guild)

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

        me = guild.me
        if me is None or not me.guild_permissions.manage_channels:
            raise RuntimeError("Dem Bot fehlt das Recht „Kanäle verwalten“.")

        # Niemand soll diese Zähler als normale Sprachkanäle verwenden. Der
        # Bot kann sie dank Administrator/Manage Channels trotzdem umbenennen.
        overwrites = {
            guild.default_role: discord.PermissionOverwrite(connect=False)
        }

        for kind in kinds:
            enabled = settings[f"{kind}_enabled"]
            saved_id = settings[f"{kind}_channel_id"]
            channel = guild.get_channel(saved_id) if saved_id else None
            if channel is not None and not isinstance(channel, discord.VoiceChannel):
                channel = None

            if not enabled:
                if channel is not None:
                    await channel.delete(reason="Server-Stats im Dashboard deaktiviert")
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
                channel = await guild.create_voice_channel(
                    wanted,
                    overwrites=overwrites,
                    reason="Server-Stats im Dashboard aktiviert",
                )
                await store.set_channel(guild.id, kind, channel.id)
                created.append(kind)
            elif channel.name != wanted:
                await channel.edit(name=wanted, reason="Server-Stats aktualisiert")

        custom = await store.custom_entries(guild.id, include_deleted=True)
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
                channel = await guild.create_voice_channel(wanted, overwrites=overwrites,
                    reason="CloudTIX: Eigener Premium-Rollen-Zähler")
                await store.set_custom_channel(guild.id, entry["id"], channel.id)
                created.append(f"custom:{entry['id']}")
            elif channel.name != wanted:
                await channel.edit(name=wanted, reason="CloudTIX: Rollen-Zähler aktualisiert")

        return {"counts": counts, "created": created, "deleted": deleted}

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
            except asyncio.CancelledError:
                return
            except Exception as exc:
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
            except Exception as exc:
                print(f"[server_stats] Abgleich {guild_id}: {exc}")
            await asyncio.sleep(0)

    @refresh_loop.before_loop
    async def before_refresh(self):
        await self.client.wait_until_ready()
