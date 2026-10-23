"""Exercise actual Gateway IDENTIFY serialization with a fake upstream sender."""
import asyncio
import copy
import importlib.util
import os
from pathlib import Path
import sys
from types import SimpleNamespace as NS
import unittest
from unittest.mock import AsyncMock, patch

os.environ["PYTHON_DOTENV_DISABLED"] = "1"
BOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BOT))

import discord
from discord.gateway import DiscordWebSocket


def load_helper():
    spec = importlib.util.spec_from_file_location("vr_presence_test_helper", BOT / "utils/gateway_presence.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class GatewayPresenceTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.sender = AsyncMock(return_value="sent")
        async def upstream(socket, data):
            return await self.sender(socket, data)
        self.enterContext(patch.object(DiscordWebSocket, "send_as_json", upstream))
        self.module = load_helper()
        self.socket = DiscordWebSocket.__new__(DiscordWebSocket)

    async def test_current_and_legacy_properties_are_rewritten(self):
        self.module.install()
        for prefix in ("", "$"):
            self.sender.reset_mock()
            properties = {prefix + "os": "linux", prefix + "browser": "discord.py", prefix + "device": "discord.py"}
            result = await self.socket.send_as_json({"op": 2, "d": {"properties": properties}})
            self.assertEqual(result, "sent")
            self.sender.assert_awaited_once()
            self.assertEqual(self.sender.await_args.args[1]["d"]["properties"],
                             {prefix + "os": "android", prefix + "browser": "Discord VR", prefix + "device": "Discord VR"})

    async def test_original_input_credentials_intents_shards_and_presence_are_preserved(self):
        self.module.install()
        data = dict(op=2, d=dict(token="dummy-test-value", intents=123, shard=[1, 4], compress=True,
                    presence=dict(status="online", game=dict(name="Existing activity")),
                    properties=dict(os="linux", browser="discord.py", device="discord.py", extra="keep")))
        original = copy.deepcopy(data)
        await self.socket.send_as_json(data)
        sent = self.sender.await_args.args[1]
        self.assertEqual(data, original)
        self.assertIsNot(sent, data)
        for key in ("token", "intents", "shard", "compress", "presence"):
            self.assertEqual(sent["d"][key], original["d"][key])
        self.assertEqual(sent["d"]["properties"]["extra"], "keep")

    async def test_heartbeat_presence_resume_and_invalid_shapes_pass_through(self):
        self.module.install()
        packets = [None, [], "payload", {}, {"op": 2}, {"op": 2, "d": None},
                   {"op": 2, "d": []}, {"op": 2, "d": {"properties": None}},
                   {"op": 2, "d": {"properties": []}}]
        packets += [dict(op=op, d=dict(properties=dict(browser="original"))) for op in (1, 3, 4, 6, 8)]
        for data in packets:
            self.sender.reset_mock()
            await self.socket.send_as_json(data)
            self.sender.assert_awaited_once_with(self.socket, data)
            self.assertIs(self.sender.await_args.args[1], data)

    async def test_install_and_module_reload_do_not_stack_wrappers(self):
        self.assertTrue(self.module.install())
        wrapper = DiscordWebSocket.send_as_json
        self.assertFalse(self.module.install())
        self.assertFalse(load_helper().install())
        self.assertIs(DiscordWebSocket.send_as_json, wrapper)
        await self.socket.send_as_json({"op": 2, "d": {"properties": {}}})
        self.sender.assert_awaited_once()

    async def test_upstream_send_errors_are_not_swallowed(self):
        self.module.install()
        self.sender.side_effect = RuntimeError("test transport failed")
        with self.assertRaisesRegex(RuntimeError, "test transport failed"):
            await self.socket.send_as_json({"op": 2, "d": {"properties": {}}})

    async def test_real_identify_applies_to_shards_and_new_connections(self):
        self.module.install()
        for shard_id, status in ((0, "online"), (1, "idle")):
            ws = DiscordWebSocket.__new__(DiscordWebSocket)
            ws.token, ws.shard_id, ws.shard_count = "dummy-test-value", shard_id, 2
            ws._initial_identify = shard_id == 0
            ws._connection = NS(_activity={"name": "Existing activity"}, _status=status, _intents=discord.Intents.none())
            ws.call_hooks = AsyncMock()
            await ws.identify()
            sent = self.sender.await_args.args[1]
            self.assertEqual(sent["d"]["properties"], {"os": "android", "browser": "Discord VR", "device": "Discord VR"})
            self.assertEqual(sent["d"]["shard"], [shard_id, 2])
            self.assertEqual(sent["d"]["presence"]["status"], status)
            self.assertEqual(sent["d"]["presence"]["game"], {"name": "Existing activity"})
            ws.call_hooks.assert_awaited_once_with("before_identify", shard_id, initial=shard_id == 0)
        self.assertEqual(self.sender.await_count, 2)

    async def test_main_and_custom_bot_constructor_install_before_client_initialization(self):
        from core.universitybot import universitybot
        from discord.ext import commands
        from utils import custom_bot_scope
        def initialized(_self, **kwargs):
            self.assertTrue(getattr(DiscordWebSocket.send_as_json, "_cloudtix_vr_presence", False))
            self.assertEqual(kwargs["status"], discord.Status.online)
        with patch.object(commands.AutoShardedBot, "__init__", initialized), \
             patch.object(custom_bot_scope, "install_http_guard"):
            universitybot()  # Main and hosted workers use the same constructor.
            wrapper = DiscordWebSocket.send_as_json
            universitybot()
            self.assertIs(DiscordWebSocket.send_as_json, wrapper)

    async def test_independent_status_bot_installs_the_same_patch(self):
        sys.path.insert(0, str(BOT.parent / "statusbot"))
        try:
            import status_bot
            bot = status_bot.StatusBot()
            try:
                self.assertTrue(getattr(DiscordWebSocket.send_as_json, "_cloudtix_vr_presence", False))
                self.assertFalse(self.module.install())
            finally:
                await bot.close()
        finally:
            sys.path.remove(str(BOT.parent / "statusbot"))


if __name__ == "__main__":
    unittest.main()
