import discord
"""Exercise the real help payload and ticket acknowledgement under slow I/O."""
import asyncio
import os
import sqlite3
from pathlib import Path
import sys
import tempfile
import threading
import time
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ['PYTHON_DOTENV_DISABLED'] = '1'


class CommandLatencyTests(unittest.IsolatedAsyncioTestCase):
    async def test_concurrent_nickname_reads_only_initialize_schema_once(self):
        from utils import nickname_rules
        execute = nickname_rules.aiosqlite.Connection.execute
        schemas = []
        def record(db, sql, *args, **kwargs):
            if sql.lstrip().upper().startswith('CREATE TABLE'):
                schemas.append(sql)
            return execute(db, sql, *args, **kwargs)
        with tempfile.TemporaryDirectory() as directory, \
                patch.object(nickname_rules, 'DB_PATH', str(Path(directory)/'nicknames.db')), \
                patch.object(nickname_rules, '_schema_key', None), \
                patch.object(nickname_rules.aiosqlite.Connection, 'execute', new=record):
            async with nickname_rules.connection() as db:
                await db.execute("INSERT INTO nickname_rules VALUES(42,12,'Support ','',1)")
                await db.commit()
            async def read():
                async with nickname_rules.connection() as db:
                    return await nickname_rules.rules_for(db, 42)
            rows = await asyncio.gather(*(read() for _ in range(8)))
            self.assertEqual(len(schemas), 2)
            self.assertTrue(all(row[0]['prefix'] == 'Support ' for row in rows))

    async def test_help_sends_usable_menu_without_running_hundreds_of_command_checks(self):
        from cogs.commands import help as module
        from discord.ext import commands
        menu = module.HelpCommand()
        async def callback(ctx):
            pass
        commands_list = [commands.Command(callback, name=f'command{i}') for i in range(700)]
        bot = SimpleNamespace(walk_commands=lambda: commands_list, tree=SimpleNamespace(get_commands=lambda: []))
        menu.context = SimpleNamespace(bot=bot, guild=SimpleNamespace(id=42),
            author=SimpleNamespace(display_name='Tester'), prefix='>', reply=AsyncMock())
        allow = SimpleNamespace(predicate=AsyncMock(return_value=True))
        with patch.object(module, 'ignore_check', return_value=allow), \
                patch.object(module, 'blacklist_check', return_value=allow), \
                patch.object(module, 'getConfig', new=AsyncMock(return_value={'prefix': '>'})), \
                patch.object(menu, 'filter_commands', new=AsyncMock(side_effect=AssertionError('Unrelated command checks'))):
            await asyncio.wait_for(menu.send_bot_help({}), .5)
        menu.context.reply.assert_awaited_once()
        payload = menu.context.reply.call_args.kwargs['view'].to_components()
        self.assertTrue(payload)
        self.assertIn('700', str(payload))

    async def test_slow_ticket_form_defers_then_opens_from_fresh_button(self):
        from cogs.commands.ticket import TicketCog
        from utils import ticket_settings
        owner = threading.get_ident()
        cog = TicketCog.__new__(TicketCog)
        acknowledged = asyncio.Event()
        done = False
        async def defer(**kwargs):
            nonlocal done
            done = True
            acknowledged.set()
        response = SimpleNamespace(is_done=lambda: done, defer=AsyncMock(side_effect=defer),
            send_modal=AsyncMock(), send_message=AsyncMock())
        inter = SimpleNamespace(guild=SimpleNamespace(id=42, get_channel=lambda _: object()),
            user=SimpleNamespace(id=7), response=response, followup=SimpleNamespace(send=AsyncMock()))
        release = threading.Event()
        def delayed(*args):
            self.assertNotEqual(threading.get_ident(), owner)
            release.wait(4)
            return ({'guild_id':42, 'discord_category_id':8}, dict(ticket_settings.DEFAULTS),
                {'questions':[{'label':'Describe the issue', 'type':'short'}]}, False)
        with patch.object(cog, '_opening_state', side_effect=delayed):
            task = asyncio.create_task(cog._create_ticket_flow(inter, 1))
            try:
                await asyncio.wait_for(acknowledged.wait(), 1.5)
                self.assertFalse(task.done())
            finally:
                release.set()
            await task
        response.defer.assert_awaited_once()
        response.send_modal.assert_not_awaited()
        view = inter.followup.send.call_args.kwargs['view']
        other = SimpleNamespace(user=SimpleNamespace(id=99), response=SimpleNamespace(send_message=AsyncMock(), send_modal=AsyncMock()))
        button = next(item for item in view.walk_children() if isinstance(item, discord.ui.Button))
        await button.callback(other)
        other.response.send_message.assert_awaited_once()
        other.response.send_modal.assert_not_awaited()
        fresh = SimpleNamespace(user=SimpleNamespace(id=7), response=SimpleNamespace(send_modal=AsyncMock()))
        await button.callback(fresh)
        fresh.response.send_modal.assert_awaited_once()

    async def test_failed_slow_ticket_category_uses_followup_after_defer(self):
        from cogs.commands.ticket import TicketCog
        cog = TicketCog.__new__(TicketCog)
        inter = SimpleNamespace(guild=SimpleNamespace(id=42, get_channel=lambda _: None),
            user=SimpleNamespace(id=7), response=SimpleNamespace(is_done=lambda: True),
            followup=SimpleNamespace(send=AsyncMock()))
        with patch.object(cog, '_opening_state', return_value=(None, None, None, False)):
            await cog._create_ticket_flow(inter, 1, answers=[])
        inter.followup.send.assert_awaited_once()

    async def test_batched_command_checks_keep_user_guild_alias_and_bypass_rules(self):
        from utils import Tools
        connect = Tools.aiosqlite.connect
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            with sqlite3.connect(root/'block.db') as db:
                db.executescript('CREATE TABLE user_blacklist(user_id TEXT); CREATE TABLE guild_blacklist(guild_id TEXT);')
                db.execute("INSERT INTO user_blacklist VALUES('8')")
                db.execute("INSERT INTO guild_blacklist VALUES('99')")
            with sqlite3.connect(root/'ignore.db') as db:
                db.executescript('CREATE TABLE ignored_channels(guild_id INTEGER,channel_id INTEGER); CREATE TABLE ignored_users(guild_id INTEGER,user_id INTEGER); CREATE TABLE ignored_commands(guild_id INTEGER,command_name TEXT); CREATE TABLE bypassed_users(guild_id INTEGER,user_id INTEGER);')
                db.execute("INSERT INTO ignored_commands VALUES(42,'h')")
                db.execute('INSERT INTO bypassed_users VALUES(42,9)')
            ctx = SimpleNamespace(author=SimpleNamespace(id=7), guild=SimpleNamespace(id=42),
                channel=SimpleNamespace(id=1), command=SimpleNamespace(name='help', aliases=['h']))
            with patch.object(Tools.aiosqlite, 'connect', side_effect=lambda path, **kwargs: connect(root/Path(path).name, **kwargs)):
                self.assertTrue(await Tools.blacklist_check().predicate(ctx))
                self.assertFalse(await Tools.ignore_check().predicate(ctx))
                ctx.author.id = 9
                self.assertTrue(await Tools.ignore_check().predicate(ctx))
                ctx.author.id = 8
                self.assertFalse(await Tools.blacklist_check().predicate(ctx))
                ctx.author.id, ctx.guild.id = 7, 99
                self.assertFalse(await Tools.blacklist_check().predicate(ctx))


class PremiumBatchTests(unittest.TestCase):
    def test_batched_badges_preserve_expiry_freeze_revoke_and_tester_rules(self):
        from utils import premium_membership as premium
        with tempfile.TemporaryDirectory() as directory, \
                patch.object(premium, 'DB_PATH', str(Path(directory)/'premium.db')), \
                patch.object(premium, '_schema_key', None), \
                patch.object(premium, '_tester_access', side_effect=lambda uid: str(uid) == '777'):
            premium.grant_custom('123', 30)
            premium.assign_slot('123', 101)
            premium.assign_slot('123', 102)
            premium.assign_slot('777', 103)
            premium.set_expiry_action(102, 'disable')
            with sqlite3.connect(premium.DB_PATH) as db:
                db.execute("UPDATE premium_accounts SET expires_at=? WHERE user_id='123'", (int(time.time())-1,))
            premium.grant_server(201, '123', 30, 'admin')
            premium.grant_server(202, '123', 30, 'admin')
            premium.revoke_server(202, delete_settings=False, owner_user_id='123')
            states = premium.guild_statuses([101, 102, 103, 201, 202, 999])
            self.assertTrue(states[101]['runtime'] and states[101]['frozen'])
            self.assertFalse(states[102]['runtime'])
            self.assertTrue(states[103]['active'] and states[103]['via_tester'])
            self.assertTrue(states[201]['active'])
            self.assertFalse(states[202]['runtime'])
            self.assertFalse(states[999]['assigned'])


if __name__ == '__main__':
    unittest.main()
