"""Premium counter styles: real temporary SQLite and mocked Discord/API edges."""

import asyncio
import importlib.util
from pathlib import Path
import sys
import tempfile
import types
import unittest
from unittest.mock import AsyncMock, Mock, patch

import discord
from discord.ext import commands
from fastapi import HTTPException

BOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BOT))
package = types.ModuleType("utils")
package.__path__ = [str(BOT / "utils")]
sys.modules["utils"] = package
for name in ("command_stats", "feature_gates", "feature_audit", "guild_modules"):
    sys.modules["utils." + name] = types.ModuleType("utils." + name)
sys.modules["utils.feature_gates"].has_premium_access = Mock(return_value=True)
sys.modules["utils.feature_audit"].log_action = AsyncMock()
sys.modules["utils.guild_modules"].is_enabled = Mock(return_value=True)
sys.modules["utils.guild_modules"].get_enabled = AsyncMock(return_value=True)
core = types.ModuleType("core")
core.Cog = commands.Cog
core.universitybot = object
sys.modules["core"] = core
deps = types.ModuleType("api.dependencies")
deps.get_bot = lambda: None
deps.run_on_bot_loop = lambda value: value
sys.modules["api.dependencies"] = deps

from utils import server_stats_store as store, guild_locale, feature_gates


def load(name, path):
    spec = importlib.util.spec_from_file_location(name, BOT / path)
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


route = load("stats_styles_route", "api/routes/server_stats.py")
cog_module = load("stats_styles_cog", "cogs/events/server_stats.py")


class CounterStyles(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.path = patch.object(
            store, "DB_PATH", str(Path(self.tmp.name) / "stats.db")
        )
        self.path.start()
        feature_gates.has_premium_access.reset_mock(return_value=True)
        feature_gates.has_premium_access.return_value = True
        self.channel = Mock(spec=discord.VoiceChannel)
        self.channel.id = 123456789012345678
        self.channel.type = discord.ChannelType.voice
        self.channel.position = 0
        self.channel.category = None
        self.channel.category_id = None
        self.channel.name = "old counter"
        self.channel.edit = AsyncMock()
        self.channel.delete = AsyncMock()
        self.guild = types.SimpleNamespace(
            id=100,
            members=[],
            roles=[],
            channels=[self.channel],
            premium_subscription_count=0,
            default_role=object(),
            me=Mock(guild_permissions=types.SimpleNamespace(manage_channels=True)),
            get_channel=lambda value: (
                self.channel if value == self.channel.id else None
            ),
            create_voice_channel=AsyncMock(return_value=self.channel),
            get_role=lambda value: None,
        )
        self.guild.me.id=200
        self.guild.me.guild_permissions.move_members=True
        self.channel.guild=self.guild
        self.channel.members=[]
        self.channel.overwrites={self.guild.default_role:discord.PermissionOverwrite(connect=False),self.guild.me:discord.PermissionOverwrite(connect=True,view_channel=True,manage_channels=True)}
        self.channel.overwrites_for=lambda target:__import__('copy').copy(self.channel.overwrites.get(target,discord.PermissionOverwrite()))
        self.channel.set_permissions=AsyncMock()
        self.cog = cog_module.ServerStats.__new__(cog_module.ServerStats)
        self.cog._prepare()
        self.cog.client = object()
        self.bot = types.SimpleNamespace(
            get_guild=lambda value: self.guild, get_cog=lambda value: self.cog
        )
        await store.save(100, {"humans_enabled": True})
        await store.set_channel(100, "humans", self.channel.id)

    async def asyncTearDown(self):
        self.path.stop()
        guild_locale._languages.clear()
        self.tmp.cleanup()

    async def test_legacy_settings_and_partial_updates_remain_intact(self):
        self.assertEqual(await store.counter_styles(100), {})
        await store.save_styles(
            100,
            {
                "humans": {"name": "Our crew", "emoji": "🎮"},
                "bots": {"name": "Robots", "emoji": ""},
            },
            "500",
        )
        await store.save_styles(
            100, {"humans": {"name": "Our people", "emoji": "⭐"}}, "600"
        )
        styles = await store.counter_styles(100)
        self.assertEqual(styles["bots"]["name"], "Robots")
        self.assertEqual(styles["humans"]["configured_by"], "600")
        self.assertEqual(await store.counter_styles(200), {})
        settings = await store.get(100)
        self.assertTrue(settings["humans_enabled"])
        self.assertEqual(settings["humans_channel_id"], self.channel.id)
        await store.save_styles(100, {"humans": None}, "600")
        self.assertEqual(set(await store.counter_styles(100)), {"bots"})

    def test_validation_and_unicode_sequences(self):
        for emoji in ("", "👨‍👩‍👧‍👦", "🇩🇪", "1️⃣", "🛡️"):
            self.assertEqual(
                store.normalize_styles({"humans": {"name": "Team", "emoji": emoji}})[
                    "humans"
                ]["emoji"],
                emoji,
            )
        for entry in (
            [],
            {"unknown": None},
            {"humans": {"name": "", "emoji": ""}},
            {"humans": {"name": "a\nb", "emoji": ""}},
            {"humans": {"name": "<:bad:123>", "emoji": ""}},
            {"humans": {"name": "a" * 61, "emoji": ""}},
            {"humans": {"name": "Team", "emoji": "<a:dance:123>"}},
            {"humans": {"name": "Team", "emoji": "emoji"}},
            {"humans": {"name": "Team", "emoji": None}},
        ):
            with self.subTest(entry=entry), self.assertRaises(ValueError):
                store.normalize_styles(entry)

    async def test_api_cannot_bypass_premium_or_guild_kind_restriction(self):
        feature_gates.has_premium_access.return_value = False
        before = await store.load(100)
        for kind in ("humans", "bots", "boosts"):
            with self.assertRaises(HTTPException) as raised:
                await route.patch_settings(
                    100,
                    {
                        "actor": "500",
                        "counter_styles": {kind: {"name": "VIP", "emoji": "⭐"}},
                    },
                    self.bot,
                )
            self.assertEqual(raised.exception.status_code, 403)
        self.assertEqual(await store.load(100), before)
        feature_gates.has_premium_access.return_value = True
        with self.assertRaises(HTTPException) as raised:
            await route.patch_settings(
                100,
                {"counter_styles": {"global_servers": {"name": "VIP", "emoji": ""}}},
                self.bot,
            )
        self.assertEqual(raised.exception.status_code, 400)

    async def test_api_renames_existing_channel_without_recreating(self):
        with patch.object(route.service, "overview", AsyncMock(return_value={"ok": True})):
            await route.patch_settings(
                100,
                {
                    "actor": "500",
                    "counter_styles": {"humans": {"name": " Our crew ", "emoji": "🎮"}},
                },
                self.bot,
            )
        self.channel.edit.assert_awaited_once_with(
            name="🎮 Our crew: 0", reason="Server-Stats aktualisiert"
        )
        self.channel.delete.assert_not_awaited()
        self.guild.create_voice_channel.assert_not_awaited()
        self.assertEqual((await store.get(100))["humans_channel_id"], self.channel.id)
        self.assertEqual(
            (await store.counter_styles(100))["humans"]["configured_by"], "500"
        )
        self.assertIn(
            unittest.mock.call(100, "500", configure=True),
            feature_gates.has_premium_access.call_args_list,
        )

    async def test_expiry_defaults_and_reset_without_premium(self):
        await store.save_styles(100, {"humans": {"name": "VIP", "emoji": "⭐"}}, "500")
        feature_gates.has_premium_access.return_value = False
        await self.cog._sync_guild(self.guild)
        self.assertEqual(self.channel.edit.await_args.kwargs["name"], "👤 Members: 0")
        guild_locale._languages[100] = "de"
        await self.cog._sync_guild(self.guild)
        self.assertEqual(self.channel.edit.await_args.kwargs["name"], "👤 Nutzer: 0")
        self.assertIn("humans", await store.counter_styles(100))
        with patch.object(route.service, "overview", AsyncMock(return_value={})):
            await route.patch_settings(
                100, {"counter_styles": {"humans": None}}, self.bot
            )
        self.assertEqual(await store.counter_styles(100), {})

    async def test_payload_keeps_custom_text_and_uses_server_language(self):
        await store.save_styles(
            100, {"humans": {"name": "Unser Team", "emoji": "⭐"}}, "500"
        )
        guild_locale._languages[100] = "en"
        result = await route.service.overview(self.bot, self.guild, premium=False)
        self.assertEqual(result["default_styles"]["roles"]["name"], "Roles")
        self.assertEqual(
            result["counter_styles"], {"humans": {"name": "Unser Team", "emoji": "⭐"}}
        )
        guild_locale._languages[100] = "de"
        result = await route.service.overview(self.bot, self.guild, premium=False)
        self.assertEqual(result["default_styles"]["roles"]["name"], "Rollen")
        self.assertEqual(result["counter_styles"]["humans"]["name"], "Unser Team")

    async def test_premium_renewal_restores_saved_appearance(self):
        await store.save_styles(
            100, {"humans": {"name": "VIP crew", "emoji": "⭐"}}, "500"
        )
        feature_gates.has_premium_access.return_value = False
        await self.cog._sync_guild(self.guild)
        self.assertEqual(self.channel.edit.await_args.kwargs["name"], "👤 Members: 0")
        feature_gates.has_premium_access.return_value = True
        await self.cog._sync_guild(self.guild)
        self.assertEqual(self.channel.edit.await_args.kwargs["name"], "⭐ VIP crew: 0")

    async def test_custom_name_survives_count_refresh_and_restart(self):
        await store.save_styles(100, {"humans": {"name": "Crew", "emoji": ""}}, "500")
        self.guild.members = [types.SimpleNamespace(bot=False, status="offline")]
        await self.cog._sync_guild(self.guild)
        self.assertEqual(self.channel.edit.await_args.kwargs["name"], "Crew: 1")
        self.guild.members.append(types.SimpleNamespace(bot=False, status="online"))
        fresh = cog_module.ServerStats.__new__(cog_module.ServerStats)
        fresh._prepare()
        fresh.client = object()
        await fresh._sync_guild(self.guild)
        self.assertEqual(self.channel.edit.await_args.kwargs["name"], "Crew: 2")

    def category_guild(self, *, deny_manage=False, deny_roles=False):
        """Real discord.py permission calculation; HTTP is mocked throughout."""
        state = Mock()
        state.self_id = 200
        state.user = types.SimpleNamespace(id=200)
        state.store_user = lambda data: discord.User(state=state, data=data)
        state.member_cache_flags = discord.MemberCacheFlags.all()
        state.http.edit_channel_permissions = AsyncMock()
        permissions = discord.Permissions(
            view_channel=True, connect=True, manage_channels=True, manage_roles=True
        )
        denied = discord.Permissions(
            manage_channels=deny_manage, manage_roles=deny_roles
        )
        data = {
            "id": "100",
            "name": "Counter tests",
            "owner_id": "999",
            "roles": [
                {
                    "id": "100",
                    "name": "@everyone",
                    "permissions": str(permissions.value),
                },
                {"id": "600", "name": "Players", "permissions": "0"},
            ],
            "members": [
                {
                    "user": {
                        "id": "200",
                        "username": "Bot",
                        "discriminator": "0",
                        "avatar": None,
                        "bot": True,
                    },
                    "roles": [],
                    "flags": 0,
                }
            ],
            "channels": [
                {"id": "300", "type": 4, "name": "My category", "position": 0},
                {
                    "id": "400",
                    "type": 2,
                    "name": "Old",
                    "position": 2,
                    "parent_id": "300",
                    "bitrate": 64000,
                    "user_limit": 0,
                    "permission_overwrites": [
                        {
                            "id": "100",
                            "type": 0,
                            "allow": "0",
                            "deny": str(denied.value),
                        }
                    ],
                },
                {
                    "id": "401",
                    "type": 2,
                    "name": "Other",
                    "position": 3,
                    "parent_id": "300",
                    "bitrate": 64000,
                    "user_limit": 0,
                },
            ],
        }
        return discord.Guild(state=state, data=data), state


    async def test_explicit_role_and_member_connect_allow_are_revoked_only_on_counter(self):
        guild,state=self.category_guild()
        channel=guild.get_channel(400)
        guild._add_member(discord.Member(data={'user':{'id':'201','username':'Member','discriminator':'0','avatar':None},'roles':[],'flags':0},guild=guild,state=state))
        channel._fill_overwrites({'permission_overwrites':[
            {'id':'100','type':0,'allow':'0','deny':'0'},
            {'id':'600','type':0,'allow':str(discord.Permissions(connect=True,view_channel=True).value),'deny':'0'},
            {'id':'201','type':1,'allow':str(discord.Permissions(connect=True).value),'deny':'0'},
            {'id':'200','type':1,'allow':str(discord.Permissions(connect=True,view_channel=True,manage_channels=True).value),'deny':'0'}]})
        await self.cog._protect_counter(channel)
        role=next(c for c in state.http.edit_channel_permissions.await_args_list if c.args[1]==600)
        self.assertTrue(discord.Permissions(int(role.args[3])).connect)
        self.assertTrue(discord.Permissions(int(role.args[2])).view_channel)
        member=next(c for c in state.http.edit_channel_permissions.await_args_list if c.args[1]==201)
        self.assertTrue(discord.Permissions(int(member.args[3])).connect)
        self.assertNotIn(401,[c.args[0] for c in state.http.edit_channel_permissions.await_args_list])

    async def test_statistics_join_disconnects_admin_but_not_other_voice_channels(self):
        guild,state=self.category_guild();await store.set_channel(100,'humans',400)
        channel=guild.get_channel(400)
        member=types.SimpleNamespace(id=999,guild=guild,voice=types.SimpleNamespace(channel=channel),move_to=AsyncMock(),guild_permissions=discord.Permissions(administrator=True))
        self.cog.client=types.SimpleNamespace(user=types.SimpleNamespace(id=200))
        from utils import custom_bots
        with patch.object(custom_bots,'owns',return_value=True):
            await self.cog.on_voice_state_update(member,types.SimpleNamespace(channel=None),types.SimpleNamespace(channel=channel))
            member.move_to.assert_awaited_once()
            member.move_to.reset_mock();other=guild.get_channel(401);member.voice.channel=other
            await self.cog.on_voice_state_update(member,types.SimpleNamespace(channel=None),types.SimpleNamespace(channel=other))
            member.move_to.assert_not_awaited()
            # A delayed old event must not disconnect someone already moved elsewhere.
            await self.cog._remove_counter_member(member,channel)
            member.move_to.assert_not_awaited()

    def stats_bot(self, guild):
        return types.SimpleNamespace(get_guild=lambda value: guild, get_cog=lambda value: self.cog)

    async def test_new_counters_are_created_in_the_chosen_category(self):
        guild, state = self.category_guild()
        category = guild.get_channel(300)
        staff, hidden = discord.Object(700), discord.PermissionOverwrite(view_channel=False)
        inherited = {guild.default_role: hidden, staff: discord.PermissionOverwrite(connect=True, manage_roles=True)}
        create = AsyncMock(return_value=types.SimpleNamespace(id=900))
        with patch.object(discord.Guild, "create_voice_channel", create), \
                patch.object(discord.CategoryChannel, "overwrites", inherited), \
                patch.object(route.service, "overview", AsyncMock(return_value={})):
            await store.save(100, {"humans_enabled": False})
            await store.set_channel(100, "humans", None)
            await route.patch_settings(100, {"bots_enabled": True, "category_id": "300"}, self.stats_bot(guild))
        sent = create.await_args.kwargs
        self.assertEqual(sent["category"].id, 300)
        # A private category stays private and nobody can join the counter.
        self.assertIs(sent["overwrites"][guild.default_role].view_channel, False)
        self.assertIs(sent["overwrites"][guild.default_role].connect, False)
        self.assertIs(sent["overwrites"][staff].connect, False)
        self.assertIsNone(sent["overwrites"][staff].manage_roles)
        self.assertTrue(sent["overwrites"][guild.me].manage_channels)
        self.assertIsNone(hidden.connect)
        self.assertEqual((await store.get(100))["category_id"], 300)
        self.assertEqual(category.id, 300)

    async def test_choice_moves_only_managed_counters_once(self):
        guild, state = self.category_guild()
        guild.get_channel(400).category_id = None
        guild.get_channel(401).category_id = None
        await store.set_channel(100, "humans", 400)
        moves = []

        async def edit(channel, **kwargs):
            if "category" in kwargs:
                moves.append((channel.id, getattr(kwargs["category"], "id", None)))
                channel.category_id = moves[-1][1]

        with patch.object(discord.VoiceChannel, "edit", edit), patch.object(route.service, "overview", AsyncMock(return_value={})):
            bot = self.stats_bot(guild)
            await route.patch_settings(100, {"category_id": "300"}, bot)
            self.assertEqual(moves, [(400, 300)])
            guild.get_channel(400).category_id = None  # moved by hand in Discord
            await self.cog._sync_guild(guild)
            await route.patch_settings(100, {"humans_enabled": True}, bot)
            self.assertEqual(moves, [(400, 300)])
            guild.get_channel(400).category_id = 300
            await route.patch_settings(100, {"category_id": None}, bot)
            self.assertEqual(moves[-1], (400, None))
        self.assertEqual((await store.get(100))["category_id"], 0)

    async def test_failed_move_is_reported(self):
        guild, state = self.category_guild()
        guild.get_channel(400).category_id = None
        await store.set_channel(100, "humans", 400)

        async def edit(channel, **kwargs):
            if "category" in kwargs:
                raise discord.Forbidden(types.SimpleNamespace(status=403, reason="Forbidden"), "no")

        with patch.object(discord.VoiceChannel, "edit", edit), patch.object(route.service, "overview", AsyncMock(return_value={})):
            result = await route.patch_settings(100, {"category_id": "300"}, self.stats_bot(guild))
        self.assertIn("nicht verschoben", result["warning"])

    async def test_bad_or_full_category_saves_nothing(self):
        guild, state = self.category_guild()
        bot = self.stats_bot(guild)
        for value in ("401", "999", "abc", 300, "\u00b2"):
            with self.subTest(value=value), self.assertRaises(HTTPException) as raised:
                await route.patch_settings(100, {"category_id": value}, bot)
            self.assertEqual(raised.exception.status_code, 400)
        full = [types.SimpleNamespace(id=i) for i in range(1000, 1050)]
        with patch.object(discord.CategoryChannel, "channels", full), self.assertRaises(HTTPException) as raised:
            await route.patch_settings(100, {"bots_enabled": True, "category_id": "300"}, bot)
        self.assertIn("50", raised.exception.detail)
        settings = await store.get(100)
        self.assertIsNone(settings["category_id"])
        self.assertFalse(settings["bots_enabled"])
        category = types.SimpleNamespace(channels=full, overwrites={})
        self.assertEqual(self.cog._placement(category, {}), {"overwrites": {}})

    async def test_deleted_or_unset_category(self):
        guild, state = self.category_guild()
        await store.set_channel(100, "humans", 400)
        # Never chosen: follow the category the counters already share.
        self.assertEqual(store.category_of(guild, await store.get(100), []).id, 300)
        await store.set_category(100, 999)
        self.assertIsNone(store.category_of(guild, await store.get(100), []))

    async def test_category_channel_keeps_id_category_and_position(self):
        guild, state = self.category_guild()
        await store.set_channel(100, "humans", 400)
        calls = []

        async def edit(channel, **kwargs):
            calls.append((channel.id, kwargs))

        with patch.object(discord.VoiceChannel, "edit", edit):
            await self.cog._sync_guild(guild)
        self.assertEqual(
            calls,
            [(400, {"name": "👤 Members: 0", "reason": "Server-Stats aktualisiert"})],
        )
        self.assertEqual((await store.get(100))["humans_channel_id"], 400)
        self.assertEqual(guild.get_channel(400).category_id, 300)
        self.assertEqual(guild.get_channel(400).position, 2)
        self.assertEqual(state.http.edit_channel_permissions.await_count,2)
        targets=[call.args[1] for call in state.http.edit_channel_permissions.await_args_list]
        self.assertEqual(targets,[100,200])

    async def test_category_deny_repairs_only_bot_overwrite(self):
        guild, state = self.category_guild(deny_manage=True)
        channel = guild.get_channel(400)
        self.assertFalse(channel.permissions_for(guild.me).manage_channels)
        before = dict(channel.overwrites)
        with patch.object(discord.VoiceChannel, "edit", AsyncMock()) as edit:
            await self.cog._rename_counter(channel, "Members: 3")
        edit.assert_awaited_once_with(
            name="Members: 3", reason="Server-Stats aktualisiert"
        )
        args = state.http.edit_channel_permissions.await_args
        self.assertEqual(args.args[:2], (400, 200))
        self.assertEqual(args.args[4], 1)
        allow = discord.Permissions(int(args.args[2]))
        self.assertTrue(allow.view_channel)
        self.assertTrue(allow.manage_channels)
        self.assertTrue(allow.connect)
        self.assertFalse(allow.administrator)
        self.assertEqual(channel.overwrites, before)
        self.assertEqual(channel.category_id, 300)

    async def test_locked_voice_channel_connect_deny_can_be_repaired(self):
        guild, state = self.category_guild()
        channel = guild.get_channel(400)
        channel._fill_overwrites(
            {
                "permission_overwrites": [
                    {
                        "id": "100",
                        "type": 0,
                        "allow": "0",
                        "deny": str(discord.Permissions(connect=True).value),
                    }
                ]
            }
        )
        self.assertFalse(channel.permissions_for(guild.me).manage_roles)
        self.assertTrue(
            discord.abc.GuildChannel.permissions_for(channel, guild.me).manage_roles
        )
        with patch.object(discord.VoiceChannel, "edit", AsyncMock()) as edit:
            await self.cog._rename_counter(channel, "Members: 3")
        edit.assert_awaited_once()
        args = state.http.edit_channel_permissions.await_args
        self.assertEqual(args.args[:2], (400, 200))
        self.assertTrue(discord.Permissions(int(args.args[2])).connect)
        self.assertEqual(channel.category_id, 300)

    async def test_new_counter_keeps_everyone_locked_and_grants_bot_access(self):
        guild, state = self.category_guild()
        await store.set_channel(100, "humans", None)
        with patch.object(
            discord.Guild,
            "create_voice_channel",
            AsyncMock(return_value=guild.get_channel(400)),
        ) as create:
            await self.cog._sync_guild(guild)
        overwrites = create.await_args.kwargs["overwrites"]
        self.assertFalse(overwrites[guild.default_role].connect)
        self.assertTrue(overwrites[guild.me].connect)
        self.assertTrue(overwrites[guild.me].view_channel)
        self.assertTrue(overwrites[guild.me].manage_channels)
        self.assertIsNone(overwrites[guild.me].administrator)

    async def test_discord_permission_error_only_skips_affected_channel(self):
        guild, state = self.category_guild()
        await store.set_channel(100, "humans", 400)
        await store.save(100, {"bots_enabled": True})
        await store.set_channel(100, "bots", 401)
        calls = []

        async def edit(channel, **kwargs):
            if channel.id == 400:
                raise discord.Forbidden(
                    types.SimpleNamespace(status=403, reason="Forbidden"),
                    "Missing permissions",
                )
            calls.append(channel.id)

        with patch.object(discord.VoiceChannel, "edit", edit):
            result = await self.cog._sync_guild(guild)
        self.assertEqual(result["errors"], [400])
        self.assertEqual(calls, [401])
        self.assertEqual((await store.get(100))["humans_channel_id"], 400)

    async def test_blocked_disabled_counter_preserves_id_and_does_not_stop_updates(
        self,
    ):
        guild, state = self.category_guild()
        await store.save(100, {"humans_enabled": False, "bots_enabled": True})
        await store.set_channel(100, "humans", 400)
        await store.set_channel(100, "bots", 401)
        denied = discord.Forbidden(
            types.SimpleNamespace(status=403, reason="Forbidden"), "Missing permissions"
        )
        with patch.object(
            discord.VoiceChannel, "delete", AsyncMock(side_effect=denied)
        ), patch.object(discord.VoiceChannel, "edit", AsyncMock()) as edit:
            result = await self.cog._sync_guild(guild)
        self.assertEqual(result["errors"], [400])
        edit.assert_awaited_once_with(
            name="🤖 Bots: 1", reason="Server-Stats aktualisiert"
        )
        self.assertEqual((await store.get(100))["humans_channel_id"], 400)

    async def test_blocked_counter_does_not_stop_other_counters(self):
        guild, state = self.category_guild(deny_manage=True, deny_roles=True)
        await store.set_channel(100, "humans", 400)
        await store.save(100, {"bots_enabled": True})
        await store.set_channel(100, "bots", 401)
        calls = []

        async def edit(channel, **kwargs):
            calls.append(channel.id)

        with patch.object(discord.VoiceChannel, "edit", edit):
            result = await self.cog._sync_guild(guild)
        self.assertEqual(result["errors"], [400])
        self.assertEqual(calls, [401])
        self.assertEqual((await store.get(100))["humans_channel_id"], 400)
        self.assertTrue(all(call.args[0]!=400 for call in state.http.edit_channel_permissions.await_args_list))
        result = await route.service.overview(self.bot, guild, premium=False)
        self.assertFalse(result["channels"]["humans"]["can_update"])
        self.assertEqual(result["channels"]["humans"]["category_id"], "300")
        self.assertTrue(result["warning"])

    async def test_custom_role_counter_in_category_updates_without_moving(self):
        guild, state = self.category_guild(deny_manage=True)
        await store.save(100, {"humans_enabled": False})
        await store.save_custom(
            100,
            [
                {
                    "id": "players",
                    "name": "Players",
                    "emoji": "🎮",
                    "role_id": 600,
                    "enabled": True,
                }
            ],
            "500",
        )
        await store.set_custom_channel(100, "players", 400)
        with patch.object(discord.VoiceChannel, "edit", AsyncMock()) as edit:
            result = await self.cog._sync_guild(guild)
        self.assertEqual(result["errors"], [])
        edit.assert_awaited_once_with(
            name="🎮 Players: 0", reason="Server-Stats aktualisiert"
        )
        self.assertEqual(guild.get_channel(400).category_id, 300)
        self.assertEqual((await store.custom_entries(100))[0]["channel_id"], 400)
        self.assertEqual(
            state.http.edit_channel_permissions.await_args.args[:2], (400, 200)
        )

    async def test_role_permission_changes_recheck_statistics(self):
        self.cog.schedule = Mock()
        before = types.SimpleNamespace(permissions=discord.Permissions.none())
        after = types.SimpleNamespace(
            permissions=discord.Permissions(manage_channels=True), guild=self.guild
        )
        await self.cog.on_guild_role_update(before, after)
        self.cog.schedule.assert_called_once_with(self.guild)
        self.cog.schedule.reset_mock()
        before.permissions = after.permissions
        await self.cog.on_guild_role_update(before, after)
        self.cog.schedule.assert_not_called()

    async def test_unconfigured_statistics_do_not_report_missing_manage_channels(self):
        await store.save(100, {f"{kind}_enabled": False for kind in store.KINDS})
        await store.set_channel(100, 'humans', None)
        self.guild.me.guild_permissions.manage_channels = False
        result = await self.cog._sync_guild(self.guild)
        self.assertEqual(result['errors'], [])
        self.assertEqual(result['created'], [])
        self.channel.edit.assert_not_awaited()

    async def test_category_and_permission_updates_schedule_but_name_edits_do_not(self):
        self.cog.schedule = Mock()
        before = types.SimpleNamespace(category_id=None, overwrites={}, name="Old")
        after = types.SimpleNamespace(
            category_id=300, overwrites={}, name="Old", guild=self.guild
        )
        await self.cog.on_guild_channel_update(before, after)
        self.cog.schedule.assert_called_once_with(self.guild)
        self.cog.schedule.reset_mock()
        before.category_id = 300
        after.name = "New name"
        await self.cog.on_guild_channel_update(before, after)
        self.cog.schedule.assert_not_called()
        after.overwrites = {"role": "deny"}
        await self.cog.on_guild_channel_update(before, after)
        self.cog.schedule.assert_called_once_with(self.guild)

    async def test_online_counter_only_refreshes_for_counted_presence_changes(self):
        self.cog.schedule = Mock()
        before = types.SimpleNamespace(status="online")
        after = types.SimpleNamespace(status="idle", bot=False, guild=self.guild)
        await self.cog.on_presence_update(before, after)
        self.cog.schedule.assert_not_called()
        after.status = "offline"
        await self.cog.on_presence_update(before, after)
        self.cog.schedule.assert_called_once_with(self.guild, cog_module.BUSY)


if __name__ == "__main__":
    unittest.main()
