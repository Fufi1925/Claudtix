"""Synthetic owner API, persistence, concurrent routing and real music-client lifecycle.
No Discord token, real gateway, production database or public Lavalink is used.
"""
import asyncio
from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path
import secrets
import sys
import tempfile
from types import SimpleNamespace as NS
import unittest
from unittest.mock import AsyncMock, MagicMock, patch

os.environ['PYTHON_DOTENV_DISABLED'] = '1'
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
ROOT_TEMP = tempfile.TemporaryDirectory(prefix='cloudtix-music-bot-tests-')
os.chdir(ROOT_TEMP.name)
import discord
import httpx
from fastapi import FastAPI
from utils import music_bots as store, custom_bots as credentials
from utils.music_bot_runtime import MusicBotManager, Worker, create_client
from api.routes import music_bots as routes
from api.dependencies import get_bot
from cogs.commands.music import Music, music_history_key

OWNER='900000000000000001'
MAIN='900000000000000002'
APP='900000000000000003'
TOKEN='synthetic_music_bot_credential_for_tests_only_12345'


class Fixture:
    def prepare(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.enterContext(patch.object(credentials, 'DB', str(Path(self.directory.name)/'custom.db')))
        self.enterContext(patch.dict(os.environ, {'CUSTOM_BOT_ENCRYPTION_KEY':secrets.token_urlsafe(48),
            'DASHBOARD_API_KEY':secrets.token_urlsafe(48), 'PYTHON_DOTENV_DISABLED':'1'}))


class Storage(Fixture, unittest.TestCase):
    def setUp(self): self.prepare()

    def test_ciphertext_is_persistent_and_never_in_public_rows(self):
        entry=store.add(APP,'Synthetic Music',TOKEN,OWNER)
        saved=store.rows()[0]
        self.assertEqual(credentials.decrypt(saved['token_encrypted']),TOKEN)
        self.assertNotIn(TOKEN,Path(credentials.DB).read_bytes().decode('latin1'))
        self.assertNotIn('token',json.dumps(entry))
        self.assertNotIn(saved['token_encrypted'],json.dumps(entry))
        credentials._schema_key=None
        self.assertEqual(credentials.decrypt(store.rows()[0]['token_encrypted']),TOKEN)
        self.assertIn('client_id='+APP,entry['invite_url'])
        self.assertNotIn('permissions=8&',entry['invite_url'])
        self.assertEqual(entry['prefix'],'?')

    def test_duplicate_and_custom_identity_are_rejected(self):
        store.add(APP,'Synthetic',TOKEN,OWNER)
        with self.assertRaisesRegex(store.Conflict,'already_added'): store.add(APP,'Other',TOKEN,OWNER)
        other='900000000000000004'
        with credentials.connection() as db:
            db.execute('INSERT INTO custom_bots(guild_id,user_id,application_id,granted_by) VALUES (?,?,?,?)',('900000000000000009',OWNER,other,OWNER))
        with self.assertRaisesRegex(store.Conflict,'custom_bot_identity'):store.add(other,'Other',TOKEN,OWNER)

    def test_tenth_slot_is_atomic_under_concurrent_creates(self):
        for i in range(9):store.add(str(910000000000000000+i),'Synthetic',TOKEN,OWNER)
        def add(i):
            try:store.add(str(920000000000000000+i),'Synthetic',TOKEN,OWNER);return 'added'
            except store.Conflict as error:return str(error)
        with ThreadPoolExecutor(max_workers=2) as pool: results=list(pool.map(add,[1,2]))
        self.assertEqual(sorted(results),['added','limit_reached'])
        self.assertEqual(len(store.rows()),10)

    def test_toggle_and_readd_have_new_generation(self):
        store.add(APP,'Synthetic',TOKEN,OWNER);first=store.rows()[0]['revision']
        self.assertTrue(store.update(APP,False));self.assertFalse(store.rows()[0]['enabled'])
        store.remove(APP);self.assertEqual(store.rows(),[])
        store.add(APP,'Synthetic',TOKEN,OWNER);self.assertGreater(store.rows()[0]['revision'],first)


class Api(Fixture, unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.prepare()
        self.manager=NS(leader=True,wake=asyncio.Event(),public_state=lambda row:{'status':'starting'})
        self.bot=NS(user=NS(id=int(MAIN)),music_bots=self.manager)
        self.app=FastAPI();self.app.include_router(routes.router)
        self.app.dependency_overrides[get_bot]=lambda:self.bot
        self.enterContext(patch.object(routes,'_admin',side_effect=lambda req: OWNER if req.headers.get('x-test-owner')=='yes' else routes.fail(403,'forbidden')))
        self.audit=self.enterContext(patch.object(routes.feature_audit,'log_action',AsyncMock()))
        self.validate=self.enterContext(patch.object(routes,'validate_token',AsyncMock(return_value=(APP,'Synthetic Music'))))
        self.http=httpx.AsyncClient(transport=httpx.ASGITransport(app=self.app),base_url='http://test',headers={'x-test-owner':'yes'})
        self.addAsyncCleanup(self.http.aclose)

    async def test_add_returns_invite_then_list_contains_no_credential(self):
        added=await self.http.post('/admin/music-bots',json={'token':TOKEN})
        self.assertEqual(added.status_code,200);self.assertEqual(added.json()['status'],'starting')
        self.assertIn(APP,added.json()['invite_url']);self.assertTrue(self.manager.wake.is_set())
        listed=await self.http.get('/admin/music-bots');self.assertEqual(listed.status_code,200)
        self.assertEqual(listed.json()['limit'],10);self.assertEqual(len(listed.json()['entries']),1)
        self.assertNotIn(TOKEN,listed.text);self.assertNotIn('token_encrypted',listed.text)
        self.assertNotIn(TOKEN,str(self.audit.call_args_list))

    async def test_permissions_run_before_reading_or_validating_tokens(self):
        result=await self.http.post('/admin/music-bots',json={'token':TOKEN},headers={'x-test-owner':'no'})
        self.assertEqual(result.status_code,403);self.assertNotIn(TOKEN,result.text);self.validate.assert_not_awaited()
        self.assertEqual((await self.http.get('/admin/music-bots',headers={'x-test-owner':'no'})).status_code,403)
        self.assertEqual(store.rows(),[])

    async def test_invalid_and_oversized_bodies_do_not_echo_secrets(self):
        for value in [[{'token':TOKEN}],TOKEN]:
            result=await self.http.post('/admin/music-bots',json=value)
            self.assertEqual(result.status_code,400);self.assertNotIn(TOKEN,result.text)
        result=await self.http.post('/admin/music-bots',json={'token':TOKEN*60})
        self.assertEqual(result.status_code,413);self.assertNotIn(TOKEN,result.text)
        self.validate.assert_not_awaited()

    async def test_restart_missing_and_toggle_delete(self):
        self.bot.music_bots=None
        result=await self.http.post('/admin/music-bots',json={'token':TOKEN})
        self.assertEqual(result.status_code,503);self.assertEqual(result.json()['detail'],'restart_required')
        self.bot.music_bots=self.manager
        await self.http.post('/admin/music-bots',json={'token':TOKEN})
        bad=await self.http.patch('/admin/music-bots/'+APP,json={'enabled':'false','token':TOKEN})
        self.assertEqual(bad.status_code,400);self.assertNotIn(TOKEN,bad.text)
        self.assertEqual((await self.http.patch('/admin/music-bots/'+APP,json={'enabled':False})).status_code,200)
        self.assertFalse(store.rows()[0]['enabled'])
        self.assertEqual((await self.http.delete('/admin/music-bots/'+APP)).status_code,200)
        self.assertEqual(store.rows(),[])

    async def test_real_owner_guard_rejects_nonowners(self):
        from api.routes.custom_bots import _admin
        from starlette.requests import Request
        with patch('utils.dashboard_roles.is_owner',return_value=False):
            with self.assertRaises(Exception) as error:_admin(Request({'type':'http','headers':[(b'x-firewall-actor',OWNER.encode())]}))
            self.assertEqual(error.exception.status_code,403)


class TokenValidation(unittest.IsolatedAsyncioTestCase):
    async def call(self,code=200,user=None):
        response=httpx.Response(code,json=user or {'id':APP,'username':'Synthetic','bot':True})
        client=NS(get=AsyncMock(return_value=response))
        context=MagicMock();context.__aenter__=AsyncMock(return_value=client);context.__aexit__=AsyncMock()
        with patch.object(httpx,'AsyncClient',return_value=context):return await routes.validate_token(TOKEN,MAIN)

    async def test_real_validation_uses_bot_identity_and_rejects_main_or_users(self):
        self.assertEqual(await self.call(),(APP,'Synthetic'))
        for user,code in [({'id':MAIN,'bot':True},'main_bot_identity'),({'id':APP,'bot':False},'bot_token_required')]:
            with self.assertRaises(Exception) as error:await self.call(user=user)
            self.assertEqual(error.exception.detail,code)

    async def test_invalid_rate_limited_and_unavailable_are_distinct(self):
        for status,code in [(401,'invalid_token'),(429,'validation_rate_limited'),(500,'discord_unavailable')]:
            with self.assertRaises(Exception) as error:await self.call(status)
            self.assertEqual(error.exception.detail,code);self.assertNotIn(TOKEN,str(error.exception.detail))


def fake_client(channel=None,guild_id=11):
    guild=NS(id=guild_id,voice_client=NS(channel=NS(id=channel)) if channel else None)
    return NS(is_ready=lambda:True,is_closed=lambda:False,get_guild=lambda gid:guild if gid==guild_id else None,
              get_command=lambda name:name if name in ('play','pause','skip','help') else None)


class Routing(unittest.TestCase):
    def setUp(self):
        self.manager=MusicBotManager(NS())
        self.manager.workers={APP:Worker(1,client=fake_client()),'900000000000000004':Worker(1,client=fake_client())}

    def test_duplicate_gateway_events_have_one_consumer(self):
        decisions=[self.manager.claim(100,11,21) for _ in range(10)]
        self.assertTrue(all(d==(APP,'') for d in decisions))
        self.assertEqual(self.manager.pending[(11,APP)]['messages'],{100})

    def test_simultaneous_channels_reserve_different_bots_before_join_finishes(self):
        first=self.manager.claim(100,11,21);second=self.manager.claim(101,11,22)
        self.assertNotEqual(first[0],second[0]);self.assertEqual(second[1],'')
        self.assertEqual(self.manager.claim(102,11,23),(APP,'all_busy'))
        self.manager.finish(first[0],11,100)
        self.assertEqual(self.manager.claim(103,11,23),(APP,''))

    def test_existing_channel_is_preferred_and_busy_player_never_moves(self):
        other='900000000000000004';self.manager.workers[other].client=fake_client(22)
        self.assertEqual(self.manager.claim(100,11,22),(other,''))
        self.assertEqual(self.manager.claim(101,11,23),(APP,''))
        self.assertEqual(self.manager.workers[other].client.get_guild(11).voice_client.channel.id,22)

    def test_help_or_missing_voice_has_one_responder_and_no_reservation(self):
        self.assertEqual(self.manager.claim(100,11,None),(APP,'join_voice'));self.assertEqual(self.manager.pending,{})
        self.assertIsNone(self.manager.claim(101,99,22))

    def test_other_music_panels_do_not_trigger_endless_sticky_reposts(self):
        self.manager.main.user=NS(id=int(MAIN))
        self.assertTrue(self.manager.peer_message(NS(author=NS(id=int(APP),bot=True)),int(MAIN)))
        self.assertTrue(self.manager.peer_message(NS(author=NS(id=int(MAIN),bot=True)),int(APP)))
        self.assertFalse(self.manager.peer_message(NS(author=NS(id=int(APP),bot=True)),int(APP)))
        self.assertFalse(self.manager.peer_message(NS(author=NS(id=int(OWNER),bot=False)),int(APP)))

    def test_main_yields_only_question_prefix_music_commands_in_shared_guilds(self):
        for content,expected in [('?play song',True),('?PLAY song',True),('>play song',False),('?ban user',False),('hello',False)]:
            self.assertEqual(self.manager.handles(NS(guild=NS(id=11),content=content)),expected)


class Lifecycle(Fixture,unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):self.prepare()

    async def test_real_clients_load_music_only_and_have_isolated_nodes_history_and_settings(self):
        manager=MusicBotManager(NS());bots=[create_client(manager,APP),create_client(manager,'900000000000000004')]
        try:
            for bot in bots:
                await bot._async_setup_hook();await bot.setup_hook()
                self.assertEqual(list(bot.cogs),['ExtraMusic'])
                self.assertEqual(len(bot.commands),18);self.assertIsNone(bot.get_command('ban'))
                self.assertIs(bot.get_command('play').cog,bot.get_cog('ExtraMusic'))
                self.assertEqual(bot.command_prefix,'?');self.assertFalse(bot.intents.members);self.assertTrue(bot.intents.message_content)
            with patch('utils.lavalink_config.configurations',return_value=[NS(identifier='synthetic',uri='http://127.0.0.1:2333',password='synthetic')]):
                for bot in bots:await bot.get_cog('ExtraMusic')._runtime.configure()
            nodes=[b.get_cog('ExtraMusic')._runtime.nodes[0] for b in bots]
            self.assertNotEqual(nodes[0].identifier,nodes[1].identifier)
            self.assertIs(nodes[0].client,bots[0]);self.assertIs(nodes[1].client,bots[1])
            self.assertNotEqual(music_history_key(11,bots[0]),music_history_key(11,bots[1]))
            self.assertEqual(music_history_key(11,NS()),11)
            with patch.object(Music,'_settings_for',AsyncMock(return_value={'autostart':True,'channel_id':12,'autostart_playlist':1,'volume':70})):
                result=await bots[0].get_cog('ExtraMusic')._settings_for(11)
                self.assertFalse(result['autostart']);self.assertIsNone(result['channel_id']);self.assertEqual(result['volume'],70)
        finally:
            await asyncio.gather(*(bot.close() for bot in bots))

    async def test_physical_node_capacity_is_shared_between_bot_identities(self):
        import wavelink
        from utils.lavalink_runtime import LavalinkRuntime,NodeFailure
        runtimes=[LavalinkRuntime(NS()),LavalinkRuntime(NS())]
        for index,runtime in enumerate(runtimes):runtime.nodes=[NS(uri='http://synthetic.local:2333',identifier=str(index),players={},status=wavelink.NodeStatus.CONNECTED)]
        try:
            with patch.dict(os.environ,{'MUSIC_MAX_STREAMS_PER_NODE':'1'}):
                async with runtimes[0].reservation():
                    with self.assertRaises(NodeFailure):runtimes[1].choose()
                self.assertIs(runtimes[1].choose(),runtimes[1].nodes[0])
                runtimes[0].nodes[0].players[11]=object()
                with self.assertRaises(NodeFailure):runtimes[1].choose()
        finally:
            from utils.lavalink_runtime import _RUNTIMES
            for runtime in runtimes:_RUNTIMES.discard(runtime)

    async def test_music_credentials_are_excluded_from_configuration_exports(self):
        from api import config_transfer
        store.add(APP,'Synthetic',TOKEN,OWNER)
        with patch.object(config_transfer,'iter_database_files',return_value=[credentials.DB]):
            exported=await config_transfer.export_everything(include_user_data=True)
        self.assertNotIn('music_bots',json.dumps(exported))
        self.assertNotIn(TOKEN,json.dumps(exported))

    async def test_login_failure_is_redacted_and_rate_limited_with_independent_webhook_adapter(self):
        from discord.webhook.async_ import async_context
        original=async_context.get()
        client=MagicMock();client.__aenter__=AsyncMock(return_value=client);client.__aexit__=AsyncMock(return_value=False)
        client.start=AsyncMock(side_effect=discord.LoginFailure(TOKEN))
        worker=Worker(1);manager=MusicBotManager(NS())
        with patch('utils.music_bot_runtime.create_client',return_value=client),patch.object(credentials,'decrypt',return_value=TOKEN),self.assertLogs('cloudtix.music-bots',level='WARNING') as logs:
            await manager.launch({'application_id':APP,'token_encrypted':'synthetic encrypted'},worker)
        self.assertEqual(worker.error,'invalid_token');self.assertGreater(worker.retry_at,0)
        self.assertNotIn(TOKEN,' '.join(logs.output));self.assertIs(async_context.get(),original)
        client.install_music_payload_adapter.assert_called_once()
        self.assertIsNot(client.install_music_payload_adapter.call_args.args[0],original)

    async def test_edited_pool_commands_do_not_start_main_bot_music(self):
        from core.universitybot import universitybot
        bot=universitybot.__new__(universitybot)
        bot.music_bots=NS(handles=lambda message:message.content.startswith('?play'))
        bot.get_context=AsyncMock(return_value=NS(command=object(),channel=object()))
        bot.invoke=AsyncMock()
        await bot.on_message_edit(NS(content='?play first'),NS(content='?play second'))
        bot.get_context.assert_not_awaited();bot.invoke.assert_not_awaited()
        await bot.on_message_edit(NS(content='>play first'),NS(content='>play second',guild=NS(id=11),author=NS(bot=False)))
        bot.invoke.assert_awaited_once()

    async def test_closed_node_supervisor_cannot_be_restarted(self):
        from utils.lavalink_runtime import LavalinkRuntime
        runtime=LavalinkRuntime(NS())
        await runtime.close()
        self.assertIsNone(runtime.start());self.assertIsNone(runtime.task)

    async def test_extra_bot_payloads_preserve_callbacks_and_use_owned_fallbacks(self):
        from discord.webhook.async_ import AsyncWebhookAdapter
        from utils.application_emojis import MANIFEST
        entry=next(e for e in MANIFEST['emojis'] if not e.get('manual_only'))
        marker='<:'+entry['name']+':900000000000000099>'
        callback='callback-'+marker
        adapter=AsyncWebhookAdapter();original=AsyncMock(return_value={});adapter.request=original
        bot=create_client(MusicBotManager(NS()),APP)
        bot.install_music_payload_adapter(adapter)
        try:
            await adapter.request(NS(method='POST',path='/webhooks/synthetic'),payload={'data':{'components':[{'content':marker,'custom_id':callback,'url':'https://example.test/keep','emoji':{'id':'900000000000000099','name':entry['name']}}]}})
            component=original.call_args.kwargs['payload']['data']['components'][0]
            self.assertEqual(component['custom_id'],callback);self.assertEqual(component['url'],'https://example.test/keep')
            self.assertEqual(component['content'],entry['fallback']);self.assertEqual(component['emoji'],{'name':entry['fallback']})
        finally: await bot.close()

    async def test_extra_bot_http_and_callbacks_honor_server_banner_setting(self):
        from discord.http import HTTPClient,Route
        from discord.webhook.async_ import AsyncWebhookAdapter
        from utils import advertising_banner as banner,guild_locale
        payload={'components':[{'type':17,'components':[{'type':10,'content':'Keep this text'},
            {'type':12,'items':[{'media':{'url':banner.PUBLIC_URL}},{'media':{'url':'https://example.test/user.gif'}}]},
            {'type':1,'components':[{'type':2,'custom_id':'keep-callback','label':'Keep','style':1}]}]}]}
        with patch.object(HTTPClient,'request',AsyncMock(return_value={})) as original,patch('utils.banner_policy.replacement',AsyncMock(return_value='')) as visible:
            bot=create_client(MusicBotManager(NS()),APP)
            try:
                with guild_locale.scope(11):
                    await bot.http.request(Route('POST','/channels/{channel_id}/messages',channel_id=22),json=payload)
                sent=json.dumps(original.call_args.kwargs['json'])
                self.assertNotIn(banner.PUBLIC_URL,sent);self.assertIn('user.gif',sent);self.assertIn('keep-callback',sent)
                adapter=AsyncWebhookAdapter();callback=AsyncMock(return_value={});adapter.request=callback
                bot.install_music_payload_adapter(adapter)
                with guild_locale.scope(11):
                    await adapter.request(Route('POST','/interactions/{interaction_id}/{interaction_token}/callback',interaction_id=44,interaction_token='synthetic'),payload={'type':7,'data':payload})
                sent=json.dumps(callback.call_args.kwargs['payload'])
                self.assertNotIn(banner.PUBLIC_URL,sent);self.assertIn('user.gif',sent);self.assertIn('keep-callback',sent)
                self.assertEqual(visible.await_count,2)
                self.assertIn(banner.PUBLIC_URL,json.dumps(payload))
            finally: await bot.close()

    async def test_discord_pause_survives_disabling_and_new_revisions(self):
        import time
        manager=MusicBotManager(NS());manager.retry_after[APP]=time.time()+300
        with patch.object(store,'rows',return_value=[{'application_id':APP,'revision':5,'enabled':True}]),patch.object(manager,'launch',AsyncMock()) as launch:
            await manager.reconcile()
            self.assertEqual(manager.workers[APP].error,'rate_limited');launch.assert_not_awaited()
        await manager.stop(APP)

    async def test_removal_stops_only_removed_client_and_clears_reservations(self):
        manager=MusicBotManager(NS());other='900000000000000004'
        for app in [APP,other]:
            client=NS(close=AsyncMock());manager.workers[app]=Worker(1,client=client,task=asyncio.create_task(asyncio.sleep(300)))
        manager.pending[(11,APP)]={'voice':21,'messages':{100},'until':float('inf')}
        keep=manager.workers[other]
        await manager.stop(APP);self.assertNotIn(APP,manager.workers);self.assertEqual(manager.pending,{})
        keep.client.close.assert_not_awaited();self.assertFalse(keep.task.done())
        await manager.stop(other)


if __name__=='__main__':unittest.main()
