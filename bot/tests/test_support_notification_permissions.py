"""Support settings must recognize Administrator before individual channel bits."""
import ast
import asyncio
from pathlib import Path
import sys
from types import SimpleNamespace as NS
import unittest
from unittest.mock import AsyncMock, patch

BOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BOT))
import discord
from utils import bot_permissions


def load(name, namespace):
    tree = ast.parse((BOT / 'api/routes/supportqueue.py').read_text())
    node = next(n for n in tree.body if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef)) and n.name == name)
    node.decorator_list = []
    exec(compile(ast.Module(body=[node], type_ignores=[]), '<support route>', 'exec'), namespace)
    return namespace[name]


class PermissionTests(unittest.TestCase):
    def guild(self, administrator):
        guild = NS(id=100, me=NS(guild_permissions=discord.Permissions(administrator=administrator)))
        channel = NS(id=300, name='Support', category=None)
        channel.permissions_for = lambda _: (_ for _ in ()).throw(AssertionError('Administrator must be checked first'))
        guild.get_channel = lambda _: channel
        guild.get_role = lambda _: None
        return guild, channel

    def test_channel_choices_accept_administrator_even_with_unavailable_channel_projection(self):
        guild, channel = self.guild(True)
        namespace = {'bot_permissions': bot_permissions, 'ordered_channels': lambda *args: [channel]}
        self.assertTrue(load('_text_channels', namespace)(guild)[0]['can_send'])
        voice = load('_voice_channels', namespace)(guild)[0]
        self.assertTrue(voice['can_join']); self.assertTrue(voice['can_speak'])

    def test_non_administrator_still_needs_actual_channel_permissions(self):
        guild, channel = self.guild(False)
        channel.permissions_for = lambda _: discord.Permissions(view_channel=True, send_messages=True)
        namespace = {'bot_permissions': bot_permissions, 'ordered_channels': lambda *args: [channel]}
        self.assertFalse(load('_text_channels', namespace)(guild)[0]['can_send'])
        channel.permissions_for = lambda _: discord.Permissions.all()
        self.assertTrue(load('_text_channels', namespace)(guild)[0]['can_send'])

    def test_save_checks_admin_first_for_voice_notifications_threads_roles_and_category(self):
        async def run():
            from fastapi import HTTPException
            guild, channel = self.guild(True)
            record = {'enabled':True, 'channel_id':300, 'notify_channel_id':300, 'notes_enabled':True,
                      'duty_only':False, 'use_existing_channels':False, 'support_category_id':300,
                      'ping_role_id':400, 'show_banner':True}
            role = NS(mentionable=False)
            guild.get_role = lambda _: role
            store = NS(get=AsyncMock(return_value=record),save=AsyncMock(return_value=record),banner_customizable=lambda _:False)
            bot = NS(get_cog=lambda _:None)
            namespace = {'bot_permissions':bot_permissions,'_guild_or_404':AsyncMock(return_value=guild),
                         '_db':AsyncMock(return_value=object()),'store':store,'HTTPException':HTTPException,
                         'discord':NS(VoiceChannel=NS,TextChannel=NS,CategoryChannel=NS),
                         'guild_modules':NS(set_enabled=AsyncMock()),'run_on_bot_loop':lambda coro:coro,
                         'feature_audit':NS(log_action=AsyncMock()),'_antwort':AsyncMock(return_value={'ok':True})}
            save = load('_save_settings', namespace)
            self.assertEqual(await save(100,{},'200',bot),{'ok':True})
            store.save.assert_awaited_once()
        asyncio.run(run())


if __name__ == '__main__': unittest.main()
