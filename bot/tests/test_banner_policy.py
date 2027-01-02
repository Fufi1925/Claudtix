"""One banner rule for all modules: real entitlement DB and real Discord wire serialization."""
import copy
import io
import json
import os
from pathlib import Path
import sys
import tempfile
import time
import types
import unittest
from unittest.mock import AsyncMock,patch

os.environ['PYTHON_DOTENV_DISABLED']='1'
BOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(BOT))
if 'utils' not in sys.modules:
 package=types.ModuleType('utils');package.__path__=[str(BOT/'utils')];sys.modules['utils']=package
import discord
from discord.http import Route,handle_message_parameters
from utils import advertising_banner as banner,banner_policy as policy,premium_membership as membership
from utils.community_cards import CardError

def picture(size=(600,120)):
 import base64
 from PIL import Image
 data=io.BytesIO();Image.new('RGB',size,(20,20,24)).save(data,'PNG')
 return {'data_url':'data:image/png;base64,'+base64.b64encode(data.getvalue()).decode(),'name':'own.png'}

class BannerPolicy(unittest.IsolatedAsyncioTestCase):
 async def asyncSetUp(self):
  self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup)
  self.enterContext(patch.object(membership,'DB_PATH',self.temp.name+'/premium.db'))
  self.enterContext(patch.object(membership,'_tester_access',return_value=False))
  self.enterContext(patch.object(policy,'DB_PATH',self.temp.name+'/banner.db'))
  policy._cache.clear();policy._generation.clear()
  membership.grant_server(100,'1',30,'admin')

 def packet(self,*,files=None,url=None):
  view=discord.ui.LayoutView(timeout=None)
  view.add_item(discord.ui.Container(discord.ui.TextDisplay('**Case**'),discord.ui.ActionRow(discord.ui.Button(label='Continue',custom_id='case:keep:900')),discord.ui.Separator(),discord.ui.MediaGallery(discord.MediaGalleryItem(url or banner.PUBLIC_URL))))
  self.addCleanup(view.stop)
  if files:
   params=handle_message_parameters(files=files,view=view,nonce='keep-nonce',allowed_mentions=discord.AllowedMentions.none());self.addCleanup(params.__exit__,None,None,None)
   return dict(form=params.multipart,files=params.files)
  return dict(json={'components':view.to_components(),'allowed_mentions':{'parse':[]},'flags':32768,'nonce':'keep-nonce'})

 def expire(self):
  with membership._connect() as db:db.execute('UPDATE premium_server_grants SET expires_at=? WHERE guild_id=100',(int(time.time())-1,))
  policy.invalidate(100)

 async def test_every_server_may_turn_it_off_and_on_again(self):
  for gid in (100,101):
   self.assertEqual(policy.state(gid)['effective'],'cloudtix')
   policy.set_visible(gid,False);self.assertFalse(await policy.visible(gid))
   policy.save(gid,{'mode':'cloudtix'});self.assertTrue(await policy.visible(gid))
  with self.assertRaises(ValueError):policy.set_visible(100,'false')

 async def test_own_picture_needs_premium_of_this_very_server(self):
  for raw in ({'mode':'custom','upload':picture()},{'mode':'custom','url':'https://example.org/a.png'},{'mode':'none','upload':picture()}):
   with self.assertRaises(PermissionError):policy.save(101,raw)
  state=policy.save(100,{'mode':'custom','upload':picture()})
  self.assertEqual((state['effective'],state['own_url']),('custom',policy.public_url(100,state['image']['digest'])))
  self.assertIsNotNone(policy.image(100,state['image']['digest']))
  self.assertIsNone(policy.image(100,'0'*64));self.assertIsNone(policy.image(101,state['image']['digest']))

 async def test_unsafe_pictures_are_refused(self):
  import base64
  for upload in ({'data_url':'data:image/svg+xml;base64,'+base64.b64encode(b'<svg/>').decode()},{'data_url':'data:image/png;base64,'+base64.b64encode(b'<script>').decode()},{'data_url':'data:image/png;base64,'+'A'*5_000_000},picture((20,20))):
   with self.assertRaises(CardError):policy.save(100,{'mode':'custom','upload':upload})
  for url in ('http://example.org/a.png','javascript:alert(1)','file:///etc/passwd'):
   with self.assertRaises(CardError):policy.save(100,{'mode':'custom','url':url})
  self.assertEqual(policy.state(100)['mode'],'cloudtix')

 async def test_expired_premium_brings_the_standard_back_and_keeps_the_picture(self):
  policy.save(100,{'mode':'custom','upload':picture()})
  self.expire()
  state=policy.state(100);self.assertEqual((state['mode'],state['effective'],state['own_allowed']),('custom','cloudtix',False))
  self.assertIsNotNone(state['image']);self.assertIsNone(await policy.replacement(100))
  policy.set_visible(100,False);self.assertFalse(await policy.visible(100))

 async def test_the_former_premium_choice_is_adopted(self):
  membership.ensure()
  with membership._connect() as db:db.execute('INSERT INTO premium_branding VALUES(101,0,1)');db.commit()
  self.assertEqual(policy.state(101)['mode'],'none')

 async def test_own_picture_replaces_the_shared_one_everywhere_and_keeps_the_rest(self):
  url=policy.save(100,{'mode':'custom','upload':picture()})['own_url']
  send=AsyncMock(return_value={})
  async def sent(packet):
   await banner.request(send,Route('POST','/channels/{channel_id}/messages',channel_id=200),guild_id=100,**packet);return json.dumps(send.call_args.kwargs.get('json') or send.call_args.kwargs['form'][0]['value'])
  wire=await sent(self.packet());self.assertIn(url,wire);self.assertNotIn(banner.PUBLIC_URL,wire);self.assertIn('case:keep:900',wire)
  wire=await sent(self.packet(files=[discord.File(banner.FOOTER)],url=banner.ATTACHMENT_URL));self.assertIn(url,wire);self.assertNotIn('files',send.call_args.kwargs)
  user=discord.File(io.BytesIO(b'log'),filename='log.txt')
  wire=await sent(self.packet(files=[discord.File(banner.FOOTER),user],url=banner.ATTACHMENT_URL));self.assertIn(url,wire);self.assertEqual(send.call_args.kwargs['files'],[user])
  embed=banner.without_banner({'json':{'embeds':[{'image':{'url':banner.PUBLIC_URL}}]}},url)['json'];self.assertEqual(embed['embeds'][0]['image'],{'url':url})

 async def test_transport_removes_public_banner_but_preserves_ids_nonce_mentions_and_view(self):
  policy.set_visible(100,False)
  packet=self.packet();snapshot=copy.deepcopy(packet)
  original=AsyncMock(return_value={'id':'900'})
  await banner.request(original,Route('POST','/channels/{channel_id}/messages',channel_id=200),guild_id=100,**packet)
  wire=original.call_args.kwargs['json']
  self.assertNotIn(banner.PUBLIC_URL,json.dumps(wire));self.assertIn('case:keep:900',json.dumps(wire))
  self.assertEqual(wire['nonce'],'keep-nonce');self.assertEqual(wire['allowed_mentions'],{'parse':[]})
  self.assertEqual(packet,snapshot)
  policy.set_visible(100,True)
  await banner.request(original,Route('POST','/channels/{channel_id}/messages',channel_id=200),guild_id=100,**packet)
  self.assertIn(banner.PUBLIC_URL,json.dumps(original.call_args.kwargs['json']))

 async def test_mixed_upload_preserves_user_file_and_reindexes_discord_parts(self):
  user=discord.File(io.BytesIO(b'private knowledge'),filename='knowledge.txt')
  packet=self.packet(files=[discord.File(banner.FOOTER),user],url=banner.ATTACHMENT_URL)
  result=banner.without_banner(packet)
  self.assertEqual(result['files'],[user])
  self.assertEqual([p['name'] for p in result['form']],['payload_json','files[0]'])
  wire=json.loads(result['form'][0]['value'])
  self.assertEqual(wire['attachments'],[{'id':0,'filename':'knowledge.txt'}])
  self.assertNotIn(banner.ATTACHMENT_URL,json.dumps(wire));self.assertEqual(result['form'][1]['value'].getvalue(),b'private knowledge')
  self.assertIn(banner.ATTACHMENT_URL,packet['form'][0]['value'])

 async def test_footer_only_upload_becomes_complete_json_without_touching_original(self):
  packet=self.packet(files=[discord.File(banner.FOOTER)],url=banner.ATTACHMENT_URL)
  wire=banner.without_banner(packet)
  self.assertNotIn('files',wire);self.assertNotIn('form',wire);self.assertEqual(wire['json']['attachments'],[])
  self.assertIn('case:keep:900',json.dumps(wire));self.assertIn('files',packet)

 async def test_user_file_named_like_footer_is_never_discarded(self):
  user=discord.File(io.BytesIO(b'user art'),filename=banner.FILENAME)
  packet=self.packet(files=[user],url=banner.ATTACHMENT_URL)
  wire=banner.without_banner(packet)
  self.assertEqual(wire['files'],[user]);self.assertIn(banner.ATTACHMENT_URL,wire['form'][0]['value'])

 async def test_interaction_and_webhook_payloads_and_mixed_gallery(self):
  packet=self.packet()['json'];packet['components'][0]['components'][-1]['items'].append({'media':{'url':'https://example.org/user.gif'}})
  callback={'json':{'type':7,'data':packet}}
  stripped=banner.without_banner(callback)['json']['data']
  self.assertNotIn(banner.PUBLIC_URL,json.dumps(stripped));self.assertIn('https://example.org/user.gif',json.dumps(stripped))
  webhook=banner.without_banner({'payload':packet})['payload'];self.assertEqual(webhook,stripped)

 async def test_user_embed_and_non_message_requests_remain_intact(self):
  payload={'embeds':[{'image':{'url':banner.PUBLIC_URL},'description':'Keep','thumbnail':{'url':'https://example.org/avatar.png'}},{'image':{'url':'https://cloudtix.vercel.app.evil/support-footer.gif'}}]}
  result=banner.without_banner({'json':payload})['json'];self.assertNotIn('image',result['embeds'][0]);self.assertIn('image',result['embeds'][1]);self.assertIn('thumbnail',result['embeds'][0])
  policy.set_visible(100,False)
  send=AsyncMock();await banner.request(send,Route('GET','/channels/{channel_id}',channel_id=200),guild_id=100,json=payload)
  self.assertEqual(send.call_args.kwargs['json'],payload)

 async def test_storage_failure_keeps_advertising_visible(self):
  with patch.object(policy,'state',side_effect=RuntimeError):self.assertTrue(await policy.visible(100))

 async def test_api_checks_plan_and_input(self):
  from fastapi import HTTPException
  from api.routes import premium as routes
  bot=types.SimpleNamespace(get_guild=lambda gid:types.SimpleNamespace(id=gid) if gid in {100,101} else None)
  with patch.object(routes.feature_audit,'log_action',AsyncMock()):
   saved=await routes.server_branding(100,{'show_banner':False,'actor':'1'},bot)
   self.assertFalse(saved['effective']);self.assertFalse(await policy.visible(100))
   self.assertFalse((await routes.server_branding(101,{'show_banner':False},bot))['effective'])
   self.assertEqual((await routes.set_server_banner(100,{'mode':'custom','upload':picture(),'actor':'1'},bot))['effective'],'custom')
   for gid,body,status in [(101,{'mode':'custom','upload':picture()},403),(100,{'mode':'x'},400),(100,{'mode':'none','admin':True},400),(999,{'mode':'none'},404)]:
    with self.assertRaises(HTTPException) as result:await routes.set_server_banner(gid,body,bot)
    self.assertEqual(result.exception.status_code,status)
   digest=policy.state(100)['image']['digest'];answer=await routes.server_banner_image(100,digest);self.assertEqual(answer.headers['x-content-type-options'],'nosniff')
   for gid,body,status in [(100,{'show_banner':'false'},400),(100,{'show_banner':False,'admin':True},400),(999,{'show_banner':False},404)]:
    with self.assertRaises(HTTPException) as result:await routes.server_branding(gid,body,bot)
    self.assertEqual(result.exception.status_code,status)

 async def test_defer_and_plain_reply_do_not_wait_for_premium_storage(self):
  send=AsyncMock()
  with patch.object(policy,'replacement',AsyncMock(side_effect=AssertionError('No DB read for a plain reply'))) as check:
   await banner.request(send,Route('POST','/interactions/{interaction_id}/{interaction_token}/callback',interaction_id=1,interaction_token='synthetic'),guild_id=100,json={'type':5,'data':{'flags':64}})
   await banner.request(send,Route('POST','/channels/{channel_id}/messages',channel_id=200),guild_id=100,json={'content':'Done'})
   check.assert_not_awaited()
  self.assertEqual(send.await_count,2)

if __name__=='__main__':unittest.main()
