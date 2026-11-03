"""Hourly V2 panels: real SQLite, mocked Discord only."""
import asyncio
import json
import os
from pathlib import Path
import sys
import tempfile
import time
import types
import unittest
from unittest.mock import AsyncMock,Mock,patch

os.environ['PYTHON_DOTENV_DISABLED']='1'
BOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(BOT))
for name,directory in [('utils','utils'),('cogs','cogs'),('cogs.commands','cogs/commands')]:
 if name not in sys.modules:
  package=types.ModuleType(name);package.__path__=[str(BOT/directory)];sys.modules[name]=package
import discord
from utils import team_stats as service,server_stats_store as store,guild_locale
from cogs.commands.team_stats import TeamStats

NS=types.SimpleNamespace

class TeamStatistics(unittest.IsolatedAsyncioTestCase):
 async def asyncSetUp(self):
  self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup)
  self.enterContext(patch.object(store,'DB_PATH',self.temp.name+'/stats.db'))
  self.enterContext(patch.object(service.guild_locale,'language',return_value='de'))
  self.role=NS(id=30,guild=NS(id=100),is_default=lambda:False)
  self.guild=NS(id=100,chunked=True,unavailable=False,me=object(),members=[],chunk=AsyncMock())
  self.message=NS(id=900,jump_url='https://discord.com/channels/100/200/900',delete=AsyncMock())
  self.partial=NS(edit=AsyncMock(return_value=self.message))
  self.channel=Mock(spec=discord.TextChannel);self.channel.id=200;self.channel.guild=self.guild
  self.channel.permissions_for=lambda _:NS(view_channel=True,send_messages=True,embed_links=True)
  self.channel.get_partial_message=lambda _:self.partial;self.channel.send=AsyncMock(return_value=self.message)
  self.guild.get_channel=lambda cid:self.channel if cid==200 else None;self.guild.fetch_channel=AsyncMock(return_value=self.channel)
  self.guild.get_role=lambda rid:self.role if rid==30 else None
  self.bot=NS(guilds=[self.guild],user=NS(id=500),intents=NS(presences=True),get_guild=lambda gid:self.guild if gid==100 else None)
  self.cog=TeamStats(self.bot);self.cog.owns=lambda gid:gid==100
  self.addCleanup(self.cog.cog_unload)
  self.enterContext(patch('cogs.commands.team_stats.guild_modules.is_enabled',return_value=True))
  self.enterContext(patch('cogs.commands.team_stats.feature_gates.is_owner',return_value=False))
  self.interaction=NS(guild_id=100,guild=self.guild,user=NS(id=1,guild_permissions=NS(manage_guild=True)),response=NS(defer=AsyncMock()),followup=NS(send=AsyncMock()))

 def member(self,status='online',*,bot=False,roles=None):return NS(bot=bot,status=status,roles=[self.role] if roles is None else roles)
 async def command(self):await self.cog.team_stats.callback(self.cog,self.interaction,self.role,self.channel)

 async def test_counts_partition_the_selected_role_and_ignore_bots(self):
  self.guild.members=[self.member(s) for s in ['online','dnd','offline','invisible','idle']]+[self.member(bot=True),self.member(roles=[])]
  self.assertEqual(await service.counts(self.guild,self.role),dict(total=5,online=2,offline=2,afk=1))

 async def test_incomplete_members_and_absent_presence_intent_do_not_fabricate_counts(self):
  self.guild.chunked=False
  with self.assertRaisesRegex(ValueError,'members_incomplete'):await service.counts(self.guild,self.role)
  self.guild.chunk.assert_awaited_once()
  with self.assertRaisesRegex(ValueError,'presence_intent'):await service.counts(self.guild,self.role,presences=False)

 async def test_required_slash_role_and_channel_and_custom_v2_card(self):
  params=self.cog.team_stats.parameters
  self.assertEqual({p.display_name for p in params if p.required},{'team-rolle','kanal'})
  with patch.object(service.emoji,'STAFF','<:fixture_staff:123456789012345678>'):
   view=service.card(100,self.role,dict(total=135,online=57,offline=73,afk=5),at=1793729340)
  self.addCleanup(view.stop)
  wire=json.dumps(view.to_components())
  self.assertIn('GESAMT-STATISTIK',wire);self.assertIn('135',wire);self.assertIn('<@&30>',wire)
  self.assertIn('03.11.2026',wire);self.assertIn('Uhr',wire);self.assertIn('support-footer.gif',wire)
  self.assertTrue('<:' in wire or '<a:' in wire)

 async def test_explicit_command_posts_once_then_updates_same_role_channel_panel(self):
  await self.command();await self.command()
  self.channel.send.assert_awaited_once();self.partial.edit.assert_awaited_once()
  rows=await service.records([100]);self.assertEqual(len(rows),1);self.assertEqual(rows[0]['message_id'],900)
  self.assertEqual(self.channel.send.call_args.kwargs['allowed_mentions'].to_dict(),{'parse':[]})
  self.assertTrue(self.interaction.followup.send.call_args.kwargs['ephemeral'])

 async def test_command_rejects_non_managers_cross_guild_and_everyone_role(self):
  self.interaction.user.guild_permissions.manage_guild=False;await self.command();self.channel.send.assert_not_awaited()
  self.interaction.user.guild_permissions.manage_guild=True;self.role.guild.id=999;await self.command();self.channel.send.assert_not_awaited()
  self.role.guild.id=100;self.role.is_default=lambda:True;await self.command();self.channel.send.assert_not_awaited()

 async def test_hourly_update_edits_same_message_and_is_not_due_twice(self):
  await service.save(100,200,30,900,at=time.time()-3601)
  row=(await service.records([100],due=True))[0]
  await self.cog.update(row);await self.cog.update(row)
  self.partial.edit.assert_awaited_once();self.channel.send.assert_not_awaited()
  self.assertEqual(await service.records([100],due=True),[])
  self.assertEqual((await service.record(100,200,30))['message_id'],900)

 async def test_restart_loads_saved_panel_and_deleted_message_is_never_reposted(self):
  await service.save(100,200,30,900,at=time.time()-3601)
  fresh=TeamStats(self.bot);fresh.owns=self.cog.owns
  self.addCleanup(fresh.cog_unload)
  self.partial.edit.side_effect=discord.NotFound(NS(status=404,reason='missing'),{'code':10008,'message':'Unknown Message'})
  await fresh.update((await service.records([100],due=True))[0])
  self.assertEqual(await service.records([100]),[]);self.channel.send.assert_not_awaited()

 async def test_deleted_event_removes_only_that_guild_message(self):
  await service.save(100,200,30,900);await service.save(101,200,30,900)
  await self.cog.on_raw_message_delete(NS(guild_id=100,message_id=900))
  self.assertIsNone(await service.record(100,200,30));self.assertIsNotNone(await service.record(101,200,30))

 async def test_permissions_failures_back_off_without_recreating_or_losing_panel(self):
  await service.save(100,200,30,900,at=time.time()-3601)
  self.partial.edit.side_effect=discord.Forbidden(NS(status=403,reason='denied'),{'code':50013,'message':'Missing Permissions'})
  await self.cog.update((await service.records([100],due=True))[0])
  self.assertEqual(await service.records([100],due=True),[])
  self.assertGreater((await service.record(100,200,30))['retry_at'],time.time());self.channel.send.assert_not_awaited()

 async def test_panel_limit_and_guild_filtered_due_queue(self):
  for n in range(service.MAX_PANELS):await service.save(100,200+n,30,900+n,at=time.time()-4000)
  with self.assertRaisesRegex(ValueError,'panel_limit'):await service.save(100,800,30,900)
  await service.save(101,200,30,1000,at=time.time()-4000)
  self.assertEqual(len(await service.records([101],due=True)),1)
  self.assertEqual(await service.records([],due=True),[])

 async def test_disabled_module_and_foreign_bot_do_not_update(self):
  await service.save(100,200,30,900,at=time.time()-3601)
  row=(await service.records([100],due=True))[0]
  with patch('cogs.commands.team_stats.guild_modules.is_enabled',return_value=False):await self.cog.update(row)
  self.cog.owns=lambda _:False;await self.cog.update(row)
  self.partial.edit.assert_not_awaited()

if __name__=='__main__':unittest.main()
