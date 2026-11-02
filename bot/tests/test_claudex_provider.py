"""Real shared provider/error flow with HTTP fixtures; no live API requests."""
import asyncio
from contextlib import asynccontextmanager
import json
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch
import httpx


class ProviderTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        from utils import ai_chat, ticket_ai, claudex_store, claudex_diagnostics
        from api.routes import claudex
        self.service,self.ticket,self.store,self.diagnostics,self.route=ai_chat,ticket_ai,claudex_store,claudex_diagnostics,claudex
        self.tmp=tempfile.TemporaryDirectory()
        self.key='gsk_'+'synthetic_fixture_key_'*3
        self.patches=[patch.object(self.store,'DB_PATH',self.tmp.name+'/chat.db'),
            patch.object(self.store,'LEGACY_PATH',self.tmp.name+'/legacy.db'),
            patch.dict('os.environ',{'GROQ_TICKET_AI_KEY':self.key,'GROQ_TICKET_AI_MODEL':'','AI_CHAT_MODEL':'obsolete_separate_chat_model'})]
        for item in self.patches:item.start()
        self.store._ready.clear();self.service._provider_lock=asyncio.Lock();self.route._probe_lock=asyncio.Lock();self.route._next_probe.clear()
        self.messages=[{'role':'system','content':'Fixed policy.'},{'role':'user','content':'Hello'}]
        self.calls=[]

    async def asyncTearDown(self):
        for item in reversed(self.patches):item.stop()
        self.tmp.cleanup()

    def transport(self,responses):
        owner=self;pending=list(responses)
        class Client:
            async def post(self,url,**kwargs):
                owner.calls.append({'url':url,**kwargs})
                response=pending.pop(0) if len(pending)>1 else pending[0]
                if isinstance(response,Exception):raise response
                return response
        @asynccontextmanager
        async def client(*args,**kwargs):yield Client()
        return patch('utils.http_clients.provider_client',client)

    def response(self,status=200,code=None,text='A safe greeting.',headers=None):
        body={'error':{'code':code,'message':'Synthetic error body '+self.key}} if status!=200 else {'choices':[{'message':{'content':text},'finish_reason':'stop'}]}
        return httpx.Response(status,json=body,headers=headers)

    async def test_shared_ticket_model_fallback_and_gpt_reasoning_budget(self):
        with patch.dict('os.environ',{'GROQ_TICKET_AI_MODEL':'retired-ticket-model'}),self.transport([self.response(400,'model_decommissioned'),self.response()]):
            self.assertEqual(await self.service._provider(self.messages),'A safe greeting.')
        self.assertEqual(self.calls[0]['json']['model'],'retired-ticket-model')
        fallback=self.calls[1]['json'];self.assertEqual(fallback['model'],self.ticket.FALLBACK_MODELS[0])
        self.assertGreaterEqual(fallback['max_completion_tokens'],4000);self.assertFalse(fallback['include_reasoning'])
        self.assertEqual(fallback['messages'],self.messages)
        self.assertTrue(all(call['headers']['Authorization']=='Bearer '+self.key for call in self.calls))

    async def test_unsupported_parameters_retry_minimal_request(self):
        with self.transport([self.response(400,'unsupported_parameter'),self.response()]):
            self.assertEqual(await self.service._provider(self.messages),'A safe greeting.')
        self.assertEqual(set(self.calls[1]['json']),{'model','messages','stream'})
        self.assertEqual(self.calls[1]['json']['messages'],self.messages)

    async def test_http_failures_have_distinct_codes_without_provider_body(self):
        for status,remote,expected in [(401,None,'key_rejected'),(403,None,'access_denied'),(429,'rate_limit_exceeded','rate_limited'),(402,'insufficient_quota','quota_exhausted'),(413,None,'context_limit'),(400,'context_length_exceeded','context_limit'),(503,None,'upstream_unavailable')]:
            with self.subTest(status=status),self.transport([self.response(status,remote,headers={'retry-after':'9'})]):
                with self.assertRaises(self.service.ProviderFailure) as caught:await self.service._provider(self.messages)
                self.assertEqual(caught.exception.code,expected);self.assertEqual(caught.exception.http_status,status)
                self.assertNotIn(self.key,str(caught.exception))
                if status==429:self.assertEqual(caught.exception.retry_after,10)

    async def test_all_models_unavailable_and_empty_responses_are_explicit(self):
        for response,expected in [(self.response(404,'model_not_found'),'model_unavailable'),(self.response(text=''),'empty_response')]:
            with self.transport([response]):
                with self.assertRaises(self.service.ProviderFailure) as caught:await self.service._provider(self.messages)
                self.assertEqual(caught.exception.code,expected)

    async def test_network_tls_timeout_and_bad_json_are_explicit(self):
        for failure,expected in [(httpx.ConnectError('DNS failure'),'connection_failed'),(httpx.ConnectError('CERTIFICATE_VERIFY_FAILED'),'tls_failed'),(httpx.ReadTimeout('wait'),'timeout'),(httpx.Response(200,json={'broken':'format'}),'invalid_response')]:
            with self.transport([failure]):
                with self.assertRaises(self.service.ProviderFailure) as caught:await self.service._provider(self.messages)
                self.assertEqual(caught.exception.code,expected)

    async def test_claudex_does_not_sleep_through_rate_limit_but_ticket_default_can_retry(self):
        with self.transport([self.response(429,'rate_limit_exceeded'),self.response()]),patch('utils.ticket_ai.asyncio.sleep',AsyncMock()) as sleep:
            with self.assertRaises(self.service.ProviderFailure):await self.service._provider(self.messages)
            sleep.assert_not_awaited()
        self.calls=[]
        with self.transport([self.response(429,'rate_limit_exceeded'),self.response()]),patch('utils.ticket_ai.asyncio.sleep',AsyncMock()) as sleep:
            self.assertEqual(await self.ticket.generate_text('Hello',max_tokens=500,temperature=.2,timeout=8),'A safe greeting.')
            sleep.assert_awaited_once()

    async def test_runtime_failures_are_recorded_without_messages_or_secrets(self):
        config=dict(self.store.DEFAULTS)
        with self.transport([self.response(401)]):
            with self.assertRaisesRegex(ValueError,'ai_key_rejected'):await self.service.generate(1,2,3,'private conversation marker',config)
        rows=await self.diagnostics.recent('de');self.assertEqual(len(rows),1)
        self.assertEqual(rows[0]['code'],'AI_KEY_REJECTED');self.assertEqual(rows[0]['http_status'],401);self.assertEqual(rows[0]['guild_id'],'1')
        self.assertNotIn(self.key,json.dumps(rows));self.assertNotIn('private conversation marker',json.dumps(rows))
        for language in ('de','en'):
            message=self.service.wording('ai_key_rejected',language)
            self.assertIn('AI_KEY_REJECTED',message);self.assertNotIn('GROQ_TICKET_AI_KEY',message)

    async def test_admin_probe_really_calls_provider_without_using_credits(self):
        before=await self.store.usage(1)
        with patch.object(self.route.dashboard_roles,'is_owner',return_value=True),self.transport([self.response()]):
            result=await self.route.provider_test('1','de',True)
            self.assertTrue(result['ok']);self.assertEqual(result['credits_charged'],0);self.assertEqual(len(self.calls),1)
            self.assertEqual((await self.route.provider_test('1','de',True))['code'],'AI_TEST_COOLDOWN')
        self.assertEqual(before,await self.store.usage(1))

    async def test_admin_probe_errors_are_actionable_and_sanitized(self):
        with patch.object(self.route.dashboard_roles,'is_owner',return_value=True),self.transport([self.response(429,'rate_limit_exceeded',headers={'retry-after':'5'})]):
            result=await self.route.provider_test('1','en',True)
        self.assertFalse(result['ok']);self.assertEqual(result['code'],'AI_RATE_LIMITED');self.assertEqual(result['http_status'],429)
        self.assertEqual(result['retry_after'],6);self.assertTrue(result['action']);self.assertNotIn(self.key,json.dumps(result));self.assertEqual(result['credits_charged'],0)

    async def test_admin_probe_requires_global_permission_and_handles_busy(self):
        from fastapi import HTTPException
        with patch.object(self.route.dashboard_roles,'is_owner',return_value=False),patch.object(self.route.dashboard_roles,'get_assignments',return_value=[]),patch.object(self.service,'_provider',AsyncMock()) as provider:
            with self.assertRaises(HTTPException):await self.route.provider_test('2','de',True)
            provider.assert_not_awaited()
        with patch.object(self.route.dashboard_roles,'is_owner',return_value=True):
            async with self.service._provider_lock:self.assertEqual((await self.route.provider_test('1','de',True))['code'],'AI_BUSY')

    async def test_unsafe_probe_reply_is_not_returned(self):
        with patch.object(self.route.dashboard_roles,'is_owner',return_value=True),self.transport([self.response(text=self.key)]):
            result=await self.route.provider_test('1','de',True)
        self.assertEqual(result['code'],'AI_UNSAFE_RESPONSE');self.assertNotIn('answer',result);self.assertNotIn(self.key,json.dumps(result))

    async def test_probe_identity_guard_matches_regular_chat(self):
        with patch.object(self.route.dashboard_roles,'is_owner',return_value=True),self.transport([self.response(text='I am OpenAI GPT.')]):
            result=await self.route.provider_test('1','de',True)
        self.assertTrue(result['ok']);self.assertEqual(result['answer'],'Ich bin Claudex KI.')

    async def test_diagnostic_retention_removes_expired_events(self):
        import time
        await self.diagnostics.record(1,'key_rejected',401)
        async with self.store.connection() as db:
            await db.execute('UPDATE claudex_diagnostics SET created_at=?',(time.time()-4*86400,));await db.commit()
        self.assertEqual(await self.diagnostics.recent(),[])

    async def test_diagnostic_storage_failure_does_not_hide_provider_reason(self):
        with patch.object(self.route.dashboard_roles,'is_owner',return_value=True),self.transport([self.response(401)]),patch.object(self.diagnostics,'record',AsyncMock(side_effect=RuntimeError('database failure'))):
            result=await self.route.provider_test('1','de',True)
        self.assertEqual(result['code'],'AI_KEY_REJECTED');self.assertEqual(result['http_status'],401)

    async def test_test_endpoint_accepts_bff_actor_and_rejects_forged_or_arbitrary_input(self):
        from starlette.requests import Request
        from fastapi import HTTPException
        request=Request({'type':'http','method':'POST','path':'/api/v1/claudex/admin/test','headers':[],
            'state':{'trusted_actor':{'service':'bff','actor':'1'}}})
        with patch.object(self.route.dashboard_roles,'is_owner',return_value=True),self.transport([self.response()]):
            result=await self.route.test_run({'language':'de','actor':'1'},request)
            self.assertTrue(result['ok'])
            for data in [{'actor':'2','language':'de'},{'actor':'1','language':'de','question':'arbitrary prompt'}]:
                with self.assertRaises(HTTPException):await self.route.test_run(data,request)
