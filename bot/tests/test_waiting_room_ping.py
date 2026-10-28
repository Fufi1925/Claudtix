"""Real persistence: one plain-text waiting-room notification, no edit re-pings."""
import asyncio
import json
import os
from pathlib import Path
import sqlite3
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock,Mock,patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))

class PingTests(unittest.IsolatedAsyncioTestCase):
 async def asyncSetUp(self):
  self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup)
  self.previous=Path.cwd();os.chdir(self.temp.name);self.addCleanup(os.chdir,self.previous)
  self.environment=patch.dict(os.environ,{'PATH':os.defpath,'PYTHON_DOTENV_DISABLED':'1','DATA_DIR':self.temp.name},clear=True)
  self.environment.start();self.addCleanup(self.environment.stop)
  from utils import support_cases,support_queue,support_case_service
  self.db=support_cases;self.service=support_case_service
  p=patch.object(support_cases,'DB_PATH',str(Path(self.temp.name)/'support.db'));p.start();self.addCleanup(p.stop)
  await self.db.setup()
  self.role=SimpleNamespace(id=42,mention='<@&42>',mentionable=True)
  self.target=SimpleNamespace(send=AsyncMock(side_effect=[SimpleNamespace(id=900),SimpleNamespace(id=901)]),
      get_partial_message=Mock(return_value=SimpleNamespace(edit=AsyncMock())),permissions_for=lambda _:SimpleNamespace(mention_everyone=False))
  self.guild=SimpleNamespace(id=7,me=object(),get_role=lambda _:self.role,get_channel=lambda _:self.target)
  self.cases=self.service.SupportCases(SimpleNamespace(client=SimpleNamespace()))
  self.cases.notification=AsyncMock(return_value=([],42))
  self.patches=[patch.object(self.service.discord,'TextChannel',SimpleNamespace),
      patch.object(self.service,'case_view',return_value=SimpleNamespace(stop=Mock())),
      patch.object(self.service,'artwork',return_value={}),patch.object(support_queue,'banner_enabled',return_value=False)]
  for p in self.patches:p.start();self.addCleanup(p.stop)
 async def create(self):return await self.db.create(7,8,9,'de')
 async def publish(self,row):await self.cases.publish(self.guild,row,{'notes_enabled':False})
 async def test_missing_channel_keeps_first_notification_pending_until_access_recovers(self):
  row=await self.create();target=self.target
  self.guild.get_channel=lambda _:None
  await self.publish(row)
  pending=await self.db.get(row['id'])
  self.assertIsNone(pending['message_id']);self.assertEqual(pending['send_attempted'],0)
  self.assertIn('notification channel',self.cases.errors[7])
  target.send.assert_not_awaited()
  self.guild.get_channel=lambda _:target
  await self.publish(pending)
  self.assertEqual(target.send.await_count,2)
  self.assertEqual((await self.db.get(row['id']))['ping_message_id'],901)
 async def test_new_voice_arrival_creates_card_and_plain_notification_through_reconciliation(self):
  from utils import support_specialties
  self.cases.cleanup_rooms=AsyncMock()
  settings={'room_name':'Support','notify_channel_id':9,'language':'de','notes_enabled':False}
  with patch.object(support_specialties,'selected',AsyncMock(return_value=None)):
   await self.cases.reconcile(self.guild,settings,{8},True,True)
  self.assertEqual(self.target.send.await_count,2)
  rows=await self.db.active(7);self.assertEqual(len(rows),1)
  self.assertEqual(rows[0]['ping_message_id'],901)
 async def test_first_send_has_one_real_plain_text_ping_and_edits_never_repeat_it(self):
  row=await self.create();await self.publish(row)
  self.assertEqual(self.target.send.await_count,2)
  card,ping=self.target.send.await_args_list
  self.assertEqual(card.kwargs['allowed_mentions'].to_dict()['parse'],[])
  self.assertIn('<@&42>',ping.args[0]);self.assertIn('/7/9/900',ping.args[0])
  allowed=ping.kwargs['allowed_mentions'].to_dict()
  self.assertEqual(allowed['roles'],[42]);self.assertEqual(allowed['users'],[]);self.assertEqual(allowed['parse'],[])
  row=await self.db.get(row['id']);self.assertEqual(row['ping_message_id'],901);self.assertEqual(row['ping_attempted'],1)
  await self.publish(row)
  self.assertEqual(self.target.send.await_count,2);self.target.get_partial_message().edit.assert_awaited_once()
 async def test_duty_mode_only_pings_the_selected_available_users(self):
  self.cases.notification.return_value=(['100','101'],None)
  row=await self.create();await self.publish(row)
  args=self.target.send.await_args_list[1]
  self.assertIn('<@100> <@101>',args.args[0]);self.assertNotIn('<@&',args.args[0])
  allowed=args.kwargs['allowed_mentions'].to_dict();self.assertEqual(allowed['users'],[100,101]);self.assertEqual(allowed['roles'],[])
 async def test_no_recipients_does_not_send_an_extra_notification(self):
  self.cases.notification.return_value=([],None)
  row=await self.create();await self.publish(row)
  self.assertEqual(self.target.send.await_count,1)
  self.assertEqual((await self.db.get(row['id']))['ping_attempted'],1)
 async def test_concurrent_notification_dispatch_has_one_durable_winner(self):
  row=await self.create();row=await self.db.update(row['id'],message_id=900,notification_ready=1,notify_role_id=42)
  self.target.send.side_effect=None;self.target.send.return_value=SimpleNamespace(id=901)
  await asyncio.gather(*(self.cases.ping(self.guild,row,self.target) for _ in range(12)))
  self.target.send.assert_awaited_once()
 async def test_missing_role_permission_retries_after_repair_without_duplicating_card(self):
  self.role.mentionable=False
  row=await self.create();await self.publish(row)
  self.assertEqual(self.target.send.await_count,1)
  row=await self.db.get(row['id']);self.assertEqual(row['ping_attempted'],0)
  self.assertIn('mentionable',self.cases.errors[7])
  self.role.mentionable=True;await self.publish(row)
  self.assertEqual(self.target.send.await_count,2)
  self.assertEqual((await self.db.get(row['id']))['message_id'],900)
 async def test_ambiguous_http_failure_is_not_replayed(self):
  import discord
  row=await self.create();row=await self.db.update(row['id'],message_id=900,notification_ready=1,notify_role_id=42)
  self.target.send.side_effect=discord.HTTPException(SimpleNamespace(status=500,reason='fixture'),'ambiguous')
  await self.cases.ping(self.guild,row,self.target)
  await self.cases.ping(self.guild,await self.db.get(row['id']),self.target)
  self.target.send.assert_awaited_once();self.assertEqual((await self.db.get(row['id']))['ping_attempted'],1)
 async def test_upgrade_does_not_notify_existing_waiting_cards(self):
  path=str(Path(self.temp.name)/'legacy.db')
  with sqlite3.connect(path) as db:
   db.execute("CREATE TABLE support_cases(id TEXT PRIMARY KEY,guild_id INTEGER,user_id INTEGER,status TEXT,message_id INTEGER,send_attempted INTEGER)")
   db.execute("INSERT INTO support_cases VALUES('old',7,8,'waiting',900,1)")
  with patch.object(self.db,'DB_PATH',path):
   await self.db.setup();row=await self.db.get('old')
   self.assertEqual(row['message_id'],900);self.assertEqual(row['ping_attempted'],1)

if __name__=='__main__':unittest.main()
