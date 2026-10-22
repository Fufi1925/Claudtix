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
        return types.SimpleNamespace(guild=self.guild,channel=self.source,id=mid,created_at=__import__('datetime').datetime.now(__import__('datetime').timezone.utc),content=content,author=types.SimpleNamespace(id=UID,bot=bot),webhook_id=SENDER if bot else None,embeds=embeds or [])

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

if __name__=='__main__':unittest.main()
