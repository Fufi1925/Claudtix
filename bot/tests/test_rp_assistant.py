"""RP integration checks: real SQLite/FastAPI/V2, mocked Discord and providers."""
import asyncio
import json
import os
from pathlib import Path
import sqlite3
import sys
import tempfile
import time
import types
import unittest
from unittest.mock import AsyncMock,Mock,patch

os.environ['PYTHON_DOTENV_DISABLED']='1'
BOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(BOT))
for name,directory in (('utils','utils'),('api','api'),('api.routes','api/routes'),('cogs','cogs'),('cogs.commands','cogs/commands')):
    if name not in sys.modules:
        module=types.ModuleType(name);module.__path__=[str(BOT/directory)];sys.modules[name]=module
import discord
import httpx
from fastapi import FastAPI
from api.dependencies import get_bot
from api.routes import rp_assistant as routes
from utils import rp_store as store,rp_parser as parser,rp_assistant as service,rp_views as views,guild_locale,application_emojis
from cogs.commands.rp_assistant import RPAssistant

GID=1558791919444697191;OTHER=1562053460227137537;UID=1033826242270609449;ADMIN=1303627964734246944
CID=1562841979165876295;QID=CID+1;RID=CID+2;MID=CID+3;SENDER=CID+4

def embed(kind='Moderation action',author='[Police](https://www.roblox.com/users/42/profile)',target='[Player](https://www.roblox.com/users/99/profile)',action='Banned a player'):
    return {'title':kind,'fields':[{'name':'Target','value':target},{'name':'Author','value':author},{'name':'Action','value':action}]}

class RPTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup)
        self.enterContext(patch.object(store,'DB_PATH',self.temp.name+'/rp.db'))
        service._last_targets.clear()
        service._cache.clear()
        self.enterContext(patch.object(service,'premium',return_value=True))
        self.enterContext(patch.object(service.feature_gates,'can_configure_premium_guild',return_value=True))
        self.enterContext(patch.object(service.guild_modules,'is_enabled',return_value=True))
        self.enterContext(patch.object(application_emojis,'_cache',return_value={}))
        self.enterContext(patch.dict(guild_locale._languages,{GID:'en',OTHER:'de'}))
        role=types.SimpleNamespace(id=RID,managed=False,name='Team',permissions=types.SimpleNamespace(administrator=False),is_default=lambda:False)
        default=types.SimpleNamespace(id=GID,permissions=types.SimpleNamespace(administrator=False),is_default=lambda:True)
        self.role=role
        self.member=types.SimpleNamespace(id=UID,bot=False,name='Paul',display_name='Paul',roles=[role],guild_permissions=types.SimpleNamespace(manage_guild=False))
        self.guild=types.SimpleNamespace(id=GID,owner_id=ADMIN,me=object(),roles=[default,role],chunked=True,members=[self.member])
        self.member.guild=self.guild
        self.guild.get_member=lambda uid:self.member if uid==UID else None
        self.guild.fetch_member=AsyncMock(return_value=self.member)
        self.guild.get_role=lambda rid:role if rid==RID else None
        self.source=Mock(spec=discord.TextChannel);self.source.id=CID;self.source.name='logs';self.source.overwrites={}
        self.channel=Mock(spec=discord.TextChannel);self.channel.id=QID;self.channel.name='questions';self.channel.overwrites={}
        def permissions(subject):return types.SimpleNamespace(view_channel=subject is not default,read_message_history=True,send_messages=True,embed_links=True)
        self.source.permissions_for=permissions;self.channel.permissions_for=permissions
        self.guild.text_channels=[self.source,self.channel]
        self.guild.get_channel=lambda cid:self.source if cid==CID else self.channel if cid==QID else None
        self.config=dict(enabled=True,team_role_ids=[str(RID)],query_channel_id=str(QID),sources=[dict(channel_id=str(CID),kind='logs',sender_ids=[str(SENDER)],mapping={'action':'Action','author':'Author','target':'Target','event_map':{}})],use_shifts=False,use_absences=False,use_team_updates=False)
        await store.save(GID,self.config,ADMIN)
        self.bot=types.SimpleNamespace(user=types.SimpleNamespace(id=123),get_guild=lambda gid:self.guild if gid==GID else None,intents=types.SimpleNamespace(message_content=True),get_context=AsyncMock(return_value=types.SimpleNamespace(valid=False)))
        self.cog=RPAssistant(self.bot);self.cog.owns=lambda gid:gid==GID;self.cog.configs[GID]=self.config
        self.bot.get_cog=lambda name:self.cog if name=='RPAssistant' else None
        app=FastAPI();app.include_router(routes.router,prefix='/rp-assistant');app.dependency_overrides[get_bot]=lambda:self.bot
        self.client=httpx.AsyncClient(transport=httpx.ASGITransport(app=app),base_url='http://test',headers={'x-firewall-actor':str(ADMIN)})
        self.addAsyncCleanup(self.client.aclose)

    def message(self,mid=MID,content='',bot=True,embeds=None):
        return types.SimpleNamespace(guild=self.guild,channel=self.source,id=mid,created_at=__import__('datetime').datetime.now(__import__('datetime').timezone.utc),content=content,author=types.SimpleNamespace(id=UID,bot=bot),webhook_id=SENDER if bot else None,embeds=embeds or [],reply=AsyncMock())

    def test_screenshot_fields_actor_target_and_actions(self):
        parsed=parser.parse_embed(embed())
        self.assertEqual((parsed['actor']['id'],parsed['target']['id'],parsed['action']),('42','99','Banned a player'))
        for title,action in [('Vehicle','Spawned admin vehicle'),('Package','Changed package option'),('Time change','Set time to 12:00'),('Time change','Locked time at 16:10')]:
            row=parser.parse_embed(embed(title,target='',action=action))
            self.assertEqual((row['kind'],row['action'],row['target']),(title,action,None))
        self.assertIsNone(parser.parse_embed({'title':'Moderator','description':'Paul banned Alex'}))
        self.assertIsNone(parser.parse_embed(embed(author='@unknown')))

    def test_no_url_host_or_username_guessing_and_secret_redaction(self):
        for value in ['https://roblox.com.evil/users/42/profile','https://evil.com/users/42/profile','Paul Alex','@Paul','https://roblox.com/users/42.evil']:
            self.assertIsNone(parser.control_identity(value),value)
        self.assertEqual(parser.control_identity('Roblox: Paul_123')['name'],'Paul_123')
        self.assertNotIn('supersecret',parser.clean('token=supersecret'))

    async def test_dedup_edit_delete_and_guild_isolation(self):
        event=dict(kind='Moderation action',action='Banned a player',actor_roblox='42',target_roblox='99',actor_name='Police',target_name='Player')
        for _ in range(2):await store.replace_message(GID,CID,MID,time.time(),events=[event])
        self.assertEqual((await store.rows(GID,'rp_events'))['total'],1)
        self.assertEqual((await store.rows(OTHER,'rp_events'))['total'],0)
        await store.replace_message(GID,CID,MID,time.time(),events=[event|{'action':'Unbanned a player'}])
        self.assertEqual((await store.rows(GID,'rp_events'))['items'][0]['action'],'Unbanned a player')
        await store.replace_message(GID,CID,MID,time.time())
        self.assertEqual((await store.rows(GID,'rp_events'))['total'],0)

    async def test_claim_conflicts_manual_precedence_and_erasure_block(self):
        await store.replace_message(GID,CID,MID,time.time(),claim=(UID,'42','Police'))
        await store.replace_message(GID,CID,MID+1,time.time(),claim=(UID,'99','Player'))
        self.assertEqual((await store.rows(GID,'rp_profiles'))['items'][0]['status'],'conflict')
        await store.correct(GID,UID,{'id':'42','name':'Police'},ADMIN)
        await store.replace_message(GID,CID,MID+2,time.time(),claim=(UID,'99','Player'))
        self.assertEqual((await store.rows(GID,'rp_profiles'))['items'][0]['roblox_id'],'42')
        await store.forget(GID,UID,ADMIN)
        await store.replace_message(GID,CID,MID+3,time.time(),claim=(UID,'42','Police'))
        self.assertEqual((await store.rows(GID,'rp_profiles'))['total'],0)
        await store.correct(GID,UID,{'id':'42','name':'Police'},ADMIN)
        self.assertEqual((await store.rows(GID,'rp_profiles'))['total'],1)

    async def test_shared_roblox_identity_is_conflict_and_not_silently_manually_reassigned(self):
        await store.replace_message(GID,CID,MID,time.time(),claim=(UID,'42','Police'))
        await store.replace_message(GID,CID,MID+1,time.time(),claim=(ADMIN,'42','Police'))
        self.assertEqual({p['status'] for p in (await store.rows(GID,'rp_profiles'))['items']},{'conflict'})
        with self.assertRaisesRegex(ValueError,'identity_conflict'):await store.correct(GID,UID,{'id':'42','name':'Police'},ADMIN)

    async def test_retention_keeps_profile_but_expires_logs_and_knowledge(self):
        old=time.time()-store.RETENTION-1
        await store.replace_message(GID,CID,MID,old,claim=(UID,'42','Police'),events=[dict(kind='Vehicle',action='Spawn',actor_name='Police')],knowledge=(UID,'Rule'))
        await store.cleanup()
        self.assertEqual((await store.rows(GID,'rp_profiles'))['total'],1)
        for table in ['rp_events','rp_knowledge']:self.assertEqual((await store.rows(GID,table))['total'],0)

    async def test_source_removal_purges_data_but_keeps_manual_choice(self):
        await store.replace_message(GID,CID,MID,time.time(),claim=(UID,'42','Police'),knowledge=(UID,'Rule'))
        await store.save(GID,self.config|{'sources':[]},ADMIN)
        self.assertEqual((await store.rows(GID,'rp_profiles'))['total'],0)
        self.assertEqual((await store.rows(GID,'rp_knowledge'))['total'],0)

    async def test_cursor_persists_failed_message_does_not_advance(self):
        msgs=[self.message(MID),self.message(MID+1)]
        async def history(**kwargs):
            for msg in msgs:yield msg
        self.source.history=history
        with patch.object(service,'ingest',AsyncMock(side_effect=[None,service.RPError('roblox')])):
            await self.cog.batch(self.guild,self.config,self.config['sources'][0])
        store._initialized.discard(store.DB_PATH)
        cursor=await store.cursor(GID,CID)
        self.assertEqual((cursor['last_id'],cursor['count'],cursor['state']),(str(MID),1,'retry'))
        await store.checkpoint(GID,CID,state='paused')
        with patch.object(service,'ingest',AsyncMock()) as ingest:await self.cog.batch(self.guild,self.config,self.config['sources'][0]);ingest.assert_not_awaited()

    async def test_untrusted_sender_ignored_and_actor_target_resolved_separately(self):
        profile=AsyncMock(side_effect=lambda identity:asyncio.sleep(0))
        async def resolve(identity):return {'id':identity['id'],'name':'Police' if identity['id']=='42' else 'Player'}
        msg=self.message(embeds=[embed()])
        with patch.object(service,'resolve',side_effect=resolve):
            msg.webhook_id=999;await service.ingest(msg,self.config['sources'][0])
            self.assertEqual((await store.rows(GID,'rp_events'))['total'],0)
            msg.webhook_id=SENDER;await service.ingest(msg,self.config['sources'][0])
        row=(await store.rows(GID,'rp_events'))['items'][0]
        self.assertEqual((row['actor_roblox'],row['target_roblox']),('42','99'))

    def test_query_access_roles_premium_and_open_channel(self):
        service.authorize_query(self.member,self.channel,self.config)
        self.member.roles=[]
        with self.assertRaisesRegex(service.RPError,'team'):service.authorize_query(self.member,self.channel,self.config)
        self.member.roles=[self.role]
        with patch.object(service,'premium',return_value=False),self.assertRaisesRegex(service.RPError,'premium'):service.authorize_query(self.member,self.channel,self.config)
        self.channel.permissions_for=lambda _:types.SimpleNamespace(view_channel=True,send_messages=True,embed_links=True)
        with self.assertRaisesRegex(service.RPError,'channel'):service.authorize_query(self.member,self.channel,self.config)

    async def test_api_nonpremium_only_returns_lock_no_sensitive_payload(self):
        with patch.object(service.feature_gates,'can_configure_premium_guild',return_value=False):
            value=await self.client.get(f'/rp-assistant/{GID}')
            self.assertEqual(value.json(),{'premium':False,'language':'en'})
            self.assertEqual((await self.client.put(f'/rp-assistant/{GID}',json=self.config)).status_code,403)
        response=await self.client.get(f'/rp-assistant/{GID}',headers={'x-firewall-actor':str(UID)})
        self.assertEqual(response.status_code,403)
        self.assertEqual((await self.client.get(f'/rp-assistant/{OTHER}')).status_code,404)

    async def test_api_validates_source_and_channel_and_derives_actor(self):
        with patch.object(service.ticket_ai,'api_key_configured',return_value=True):
            response=await self.client.put(f'/rp-assistant/{GID}',json=self.config|{'actor':'999'})
            self.assertEqual(response.status_code,200,response.text)
            invalid=self.config|{'sources':[self.config['sources'][0]|{'sender_ids':[]}]}
            self.assertEqual((await self.client.put(f'/rp-assistant/{GID}',json=invalid)).status_code,400)
            self.assertEqual((await self.client.put(f'/rp-assistant/{GID}',json=self.config|{'query_channel_id':str(CID)})).status_code,400)
            self.assertEqual((await self.client.put(f'/rp-assistant/{GID}',json=self.config|{'sources':[{'channel_id':'https://evil','kind':'logs'}]})).status_code,422)
        audit=(await store.rows(GID,'rp_audit'))['items']
        self.assertTrue(all(r['actor_id']==str(ADMIN) for r in audit))

    async def test_role_revocation_during_ai_prevents_reply(self):
        async def intent(*_):
            self.member.roles=[]
            return {'kind':'profile','user':str(UID),'days':7,'search':''},False
        with patch.object(service,'intent',side_effect=intent):
            with self.assertRaisesRegex(service.RPError,'team'):await service.answer(self.guild,self.member,self.channel,'<@'+str(UID)+'> Roblox?',self.config)

    async def test_bad_model_output_falls_back_and_no_user_is_invented(self):
        for value in ['not JSON',json.dumps({'kind':'profile','user':'Invented','days':7,'search':''}),json.dumps({'kind':'events','user':'','days':999,'search':''})]:
            with patch.object(service.ticket_ai,'generate_text',AsyncMock(return_value=value)):
                request,degraded=await service.intent(GID,'<@'+str(UID)+'> Roblox?')
                if value.startswith('{') and 'Invented' in value:
                    self.assertEqual(request['user'],str(UID))
                else:self.assertTrue(degraded)

    async def test_native_facts_clip_pauses_and_hide_absence_reasons(self):
        native=self.temp.name+'/native.db';now=time.time()
        with sqlite3.connect(native) as db:
            db.executescript('CREATE TABLE shift_sessions(id INTEGER,guild_id INTEGER,user_id INTEGER,started_at REAL,ended_at REAL);CREATE TABLE shift_breaks(session_id INTEGER,guild_id INTEGER,user_id INTEGER,started_at REAL,ended_at REAL);CREATE TABLE absence_entries(guild_id TEXT,user_id TEXT,started_at REAL,ends_at REAL,state TEXT,reason TEXT);')
            db.execute('INSERT INTO shift_sessions VALUES(1,?,?,?,NULL)',(GID,UID,now-3600))
            db.execute('INSERT INTO shift_breaks VALUES(1,?,?,?,NULL)',(GID,UID,now-600))
            db.execute('INSERT INTO absence_entries VALUES(?,?,?,?,?,?)',(str(GID),str(UID),now-100,now+1000,'active','PRIVATE MEDICAL REASON'))
        real=service.native_rows
        async def native_read(path,*args,**kwargs):return await real(native,*args,**kwargs)
        with patch.object(service,'native_rows',side_effect=native_read):
            data=await service.facts(self.guild,self.member,self.config|{'use_shifts':True,'use_absences':True},target=self.member)
        self.assertTrue(data['shifts'][0]['on_shift']);self.assertTrue(data['shifts'][0]['paused'])
        self.assertAlmostEqual(data['shifts'][0]['active_seconds'],3000,delta=2)
        self.assertNotIn('PRIVATE',json.dumps(data))
        self.assertEqual(len(data['absences']),1)

    async def test_v2_language_and_copyable_id_sources(self):
        await store.correct(GID,UID,{'id':'42','name':'Police'},ADMIN)
        data=await service.facts(self.guild,self.member,self.config,target=self.member)
        for language,expected,excluded in [('en','Member','Mitglied'),('de','Mitglied','Member')]:
            with patch.dict(guild_locale._languages,{GID:language}):
                view=views.card(GID,data)
                raw=json.dumps(view.to_components(),ensure_ascii=False)
                self.assertIn(expected,raw);self.assertNotIn(excluded,raw)
                self.assertIn('`42`',raw);self.assertIn('roblox.com/users/42/profile',raw)
                self.assertLess(len(raw),10000);view.stop()

    async def test_privacy_export_erase_and_no_reimport(self):
        from utils import privacy_erasure
        await store.replace_message(GID,CID,MID,time.time(),claim=(UID,'42','Police'),knowledge=(UID,'A rule'),events=[dict(kind='Vehicle',action='Spawn',actor_roblox='42',actor_name='Police')])
        real_export=privacy_erasure._export_rows;real_connect=privacy_erasure._connect
        def export(path,*args):return real_export(store.DB_PATH if path=='db/rp_assistant.db' else path,*args)
        def connect(path=None):return real_connect(store.DB_PATH if path=='db/rp_assistant.db' else path)
        original_isfile=os.path.isfile
        with patch.object(privacy_erasure,'_export_rows',side_effect=export),patch.object(privacy_erasure,'_connect',side_effect=connect),patch.object(privacy_erasure.os.path,'isfile',side_effect=lambda p:True if p=='db/rp_assistant.db' else original_isfile(p)):
            exported=await asyncio.to_thread(privacy_erasure._rp_export,str(UID))
            self.assertEqual(len(exported['events']),1)
            self.assertGreater(await asyncio.to_thread(privacy_erasure._erase_rp,str(UID)),0)
        self.assertEqual((await store.rows(GID,'rp_profiles'))['total'],0)
        self.assertEqual((await store.rows(GID,'rp_knowledge'))['total'],0)
        self.assertEqual((await store.rows(GID,'rp_events'))['total'],0)
        await store.replace_message(GID,CID,MID+1,time.time(),claim=(UID,'42','Police'))
        self.assertEqual((await store.rows(GID,'rp_profiles'))['total'],0)

    async def test_deleting_latest_claim_restores_surviving_source(self):
        await store.replace_message(GID,CID,MID,time.time()-10,claim=(UID,'42','Police'))
        await store.replace_message(GID,CID,MID+1,time.time(),claim=(UID,'99','Player'))
        await store.replace_message(GID,CID,MID+1,time.time())
        profile=(await store.rows(GID,'rp_profiles'))['items'][0]
        self.assertEqual((profile['roblox_id'],profile['status']),('42','self_reported'))

    async def test_invalid_username_is_skipped_not_an_infinite_history_retry(self):
        msg=self.message(content='NotARealUser',bot=False)
        source=self.config['sources'][0]|{'kind':'control'}
        with patch.object(service,'resolve',AsyncMock(side_effect=service.RPError('roblox_missing'))):
            self.assertEqual(await service.ingest(msg,source),'unresolved_profile')
        self.assertEqual((await store.rows(GID,'rp_profiles'))['total'],0)

    async def test_name_resolution_uses_only_official_api_and_canonical_identity(self):
        original=httpx.AsyncClient;calls=[]
        def handle(request):
            calls.append(request)
            if request.method=='POST':return httpx.Response(200,json={'data':[{'id':42,'name':'Canonical_Name'}]})
            return httpx.Response(200,json={'id':42,'name':'Renamed_User'})
        service._cache.clear()
        with patch.object(service.httpx,'AsyncClient',side_effect=lambda **kwargs:original(transport=httpx.MockTransport(handle),**kwargs)):
            self.assertEqual(await service.resolve({'name':'canonical_name'}),{'id':'42','name':'Canonical_Name'})
            self.assertEqual(await service.resolve({'id':'42'}),{'id':'42','name':'Renamed_User'})
        self.assertEqual([r.url.host for r in calls],['users.roblox.com','users.roblox.com'])
        self.assertEqual(calls[0].url.path,'/v1/usernames/users')
        self.assertFalse(any('authorization' in r.headers for r in calls))

    def test_calendar_periods_follow_berlin_and_reject_invalid_dates(self):
        from datetime import datetime
        from zoneinfo import ZoneInfo
        stamp=datetime(2026,10,23,12,tzinfo=ZoneInfo('Europe/Berlin')).timestamp()
        lower,upper=service.time_range('Was war gestern?',7,stamp)
        self.assertEqual(datetime.fromtimestamp(lower,ZoneInfo('Europe/Berlin')).day,22)
        self.assertEqual(datetime.fromtimestamp(upper,ZoneInfo('Europe/Berlin')).hour,0)
        for question in ('am 2030-01-01','am 31.02.2026','am 2020-01-01'):
            with self.assertRaisesRegex(service.RPError,'period'):service.time_range(question,7,stamp)

    async def test_foreign_shift_target_does_not_become_the_actor(self):
        await store.correct(GID,UID,{'id':'42','name':'Police'},ADMIN)
        await store.replace_message(GID,CID,MID,time.time()-10,events=[dict(kind='shift_start',action='Started',actor_roblox='42',actor_name='Police',target_roblox='',target_name='')])
        await store.replace_message(GID,CID,MID+1,time.time(),events=[dict(kind='shift_end',action='Ended',actor_roblox='99',actor_name='Player',target_roblox='42',target_name='Police')])
        data=await service.facts(self.guild,self.member,self.config,target=self.member,search='Roblox')
        self.assertTrue(data['external_shift']['on_shift'])
        self.assertEqual(len(data['events']),2)
        self.assertIn('sources_incomplete',data['warnings'])

    async def test_unrecognized_log_is_reported_without_invented_event(self):
        msg=self.message(embeds=[{'title':'Unknown','description':'Someone did something'}])
        self.assertEqual(await service.ingest(msg,self.config['sources'][0]),'log_format_unrecognized')
        self.assertEqual((await store.rows(GID,'rp_events'))['total'],0)

    async def test_questions_have_separate_bounded_queue_and_role_checks(self):
        msg=self.message(bot=False,content='Who is on shift?')
        msg.channel=self.channel;msg.author=self.member
        await self.cog.on_message(msg)
        self.assertEqual(self.cog.query_queue.qsize(),1)
        self.assertEqual(self.cog.queue.qsize(),0)
        await self.cog.on_message(msg)
        self.assertEqual(self.cog.query_queue.qsize(),1)
        self.member.roles=[]
        self.cog.queued_queries.clear();self.cog.enqueue_limits.clear()
        await self.cog.on_message(msg)
        self.assertEqual(self.cog.query_queue.qsize(),1)
        self.assertEqual(self.cog.query_queue.maxsize,4)

    async def test_source_permission_revoked_during_generation_discards_answer(self):
        async def generated(*args,**kwargs):
            self.source.permissions_for=lambda _:types.SimpleNamespace(view_channel=False,read_message_history=False)
            return 'This response must not be sent.'
        request={'kind':'summary','user':'','days':7,'search':''}
        with patch.object(service,'intent',AsyncMock(return_value=(request,False))),patch.object(service.ticket_ai,'generate_text',side_effect=generated):
            with self.assertRaisesRegex(service.RPError,'disabled'):await service.answer(self.guild,self.member,self.channel,'Who is active?',self.config)

    async def test_v2_respects_utf16_limits_for_emoji_heavy_content(self):
        view=views.card(GID,{'as_of':int(time.time()),'days':7,'events':[],'team':[]},'😀'*10000)
        displays=[child for item in view.children for child in item.children if isinstance(child,discord.ui.TextDisplay)]
        self.assertTrue(displays)
        self.assertTrue(all(len(d.content.encode('utf-16-le'))//2<=4000 for d in displays))
        self.assertLess(sum(len(d.content.encode('utf-16-le'))//2 for d in displays),8000)
        view.stop()

    async def test_german_ban_question_uses_action_type_not_a_literal_search(self):
        await store.replace_message(GID,CID,MID,time.time(),events=[dict(kind='Moderation action',action='Banned a player',actor_roblox='42',actor_name='Police'),dict(kind='Moderation action',action='Unbanned a player',actor_roblox='42',actor_name='Police')])
        data=await service.facts(self.guild,self.member,self.config,kind='events',search='gebannt bans',event_type='ban')
        self.assertEqual((data['event_count'],data['events'][0]['action']),(1,'Banned a player'))
        self.assertEqual(parser.action_text('Banned a player','de'),'Spieler gebannt')

    async def test_current_external_shift_is_not_inferred_from_filtered_start_only(self):
        await store.correct(GID,UID,{'id':'42','name':'Police'},ADMIN)
        await store.replace_message(GID,CID,MID,time.time()-10,events=[dict(kind='shift_start',action='Started',actor_roblox='42',actor_name='Police')])
        await store.replace_message(GID,CID,MID+1,time.time(),events=[dict(kind='shift_end',action='Ended',actor_roblox='42',actor_name='Police')])
        data=await service.facts(self.guild,self.member,self.config,target=self.member,event_type='shift_start')
        self.assertFalse(data['external_shift']['on_shift'])
        self.assertEqual(data['event_count'],1)

    def member_extra(self,uid,name):
        member=types.SimpleNamespace(id=uid,bot=False,name=name,display_name=name,roles=[self.role],guild=self.guild)
        self.guild.members.append(member)
        self.guild.get_member=lambda user_id:next((m for m in self.guild.members if m.id==user_id),None)
        return member

    def request(self,user='',target_type='auto',kind='profile'):
        return dict(user=user,target_type=target_type,kind=kind,days=7,search='',event_type='all')

    async def test_reverse_lookup_name_case_profile_link_and_id(self):
        await store.correct(GID,UID,{'id':'42','name':'Police'},ADMIN)
        for value in ('Police','pOlIcE','42','https://www.roblox.com/users/42/profile'):
            with self.subTest(value=value),patch.object(service,'resolve',AsyncMock()) as resolve:
                target,lookup=await service.query_target(self.guild,self.member,self.config,self.request(value,'roblox'),QID)
                self.assertEqual(target.id,UID);self.assertEqual(lookup['via'],'roblox')
                self.assertFalse(lookup['approximate']);resolve.assert_not_awaited()

    async def test_reverse_full_ai_question_returns_discord_card_and_data(self):
        await store.correct(GID,UID,{'id':'42','name':'Police'},ADMIN)
        question='WEM gehrt PoLiCe? wer steckt dahinter'
        raw=json.dumps(self.request('PoLiCe','roblox'))
        with patch.object(service.ticket_ai,'generate_text',AsyncMock(return_value=raw)) as provider:
            data,explanation,degraded=await service.answer(self.guild,self.member,self.channel,question,self.config)
        self.assertEqual(data['profile']['user_id'],str(UID));self.assertFalse(degraded)
        self.assertIn(question,provider.await_args.args[0])
        view=views.card(GID,data,explanation,degraded);payload=json.dumps(view.to_components(),ensure_ascii=False);view.stop()
        self.assertIn('Stored Discord association',payload);self.assertIn('`'+str(UID)+'`',payload)
        self.assertIn('ownership unverified',payload)
        self.assertEqual((await store.rows(GID,'rp_profiles'))['total'],1)

    async def test_short_discord_mention_overrides_wrong_model_namespace(self):
        question='<@'+str(UID)+'>: wer ist das?'
        raw=json.dumps(self.request('Invented','roblox'))
        with patch.object(service.ticket_ai,'generate_text',AsyncMock(return_value=raw)):
            request,degraded=await service.intent(GID,question)
            self.assertEqual((request['user'],request['target_type']),(str(UID),'discord'))
            self.assertFalse(degraded)
            data,_,_=await service.answer(self.guild,self.member,self.channel,question,self.config)
        self.assertEqual(data['profile']['user_id'],str(UID))

    async def test_unique_discord_transposition_is_marked_approximate(self):
        await store.correct(GID,UID,{'id':'42','name':'Police'},ADMIN)
        with patch.object(service,'resolve',AsyncMock()) as external:
            target,lookup=await service.query_target(self.guild,self.member,self.config,self.request('Pual'),QID)
        self.assertEqual(target.id,UID);self.assertTrue(lookup['approximate']);external.assert_not_awaited()
        data=await service.facts(self.guild,self.member,self.config,target=target);data['lookup']=lookup
        view=views.card(GID,data);self.assertIn('similar name',json.dumps(view.to_components()));view.stop()

    async def test_roblox_typo_is_marked_and_competing_near_matches_are_rejected(self):
        await store.correct(GID,UID,{'id':'42','name':'Police'},ADMIN)
        request=self.request('Polcie','roblox')
        with patch.object(service,'resolve',AsyncMock(side_effect=service.RPError('roblox_missing'))):
            target,lookup=await service.query_target(self.guild,self.member,self.config,request,QID)
            self.assertEqual(target.id,UID);self.assertTrue(lookup['approximate'])
            self.member_extra(ADMIN,'Other')
            await store.correct(GID,ADMIN,{'id':'99','name':'Polciee'},ADMIN)
            with self.assertRaisesRegex(service.RPError,'ambiguous'):await service.query_target(self.guild,self.member,self.config,request,QID)

    async def test_exact_other_real_roblox_account_is_never_assigned_as_a_typo(self):
        await store.correct(GID,UID,{'id':'42','name':'Police'},ADMIN)
        with patch.object(service,'resolve',AsyncMock(return_value={'id':'99','name':'Policee'})):
            with self.assertRaisesRegex(service.RPError,'unlinked'):
                await service.query_target(self.guild,self.member,self.config,self.request('Policee','roblox'),QID)

    async def test_discord_and_roblox_same_name_require_namespace_when_owners_differ(self):
        self.member.name=self.member.display_name='Police'
        self.member_extra(ADMIN,'Owner')
        await store.correct(GID,ADMIN,{'id':'42','name':'Police'},ADMIN)
        with self.assertRaisesRegex(service.RPError,'ambiguous'):
            await service.query_target(self.guild,self.member,self.config,self.request('Police'),QID)
        target,_=await service.query_target(self.guild,self.member,self.config,self.request('Police','roblox'),QID)
        self.assertEqual(target.id,ADMIN)
        target,_=await service.query_target(self.guild,self.member,self.config,self.request('Police','discord'),QID)
        self.assertEqual(target.id,UID)

    async def test_reverse_lookup_excludes_other_guild_and_unreadable_source(self):
        await store.correct(OTHER,UID,{'id':'42','name':'Police'},ADMIN)
        with self.assertRaisesRegex(service.RPError,'unlinked'):
            await service.query_target(self.guild,self.member,self.config,self.request('Police','roblox'),QID)
        await store.replace_message(GID,CID,MID,time.time(),claim=(UID,'42','Police'))
        self.source.permissions_for=lambda _:types.SimpleNamespace(view_channel=False,read_message_history=False)
        with self.assertRaisesRegex(service.RPError,'unlinked'):
            await service.query_target(self.guild,self.member,self.config,self.request('42','roblox'),QID)

    async def test_reverse_conflicts_and_removed_links_never_claim_an_owner(self):
        await store.replace_message(GID,CID,MID,time.time(),claim=(UID,'42','Police'))
        await store.replace_message(GID,CID,MID+1,time.time(),claim=(ADMIN,'42','Police'))
        with self.assertRaisesRegex(service.RPError,'identity_conflict'):
            await service.query_target(self.guild,self.member,self.config,self.request('42','roblox'),QID)
        await store.forget(GID,UID,ADMIN);await store.forget(GID,ADMIN,ADMIN)
        with self.assertRaisesRegex(service.RPError,'unlinked'):
            await service.query_target(self.guild,self.member,self.config,self.request('42','roblox'),QID)

    async def test_canonical_rename_resolves_through_stable_roblox_id(self):
        await store.correct(GID,UID,{'id':'42','name':'OldName'},ADMIN)
        with patch.object(service,'resolve',AsyncMock(return_value={'id':'42','name':'NewName'})):
            target,lookup=await service.query_target(self.guild,self.member,self.config,self.request('NewName','roblox'),QID)
        self.assertEqual(target.id,UID);self.assertEqual(lookup['canonical_name'],'NewName')
        self.assertFalse(lookup['approximate'])

    async def test_followup_reference_is_short_lived_and_scoped_to_sender_and_channel(self):
        service._last_targets[(GID,UID,QID)]=(time.monotonic()+300,UID)
        request=self.request('',target_type='previous',kind='shifts')
        target,_=await service.query_target(self.guild,self.member,self.config,request,QID)
        self.assertEqual(target.id,UID)
        with self.assertRaisesRegex(service.RPError,'ambiguous'):
            await service.query_target(self.guild,self.member,self.config,request,QID+1)
        other=self.member_extra(ADMIN,'Other')
        with self.assertRaisesRegex(service.RPError,'ambiguous'):
            await service.query_target(self.guild,other,self.config,request,QID)
        service._last_targets[(GID,UID,QID)]=(time.monotonic()-1,UID)
        with self.assertRaisesRegex(service.RPError,'ambiguous'):
            await service.query_target(self.guild,self.member,self.config,request,QID)

    async def test_ai_grounding_rejects_invented_subject_substrings_and_context(self):
        for question,raw in [('Who is Pauline?',self.request('Paul')),('Who is active?',self.request('',target_type='previous')),('Who is active?',self.request('',target_type='self'))]:
            with self.subTest(question=question,raw=raw),patch.object(service.ticket_ai,'generate_text',AsyncMock(return_value=json.dumps(raw))):
                _,degraded=await service.intent(GID,question)
                self.assertTrue(degraded)

    async def test_knowledge_uses_relevance_and_scopes_before_result_limit(self):
        knowledge=self.config|{'sources':[self.config['sources'][0]|{'kind':'knowledge'}]}
        await store.replace_message(GID,CID,MID,time.time()-100,knowledge=(UID,'Roblox rules for team members'))
        await store.replace_message(GID,CID,MID+1,time.time(),knowledge=(UID,'Roblox vehicles are red'))
        await store.replace_message(OTHER,CID,MID+2,time.time(),knowledge=(UID,'Roblox rules PRIVATE FOREIGN'))
        await store.replace_message(GID,CID+100,MID+3,time.time(),knowledge=(UID,'Roblox rules PRIVATE CHANNEL'))
        data=await service.facts(self.guild,self.member,knowledge,kind='knowledge',search='Roblox rules')
        self.assertEqual(data['knowledge'][0]['message_id'],str(MID))
        self.assertNotIn('PRIVATE',json.dumps(data))
        data=await service.facts(self.guild,self.member,knowledge,kind='knowledge',search='')
        self.assertEqual(len(data['knowledge']),2)

    async def test_greeting_is_understood_without_dumping_private_roster(self):
        raw=json.dumps(self.request('',kind='help'))
        with patch.object(service.ticket_ai,'generate_text',AsyncMock(side_effect=[raw,'Hello! Ask me about RP profiles or server knowledge.'])),patch.object(service,'facts',AsyncMock()) as facts:
            data,answer,_=await service.answer(self.guild,self.member,self.channel,'Hallo',self.config)
        facts.assert_not_awaited();self.assertEqual(data['kind'],'help');self.assertEqual(data['team'],[])
        view=views.card(GID,data,answer);payload=json.dumps(view.to_components());view.stop()
        self.assertNotIn(str(UID),payload);self.assertNotIn('On shift',payload)

    async def test_replaced_mapping_during_ai_generation_discards_old_owner_response(self):
        await store.correct(GID,UID,{'id':'42','name':'Police'},ADMIN)
        async def generated(*args,**kwargs):
            await store.correct(GID,UID,{'id':'99','name':'Player'},ADMIN)
            return 'Old association must not be sent.'
        with patch.object(service,'intent',AsyncMock(return_value=(self.request('Police','roblox','summary'),False))),patch.object(service.ticket_ai,'generate_text',side_effect=generated):
            with self.assertRaisesRegex(service.RPError,'association_changed'):
                await service.answer(self.guild,self.member,self.channel,'Who is Police?',self.config)

    async def test_numeric_username_cache_is_distinct_from_roblox_id_cache(self):
        original=httpx.AsyncClient;requests=[]
        def handle(request):
            requests.append(request)
            return httpx.Response(200,json={'data':[{'id':99,'name':'4242'}]} if request.method=='POST' else {'id':4242,'name':'Different'})
        with patch.object(service.httpx,'AsyncClient',side_effect=lambda **kwargs:original(transport=httpx.MockTransport(handle),**kwargs)):
            a=await service.resolve({'name':'4242'});b=await service.resolve({'id':'4242'})
        self.assertEqual((a['id'],b['id']),('99','4242'));self.assertEqual(len(requests),2)

    async def test_repeated_question_has_a_throttled_notice_instead_of_silent_drop(self):
        message=self.message(content='Who is Paul?',bot=False)
        message.channel=self.channel;message.author=self.member
        await self.cog.on_message(message)
        await self.cog.on_message(message)
        await self.cog.on_message(message)
        self.assertEqual(self.cog.query_queue.qsize(),1)
        self.assertEqual(message.reply.await_count,1)
        view=message.reply.await_args.kwargs['view']
        self.assertIn('Please wait',json.dumps(view.to_components()));view.stop()

    async def test_full_message_is_sent_to_ai_and_self_lookup_remains_explicit(self):
        question='Warum '+('RP information '*180)+' wem gehört Police?'
        with patch.object(service.ticket_ai,'generate_text',AsyncMock(return_value=json.dumps(self.request('Police','roblox')))) as provider:
            request,degraded=await service.intent(GID,question)
        self.assertFalse(degraded);self.assertIn(question,provider.await_args.args[0])
        with patch.object(service.ticket_ai,'generate_text',AsyncMock(return_value=json.dumps(self.request('',target_type='self')))):
            request,_=await service.intent(GID,'Wer bin ich?')
        target,_=await service.query_target(self.guild,self.member,self.config,request,QID)
        self.assertEqual(target.id,UID)

    async def test_explicit_profile_url_is_not_confused_with_numeric_username(self):
        self.member_extra(ADMIN,'Other')
        await store.correct(GID,UID,{'id':'99','name':'4242'},ADMIN)
        await store.correct(GID,ADMIN,{'id':'4242','name':'Different'},ADMIN)
        target,_=await service.query_target(self.guild,self.member,self.config,self.request('https://www.roblox.com/users/4242/profile','roblox'),QID)
        self.assertEqual(target.id,ADMIN)
        with self.assertRaisesRegex(service.RPError,'ambiguous'):
            await service.query_target(self.guild,self.member,self.config,self.request('4242','roblox'),QID)

    async def test_wem_gehoert_der_uses_own_recent_context(self):
        service._last_targets[(GID,UID,QID)]=(time.monotonic()+300,UID)
        raw=json.dumps(self.request('',target_type='previous'))
        with patch.object(service.ticket_ai,'generate_text',AsyncMock(return_value=raw)):
            request,degraded=await service.intent(GID,'wem gehört der?')
        self.assertFalse(degraded)
        target,_=await service.query_target(self.guild,self.member,self.config,request,QID)
        self.assertEqual(target.id,UID)

    async def test_discord_delivery_of_reverse_lookup_uses_v2_reply(self):
        from contextlib import asynccontextmanager
        @asynccontextmanager
        async def typing():yield
        self.channel.typing=typing
        await store.correct(GID,UID,{'id':'42','name':'Police'},ADMIN)
        message=self.message(content='Wem gehört Police?',bot=False)
        message.channel=self.channel;message.author=self.member
        with patch.object(service.ticket_ai,'generate_text',AsyncMock(return_value=json.dumps(self.request('Police','roblox')))):
            await self.cog.query(message,self.config)
        self.assertEqual(message.reply.await_count,1)
        view=message.reply.await_args.kwargs['view'];payload=json.dumps(view.to_components());view.stop()
        self.assertIn('Stored Discord association',payload)
        self.assertIn(str(UID),payload)
        self.assertFalse(message.reply.await_args.kwargs['mention_author'])

    async def test_association_removed_before_delivery_only_sends_changed_notice(self):
        from contextlib import asynccontextmanager
        @asynccontextmanager
        async def typing():yield
        self.channel.typing=typing
        await store.correct(GID,UID,{'id':'42','name':'Police'},ADMIN)
        _,lookup=await service.query_target(self.guild,self.member,self.config,self.request('Police','roblox'),QID)
        data=await service.facts(self.guild,self.member,self.config,target=self.member);data['lookup']=lookup
        original_load=self.cog.load
        async def load(gid):
            await store.forget(gid,UID,ADMIN)
            return await original_load(gid)
        self.cog.load=load
        message=self.message(content='Wem gehört Police?',bot=False)
        message.channel=self.channel;message.author=self.member
        with patch.object(service,'answer',AsyncMock(return_value=(data,'Old private facts',False))):await self.cog.query(message,self.config)
        self.assertEqual(message.reply.await_count,1)
        view=message.reply.await_args.kwargs['view'];payload=json.dumps(view.to_components());view.stop()
        self.assertIn('association changed',payload)
        self.assertNotIn('Old private facts',payload);self.assertNotIn(str(UID),payload)

if __name__=='__main__':unittest.main()
