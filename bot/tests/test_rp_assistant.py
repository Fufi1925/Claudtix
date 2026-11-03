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
from utils import rp_store as store,rp_parser as parser,rp_assistant as service,rp_views as views,rp_scan,guild_locale,application_emojis
from cogs.commands.rp_assistant import RPAssistant

GUILD_MODULE_IS_ENABLED=service.guild_modules.is_enabled

GID=1558791919444697191;OTHER=1562053460227137537;UID=1033826242270609449;ADMIN=1303627964734246944
CID=1562841979165876295;QID=CID+1;RID=CID+2;MID=CID+3;SENDER=CID+4

def embed(kind='Moderation action',author='[Police](https://www.roblox.com/users/42/profile)',target='[Player](https://www.roblox.com/users/99/profile)',action='Banned a player'):
    return {'title':kind,'fields':[{'name':'Target','value':target},{'name':'Author','value':author},{'name':'Action','value':action}]}

def real_permissions_fixture(*,outsider=False,complete=True):
    from discord.state import ConnectionState
    state=ConnectionState(dispatch=lambda *a:None,handlers={},hooks={},http=Mock(),intents=discord.Intents.all())
    bot_id=ADMIN+10;rank_id=RID+10
    state.user=discord.ClientUser(state=state,data={'id':str(bot_id),'username':'fixture-bot','discriminator':'0','avatar':None,'bot':True})
    def user(uid,bot=False):return {'id':str(uid),'username':'fixture','discriminator':'0','avatar':None,'bot':bot}
    members=[{'user':user(bot_id,True),'roles':[str(RID+20)],'flags':0}, {'user':user(UID),'roles':[str(RID),str(rank_id)],'flags':0}]
    if outsider:members.append({'user':user(UID+1),'roles':[str(rank_id)],'flags':0})
    permissions=discord.Permissions(view_channel=True,read_message_history=True,send_messages=True,embed_links=True)
    def channel(cid):return {'id':str(cid),'name':'questions' if cid==QID else 'logs','type':0,'position':0,'permission_overwrites':[
        {'id':str(GID),'type':0,'allow':'0','deny':str(discord.Permissions(view_channel=True).value)},
        {'id':str(rank_id),'type':0,'allow':str(discord.Permissions(view_channel=True).value),'deny':'0'}]}
    guild=discord.Guild(state=state,data={'id':str(GID),'name':'fixture','owner_id':str(ADMIN),'member_count':len(members)+(0 if complete else 1),
        'roles':[{'id':str(GID),'name':'@everyone','permissions':str(permissions.value)},
                 {'id':str(RID),'name':'Team','permissions':'0'},
                 {'id':str(rank_id),'name':'Support rank','permissions':'0'},
                 {'id':str(RID+20),'name':'Bot','permissions':'8'}],
        'members':members,'channels':[channel(CID),channel(QID)]})
    state._add_guild(guild)
    return guild

class RPTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup)
        self.enterContext(patch.object(store,'DB_PATH',self.temp.name+'/rp.db'))
        service._last_targets.clear()
        service._cache.clear()
        service._log_retry.clear()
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
        self.bot=types.SimpleNamespace(user=types.SimpleNamespace(id=123),get_guild=lambda gid:self.guild if gid==GID else None,intents=types.SimpleNamespace(message_content=True),get_context=AsyncMock(return_value=types.SimpleNamespace(valid=False)),add_dynamic_items=Mock(),remove_dynamic_items=Mock())
        self.cog=RPAssistant(self.bot);self.cog.owns=lambda gid:gid==GID;self.cog.configs[GID]=self.config
        async def stop_workers():
            jobs=list(self.cog.scan_jobs.values())+self.cog.workers
            self.cog.cog_unload()
            await asyncio.gather(*jobs,return_exceptions=True)
        self.addAsyncCleanup(stop_workers)
        self.bot.get_cog=lambda name:self.cog if name=='RPAssistant' else None
        app=FastAPI();app.include_router(routes.router,prefix='/rp-assistant');app.dependency_overrides[get_bot]=lambda:self.bot
        self.client=httpx.AsyncClient(transport=httpx.ASGITransport(app=app),base_url='http://test',headers={'x-firewall-actor':str(ADMIN)})
        self.addAsyncCleanup(self.client.aclose)

    def message(self,mid=MID,content='',bot=True,embeds=None):
        return types.SimpleNamespace(guild=self.guild,channel=self.source,id=mid,created_at=__import__('datetime').datetime.now(__import__('datetime').timezone.utc),content=content,author=types.SimpleNamespace(id=UID,bot=bot),webhook_id=SENDER if bot else None,embeds=embeds or [],reply=AsyncMock())

    async def test_scan_start_progress_and_pause_do_not_wait_for_history_batch(self):
        entered=asyncio.Event();release=asyncio.Event()
        async def history(**kwargs):
            if not isinstance(kwargs['after'],discord.Object) or kwargs['after'].id<MID:
                yield self.message(MID)
            entered.set()
            await release.wait()
            yield self.message(MID+1)
        self.source.history=history
        with patch.object(service,'ingest',AsyncMock(return_value=None)):
            response=await asyncio.wait_for(self.client.post(f'/rp-assistant/{GID}/scan',json={'action':'start'}),2)
            self.assertEqual(response.status_code,200,response.text)
            await asyncio.wait_for(entered.wait(),2)
            response=await self.client.get(f'/rp-assistant/{GID}?section=scan')
            self.assertEqual(response.json()['records'],{'items':[],'total':0})
            self.assertEqual(response.json()['scan']['processed_messages'],1)
            self.assertEqual(response.json()['scan']['state'],'running')
            old=await store.cursor(GID,CID)
            response=await asyncio.wait_for(self.client.post(f'/rp-assistant/{GID}/scan',json={'action':'pause'}),2)
            self.assertEqual(response.status_code,200,response.text)
            self.assertEqual((await store.cursor(GID,CID))['state'],'paused')
            self.assertNotIn(GID,self.cog.scan_jobs)
            release.set()
            await self.cog.control_scan(GID,'resume')
            await self.cog.scan_jobs[GID]
        cursor=await store.cursor(GID,CID)
        self.assertEqual((cursor['count'],cursor['state']),(2,'synced'))
        self.assertEqual(cursor['target_id'],old['target_id'])
        self.assertEqual(cursor['scan_id'],old['scan_id'])
        response=await self.client.get(f'/rp-assistant/{GID}?section=scan')
        self.assertEqual(response.json()['scan']['completed_sources'],2)
        self.assertEqual(response.json()['scan']['state'],'complete')

    async def test_fixed_scan_window_finishes_with_multiple_pages_and_new_live_messages(self):
        calls=[]
        messages=[self.message(MID+i) for i in range(150)]
        async def history(**kwargs):
            calls.append(kwargs)
            after=kwargs['after'].id if isinstance(kwargs['after'],discord.Object) else 0
            for message in [*messages,self.message(kwargs['before'].id+1000)]:
                if after<message.id<kwargs['before'].id:
                    yield message
                    if sum(after<m.id<=message.id for m in messages)>=kwargs['limit']:break
        self.source.history=history
        with patch.object(service,'ingest',AsyncMock(return_value=None)):
            await self.cog.control_scan(GID,'start')
            await self.cog.scan_jobs[GID]
            self.assertEqual((await store.cursor(GID,CID))['count'],100)
            await self.cog.kick_scan(GID)
            await self.cog.scan_jobs[GID]
        cursor=await store.cursor(GID,CID)
        self.assertEqual((cursor['count'],cursor['pages'],cursor['state']),(150,2,'synced'))
        self.assertGreater(cursor['finished_at'],0)
        self.assertEqual(calls[0]['before'].id,calls[1]['before'].id)
        self.assertEqual(calls[1]['after'].id,MID+99)

    async def test_scan_restart_preserves_knowledge_and_resume_recovers_after_cog_restart(self):
        async def history(**kwargs):
            yield self.message(MID)
        self.source.history=history
        await store.replace_message(GID,CID,MID,time.time(),knowledge=(UID,'retained knowledge'))
        await rp_scan.prepare(GID,self.config,'start')
        await store.checkpoint(GID,CID,state='running',last_id=str(MID),count=7)
        before=await store.cursor(GID,CID)
        with patch.object(self.cog.maintain,'start'):
            await self.cog.cog_load()
        recovered=await store.cursor(GID,CID)
        self.assertEqual((recovered['state'],recovered['last_id'],recovered['count']),('queued',str(MID),7))
        self.assertEqual(recovered['scan_id'],before['scan_id'])
        with patch.object(service,'ingest',AsyncMock(return_value=None)):
            await self.cog.control_scan(GID,'restart')
            await self.cog.scan_jobs[GID]
        self.assertEqual((await store.cursor(GID,CID))['count'],1)
        self.assertNotEqual((await store.cursor(GID,CID))['scan_id'],before['scan_id'])
        self.assertEqual((await store.rows(GID,'rp_knowledge'))['total'],1)

    async def test_scan_retries_preserve_progress_and_back_off(self):
        async def history(**kwargs):
            yield self.message(MID)
            raise TimeoutError('PRIVATE provider error')
        self.source.history=history
        with patch.object(service,'ingest',AsyncMock(return_value=None)):
            await self.cog.control_scan(GID,'start')
            await self.cog.scan_jobs[GID]
        cursor=await store.cursor(GID,CID)
        self.assertEqual((cursor['count'],cursor['state'],cursor['error']),(1,'retry','TimeoutError'))
        self.assertGreater(cursor['retry_at'],time.time())
        await self.cog.kick_scan(GID)
        self.assertNotIn(GID,self.cog.scan_jobs)
        response=await self.client.get(f'/rp-assistant/{GID}?section=scan')
        self.assertEqual(response.json()['scan']['failed_sources'],1)
        self.assertNotIn('PRIVATE',response.text)

    async def test_scan_cannot_start_when_disabled_or_source_inaccessible(self):
        with patch.object(service,'premium',return_value=False):
            self.assertEqual((await self.client.post(f'/rp-assistant/{GID}/scan',json={'action':'start'})).status_code,403)
        with patch.object(self.cog,'owns',return_value=False):
            self.assertEqual((await self.client.post(f'/rp-assistant/{GID}/scan',json={'action':'start'})).status_code,503)
        for config in (self.config|{'enabled':False},):
            await store.save(GID,config,ADMIN)
            self.assertEqual((await self.client.post(f'/rp-assistant/{GID}/scan',json={'action':'start'})).status_code,400)
        await store.save(GID,self.config,ADMIN)
        self.source.permissions_for=lambda _:types.SimpleNamespace(view_channel=False,read_message_history=False)
        self.assertEqual((await self.client.post(f'/rp-assistant/{GID}/scan',json={'action':'start'})).status_code,400)
        overview=(await self.client.get(f'/rp-assistant/{GID}?section=scan')).json()
        self.assertFalse(overview['scan']['can_start'])
        self.assertEqual(overview['cursors'][0]['state'],'not_started')
        self.assertEqual(overview['scan']['total_sources'],2)

    async def test_scan_cursor_migration_preserves_existing_read_position(self):
        await store.cursor(GID,CID)
        await store.checkpoint(GID,CID,last_id=str(MID),count=42,state='paused')
        with sqlite3.connect(store.DB_PATH) as db:
            for column in ('scan_id','target_id','started_at','finished_at','pages','retry_at','failures'):
                db.execute('ALTER TABLE rp_cursors DROP COLUMN '+column)
        store._initialized.discard(store.DB_PATH)
        cursor=await store.cursor(GID,CID)
        self.assertEqual((cursor['last_id'],cursor['count'],cursor['state']),(str(MID),42,'paused'))
        self.assertEqual(cursor['pages'],0)
        self.assertIsNone(cursor['target_id'])

    async def test_pausing_one_server_does_not_block_another_servers_scan(self):
        other=types.SimpleNamespace(**vars(self.guild));other.id=OTHER
        self.bot.get_guild=lambda gid:self.guild if gid==GID else other if gid==OTHER else None
        self.cog.owns=lambda gid:gid in {GID,OTHER}
        await store.save(OTHER,self.config,ADMIN)
        entered=asyncio.Event();release=asyncio.Event();readers=0
        async def history(**kwargs):
            nonlocal readers
            readers+=1
            if readers==2:entered.set()
            await release.wait()
            if False:yield
        self.source.history=history
        await self.cog.control_scan(GID,'start')
        await self.cog.control_scan(OTHER,'start')
        await asyncio.wait_for(entered.wait(),2)
        other_job=self.cog.scan_jobs[OTHER]
        await asyncio.wait_for(self.cog.control_scan(GID,'pause'),2)
        self.assertFalse(other_job.done())
        self.assertEqual((await store.cursor(GID,CID))['state'],'paused')
        release.set();await other_job
        self.assertEqual((await store.cursor(OTHER,CID))['state'],'synced')

    def test_screenshot_fields_actor_target_and_actions(self):
        parsed=parser.parse_embed(embed())
        self.assertEqual((parsed['actor']['id'],parsed['target']['id'],parsed['action']),('42','99','Banned a player'))
        for title,action in [('Vehicle','Spawned admin vehicle'),('Package','Changed package option'),('Time change','Set time to 12:00'),('Time change','Locked time at 16:10')]:
            row=parser.parse_embed(embed(title,target='',action=action))
            self.assertEqual((row['kind'],row['action'],row['target']),(title,action,None))
        self.assertIsNone(parser.parse_embed({'title':'Moderator','description':'Paul banned Alex'}))
        self.assertIsNone(parser.parse_embed(embed(author='@unknown')))

    def test_no_url_host_or_username_guessing_and_secret_redaction(self):
        for value in ['https://roblox.com.evil/users/42/profile','https://evil.com/users/42/profile','Paul Alex','<@123456789012345678>','https://roblox.com/users/42.evil']:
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

    def test_real_discord_role_combinations_allow_protected_team_rank_and_source(self):
        guild=real_permissions_fixture()
        self.assertTrue(guild.chunked)
        channel=guild.get_channel(QID)
        self.assertFalse(channel.permissions_for(guild.get_role(RID)).view_channel)
        self.assertTrue(channel.permissions_for(guild.get_member(UID)).view_channel)
        self.assertTrue(service.protected_channel(guild,channel,self.config))
        self.assertEqual(service.readable_sources(guild,self.config,guild.get_member(UID)),self.config['sources'])
        service.authorize_query(guild.get_member(UID),channel,self.config)
        # Revoking the team role must close both the audience proof and queries.
        guild.get_member(UID)._roles=discord.utils.SnowflakeList([RID+10])
        self.assertFalse(service.protected_channel(guild,channel,self.config))
        with self.assertRaisesRegex(service.RPError,'team'):service.authorize_query(guild.get_member(UID),channel,self.config)

    def test_role_combination_never_trusts_partial_cache_or_outside_viewers(self):
        for options in ({'outsider':True},{'complete':False}):
            guild=real_permissions_fixture(**options)
            with self.subTest(options=options):
                problem=service.channel_problem(guild,guild.get_channel(QID),self.config)
                self.assertEqual(problem,('channel_role','Support rank'))
                self.assertFalse(service.protected_channel(guild,guild.get_channel(QID),self.config))
        guild=real_permissions_fixture(complete=False)
        self.assertEqual(service.readable_sources(guild,self.config),[])

    def test_uncached_direct_viewer_is_not_treated_as_protected(self):
        self.channel.overwrites={discord.Object(id=UID+55,type=discord.User):discord.PermissionOverwrite(view_channel=True)}
        self.assertEqual(service.channel_problem(self.guild,self.channel,self.config),('channel_unknown',''))
        self.assertFalse(service.protected_channel(self.guild,self.channel,self.config))

    def test_detailed_permission_messages_follow_guild_language(self):
        self.channel.permissions_for=lambda _:types.SimpleNamespace(view_channel=True,send_messages=True,embed_links=False)
        for language,label in (('de','Links einbetten'),('en','Embed Links')):
            with self.subTest(language=language),patch.dict(guild_locale._languages,{GID:language}):
                self.assertIn(label,service.problem_text(GID,service.channel_problem(self.guild,self.channel,self.config)))
                message=service.problem_text(GID,('source_access','logs'))
                self.assertIn('Quelle' if language=='de' else 'source',message)

    async def test_save_reports_actual_source_intent_and_bot_permission_failures(self):
        permissions=self.source.permissions_for
        with patch.object(routes.ticket_ai,'api_key_configured',return_value=True):
            self.source.permissions_for=lambda _:types.SimpleNamespace(view_channel=True,read_message_history=False)
            response=await self.client.put(f'/rp-assistant/{GID}',json=self.config)
            self.assertEqual(response.status_code,400)
            self.assertIn('source',response.json()['detail'])
            self.assertIn('logs',response.json()['detail'])
            self.source.permissions_for=permissions
            self.bot.intents.message_content=False
            response=await self.client.put(f'/rp-assistant/{GID}',json=self.config)
            self.assertIn('Message Content Intent',response.json()['detail'])
            self.bot.intents.message_content=True
            self.channel.permissions_for=lambda _:types.SimpleNamespace(view_channel=True,send_messages=True,embed_links=False)
            response=await self.client.put(f'/rp-assistant/{GID}',json=self.config)
            self.assertIn('Embed Links',response.json()['detail'])

    async def test_overview_reports_saved_channel_problem_and_disabled_draft_can_save(self):
        self.channel.permissions_for=lambda _:types.SimpleNamespace(view_channel=True,send_messages=True,embed_links=True)
        response=await self.client.get(f'/rp-assistant/{GID}')
        self.assertFalse(response.json()['channel_safe'])
        self.assertIn('Everyone',response.json()['channel_problem'])
        response=await self.client.put(f'/rp-assistant/{GID}',json=self.config|{'enabled':False})
        self.assertEqual(response.status_code,200)

    async def test_module_switch_uses_rp_owner_and_premium_authorization(self):
        from api.routes import guilds
        app=FastAPI();app.include_router(guilds.router,prefix='/guilds')
        app.dependency_overrides[get_bot]=lambda:self.bot
        with patch.object(service.guild_modules,'DB_PATH',self.temp.name+'/modules.db'),patch.object(service.guild_modules,'_loaded',False),patch.object(service.guild_modules,'_disabled',set()),patch.object(service.guild_modules,'is_enabled',GUILD_MODULE_IS_ENABLED),patch.object(service.feature_gates,'is_owner',side_effect=lambda uid:uid==UID):
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),base_url='http://test') as client:
                url=f'/guilds/{GID}/modules/rp-assistant'
                headers={'x-firewall-actor':str(UID)}
                for enabled in (False,True):
                    response=await client.patch(url,headers=headers,json={'enabled':enabled})
                    self.assertEqual(response.status_code,200,response.text)
                    self.assertEqual((await client.get(url,headers=headers)).json()['enabled'],enabled)
                with patch.object(service.feature_gates,'can_configure_premium_guild',return_value=False):
                    self.assertEqual((await client.patch(url,headers=headers,json={'enabled':True})).status_code,403)
                    self.assertEqual((await client.patch(url,headers=headers,json={'enabled':False})).status_code,200)
                self.assertEqual((await client.patch(url,headers={'x-firewall-actor':str(UID+1),'x-firewall-owner':'1'},json={'enabled':True})).status_code,403)

    async def test_api_nonpremium_only_returns_lock_no_sensitive_payload(self):
        with patch.object(service.feature_gates,'can_configure_premium_guild',return_value=False):
            value=await self.client.get(f'/rp-assistant/{GID}')
            self.assertEqual(value.json(),{'premium':False,'language':'en'})
            self.assertEqual((await self.client.put(f'/rp-assistant/{GID}',json=self.config)).status_code,403)
        response=await self.client.get(f'/rp-assistant/{GID}',headers={'x-firewall-actor':str(UID)})
        self.assertEqual(response.status_code,403)
        self.assertEqual((await self.client.get(f'/rp-assistant/{OTHER}')).status_code,404)

    async def test_configured_owner_can_read_save_and_scan_without_guild_membership(self):
        self.guild.get_member=lambda uid:None
        self.guild.fetch_member=AsyncMock(side_effect=RuntimeError('Membership lookup must not be needed'))
        with patch.object(service.feature_gates,'is_owner',side_effect=lambda uid:uid==UID),patch.object(routes.ticket_ai,'api_key_configured',return_value=True):
            headers={'x-firewall-actor':str(UID)}
            self.assertEqual((await self.client.get(f'/rp-assistant/{GID}',headers=headers)).status_code,200)
            response=await self.client.put(f'/rp-assistant/{GID}',headers=headers,json=self.config|{'actor':str(ADMIN)})
            self.assertEqual(response.status_code,200,response.text)
            response=await self.client.post(f'/rp-assistant/{GID}/scan',headers=headers,json={'action':'pause','actor':str(ADMIN)})
            self.assertEqual(response.status_code,200,response.text)
            self.assertEqual((await self.client.get(f'/rp-assistant/{OTHER}',headers=headers)).status_code,404)
        self.guild.fetch_member.assert_not_awaited()
        audit=(await store.rows(GID,'rp_audit'))['items']
        self.assertTrue(any(row['action']=='settings' and row['actor_id']==str(UID) for row in audit))
        self.assertTrue(any(row['action']=='scan_pause' and row['actor_id']==str(UID) for row in audit))

    async def test_configured_owner_still_requires_premium_and_safe_team_channel(self):
        headers={'x-firewall-actor':str(UID)}
        with patch.object(service.feature_gates,'is_owner',side_effect=lambda uid:uid==UID):
            with patch.object(service.feature_gates,'can_configure_premium_guild',return_value=False):
                response=await self.client.get(f'/rp-assistant/{GID}',headers=headers)
                self.assertEqual(response.json(),{'premium':False,'language':'en'})
                self.assertEqual((await self.client.put(f'/rp-assistant/{GID}',headers=headers,json=self.config)).status_code,403)
            self.channel.permissions_for=lambda _:types.SimpleNamespace(view_channel=True,send_messages=True,embed_links=True)
            with patch.object(routes.ticket_ai,'api_key_configured',return_value=True):
                self.assertEqual((await self.client.put(f'/rp-assistant/{GID}',headers=headers,json=self.config)).status_code,400)
            self.member.roles=[]
            with self.assertRaisesRegex(service.RPError,'team'):service.authorize_query(self.member,self.channel,self.config)

    async def test_browser_owner_flag_or_body_actor_cannot_grant_owner_access(self):
        with patch.object(service.feature_gates,'is_owner',side_effect=lambda uid:uid==ADMIN):
            headers={'x-firewall-actor':str(UID),'x-firewall-owner':'1'}
            response=await self.client.put(f'/rp-assistant/{GID}',headers=headers,json=self.config|{'actor':str(ADMIN)})
            self.assertEqual(response.status_code,403)
            self.assertEqual((await self.client.get(f'/rp-assistant/{GID}',headers={'x-firewall-actor':'invalid','x-firewall-owner':'1'})).status_code,401)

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

    def screenshot_submissions(self):
        return [
            ('Ciwansmk201','Ciwansmk201',''),
            ('dean132010','dean132010',''),
            ('maxpau37','maxpau37',''),
            ('Ali_baba3766399 @name\n\nAnzeige Name: Banane_nimtif','Ali_baba3766399','Banane_nimtif'),
            ('@Name: Prime_lven27\nAnzeigeName: PrimeVex','Prime_lven27','PrimeVex'),
            ('@Name: SchoasOrgel Anzeige\nName: Sevi','SchoasOrgel','Sevi'),
            ('@APXDR1P Anzeige name: OGHexx','APXDR1P','OGHexx'),
            ('# **@Name: Bettsy79**\n## **Anzeigename: Bettsy79**','Bettsy79','Bettsy79'),
            ('Name: Habibi2015000\nAnzeigename: RimuruTV','Habibi2015000','RimuruTV'),
            ('Name: btwichhassedich\nAnzeigename\nbtwichhassedich','btwichhassedich','btwichhassedich'),
            ('Name: 809tuan\nAnzeigename:809tuan','809tuan','809tuan'),
            ('Name: Stuli87\nAnzeige Auraagency','Stuli87','Auraagency'),
            ('Name: Tox1c_kp Anzeige: Brk47','Tox1c_kp','Brk47'),
        ]

    def test_control_parser_handles_screenshot_names_labels_linebreaks_and_markdown(self):
        for content,name,display in self.screenshot_submissions()+[
            ('@Paul','Paul',''),
            ('__Username: `Foo_bar`__\nDisplay Name = My Display','Foo_bar','My Display'),
            ('Anzeigename: Paul\nRoblox-Name: Paul_123','Paul_123','Paul'),
            ('Name: Roblox\nAnzeigename: Name','Roblox','Name'),
            ('[Profile](https://www.roblox.com/users/42/profile)\nAnzeigename: Paul','','Paul'),
        ]:
            with self.subTest(content=content):
                parsed=parser.control_submission(content)
                self.assertIsNotNone(parsed)
                self.assertEqual(parsed['name'],name or 'Profile')
                self.assertEqual(parsed['submitted_display_name'],display)

    def test_control_parser_rejects_display_only_mentions_multiple_names_and_freestyle(self):
        for content in ('Anzeigename: Paul','Anzeige Name: Paul','Display Name: Paul',
                        'Name: Paul\nName: Alex','Name: Paul Alex\nAnzeige: One',
                        'Name: Paul\nAnzeigename: One\nAnzeigename: Two',
                        'Name: <@123456789012345678>\nAnzeige: Paul',
                        'Name: Paul\nAnzeige: @everyone','Name: Paul\nAnzeige: https://evil.test',
                        'Please link Paul to me','Name: https://roblox.com.evil/users/42/profile',
                        'Name: Paul\nDisplay name:', 'token=private\nName: Paul'):
            with self.subTest(content=content):self.assertIsNone(parser.control_submission(content))

    async def test_screenshot_scan_resolves_username_only_and_keeps_canonical_and_submitted_display_names(self):
        source=self.config['sources'][0]|{'kind':'control'}
        examples=self.screenshot_submissions()
        lookup={name.casefold():(1000+i,name,display) for i,(_,name,display) in enumerate(examples)}
        original=httpx.AsyncClient;requests=[]
        def handle(request):
            requests.append(request)
            self.assertEqual(request.url.host,'users.roblox.com')
            self.assertEqual(request.url.path,'/v1/usernames/users')
            names=json.loads(request.content)['usernames']
            self.assertEqual(len(names),1)
            rid,name,_=lookup[names[0].casefold()]
            return httpx.Response(200,json={'data':[{'id':rid,'name':name,'displayName':'OfficialDisplay'+str(rid)}]})
        with patch.object(service.httpx,'AsyncClient',side_effect=lambda **kwargs:original(transport=httpx.MockTransport(handle),**kwargs)):
            for i,(content,_,_) in enumerate(examples):
                message=self.message(mid=MID+i,content=content,bot=False)
                message.author.id=UID+i
                await service.ingest(message,source)
        records=(await store.rows(GID,'rp_profiles'))['items']
        self.assertEqual(len(records),len(examples))
        self.assertEqual(len(requests),len(examples))
        for row in records:
            i=int(row['user_id'])-UID
            self.assertEqual(row['roblox_id'],str(1000+i))
            self.assertEqual(row['display_name'],'OfficialDisplay'+str(1000+i))
            self.assertEqual(row['submitted_display_name'],examples[i][2])
            self.assertEqual(row['status'],'self_reported')
            self.assertEqual(row['message_id'],str(MID+i))

    async def test_profile_display_metadata_survives_edits_deletion_fallback_and_manual_override(self):
        await store.replace_message(GID,CID,MID,time.time()-10,claim=(UID,'42','Police'),
            claim_display_name='Official One',claim_submitted_display_name='Submitted One')
        await store.replace_message(GID,CID,MID+1,time.time(),claim=(UID,'42','Police'),
            claim_display_name='Official Two',claim_submitted_display_name='Submitted Two')
        await store.replace_message(GID,CID,MID+1,time.time())
        row=(await store.rows(GID,'rp_profiles'))['items'][0]
        self.assertEqual((row['display_name'],row['submitted_display_name']),('Official One','Submitted One'))
        await store.correct(GID,UID,dict(id='42',name='Police',display_name='Manual Display'),ADMIN)
        await store.replace_message(GID,CID,MID+2,time.time(),claim=(UID,'42','Police'),claim_display_name='Ignored')
        row=(await store.rows(GID,'rp_profiles',query='Manual Display'))['items'][0]
        self.assertEqual(row['display_name'],'Manual Display')
        self.assertEqual(row['submitted_display_name'],'')

    async def test_live_source_messages_and_edits_update_the_same_discord_association(self):
        source=self.config['sources'][0]|{'kind':'control'}
        config=self.config|{'sources':[source]}
        await store.save(GID,config,ADMIN);self.cog.configs[GID]=config
        message=self.message(content='@Name: Police\nAnzeigename: Submitted Before',bot=False)
        worker=asyncio.create_task(self.cog.consume(self.cog.queue))
        try:
            with patch.object(service,'resolve',AsyncMock(return_value=dict(id='42',name='Police',display_name='Official'))):
                await self.cog.on_message(message)
                await asyncio.wait_for(self.cog.queue.join(),2)
                first=(await store.rows(GID,'rp_profiles'))['items'][0]
                self.assertEqual(first['submitted_display_name'],'Submitted Before')
                message.content='Name: Police\nAnzeigename: Submitted After'
                message.edited_at=__import__('datetime').datetime.now(__import__('datetime').timezone.utc)
                self.source.fetch_message=AsyncMock(return_value=message)
                await self.cog.on_raw_message_edit(types.SimpleNamespace(guild_id=GID,channel_id=CID,message_id=MID))
                await asyncio.wait_for(self.cog.queue.join(),2)
            records=await store.rows(GID,'rp_profiles')
            self.assertEqual(records['total'],1)
            self.assertEqual(records['items'][0]['user_id'],str(UID))
            self.assertEqual(records['items'][0]['submitted_display_name'],'Submitted After')
            self.assertEqual(records['items'][0]['display_name'],'Official')
        finally:
            worker.cancel();await asyncio.gather(worker,return_exceptions=True)

    async def test_updated_control_parser_rewinds_once_and_respects_paused_or_log_sources(self):
        await store.cursor(GID,CID)
        await store.checkpoint(GID,CID,last_id=str(MID),state='synced',count=300)
        cursor=await store.cursor(GID,CID,version=parser.CONTROL_VERSION)
        self.assertEqual((cursor['last_id'],cursor['count'],cursor['state']),(None,0,'queued'))
        await store.checkpoint(GID,CID,last_id=str(MID+1),state='paused',count=7)
        cursor=await store.cursor(GID,CID,version=parser.CONTROL_VERSION)
        self.assertEqual((cursor['last_id'],cursor['count'],cursor['state']),(str(MID+1),7,'paused'))
        cursor=await store.cursor(GID,CID,version=parser.CONTROL_VERSION+1)
        self.assertEqual((cursor['last_id'],cursor['count'],cursor['state']),(None,0,'paused'))
        await store.cursor(GID,CID+10)
        await store.checkpoint(GID,CID+10,last_id=str(MID),state='synced',count=99)
        cursor=await store.cursor(GID,CID+10)
        self.assertEqual((cursor['last_id'],cursor['count'],cursor['state']),(str(MID),99,'synced'))

    async def test_legacy_synced_control_source_is_re_read_by_actual_scan_batch(self):
        source=self.config['sources'][0]|{'kind':'control'}
        config=self.config|{'sources':[source]}
        await store.save(GID,config,ADMIN);self.cog.configs[GID]=config
        await store.cursor(GID,CID)
        await store.checkpoint(GID,CID,last_id=str(MID+100),state='synced',count=100)
        history_calls=[]
        async def history(**kwargs):
            history_calls.append(kwargs)
            yield self.message(content='Name: Police\nAnzeigename: Submitted',bot=False)
        self.source.history=history
        with patch.object(service,'resolve',AsyncMock(return_value=dict(id='42',name='Police',display_name='Official'))):
            await self.cog.batch(self.guild,config,source)
        self.assertIsInstance(history_calls[0]['after'],__import__('datetime').datetime)
        cursor=await store.cursor(GID,CID)
        self.assertEqual((cursor['last_id'],cursor['count'],cursor['state']),(str(MID),1,'synced'))
        self.assertEqual(cursor['parser_version'],parser.CONTROL_VERSION)
        self.assertEqual((await store.rows(GID,'rp_profiles'))['items'][0]['display_name'],'Official')

    async def test_ambiguous_control_input_does_not_search_the_display_name(self):
        source=self.config['sources'][0]|{'kind':'control'}
        with patch.object(service,'resolve',AsyncMock()) as resolve:
            warning=await service.ingest(self.message(content='Anzeigename: Paul',bot=False),source)
            resolve.assert_not_awaited()
        self.assertEqual(warning,'control_format_unrecognized')
        self.assertEqual((await store.rows(GID,'rp_profiles'))['total'],0)

    async def test_old_profile_and_cursor_schema_migrate_without_losing_associations(self):
        await store.replace_message(GID,CID,MID,time.time(),claim=(UID,'42','Police'))
        await store.cursor(GID,CID)
        await store.checkpoint(GID,CID,last_id=str(MID),count=15)
        with sqlite3.connect(store.DB_PATH) as db:
            for table in ('rp_profiles','rp_claims'):
                for column in ('display_name','submitted_display_name'):
                    db.execute(f'ALTER TABLE {table} DROP COLUMN {column}')
            db.execute('ALTER TABLE rp_cursors DROP COLUMN parser_version')
        store._initialized.discard(store.DB_PATH)
        row=(await store.rows(GID,'rp_profiles'))['items'][0]
        self.assertEqual((row['roblox_id'],row['display_name'],row['submitted_display_name']),('42','',''))
        self.assertEqual((await store.cursor(GID,CID))['last_id'],str(MID))

    async def test_public_display_name_refresh_and_localized_facts_card(self):
        await store.correct(GID,UID,dict(id='42',name='Police',display_name='Before'),ADMIN)
        with patch.object(service,'resolve',AsyncMock(return_value=dict(id='42',name='Renamed',display_name='After'))):
            await self.cog.refresh_profile(GID,self.guild,self.config)
        row=(await store.rows(GID,'rp_profiles'))['items'][0]
        self.assertEqual((row['name'],row['display_name']),('Renamed','After'))
        for lang in ('de','en'):
            with patch.dict(guild_locale._languages,{GID:lang}):
                view=views.card(GID,dict(profile=dict(user_id=str(UID),team=True,roblox=row|{'submitted_display_name':'Submitted'})))
                raw=json.dumps(view.to_components(),ensure_ascii=False)
                self.assertIn('After',raw);self.assertIn('Submitted',raw)
                self.assertIn('Roblox-Anzeigename' if lang=='de' else 'Roblox display name',raw)
                self.assertIn('https://www.roblox.com/users/42/profile',raw)
                view.stop()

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


    async def webhook_config(self):
        config=json.loads(json.dumps(self.config))
        config['sources'][0].update(sender_ids=[],sender_policy='channel_webhooks')
        await store.save(GID,config,ADMIN)
        self.config=config;self.cog.configs[GID]=config
        return config['sources'][0]

    async def test_channel_webhook_mode_saves_without_manual_sender_ids_and_rejects_invalid_modes(self):
        source=await self.webhook_config()
        with patch.object(routes.ticket_ai,'api_key_configured',return_value=True):
            response=await self.client.put(f'/rp-assistant/{GID}',json=self.config)
            self.assertEqual(response.status_code,200,response.text)
            source['kind']='knowledge'
            response=await self.client.put(f'/rp-assistant/{GID}',json=self.config)
            self.assertEqual(response.status_code,400)
            source['kind']='logs';source['sender_policy']='everyone'
            response=await self.client.put(f'/rp-assistant/{GID}',json=self.config)
            self.assertEqual(response.status_code,422)

    async def test_legacy_settings_save_keeps_existing_logs_and_read_position(self):
        await service.ingest(self.message(embeds=[embed()]),self.config['sources'][0])
        await store.cursor(GID,CID);await store.checkpoint(GID,CID,last_id=str(MID),count=1)
        with patch.object(routes.ticket_ai,'api_key_configured',return_value=True):
            response=await self.client.put(f'/rp-assistant/{GID}',json=self.config)
        self.assertEqual(response.status_code,200,response.text)
        self.assertEqual((await store.rows(GID,'rp_events'))['total'],1)
        self.assertEqual((await store.cursor(GID,CID))['last_id'],str(MID))
        self.assertNotIn('sender_policy',(await store.settings(GID))['sources'][0])

    async def test_all_eh_embeds_and_long_fields_survive_roblox_outage_and_message_replacement(self):
        source=await self.webhook_config()
        entries=[embed('Time change','jk','', 'Locked time at 17:58'),
                 embed('Time change','Police','', 'Set time to 14:00'),
                 embed('Vehicle','etienne123480','', 'Spawned admin vehicle'),
                 embed(author='Police',target='EliasPro2105')]
        # Unknown/new formats and supplementary fields must also be retained.
        entries.append({'title':'New game event','description':'Complete event description',
            'fields':[{'name':f'Extra {n}','value':'v'*700} for n in range(12)],
            'footer':{'text':'Game log'},'image':{'url':'https://example.com/event.png'}})
        msg=self.message(content='Game notification',embeds=entries)
        with patch.object(service,'resolve',AsyncMock(side_effect=service.RPError('roblox'))) as resolve:
            self.assertIsNone(await service.ingest(msg,source));resolve.assert_not_awaited()
        rows=(await store.rows(GID,'rp_events'))['items']
        self.assertEqual(len(rows),5)
        row=next(r for r in rows if r['kind']=='New game event')
        self.assertEqual(len(row['payload']['fields']),12)
        self.assertEqual(len(row['payload']['fields'][11]['value']),700)
        self.assertEqual(row['payload']['description'],'Complete event description')
        self.assertEqual(row['payload']['message_content'],'Game notification')
        self.assertEqual(next(r for r in rows if r['kind']=='Vehicle')['actor_name'],'etienne123480')
        msg.embeds=[embed(action='Unbanned a player')]
        await service.ingest(msg,source)
        self.assertEqual((await store.rows(GID,'rp_events'))['total'],1)
        await self.cog.on_raw_message_delete(types.SimpleNamespace(guild_id=GID,channel_id=CID,message_id=MID))
        self.assertEqual((await store.rows(GID,'rp_events'))['total'],0)

    async def test_channel_webhook_policy_excludes_humans_and_regular_bots(self):
        source=await self.webhook_config()
        for bot in (False,True):
            msg=self.message(bot=bot,embeds=[embed()]);msg.webhook_id=None
            await service.ingest(msg,source)
        self.assertEqual((await store.rows(GID,'rp_events'))['total'],0)
        msg=self.message(content='Server status changed');msg.webhook_id=SENDER+50
        await service.ingest(msg,source)
        row=(await store.rows(GID,'rp_events'))['items'][0]
        self.assertEqual(row['payload']['message_content'],'Server status changed')

    async def test_username_enrichment_is_deferred_batched_scoped_and_retryable(self):
        source=await self.webhook_config()
        await service.ingest(self.message(embeds=[embed(author='Police',target='Player')]),source)
        await store.replace_message(OTHER,CID,MID,time.time(),events=[dict(kind='Vehicle',action='Spawned admin vehicle',actor_name='Police')])
        await store.replace_message(GID,CID+999,MID,time.time(),events=[dict(kind='Vehicle',action='Spawned admin vehicle',actor_name='Police')])
        response=Mock();response.raise_for_status=Mock();response.json.return_value={'data':[
            {'requestedUsername':'pOlIcE','id':42,'name':'Police'}, {'requestedUsername':'Player','id':99,'name':'Player'},
            {'requestedUsername':'Intruder','id':123,'name':'Intruder'}]}
        with patch.object(service.httpx.AsyncClient,'post',AsyncMock(side_effect=httpx.ConnectError('offline'))):
            await service.enrich_log_names(self.guild,self.config)
        row=(await store.rows(GID,'rp_events'))['items'][0]
        self.assertEqual(row['actor_roblox'],'')
        service._log_retry.clear()
        with patch.object(service.httpx.AsyncClient,'post',AsyncMock(return_value=response)) as post:
            await service.enrich_log_names(self.guild,self.config)
        self.assertEqual(post.await_count,1)
        self.assertEqual(set(post.await_args.kwargs['json']['usernames']),{'Police','Player'})
        rows=(await store.rows(GID,'rp_events'))['items'];row=next(r for r in rows if r['channel_id']==str(CID))
        self.assertEqual((row['actor_roblox'],row['target_roblox']),('42','99'))
        self.assertEqual(next(r for r in rows if r['channel_id']!=str(CID))['actor_roblox'],'')
        self.assertEqual((await store.rows(OTHER,'rp_events'))['items'][0]['actor_roblox'],'')

    async def test_enrichment_does_not_update_removed_sources_after_external_io(self):
        source=await self.webhook_config()
        await service.ingest(self.message(embeds=[embed(author='Police')]),source)
        async def changed(*args,**kwargs):
            self.config['sources']=[];await store.save(GID,self.config,ADMIN)
            result=Mock();result.json.return_value={'data':[{'requestedUsername':'Police','id':42,'name':'Police'}]}
            return result
        with patch.object(service.httpx.AsyncClient,'post',AsyncMock(side_effect=changed)):
            await service.enrich_log_names(self.guild,json.loads(json.dumps(self.config)))
        self.assertEqual((await store.rows(GID,'rp_events'))['total'],0)

    async def test_unknown_roblox_mapping_never_matches_other_players_empty_event_ids(self):
        source=await self.webhook_config()
        await service.ingest(self.message(embeds=[embed(author='Police',target='Player')]),source)
        data=await service.facts(self.guild,self.member,self.config,target=self.member)
        self.assertEqual(data['events'],[])
        self.assertEqual(data['event_count'],0)

    async def test_webhook_history_and_live_ingestion_use_same_parser_and_upsert(self):
        source=await self.webhook_config()
        msg=self.message(embeds=[embed('Vehicle','Police','', 'Spawned admin vehicle')])
        async def history(**kwargs):yield msg
        self.source.history=history
        await self.cog.batch(self.guild,self.config,source)
        self.assertEqual((await store.cursor(GID,CID))['parser_version'],parser.LOG_VERSION)
        self.assertEqual((await store.rows(GID,'rp_events'))['total'],1)
        self.assertEqual((await store.rows(GID,'rp_events'))['items'][0]['actor_name'],'Police')
        await self.cog.on_message(msg)
        worker=asyncio.create_task(self.cog.consume(self.cog.queue))
        try:await asyncio.wait_for(self.cog.queue.join(),1)
        finally:worker.cancel();await asyncio.gather(worker,return_exceptions=True)
        self.assertEqual((await store.rows(GID,'rp_events'))['total'],1)

    async def test_webhook_sample_returns_full_fields_without_author_identity(self):
        await self.webhook_config()
        msg=self.message(embeds=[discord.Embed.from_dict({'title':'Package','fields':[{'name':str(i),'value':'x'*700} for i in range(12)]})])
        async def history(**kwargs):yield msg
        self.source.history=history
        response=await self.client.get(f'/rp-assistant/{GID}/sources/{CID}/sample')
        self.assertEqual(response.status_code,200,response.text)
        row=response.json()['samples'][0]
        self.assertIsNone(row['parsed']['actor']);self.assertEqual(len(row['fields']),12)
        self.assertEqual(len(row['fields'][-1]['value']),700)

    async def test_payload_migration_preserves_existing_game_events(self):
        async with store.connection() as db:
            await db.execute('DROP TABLE rp_events')
            await db.execute('CREATE TABLE rp_events(guild_id TEXT,channel_id TEXT,message_id TEXT,position INTEGER,kind TEXT,action TEXT,actor_roblox TEXT,target_roblox TEXT,actor_name TEXT,target_name TEXT,at REAL,PRIMARY KEY(guild_id,channel_id,message_id,position))')
            await db.execute('INSERT INTO rp_events VALUES(?,?,?,?,?,?,?,?,?,?,?)',(str(GID),str(CID),str(MID),0,'Vehicle','Spawned admin vehicle','42','','Police','',time.time()))
            await db.commit()
        store._initialized.discard(store.DB_PATH)
        rows=await store.rows(GID,'rp_events')
        self.assertEqual(rows['total'],1);self.assertEqual(rows['items'][0]['payload'],{})
        await service.ingest(self.message(MID+1,embeds=[embed()]),self.config['sources'][0])
        self.assertEqual((await store.rows(GID,'rp_events'))['total'],2)

    def test_saved_payload_redacts_credentials_and_rejects_unsafe_media_urls(self):
        value=parser.embed_payload({'description':'password=hidden @everyone','fields':[{'name':'Test','value':'token=hidden'}],
            'url':'https://user:pass@example.com','image':{'url':'javascript:alert(1)'},'thumbnail':{'url':'https://[invalid'}})
        self.assertNotIn('hidden',json.dumps(value));self.assertNotIn('url',value)
        self.assertNotIn('image',value);self.assertNotIn('thumbnail',value)
        self.assertNotIn('@everyone',value['description'])

    async def test_clean_v2_has_one_timestamp_no_source_links_and_no_generic_missing_data(self):
        for gid,label in ((GID,'As of'),(OTHER,'Stand')):
            view=views.card(gid,dict(as_of=1234567890,days=7,profile=dict(user_id=str(UID),team=True),
                events=[],knowledge=[dict(channel_id=str(CID),message_id=str(MID))],warnings=['sources_incomplete'],roster_complete=False,
                shifts=None,absences=None),'Here is your answer.\n**Stand:** yesterday\nAs of: yesterday\nKnowledge source: hidden',True)
            content='\n'.join(c.content for box in view.children for c in box.children if isinstance(c,discord.ui.TextDisplay));view.stop()
            self.assertEqual(content.count(label+':'),1)
            for unwanted in ('yesterday','Wissensquelle','Knowledge source','incomplete','unvollständig','No matching game actions','Unknown','Unbekannt','not linked yet'):
                self.assertNotIn(unwanted,content)
            self.assertIn('Here is your answer.',content)
        view=views.card(GID,dict(as_of=1234567890), '😀'*10000)
        self.assertIn('As of:',view.children[0].children[-1].content);view.stop()

    async def test_retained_custom_embed_fields_reach_grounded_ai_context(self):
        source=await self.webhook_config()
        await store.correct(GID,UID,{'id':'42','name':'Police'},ADMIN)
        event=embed();event['fields'].append({'name':'Reason','value':'Original game reason'})
        await service.ingest(self.message(embeds=[event]),source)
        request=dict(kind='events',user=str(UID),days=7,search='')
        with patch.object(service,'intent',AsyncMock(return_value=(request,False))),patch.object(service.ticket_ai,'generate_text',AsyncMock(return_value='Observed action.')) as generate:
            data,answer,degraded=await service.answer(self.guild,self.member,self.channel,'What did Paul do?',self.config)
        self.assertEqual(answer,'Observed action.');self.assertFalse(degraded)
        prompt=generate.await_args.args[0]
        self.assertIn('Original game reason',prompt);self.assertIn('observed_content',prompt)
        self.assertEqual(data['event_count'],1)

    async def nickname(self,uid=UID,rid='42',name='Police',gid=GID):
        from utils import nickname_store
        await nickname_store.configure(gid,True,str(CID),False,ADMIN)
        panel=await nickname_store.prepare_panel(gid,CID)
        await nickname_store.save_link(gid,uid,'discord.user',{'id':rid,'name':name,'display_name':'Officer'},panel['token'])

    async def test_confirmed_nickname_is_live_source_for_both_lookup_directions(self):
        await self.nickname()
        target,lookup=await service.query_target(self.guild,self.member,self.config,dict(user='Police',target_type='roblox'),QID)
        self.assertEqual(target.id,UID);self.assertEqual(lookup['association']['status'],'nicknames')
        data=await service.facts(self.guild,self.member,self.config,target=self.member)
        self.assertEqual(data['profile']['roblox']['source_type'],'nicknames')
        await service.validate_association(self.guild,self.member,self.config,lookup)
        self.assertIn('Nicknames',str(views.card(GID,data).to_components()))

    async def test_nicknames_are_guild_scoped(self):
        from utils import rp_identities
        await self.nickname(gid=OTHER)
        self.assertEqual(await rp_identities.profiles(GID),[])
        with self.assertRaisesRegex(service.RPError,'unlinked'):
            await service.query_target(self.guild,self.member,self.config,dict(user='Police',target_type='roblox'),QID)

    async def test_nickname_changes_and_removal_invalidate_inflight_answer(self):
        from utils import nickname_store
        await self.nickname()
        _,lookup=await service.query_target(self.guild,self.member,self.config,dict(user='Police',target_type='roblox'),QID)
        await self.nickname(rid='99',name='Player')
        with self.assertRaisesRegex(service.RPError,'association_changed'):await service.validate_association(self.guild,self.member,self.config,lookup)
        _,lookup=await service.query_target(self.guild,self.member,self.config,dict(user='Player',target_type='roblox'),QID)
        await nickname_store.remove(GID,UID)
        with self.assertRaisesRegex(service.RPError,'association_changed'):await service.validate_association(self.guild,self.member,self.config,lookup)

    async def test_manual_correction_wins_and_forget_blocks_nickname_reimport(self):
        from utils import rp_identities
        await self.nickname()
        await store.correct(GID,UID,{'id':'99','name':'Player'},ADMIN)
        profiles=await rp_identities.profiles(GID)
        self.assertEqual(profiles[0]['roblox_id'],'99');self.assertTrue(profiles[0]['nickname_conflict'])
        await store.forget(GID,UID,ADMIN)
        await rp_identities.sync(GID)
        self.assertEqual(await rp_identities.profiles(GID),[])
        self.assertEqual((await rp_identities.status(GID))['count'],0)
        await self.nickname()
        self.assertEqual(await rp_identities.profiles(GID),[])

    async def test_cross_source_identity_collision_does_not_guess(self):
        from utils import rp_identities
        await self.nickname(uid=UID+1)
        await store.correct(GID,UID,{'id':'42','name':'Police'},ADMIN)
        rows=await rp_identities.profiles(GID)
        self.assertEqual(next(r for r in rows if r['user_id']==str(UID+1))['status'],'conflict')
        with self.assertRaisesRegex(service.RPError,'identity_conflict'):
            await service.query_target(self.guild,self.member,self.config,dict(user='Police',target_type='roblox'),QID)

    async def test_nicknames_override_old_control_self_report_without_copying(self):
        from utils import rp_identities
        async with store.connection() as db:
            await db.execute('INSERT INTO rp_profiles(guild_id,user_id,roblox_id,name,status,channel_id,message_id,updated_at) VALUES(?,?,?,?,?,?,?,?)',(str(GID),str(UID),'99','OldPlayer','self_reported',str(CID),str(MID),time.time()))
            await db.commit()
        await self.nickname()
        self.assertEqual((await rp_identities.profiles(GID))[0]['roblox_id'],'42')
        async with store.connection() as db:
            self.assertEqual((await (await db.execute('SELECT roblox_id FROM rp_profiles')).fetchone())[0],'99')

    async def test_nickname_source_sync_tracks_changes_and_ignores_inactive_guilds(self):
        from utils import rp_identities,nickname_store
        self.assertIn(GID,await rp_identities.pending([GID]))
        await rp_identities.sync(GID)
        self.assertEqual(await rp_identities.pending([GID]),[])
        await self.nickname()
        self.assertEqual((await rp_identities.status(GID))['state'],'queued')
        self.assertEqual(await rp_identities.pending([OTHER]),[OTHER])
        result=await rp_identities.sync(GID)
        self.assertEqual((result['state'],result['count']),('synced',1));self.assertFalse(result['ownership_verified'])
        await nickname_store.remove(GID,UID)
        self.assertEqual((await rp_identities.status(GID))['state'],'queued')

    async def test_scan_without_channel_sources_syncs_nicknames(self):
        await self.nickname()
        await store.save(GID,self.config|{'sources':[]},ADMIN)
        result=await self.client.post(f'/rp-assistant/{GID}/scan',json={'action':'start'})
        self.assertEqual(result.status_code,200,result.text)
        self.assertEqual(result.json()['scan']['state'],'live')
        self.assertEqual(result.json()['scan']['total_sources'],1)
        response=(await self.client.get(f'/rp-assistant/{GID}')).json()
        self.assertTrue(response['automatic_sources'][0]['active'])
        self.assertEqual(response['records']['items'][0]['status'],'nicknames')

    async def test_enable_starts_scan_but_ordinary_save_preserves_pause(self):
        await store.save(GID,self.config|{'enabled':False},ADMIN)
        with patch.object(routes,'access',AsyncMock(return_value=(self.guild,ADMIN,True))),patch.object(service.ticket_ai,'api_key_configured',return_value=True),patch.object(self.cog,'control_scan',AsyncMock()) as start:
            response=await self.client.put(f'/rp-assistant/{GID}',json=self.config)
            self.assertEqual(response.status_code,200,response.text)
            start.assert_awaited_once_with(GID,'resume')
            start.reset_mock()
            response=await self.client.put(f'/rp-assistant/{GID}',json=self.config)
            self.assertEqual(response.status_code,200,response.text);start.assert_not_awaited()

    async def test_nickname_background_refresh_uses_official_id_and_preserves_association_revision(self):
        from utils import rp_identities
        await self.nickname()
        before=(await rp_identities.profiles(GID))[0]
        with patch.object(service,'resolve',AsyncMock(return_value={'id':'42','name':'RenamedPolice','display_name':'Officer 2'})) as resolve:
            await self.cog.refresh_profile(GID,self.guild,self.config)
        resolve.assert_awaited_once_with({'id':'42'})
        after=(await rp_identities.profiles(GID))[0]
        self.assertEqual(after['name'],'RenamedPolice');self.assertEqual(after['updated_at'],before['updated_at'])

    async def test_executed_and_received_actions_are_counted_separately(self):
        await self.nickname()
        await service.ingest(self.message(embeds=[embed()]),self.config['sources'][0])
        await service.ingest(self.message(mid=MID+1,embeds=[embed(author='[Player](https://www.roblox.com/users/99/profile)',target='[Police](https://www.roblox.com/users/42/profile)')]),self.config['sources'][0])
        data=await service.facts(self.guild,self.member,self.config,target=self.member)
        self.assertEqual((data['event_count'],data['actions_executed'],data['actions_received']),(2,1,1))

    def test_bilingual_fallback_selects_intent_without_guessing_names(self):
        for question,kind,event in [('Welche Bans hat @Police ausgeführt?','events','ban'),('show unbans for @Police','events','unban'),('meine Schichten','shifts','all'),('what are the rules?','knowledge','all'),('wer ist im Team?','team','all')]:
            request=service.fallback_intent(question)
            self.assertEqual((request['kind'],request['event_type']),(kind,event),question)
        self.assertEqual(service.fallback_intent('meine Schichten')['target_type'],'self')
        self.assertEqual(service.fallback_intent('und seine Schicht?')['target_type'],'previous')
        self.assertEqual(service.fallback_intent('show unbans for @Police')['user'],'Police')
        words=service.knowledge_terms('Was sind die Regeln?')
        self.assertIn('rules',words);self.assertNotIn('was',words)

    async def test_known_factual_query_still_works_when_ai_is_unavailable(self):
        with patch.object(service.ticket_ai,'generate_text',AsyncMock(side_effect=TimeoutError)):
            data,_,degraded=await service.answer(self.guild,self.member,self.channel,'wer ist im Team?',self.config)
        self.assertTrue(degraded);self.assertEqual(data['kind'],'team');self.assertEqual(data['team'][0]['user_id'],str(UID))

    async def test_knowledge_search_ignores_filler_and_uses_bilingual_terms(self):
        config=self.config|{'sources':[self.config['sources'][0]|{'kind':'knowledge'}]}
        await store.replace_message(GID,CID,MID,time.time(),knowledge=(UID,'The rules require respect.'))
        data=await service.facts(self.guild,self.member,config,kind='knowledge',search='Was sind die Regeln?')
        self.assertEqual(len(data['knowledge']),1);self.assertNotIn('knowledge_match',data)
        self.assertIn('rules require respect',str(views.card(GID,data).to_components()))

if __name__=='__main__':unittest.main()
