"""Owner authority and silent voice unlock against real discord.py checks.

Synthetic guilds only: no token, Discord connection or moderation HTTP call.
"""
import ast
import asyncio
import contextlib
import importlib.util
import os
from pathlib import Path
import sys
import tempfile
from types import ModuleType, SimpleNamespace as NS
import unittest
from unittest.mock import AsyncMock, Mock

import discord
from discord.ext import commands

ROOT = Path(__file__).resolve().parents[1]
# Isolate configuration and startup storage; load actual helper/cog source.
utils = ModuleType("utils"); utils.__path__ = [str(ROOT / "utils")]
sys.modules["utils"] = utils
config = ModuleType("utils.config"); config.OWNER_IDS = [111]; config.ADMIN_IDS = [222]
sys.modules["utils.config"] = config
from utils import owner_commands as authority, owner_voice as voice
authority.install()


def actor(user_id=111):
    return NS(id=user_id, bot=False, guild_permissions=discord.Permissions.none(),
              roles=[], get_role=lambda _: None, top_role=1, name="Synthetic", avatar=None, display_avatar=NS(url="https://example.test/avatar"))


def channel():
    overwrite = discord.PermissionOverwrite(mute_members=False)
    return NS(permissions_for=Mock(return_value=discord.Permissions.none()),
              overwrites_for=Mock(return_value=overwrite), set_permissions=AsyncMock())


def message(user_id=111, content=">voice-all-unlock"):
    guild = NS(id=7, voice_channels=[channel(), channel()], stage_channels=[])
    return NS(author=actor(user_id), guild=guild, content=content, add_reaction=AsyncMock(), channel=NS(send=AsyncMock()))


class OwnerChecks(unittest.IsolatedAsyncioTestCase):
    async def test_owner_passes_user_permissions_but_admin_id_and_ordinary_user_do_not(self):
        for factory, kwargs in [(commands.has_permissions, {"ban_members": True}),
                                (commands.has_guild_permissions, {"manage_messages": True}),
                                (commands.has_role, {"item": 900}),
                                (commands.has_any_role, {})]:
            decorator = factory(900) if factory in (commands.has_role, commands.has_any_role) else factory(**kwargs)
            for uid in (111, 222, 333):
                ctx = NS(author=actor(uid), guild=NS(), permissions=discord.Permissions.none())
                if uid == 111:
                    self.assertTrue(await decorator.predicate(ctx))
                else:
                    with self.assertRaises(commands.CheckFailure):
                        await decorator.predicate(ctx)

    async def test_bot_checks_are_preserved_even_for_owner(self):
        ctx = NS(author=actor(), guild=NS(), bot_permissions=discord.Permissions.none())
        with self.assertRaises(commands.BotMissingPermissions):
            await commands.bot_has_permissions(ban_members=True).predicate(ctx)
        self.assertEqual(ctx.author.guild_permissions.value, 0)
        async def callback(interaction): pass
        callback = discord.app_commands.checks.bot_has_permissions(manage_channels=True)(callback)
        with self.assertRaises(discord.app_commands.BotMissingPermissions):
            await callback.__discord_app_commands_checks__[-1](NS(user=actor(), app_permissions=discord.Permissions.none()))

    async def test_real_slash_user_check_supports_owner_without_roles(self):
        async def callback(interaction): pass
        callback = discord.app_commands.checks.has_permissions(manage_guild=True)(callback)
        predicate = callback.__discord_app_commands_checks__[-1]
        self.assertTrue(await predicate(NS(user=actor(), permissions=discord.Permissions.none())))
        with self.assertRaises(discord.app_commands.MissingPermissions):
            await predicate(NS(user=actor(222), permissions=discord.Permissions.none()))

    async def test_install_is_idempotent_and_regular_users_keep_permissions(self):
        first = commands.has_permissions
        authority.install(); self.assertIs(first, commands.has_permissions)
        ctx = NS(author=actor(333), guild=NS(), permissions=discord.Permissions(manage_channels=True))
        self.assertTrue(await commands.has_permissions(manage_channels=True).predicate(ctx))


class VoiceUnlock(unittest.IsolatedAsyncioTestCase):
    async def test_only_invoker_gets_voice_permissions_and_existing_overwrites_survive(self):
        msg = message(); bot = NS(get_prefix=AsyncMock(return_value=[">", "<@99> "]))
        self.assertTrue(await voice.handle_message(msg, bot))
        for ch in msg.guild.voice_channels:
            args = ch.set_permissions.await_args
            self.assertIs(args.args[0], msg.author)
            overwrite = args.kwargs["overwrite"]
            for flag in ("view_channel", "connect", "speak", "use_soundboard", "use_external_sounds"):
                self.assertTrue(getattr(overwrite, flag))
            self.assertFalse(overwrite.mute_members)
            self.assertIsNone(overwrite.manage_channels)
            ch.set_permissions.assert_awaited_once()
        msg.add_reaction.assert_awaited_once_with("✅"); msg.channel.send.assert_not_called()

    async def test_nonowners_including_admin_ids_are_consumed_with_zero_side_effects(self):
        for uid in (222, 333):
            msg = message(uid); bot = NS(get_prefix=AsyncMock())
            self.assertTrue(await voice.handle_message(msg, bot))
            bot.get_prefix.assert_not_called(); msg.add_reaction.assert_not_called()
            msg.channel.send.assert_not_called()
            for ch in msg.guild.voice_channels:
                ch.permissions_for.assert_not_called(); ch.set_permissions.assert_not_called()

    async def test_wrong_prefix_dm_and_bot_are_silent(self):
        for case in ("prefix", "dm", "bot"):
            msg = message(content="!voice-all-unlock" if case == "prefix" else ">voice-all-unlock")
            if case == "dm": msg.guild = None
            if case == "bot": msg.author.bot = True
            self.assertTrue(await voice.handle_message(msg, NS(get_prefix=AsyncMock(return_value=">"))))
            msg.add_reaction.assert_not_called(); msg.channel.send.assert_not_called()

    async def test_existing_effective_permissions_do_not_create_overwrites(self):
        msg = message()
        for ch in msg.guild.voice_channels: ch.permissions_for.return_value = discord.Permissions.all()
        await voice.handle_message(msg, NS(get_prefix=AsyncMock(return_value=">")))
        for ch in msg.guild.voice_channels: ch.set_permissions.assert_not_called()
        msg.add_reaction.assert_awaited_once_with("✅")

    async def test_partial_discord_denial_never_claims_success_and_releases_lock(self):
        msg = message(); msg.guild.voice_channels[1].set_permissions.side_effect = discord.Forbidden(NS(status=403, reason="Forbidden"), "Synthetic")
        await voice.handle_message(msg, NS(get_prefix=AsyncMock(return_value=">")))
        msg.add_reaction.assert_not_called(); self.assertFalse(voice._locks)
        msg.guild.voice_channels[1].set_permissions.side_effect = None
        await voice.handle_message(msg, NS(get_prefix=AsyncMock(return_value=">")))
        msg.add_reaction.assert_awaited_once_with("✅")

    async def test_parallel_invocation_cannot_race_overwrites(self):
        msg = message(); entered = asyncio.Event(); release = asyncio.Event()
        async def held(*args, **kwargs): entered.set(); await release.wait()
        msg.guild.voice_channels[0].set_permissions.side_effect = held
        bot = NS(get_prefix=AsyncMock(return_value=">"))
        first = asyncio.create_task(voice.handle_message(msg, bot)); await entered.wait()
        await voice.handle_message(msg, bot); release.set(); await first
        msg.guild.voice_channels[0].set_permissions.assert_awaited_once()
        msg.add_reaction.assert_awaited_once()

    async def test_dispatch_suppresses_other_message_and_edit_listeners(self):
        # Exercise the actual central dispatch method with only routing dependencies stubbed.
        tree = ast.parse((ROOT / "core/universitybot.py").read_text())
        method = next(node for node in next(node for node in tree.body if isinstance(node, ast.ClassDef)).body
                      if isinstance(node, ast.FunctionDef) and node.name == "_schedule_event")
        class Base:
            def _schedule_event(self, *args, **kwargs): return "scheduled"
        cls = ast.ClassDef(name="Dispatch", bases=[ast.Name(id="Base", ctx=ast.Load())], keywords=[], body=[method], decorator_list=[])
        scope = {"Base": Base}; exec(compile(ast.fix_missing_locations(ast.Module(body=[cls], type_ignores=[])), "dispatch", "exec"), scope)
        for name, attrs in {"guild_modules": {"guild_id_from_event": lambda args: None, "module_for_callable": lambda coro: None},
                            "custom_bots": {"WORKER": False, "owns": lambda *args: True},
                            "custom_bot_scope": {"event_guild": lambda args: None},
                            "private_shift_reset": {"is_command": lambda content: False},
                            "system_self_test": {"TRIGGER": "test", "authorized": lambda uid: False}}.items():
            stub = ModuleType("utils." + name); stub.__dict__.update(attrs); sys.modules["utils." + name] = stub; setattr(utils, name, stub)
        bot = scope["Dispatch"](); bot.on_message = object(); bot.user = NS(id=99)
        msg = message(333)
        self.assertIsNone(bot._schedule_event(object(), "on_message", msg))
        self.assertIsNone(bot._schedule_event(object(), "on_message_edit", msg, msg))
        self.assertEqual(bot._schedule_event(bot.on_message, "on_message", msg), "scheduled")


class ModerationCallbacks(unittest.IsolatedAsyncioTestCase):
    async def test_actual_kick_checks_and_inline_hierarchy_allow_only_owner(self):
        with tempfile.TemporaryDirectory() as tmp:
            previous = os.getcwd(); os.chdir(tmp)
            try:
                emoji = ModuleType("utils.emoji"); emoji.DENIED = emoji.TICK = emoji.ZWARNING = "test"
                sys.modules["utils.emoji"] = emoji
                panels = ModuleType("utils.panels"); panels.from_embed = lambda embed: embed; sys.modules["utils.panels"] = panels
                notices = ModuleType("utils.moderation_notices"); notices.notice_context = lambda **kwargs: contextlib.nullcontext()
                sys.modules["utils.moderation_notices"] = notices
                spec = importlib.util.spec_from_file_location("owner_test_kick", ROOT / "cogs/moderation/kick.py")
                cogmod = importlib.util.module_from_spec(spec); spec.loader.exec_module(cogmod)
                bot = NS(user=actor(99), can_run=AsyncMock(return_value=True))
                cog = cogmod.Kick(bot)
                ctx = NS(author=actor(), guild=NS(owner=actor(900), me=NS(top_role=100)),
                         permissions=discord.Permissions.none(), bot_permissions=discord.Permissions(kick_members=True),
                         command=None, interaction=None, bot=bot, send=AsyncMock())
                target = NS(id=777, top_role=50, kick=AsyncMock(), avatar=None, mention="<@777>", name="Target")
                self.assertTrue(await cog.kick_command.can_run(ctx))
                await cog.kick_command.callback(cog, ctx, target, reason="Synthetic test")
                target.kick.assert_awaited_once()
                target.kick.reset_mock(); ctx.author = actor(333)
                with self.assertRaises(commands.MissingPermissions):
                    await cog.kick_command.can_run(ctx)
                await cog.kick_command.callback(cog, ctx, target)
                target.kick.assert_not_called()
                ctx.author = actor(); target.top_role = 101
                await cog.kick_command.callback(cog, ctx, target)
                target.kick.assert_not_called()
            finally: os.chdir(previous)


if __name__ == "__main__": unittest.main()
