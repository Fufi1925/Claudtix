"""Repeated failures remain actionable, retryable and independent per target."""
import asyncio
from contextlib import contextmanager, asynccontextmanager
import os
from pathlib import Path
import sqlite3
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock,Mock,patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))

_fixture=_env=_cwd=None
def setUpModule():
 global _fixture,_env,_cwd
 _cwd=Path.cwd();_fixture=tempfile.TemporaryDirectory()
 _env=patch.dict(os.environ,{'PATH':os.defpath,'PYTHON_DOTENV_DISABLED':'1','DATA_DIR':_fixture.name},clear=True);_env.start()
 os.chdir(_fixture.name);Path('db').mkdir()
def tearDownModule():
 os.chdir(_cwd);_env.stop();_fixture.cleanup()

class RecoveryTests(unittest.IsolatedAsyncioTestCase):
 async def test_teamlist_invalid_channel_is_reported_once_and_recovery_resets_notice(self):
  from cogs.events.teamlist import TeamList
  from utils import teamlist_store, teamlist_render, guild_modules
  cog=TeamList.__new__(TeamList);cog.client=SimpleNamespace(get_guild=lambda _:object())
  @asynccontextmanager
  async def connection():yield object()
  with patch.object(teamlist_store,'connection',connection),patch.object(teamlist_store,'all_enabled',AsyncMock(return_value=[7])),patch.object(guild_modules,'is_enabled',return_value=True),patch.object(teamlist_render,'refresh_guild',AsyncMock(return_value={'ok':False,'reason':'Please select a text channel'})) as refresh,patch.object(asyncio,'sleep',AsyncMock()),patch('builtins.print') as warning:
   for _ in range(5):await cog.refresh_loop.coro(cog)
   warning.assert_called_once()
   refresh.return_value={'ok':True};await cog.refresh_loop.coro(cog)
   refresh.return_value={'ok':False,'reason':'Please select a text channel'};await cog.refresh_loop.coro(cog)
   self.assertEqual(warning.call_count,2)

 async def test_general_http_session_closes_on_unload(self):
  from cogs.commands.general import General
  cog=General(SimpleNamespace())
  self.assertFalse(cog.aiohttp.closed)
  await cog.cog_unload();self.assertTrue(cog.aiohttp.closed)

 async def test_failed_lavalink_candidates_close_owned_sessions_and_tasks(self):
  from cogs.commands import music
  cog=music.Music(SimpleNamespace(wait_until_ready=AsyncMock()))
  original_sleep=asyncio.sleep
  async def tick(*args,**kwargs):await original_sleep(0)
  sessions=[]
  try:
   with patch('utils.lavalink_config.nodes',return_value=[('https://one.example.test','synthetic-one'),('https://two.example.test','synthetic-two')]),patch.object(music.wavelink.Pool,'connect',AsyncMock(side_effect=ConnectionError('fixture'))),patch.object(cog,'music_ready',return_value=False),patch.object(music.asyncio,'sleep',tick),patch('builtins.print'):
    await cog.connect_nodes()
   sessions=list(cog._lavalink_sessions)
   self.assertGreaterEqual(len(sessions),2)
   self.assertTrue(all(not session.closed for session in sessions))
   pending=asyncio.create_task(asyncio.Event().wait());cog._fill_tasks.add(pending)
   await cog.cog_unload()
   self.assertTrue(pending.cancelled())
   self.assertTrue(all(session.closed for session in sessions))
   self.assertFalse(cog._lavalink_tasks)
  finally:await cog.cog_unload()

 async def test_support_permission_fault_warns_once_but_retries_and_recovers(self):
  import discord
  from utils import support_case_service as service
  error=discord.Forbidden(SimpleNamespace(status=403,reason='fixture'),{'code':50013,'message':'permissions'})
  message=SimpleNamespace(edit=AsyncMock(side_effect=error))
  target=SimpleNamespace(id=1,get_partial_message=Mock(return_value=message),send=AsyncMock())
  guild=SimpleNamespace(id=7,get_channel=lambda _:target)
  cases=service.SupportCases(SimpleNamespace(client=SimpleNamespace()))
  case={'id':'fixture','channel_id':1,'message_id':2,'send_attempted':1,'dm_message_id':None,'status':'active'}
  view=SimpleNamespace(stop=Mock())
  with patch.object(service.discord,'TextChannel',SimpleNamespace),patch.object(service,'case_view',return_value=view),patch.object(service,'artwork',return_value={}),patch.object(service.support_queue,'banner_enabled',return_value=False),patch.object(service.db,'rendered',AsyncMock()),patch.object(service.db,'presentation',AsyncMock()),patch.object(service.log,'warning') as warning:
   for _ in range(3):await cases.publish(guild,case,{'notes_enabled':False})
   self.assertEqual(message.edit.await_count,3);warning.assert_called_once()
   self.assertGreater(cases.retry['fixture'],0)
   target.send.assert_not_awaited()
   message.edit.side_effect=None;await cases.publish(guild,case,{'notes_enabled':False})
   self.assertNotIn(7,cases.errors)
   message.edit.side_effect=error;await cases.publish(guild,case,{'notes_enabled':False})
   self.assertEqual(warning.call_count,2)

 async def test_counter_warning_resets_after_success_without_disabling_updates(self):
  from cogs.events import server_stats as counters
  cog=counters.ServerStats.__new__(counters.ServerStats)
  cog._prepare();cog.client=SimpleNamespace(get_guild=lambda _:guild)
  guild=SimpleNamespace(id=7)
  cog.sync_guild=AsyncMock(side_effect=ValueError('manage channels missing'))
  with patch.object(counters.asyncio,'sleep',AsyncMock()),patch('builtins.print') as warning:
   for _ in range(3):
    cog.schedule(guild);await cog._pending[7]
   warning.assert_called_once()
   cog.sync_guild.side_effect=None;cog.sync_guild.return_value={};cog.schedule(guild);await cog._pending[7]
   cog.sync_guild.side_effect=ValueError('manage channels missing');cog.schedule(guild);await cog._pending[7]
   self.assertEqual(warning.call_count,2);self.assertEqual(cog.sync_guild.await_count,5)

 def test_reference_scan_continues_with_later_databases_after_budget(self):
  from utils import panel_emojis as panels
  with tempfile.TemporaryDirectory(dir=_fixture.name) as folder:
   root=Path(folder);(root/'db').mkdir()
   for i,name in enumerate(('a.db','b.db')):
    with sqlite3.connect(root/'db'/name) as db:
     db.execute('CREATE TABLE panel(guild_id INTEGER,channel_id INTEGER,message_id INTEGER)')
     db.execute('INSERT INTO panel VALUES(?,?,?)',(9,100+i,200+i))
   previous=Path.cwd();os.chdir(root)
   try:
    with patch.object(panels,'_scan_after',None),patch.object(panels.time,'monotonic',side_effect=[0,31,31]):
     first,_=panels.stored_refs();self.assertIn(('200','100','9'),first)
     self.assertEqual(panels._scan_after,'a.db')
     with patch.object(panels.time,'monotonic',side_effect=[40,71,71]):
      second,_=panels.stored_refs();self.assertIn(('201','101','9'),second)
      self.assertEqual(panels._scan_after,'b.db')
   finally:os.chdir(previous)

if __name__=='__main__':unittest.main()
