"""Administrator-only permission bits and independent dashboard read latency."""
import ast
import asyncio
from datetime import datetime, timezone
from pathlib import Path
import sys
import time
from types import SimpleNamespace
import unittest
from unittest.mock import patch

BOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BOT))
import discord
from utils import bot_permissions


def function(filename, name, namespace):
    tree = ast.parse((BOT / filename).read_text())
    node = next(node for node in tree.body if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)) and node.name == name)
    node.decorator_list = []
    namespace.setdefault("Depends", lambda dependency: None)
    namespace.setdefault("get_bot", lambda: None)
    exec(compile(ast.Module(body=[node], type_ignores=[]), filename, "exec"), namespace)
    return namespace[name]


class AdministratorTests(unittest.TestCase):
    def test_administrator_short_circuits_individual_and_channel_bits(self):
        permissions = discord.Permissions(administrator=True)
        self.assertFalse(permissions.manage_roles)
        guild = SimpleNamespace(me=SimpleNamespace(guild_permissions=permissions))
        class Channel:
            def permissions_for(self, member):
                raise AssertionError("Administrator must be checked first")
        self.assertTrue(bot_permissions.allows(guild, "manage_roles", "manage_channels", channel=Channel()))
        self.assertEqual(bot_permissions.required(guild), [])
        guild.me.guild_permissions = discord.Permissions.all()
        guild.me.guild_permissions.administrator = False
        self.assertEqual(bot_permissions.required(guild), ["Administrator"])

    def test_actual_server_overview_does_not_request_individual_rights(self):
        async def run():
            member = SimpleNamespace(guild_permissions=discord.Permissions(administrator=True), top_role=SimpleNamespace(position=2))
            guild = SimpleNamespace(id=1, name="Synthetic", me=member, members=[], roles=[], emojis=[], text_channels=[], voice_channels=[], categories=[], member_count=0,
                                    owner_id=2, icon=None, created_at=datetime.now(timezone.utc), premium_tier=0, premium_subscription_count=0, verification_level="none")
            overview = function("api/routes/servertools.py", "server_overview", {"_guild_or_404": lambda *args: guild})
            report = await overview(1, bot=None)
            self.assertTrue(report["bot_administrator"])
            self.assertEqual(report["bot_missing_permissions"], [])
            guild.me = None
            report = await overview(1, bot=None)
            self.assertFalse(report["bot_administrator"])
            self.assertEqual(report["bot_missing_permissions"], ["Administrator"])
        asyncio.run(run())

    def test_overview_reads_start_together_and_keep_real_results(self):
        async def run():
            starts = set()
            async def read(name, result):
                starts.add(name)
                await asyncio.sleep(.12)
                self.assertEqual(starts, {"counts", "states", "todo", "prefix"})
                return result
            def counts(checks, guild_id):
                starts.add("counts")
                time.sleep(.12)
                return [1] * len(checks)
            namespace = {"asyncio": asyncio, "os": __import__("os"), "_member_count": lambda _: 0,
                         "guild_modules": SimpleNamespace(get_states=lambda _: read("states", {"music": False}))}
            overview = function("api/routes/guilds.py", "_get_module_status", namespace)
            fake = {
                "utils.dashboard_reads": SimpleNamespace(module_counts=counts),
                "utils.todo_store": SimpleNamespace(settings=lambda _: read("todo", {"channel_id": 42, "mappings": [1]})),
                "utils.Tools": SimpleNamespace(getConfig=lambda _: read("prefix", {"prefix": "!"})),
            }
            with patch.dict(sys.modules, fake):
                result = await overview(1, SimpleNamespace(get_guild=lambda _: None))
            self.assertEqual(result["prefix"], "!")
            self.assertFalse(next(item for item in result["modules"] if item["key"] == "music")["configured"])
            self.assertTrue(next(item for item in result["modules"] if item["key"] == "todo")["configured"])
        asyncio.run(run())


if __name__ == "__main__":
    unittest.main()
