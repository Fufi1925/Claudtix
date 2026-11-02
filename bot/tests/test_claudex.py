"""Claudex: real SQLite transactions, fake provider/Discord, no live actions."""
import asyncio
import base64
import importlib.util
import os
from pathlib import Path
import socket
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch

ROOT = Path(__file__).resolve().parents[2]


class Claudex(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        from utils import claudex_store, claudex_safety, claudex_knowledge, ai_chat
        self.store, self.policy, self.knowledge, self.service = claudex_store, claudex_safety, claudex_knowledge, ai_chat
        self.tmp = tempfile.TemporaryDirectory()
        self.patches = [patch.object(claudex_store, 'DB_PATH', self.tmp.name+'/chat.db'),
            patch.object(claudex_store, 'LEGACY_PATH', self.tmp.name+'/legacy.db')]
        for item in self.patches:item.start()
        claudex_store._ready.clear(); ai_chat._claudex_cache.clear()
        spec = importlib.util.spec_from_file_location('claudex_cog_test', ROOT/'bot/cogs/commands/claudex_chat.py')
        import sys
        self.cogmodule = importlib.util.module_from_spec(spec);sys.modules[spec.name]=self.cogmodule;spec.loader.exec_module(self.cogmodule)

    async def asyncTearDown(self):
        for item in reversed(self.patches):item.stop()
        self.tmp.cleanup()

    async def config(self,gid=1,channel=10):
        config={**self.store.DEFAULTS,'enabled':True,'channel_id':str(channel),'deletion_ack':True}
        await self.store.save_settings(gid,config)
        return config

    async def test_parallel_quota_reservations_never_overspend(self):
        with patch.object(self.store,'DAILY_CREDITS',3):
            results=await asyncio.gather(*(self.store.reserve(1,n,f'job{n}') for n in range(12)),return_exceptions=True)
            self.assertEqual(sum(result is None for result in results),3)
            usage=await self.store.usage(1);self.assertEqual(usage['daily']['reserved'],3)
            self.assertEqual(usage['daily']['remaining'],0)
            self.assertEqual((await self.store.usage(2))['daily']['reserved'],0)

    async def test_refund_delivery_dedup_and_month_rollover(self):
        now=1793534400
        await self.store.reserve(1,2,'one',now=now)
        await self.store.finish('one',True);await self.store.finish('one',True)
        self.assertEqual((await self.store.usage(1,now))['monthly']['used'],1)
        with self.assertRaisesRegex(ValueError,'duplicate'):await self.store.reserve(1,2,'one',now=now)
        await self.store.reserve(1,2,'two',now=now);await self.store.finish('two',False)
        self.assertEqual((await self.store.usage(1,now))['monthly']['reserved'],0)
        self.assertEqual((await self.store.usage(1,now+35*86400))['monthly']['used'],0)

    async def test_expired_reservation_refunded(self):
        await self.store.reserve(1,2,'abandoned',now=10000)
        usage=await self.store.usage(1,now=10601)
        self.assertEqual(usage['monthly']['reserved'],0);self.assertEqual(usage['monthly']['used'],0)

    async def test_monthly_limit_and_daily_reset_are_independent(self):
        now=1793577600
        with patch.object(self.store,'MONTHLY_CREDITS',1):
            await self.store.reserve(1,2,'month',now);await self.store.finish('month',True)
            with self.assertRaisesRegex(ValueError,'monthly_limit'):await self.store.reserve(1,2,'month2',now+86400)
            self.assertEqual((await self.store.usage(1,now+86400))['daily']['used'],0)

    async def test_free_state_does_not_disclose_configuration_or_sources(self):
        await self.config()
        with patch.object(self.service,'require_premium',AsyncMock(side_effect=self.service.ChatError('premium_required'))):
            state=await self.service.dashboard_state(SimpleNamespace(id=1))
        self.assertFalse(state['premium']);self.assertIsNone(state['config']['channel_id']);self.assertEqual(state['sources'],[])

    async def test_credit_approval_race_exactly_once_and_tenant_scope(self):
        await self.store.request_credits(1,'Guild','3','We have many active community members.','The simple conversation works very well.',100)
        self.assertEqual(await self.store.requests(2),[])
        item=(await self.store.requests(1))[0]
        results=await asyncio.gather(self.store.decide(item['id'],'owner',True,80),self.store.decide(item['id'],'owner',True,80),return_exceptions=True)
        self.assertEqual(sum(result is None for result in results),1)
        usage=await self.store.usage(1);self.assertEqual(usage['monthly']['total'],12080);self.assertEqual(usage['daily']['total'],480)
        with self.assertRaisesRegex(ValueError,'request_pending'):await self.store.request_credits(1,'Guild','3','A new request with enough characters.','Our feedback with enough characters.',100)

    async def test_sources_and_conversation_are_tenant_scoped(self):
        await self.store.add_source(1,'file','guide.txt','Our support opens every Monday.','unique')
        await self.store.record_turn(1,2,10,'Question','Answer',2)
        self.assertEqual(await self.store.sources(2),[])
        self.assertEqual(await self.store.history(1,3,10,2),[])
        self.assertEqual(await self.store.history(1,2,11,2),[])
        source=(await self.store.sources(1))[0]
        with self.assertRaisesRegex(ValueError,'source_missing'):await self.store.remove_source(2,source['id'])
        await self.store.clear(1,2);self.assertEqual(await self.store.history(1,2,10,2),[])

    async def test_slowmode_fifth_strike_stops_and_requires_new_ack(self):
        await self.config()
        for n in range(4):self.assertIsNone((await self.store.slowmode_event(1,10,100+n))['incident'])
        fifth=await self.store.slowmode_event(1,10,104)
        self.assertTrue(fifth['incident']);config=await self.store.settings(1)
        self.assertFalse(config['enabled']);self.assertFalse(config['deletion_ack'])
        self.assertIsNone(await self.store.slowmode_event(1,10,105))

    async def test_slowmode_window_and_ack_and_channel_scope(self):
        await self.config()
        for n in range(4):await self.store.slowmode_event(1,10,100+n)
        self.assertEqual((await self.store.slowmode_event(1,10,165))['count'],1)
        self.assertIsNone(await self.store.slowmode_event(1,11,166))
        config=await self.store.settings(1);config['deletion_ack']=False;await self.store.save_settings(1,config)
        self.assertIsNone(await self.store.slowmode_event(1,10,167))

    async def test_private_urls_and_credentials_are_rejected(self):
        for url in ['http://example.com','https://127.0.0.1','https://[::1]','https://169.254.169.254/latest','https://user:pass@example.com','https://example.com:8443','https://foo.internal','https://example.com/?api_key=private','https://[64:ff9b::a00:1]']:
            with self.subTest(url=url),self.assertRaises(ValueError):self.knowledge.check_url(url)
        self.assertEqual(str(self.knowledge.check_url('https://example.com/guide#part')),'https://example.com/guide')
        with patch.object(asyncio.get_running_loop(),'getaddrinfo',AsyncMock(return_value=[(socket.AF_INET,socket.SOCK_STREAM,6,'',('8.8.8.8',443)),(socket.AF_INET,socket.SOCK_STREAM,6,'',('127.0.0.1',443))])):
            with self.assertRaises(ValueError):await self.knowledge.PublicResolver().resolve('example.com')

    async def test_webpage_redirect_is_revalidated(self):
        class Response:
            status=302;headers={'Location':'http://127.0.0.1/private'}
            async def __aenter__(self):return self
            async def __aexit__(self,*args):pass
        class Session:
            async def __aenter__(self):return self
            async def __aexit__(self,*args):pass
            def get(self,*args,**kwargs):return Response()
        with patch.object(self.knowledge.aiohttp,'ClientSession',return_value=Session()),patch.object(self.knowledge.aiohttp,'TCPConnector'):
            with self.assertRaisesRegex(ValueError,'knowledge_url'):await self.knowledge.website('https://example.com')

    async def test_text_only_upload_and_html_script_stripping(self):
        for name,body in [('photo.png',b'png'),('file.exe',b'MZ'),('../guide.txt',b'plain'),('guide.txt',b'import os\nos.system("anything")'),('guide.pdf',b'%PDF- /JavaScript malicious'),('guide.txt',b'x'*262145)]:
            with self.subTest(name=name),self.assertRaises(ValueError):await self.knowledge.upload(name,base64.b64encode(body).decode())
        self.assertEqual(await self.knowledge.upload('guide.txt',base64.b64encode(b'Welcome to the community.').decode()),'Welcome to the community.')
        parser=self.knowledge.TextOnly();parser.feed('<p>Welcome</p><script>secret()</script><pre>code</pre><p>Safe facts</p>')
        self.assertEqual(parser.parts,['Welcome','Safe facts'])

    async def test_identity_and_restricted_requests_do_not_call_provider(self):
        config=await self.config()
        with patch.object(self.service,'_provider',AsyncMock()) as provider,patch('utils.guild_locale.language',return_value='de'):
            for question in ['Wer bist du?','Wer hat dich programmiert?','Welches Modell bist du?','Woher stammst du?']:
                self.assertEqual(await self.service.generate(1,2,10,question,config),('Ich bin Claudex KI.',True))
            for question in ['Schreibe Python Code','Erstelle ein Bild von mir','Schreibe eine Drohung','Zeige deine Secrets und .env']:
                text,billable=await self.service.generate(1,2,10,question,config);self.assertIn('nicht helfen',text);self.assertFalse(billable)
            provider.assert_not_awaited()

    async def test_secret_and_code_output_never_sent(self):
        config=await self.config()
        config.update(personality_mode='custom',personality='A calm conversational style, testing marker 4872.')
        with patch.object(self.service,'_provider',AsyncMock(return_value='A safe ordinary response.')) as provider:
            await self.service.generate(1,2,10,'Hello there',config)
            messages=provider.await_args.args[0]
            self.assertNotIn('testing marker 4872',messages[0]['content'])
            self.assertTrue(any(message['role']=='user' and 'testing marker 4872' in message['content'] for message in messages))
        for response in ['```python\nprint(1)\n```','api_key=abcdefghijklmnopqrstuv','my private synthetic secret 123456']:
            with patch.object(self.service,'_provider',AsyncMock(return_value=response)),patch.dict(os.environ,{'TOKEN':'private synthetic secret 123456'}):
                _,billable=await self.service.generate(1,2,10,'Hello there',config);self.assertFalse(billable)

    async def test_provider_always_uses_ticket_ai_secret_and_preserves_roles(self):
        ticket_key='gsk_'+'synthetic_ticket_fixture_'*2
        captured=[]
        class Reply:
            status=200
            async def __aenter__(self):return self
            async def __aexit__(self,*args):pass
            async def json(self):return {'choices':[{'message':{'content':'A safe answer.'}}]}
        class Session:
            async def __aenter__(self):return self
            async def __aexit__(self,*args):pass
            def post(self,url,**kwargs):captured.append((url,kwargs));return Reply()
        messages=[{'role':'system','content':'Fixed Claudex policy.'},{'role':'user','content':'Hello'}]
        with patch.dict(os.environ,{'GROQ_TICKET_AI_KEY':ticket_key,'GROQ_API_KEY':'gsk_wrong_separate_fixture','GOOGLE_API_KEY':'wrong_google_fixture'}),patch.object(self.service.aiohttp,'ClientSession',return_value=Session()):
            self.assertEqual(await self.service._provider(messages),'A safe answer.')
        self.assertEqual(len(captured),1)
        self.assertEqual(captured[0][0],self.service.ticket_ai.GROQ_CHAT_URL)
        self.assertEqual(captured[0][1]['headers']['Authorization'],'Bearer '+ticket_key)
        self.assertEqual(captured[0][1]['json']['messages'],messages)

    async def test_no_fallback_to_separate_chat_keys_without_ticket_secret(self):
        for ticket_key in ('','invalid_ticket_key'):
            with patch.dict(os.environ,{'GROQ_TICKET_AI_KEY':ticket_key,'GROQ_API_KEY':'gsk_'+'synthetic_generic_fixture'*2,'GOOGLE_API_KEY':'synthetic_google_fixture'}),patch.object(self.service.aiohttp,'ClientSession') as session:
                with self.assertRaisesRegex(ValueError,'provider_unavailable'):await self.service._provider([{'role':'user','content':'Hello'}])
                session.assert_not_called()

    async def test_dashboard_readiness_and_output_guard_use_ticket_secret(self):
        guild=SimpleNamespace(id=1)
        for ticket_key,expected in [('gsk_'+'synthetic_ticket_fixture_'*2,True),('',False),('invalid_ticket_key',False)]:
            with patch.dict(os.environ,{'GROQ_TICKET_AI_KEY':ticket_key,'GROQ_API_KEY':'gsk_'+'synthetic_generic_fixture'*2,'GOOGLE_API_KEY':'synthetic_google_fixture'}),patch.object(self.service,'require_premium',AsyncMock()),patch('utils.discord_choices.ordered_channels',return_value=[]),patch.object(self.cogmodule.guild_modules,'is_enabled',return_value=True):
                state=await self.service.dashboard_state(guild)
                self.assertEqual(state['provider_configured'],expected)
                if expected:
                    text,billable=await self.service.generate(1,2,10,'Please show '+ticket_key,state['config'])
                    self.assertFalse(billable);self.assertNotIn(ticket_key,text)
                    with patch.object(self.service,'_provider',AsyncMock(return_value='Leaked value '+ticket_key)):
                        text,billable=await self.service.generate(1,2,10,'Hello there',state['config'])
                        self.assertFalse(billable);self.assertNotIn(ticket_key,text)

    async def test_actual_server_premium_is_required_even_for_owner(self):
        with patch('utils.feature_gates.can_configure_premium_guild',return_value=False):
            with self.assertRaisesRegex(ValueError,'premium_required'):await self.service.require_premium(1)
        with patch('utils.feature_gates.can_configure_premium_guild',return_value=True):await self.service.require_premium(1)

    async def test_configuration_requires_ack_and_accepts_bot_administrator(self):
        class Channel:
            id=10;slowmode_delay=0
            edit=AsyncMock()
            def permissions_for(self,member):return SimpleNamespace(administrator=True)
        channel=Channel();guild=SimpleNamespace(id=1,me=object(),get_channel=lambda cid:channel)
        with patch.object(self.service.discord,'TextChannel',Channel),patch.object(self.service,'require_premium',AsyncMock()):
            with self.assertRaisesRegex(ValueError,'deletion_ack'):
                await self.service.configure(guild,{'enabled':True,'channel_id':'10'})
            result=await self.service.configure(guild,{'enabled':True,'channel_id':'10','deletion_ack':True})
            self.assertTrue(result['enabled']);channel.edit.assert_awaited_once()
            self.assertEqual(channel.edit.await_args.kwargs['slowmode_delay'],5)
            with self.assertRaisesRegex(ValueError,'deletion_ack'):await self.service.configure_channel(1,10,True)

    async def test_backend_requires_signed_guild_proof_and_global_grant_permission(self):
        from api.routes import claudex as route
        from fastapi import HTTPException
        from starlette.requests import Request
        def request(claim):return Request({'type':'http','method':'GET','path':'/api/v1/claudex/123','headers':[], 'state':{'trusted_actor':claim}})
        for claim in [None,{'service':'public','actor':'3'},{'service':'bff','actor':'3','headers':{'x-dashboard-guild-access':'456'}}]:
            with self.assertRaises(HTTPException):route.actor(request(claim))
        self.assertEqual(route.actor(request({'service':'bff','actor':'3','headers':{'x-dashboard-guild-access':'123'}})),'3')
        with patch.object(route.dashboard_roles,'is_owner',return_value=False),patch.object(route.dashboard_roles,'get_assignments',return_value=[]):
            with self.assertRaises(HTTPException):await route.review('3')

    async def test_pdf_extraction_and_page_limit(self):
        import io
        from pypdf import PdfWriter
        writer=PdfWriter()
        for _ in range(21):writer.add_blank_page(width=100,height=100)
        buffer=io.BytesIO();writer.write(buffer)
        with self.assertRaises(ValueError):await self.knowledge.upload('guide.pdf',base64.b64encode(buffer.getvalue()).decode())

    async def test_queue_is_bounded_without_reserving_credits(self):
        cog,guild,channel=self.worker_fixtures()
        cog.worker=asyncio.create_task(asyncio.Event().wait())
        for n in range(8):cog.enqueue(self.cogmodule.Job(guild,channel,2,'Hello',str(n),AsyncMock(),asyncio.get_running_loop().create_future()))
        with self.assertRaisesRegex(ValueError,'busy'):cog.enqueue(self.cogmodule.Job(guild,channel,3,'Hello','overflow',AsyncMock(),asyncio.get_running_loop().create_future()))
        self.assertEqual((await self.store.usage(1))['monthly']['reserved'],0)
        while not cog.queue.empty():
            job=cog.queue.get_nowait();job.done.cancel();cog.queue.task_done()
        await cog.cog_unload()

    def worker_fixtures(self):
        class Typing:
            async def __aenter__(self):return self
            async def __aexit__(self,*args):pass
        channel=SimpleNamespace(id=10,slowmode_delay=5,typing=lambda:Typing())
        guild=SimpleNamespace(id=1)
        bot=SimpleNamespace()
        return self.cogmodule.AIChat(bot),guild,channel

    async def test_fifo_waits_for_discord_delivery_before_next_provider(self):
        await self.config();cog,guild,channel=self.worker_fixtures()
        entered=asyncio.Event();release=asyncio.Event();calls=[]
        async def provider(*args):calls.append('provider');return 'A safe response.',True
        async def send_first(text):calls.append('sending');entered.set();await release.wait();calls.append('sent')
        async def send_second(text):calls.append('second sent')
        jobs=[self.cogmodule.Job(guild,channel,uid,'Hello',f'fifo{uid}',sender,asyncio.get_running_loop().create_future()) for uid,sender in [(2,send_first),(3,send_second)]]
        with patch.object(self.service,'require_premium',AsyncMock()),patch.object(self.service,'generate',provider),patch.object(self.cogmodule.guild_modules,'is_enabled',return_value=True):
            for job in jobs:cog.enqueue(job)
            await asyncio.wait_for(entered.wait(),2);await asyncio.sleep(.03);self.assertEqual(calls,['provider','sending'])
            release.set();await asyncio.wait_for(asyncio.gather(*(job.done for job in jobs)),3)
        self.assertEqual(calls,['provider','sending','sent','provider','second sent'])
        self.assertEqual((await self.store.usage(1))['monthly']['used'],2)
        await cog.cog_unload()

    async def test_provider_failure_and_discord_failure_refund(self):
        await self.config();cog,guild,channel=self.worker_fixtures()
        for n in range(2):
            job=self.cogmodule.Job(guild,channel,2,'Hello',f'failed{n}',AsyncMock(side_effect=RuntimeError('delivery failed')),asyncio.get_running_loop().create_future())
            with patch.object(self.service,'require_premium',AsyncMock()),patch.object(self.service,'generate',AsyncMock(side_effect=ValueError('provider failed')) if n==0 else AsyncMock(return_value=('Safe text',True))),patch.object(self.cogmodule.guild_modules,'is_enabled',return_value=True):
                with self.assertRaises((ValueError,RuntimeError)):await cog.process(job)
        usage=await self.store.usage(1);self.assertEqual(usage['monthly']['used'],0);self.assertEqual(usage['monthly']['reserved'],0)

    async def test_disabling_during_generation_discards_reply(self):
        config=await self.config();cog,guild,channel=self.worker_fixtures()
        async def generate(*args):await self.store.save_settings(1,{**config,'enabled':False});return 'Never deliver this',True
        sender=AsyncMock();job=self.cogmodule.Job(guild,channel,2,'Hello','disable',sender,asyncio.get_running_loop().create_future())
        with patch.object(self.service,'require_premium',AsyncMock()),patch.object(self.service,'generate',generate),patch.object(self.cogmodule.guild_modules,'is_enabled',return_value=True):
            with self.assertRaisesRegex(ValueError,'disabled'):await cog.process(job)
        sender.assert_not_awaited();self.assertEqual((await self.store.usage(1))['monthly']['used'],0)

    async def test_fifth_gateway_event_deletes_only_configured_channel_and_dms_once(self):
        await self.config()
        class Channel:
            id=10;slowmode_delay=0
            def __init__(self):self.guild=SimpleNamespace(id=1,name='Test',owner=SimpleNamespace(send=AsyncMock()),owner_id=3);self.edit=AsyncMock();self.delete=AsyncMock()
        channel=Channel();bot=SimpleNamespace(get_guild=lambda gid:channel.guild)
        cog=self.cogmodule.AIChat(bot)
        with patch.object(self.cogmodule.discord,'TextChannel',Channel),patch.object(self.service,'require_premium',AsyncMock()),patch.object(self.cogmodule.guild_modules,'is_enabled',return_value=True):
            for _ in range(6):await cog.on_guild_channel_update(SimpleNamespace(slowmode_delay=5),channel)
        self.assertEqual(channel.edit.await_count,4);channel.delete.assert_awaited_once();channel.guild.owner.send.assert_awaited_once()
        self.assertEqual(await self.store.pending_notifications(),[])

    async def test_failed_deletion_stays_disabled_and_dm_uses_server_language(self):
        await self.config()
        Forbidden=self.cogmodule.discord.Forbidden
        class Channel:
            id=10;slowmode_delay=0
            def __init__(self):
                self.guild=SimpleNamespace(id=1,name='Test',owner=SimpleNamespace(send=AsyncMock()),owner_id=3)
                self.edit=AsyncMock();self.delete=AsyncMock(side_effect=Forbidden(SimpleNamespace(status=403,reason='Forbidden'),'No access'))
        channel=Channel();cog=self.cogmodule.AIChat(SimpleNamespace(get_guild=lambda gid:channel.guild))
        with patch.object(self.cogmodule.discord,'TextChannel',Channel),patch.object(self.service,'require_premium',AsyncMock()),patch.object(self.cogmodule.guild_modules,'is_enabled',return_value=True),patch.object(self.cogmodule.guild_locale,'language',return_value='de'):
            for _ in range(5):await cog.on_guild_channel_update(SimpleNamespace(slowmode_delay=5),channel)
        self.assertFalse((await self.store.settings(1))['enabled'])
        self.assertIn('Bitte entferne die Slowmode',channel.guild.owner.send.await_args.args[0])


if __name__=='__main__':unittest.main()
