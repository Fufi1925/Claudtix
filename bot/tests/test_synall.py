"""Actual Discord CommandTree reconciliation against an in-memory HTTP fixture."""
import asyncio
import copy
from pathlib import Path
import sys
from types import SimpleNamespace as NS
import unittest
from unittest.mock import AsyncMock, patch

sys.path[:0] = [str(Path(__file__).resolve().parent), str(Path(__file__).resolve().parents[1])]
import test_absences  # Isolated utility/cog packages, no bot login.
import discord
from discord import app_commands
from discord.ext import commands
from utils import slash_sync as sync, feature_services, config
from utils.server_stats_store import MAIN_SUPPORT_GUILD_ID as SUPPORT


class Synall(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.client = commands.Bot(command_prefix='?', intents=discord.Intents.none())
        self.client._connection.application_id = 999
        self.tree = self.client.tree
        self.remote = {}
        self.next_id = 1000
        self.writes = []
        self.enterContext(patch.object(sync, 'PAUSE', 0))
        self.enterContext(patch.object(feature_services.runtime, 'failed_extensions', []))
        self.enterContext(patch.object(config, 'OWNER_IDS', [111]))
        self.custom = NS(refresh=AsyncMock())
        self.support = NS()
        self.bot = NS(tree=self.tree, guilds=[NS(id=10),NS(id=SUPPORT),NS(id=30)], is_ready=lambda:True,
                      get_cog=lambda name:self.custom if name=='CustomCommandsService' else self.support if name=='SupportOwnerConsole' else None)
        async def fetch_global(*args): return copy.deepcopy(self.remote.get(None, []))
        async def fetch_guild(_app, guild): return copy.deepcopy(self.remote.get(guild, []))
        async def write_global(_app, *, payload): return self.write(None,payload)
        async def write_guild(_app, guild, *, payload): return self.write(guild,payload)
        self.fetch_global = self.enterContext(patch.object(self.tree._http,'get_global_commands',AsyncMock(side_effect=fetch_global)))
        self.fetch_guild = self.enterContext(patch.object(self.tree._http,'get_guild_commands',AsyncMock(side_effect=fetch_guild)))
        self.write_global = self.enterContext(patch.object(self.tree._http,'bulk_upsert_global_commands',AsyncMock(side_effect=write_global)))
        self.write_guild = self.enterContext(patch.object(self.tree._http,'bulk_upsert_guild_commands',AsyncMock(side_effect=write_guild)))

    async def asyncTearDown(self):
        await self.client.close()

    def record(self,name,id,kind=1):
        return dict(name=name,id=str(id),type=kind,application_id='999',description='Synthetic',version='1')

    def write(self,scope,payload):
        old={(r['name'],r.get('type',1)):r['id'] for r in self.remote.get(scope,[])}
        result=[]
        for item in payload:
            self.next_id+=1
            row={**self.record(item['name'],self.next_id,item.get('type',1)),**copy.deepcopy(item)}
            row['id']=old.get((row['name'],row['type']),row['id'])
            result.append(row)
        self.remote[scope]=result
        self.writes.append((scope,payload))
        return copy.deepcopy(result)

    def command(self,name,guild=None):
        async def callback(interaction): pass
        command=app_commands.Command(name=name,description='Synthetic',callback=callback)
        self.tree.add_command(command,guild=discord.Object(id=guild) if guild else None)
        return command

    async def test_reconcile_keeps_ids_custom_commands_and_support_and_removes_copies(self):
        self.command('ping');self.command('custom',10);self.command('support-owner',SUPPORT)
        async def inspect_user(interaction,user:discord.User): pass
        self.tree.add_command(app_commands.ContextMenu(name='Inspect',callback=inspect_user))
        self.tree.copy_global_to(guild=discord.Object(id=10))
        self.remote={None:[self.record('ping',1),self.record('retired',2)],
                     10:[self.record('ping',11),self.record('custom',12),self.record('retired',13)],
                     SUPPORT:[self.record('support-owner',21),self.record('ping',22)],30:[]}
        result=await sync.reconcile(self.bot)
        self.assertEqual(result['errors'],[])
        self.assertEqual(result['removed_global'],1);self.assertEqual(result['removed_guild'],3)
        self.assertEqual({r['name'] for r in self.remote[None]},{'ping','Inspect'})
        self.assertEqual(self.remote[None][0]['id'],'1')
        self.assertEqual([(r['name'],r['id']) for r in self.remote[10]],[('custom','12')])
        self.assertEqual([(r['name'],r['id']) for r in self.remote[SUPPORT]],[('support-owner','21')])
        self.assertFalse(any(scope==30 for scope,_ in self.writes))
        again=await sync.reconcile(self.bot)
        self.assertEqual(again['removed_global']+again['removed_guild'],0)
        self.assertEqual(self.remote[10][0]['id'],'12')
        self.assertTrue(all(payload for scope,payload in self.writes if scope is None),'never wipe the global tree first')

    async def test_empty_global_tree_never_changes_remote(self):
        self.remote[None]=[self.record('keep',1)]
        with self.assertRaisesRegex(ValueError,'leer'): await sync.reconcile(self.bot)
        self.assertEqual(self.writes,[]);self.fetch_global.assert_not_awaited()

    async def test_failed_extension_aborts_before_any_request(self):
        feature_services.runtime.failed_extensions.append('broken')
        with self.assertRaisesRegex(ValueError,'vollständig'):await sync.reconcile(self.bot)
        self.custom.refresh.assert_not_awaited();self.assertEqual(self.writes,[])

    async def test_global_failure_does_not_clean_guild_scopes(self):
        self.command('ping')
        self.write_global.side_effect=discord.HTTPException(NS(status=503,reason='Unavailable'), 'Synthetic')
        with self.assertRaises(discord.HTTPException):await sync.reconcile(self.bot)
        self.fetch_guild.assert_not_awaited();self.write_guild.assert_not_awaited()

    async def test_missing_support_cog_preserves_support_commands(self):
        self.command('ping');self.support=None
        self.remote[SUPPORT]=[self.record('support-owner',10)]
        result=await sync.reconcile(self.bot)
        self.assertEqual(len(result['errors']),1)
        self.assertEqual(self.remote[SUPPORT][0]['name'],'support-owner')

    async def test_stale_empty_guild_scope_is_removed_without_global_wipe(self):
        self.command('ping');self.remote[30]=[self.record('old-copy',9)]
        result=await sync.reconcile(self.bot)
        self.assertEqual(self.remote[30],[]);self.assertEqual(result['removed_guild'],1)
        self.assertEqual(self.remote[None][0]['name'],'ping')

    async def test_only_configured_owner_can_use_exact_trigger(self):
        for user_id in (222,333):
            message=NS(content='>synall',author=NS(id=user_id,bot=False,guild_permissions=discord.Permissions.all()),reply=AsyncMock())
            with patch.object(sync,'reconcile',AsyncMock()) as reconcile:
                self.assertTrue(await sync.handle_message(message,self.bot))
                reconcile.assert_not_awaited();message.reply.assert_not_awaited()
        message=NS(content='>synall extra',author=NS(id=111,bot=False),reply=AsyncMock())
        self.assertFalse(await sync.handle_message(message,self.bot))

    async def test_owner_trigger_runs_once_and_cooldown_prevents_repeat(self):
        note=NS(edit=AsyncMock())
        message=NS(content=' >SYNALL ',author=NS(id=111,bot=False),reply=AsyncMock(return_value=note))
        result=dict(global_count=2,removed_global=0,removed_guild=1,guilds=3,errors=[])
        with patch.object(sync,'reconcile',AsyncMock(return_value=result)) as reconcile:
            self.assertTrue(await sync.handle_message(message,self.bot))
            self.assertTrue(await sync.handle_message(message,self.bot))
            reconcile.assert_awaited_once();note.edit.assert_awaited_once()
            self.assertIn('warten',message.reply.call_args.args[0])

    async def test_running_sync_is_not_queued_twice(self):
        self.bot._synall_lock=asyncio.Lock();await self.bot._synall_lock.acquire()
        message=NS(content='>synall',author=NS(id=111,bot=False),reply=AsyncMock())
        with patch.object(sync,'reconcile',AsyncMock()) as reconcile:
            await sync.handle_message(message,self.bot);reconcile.assert_not_awaited()
            self.assertIn('bereits',message.reply.call_args.args[0])
        self.bot._synall_lock.release()


if __name__=='__main__':unittest.main()
