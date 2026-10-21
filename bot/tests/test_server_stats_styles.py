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
            me=types.SimpleNamespace(
                guild_permissions=types.SimpleNamespace(manage_channels=True)
            ),
            get_channel=lambda value: (
                self.channel if value == self.channel.id else None
            ),
            create_voice_channel=AsyncMock(return_value=self.channel),
            get_role=lambda value: None,
        )
        self.cog = cog_module.ServerStats.__new__(cog_module.ServerStats)
        self.cog._locks = {}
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
        self.cog.configure_guild = AsyncMock()
        for kind in ("humans", "bots", "boosts"):
            with self.assertRaises(HTTPException) as raised:
                await route._patch_settings(
                    100,
                    {
                        "actor": "500",
                        "counter_styles": {kind: {"name": "VIP", "emoji": "⭐"}},
                    },
                    self.bot,
                )
            self.assertEqual(raised.exception.status_code, 403)
        self.cog.configure_guild.assert_not_awaited()
        feature_gates.has_premium_access.return_value = True
        with self.assertRaises(HTTPException) as raised:
            await route._patch_settings(
                100,
                {"counter_styles": {"global_servers": {"name": "VIP", "emoji": ""}}},
                self.bot,
            )
        self.assertEqual(raised.exception.status_code, 400)

    async def test_api_renames_existing_channel_without_recreating(self):
        with patch.object(route, "_payload", AsyncMock(return_value={"ok": True})):
            await route._patch_settings(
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
        with patch.object(route, "_payload", AsyncMock(return_value={})):
            await route._patch_settings(
                100, {"counter_styles": {"humans": None}}, self.bot
            )
        self.assertEqual(await store.counter_styles(100), {})

    async def test_payload_keeps_custom_text_and_uses_server_language(self):
        await store.save_styles(
            100, {"humans": {"name": "Unser Team", "emoji": "⭐"}}, "500"
        )
        guild_locale._languages[100] = "en"
        result = await route._payload(
            self.bot, self.guild, await store.get(100), premium=False
        )
        self.assertEqual(result["default_styles"]["roles"]["name"], "Roles")
        self.assertEqual(
            result["counter_styles"], {"humans": {"name": "Unser Team", "emoji": "⭐"}}
        )
        guild_locale._languages[100] = "de"
        result = await route._payload(
            self.bot, self.guild, await store.get(100), premium=False
        )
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
        fresh._locks = {}
        await fresh._sync_guild(self.guild)
        self.assertEqual(self.channel.edit.await_args.kwargs["name"], "Crew: 2")


if __name__ == "__main__":
    unittest.main()
