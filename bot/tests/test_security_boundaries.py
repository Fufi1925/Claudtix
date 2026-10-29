"""Real ASGI boundaries using synthetic secrets and isolated local databases."""
import asyncio
import base64
import hashlib
import json
import os
from pathlib import Path
import sqlite3
import sys
import tempfile
import time
import unittest
from concurrent.futures import ThreadPoolExecutor
from unittest.mock import patch
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import httpx
from fastapi import Depends, FastAPI, Request
from api.dependencies import verify_api_key
from api import trusted_actor as actors, rate_limits
from utils import signed_claims, maintenance_security as maintenance, owner_louckup

OWNER = '870179991462236170'
USER = '1033826242270609449'
KEY = 'Synthetic-test-key-X92f7nDvH8Jc1mQ0aL6sZ3'
ACTOR_KEY = 'Synthetic-Actor-key-T8u2jR5nD0xM3cL7qA9zV1'
PARTNER = 'Synthetic-Partner-key-A1v9cM7nZ3rL0xD6tJ8qS2'
ENV = {'DASHBOARD_API_KEY': KEY, 'INTERNAL_ACTOR_SECRET': ACTOR_KEY, 'PREMIUM_PARTNER_TOKEN': PARTNER,
       'OWNER_IDS': OWNER, 'MAINTENANCE_OWNER_IDS': OWNER,
       'MAINTENANCE_CONFIRM_SECRET': 'Synthetic-maintenance-key-B2x8qS0vA5nJ7tD9mL4rH6',
       'OWNER_LOUCKUP_TOTP_SECRET': base64.b32encode(b'12345678901234567890').decode()}


class Boundaries(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.patches = [patch.dict(os.environ, ENV, clear=True), patch.object(actors, 'DB_PATH', self.temp.name+'/actions.db'),
            patch.object(owner_louckup, 'DB_PATH', self.temp.name+'/owners.db'), patch.object(rate_limits, 'DB_PATH', self.temp.name+'/limits.db')]
        for p in self.patches: p.start()
        self.app = FastAPI(dependencies=[Depends(verify_api_key), Depends(actors.authorize_sensitive)])
        @self.app.api_route('/api/v1/{path:path}', methods=['GET','POST','DELETE','PATCH'])
        async def endpoint(request: Request):
            return {'ip': request.state.trusted_client_ip, 'actor': request.headers.get('x-firewall-actor'),
                    'owner': request.headers.get('x-firewall-owner'), 'account': request.headers.get('x-account-user')}
        self.app.add_middleware(actors.TrustedActorMiddleware)
        self.client = httpx.AsyncClient(transport=httpx.ASGITransport(app=self.app, client=('198.51.100.8',1234)), base_url='http://test')

    async def asyncTearDown(self):
        await self.client.aclose()
        for p in reversed(self.patches): p.stop()
        self.temp.cleanup()

    def token(self, path='/api/v1/admin/features', method='POST', body='', actor=USER, service='bff', **extra):
        return signed_claims.issue('INTERNAL_ACTOR_SECRET', 'cloudtix:actor:v1', {'path':path, 'method':method, 'query':'', 'actor':actor,
            'service':service, 'body':hashlib.sha256(body.encode()).hexdigest(), **extra})

    async def call(self, path='/api/v1/admin/features', method='POST', token=None, body='', **headers):
        headers.update(Authorization='Bearer '+KEY)
        if token: headers['X-Cloudtix-Actor'] = token
        return await self.client.request(method, path, headers=headers, content=body)

    async def test_api_key_and_forged_owner_headers_cannot_write_or_export(self):
        for path, method in [('/api/v1/admin/features','POST'),('/api/v1/admin/umzug/download','GET'),('/api/v1/actions/123/ban','POST'),('/api/v1/admin/blacklist','DELETE')]:
            response = await self.call(path,method, **{'X-Firewall-Actor':OWNER,'X-Firewall-Owner':'1','X-Account-User':OWNER})
            self.assertEqual(response.status_code,401)

    async def test_signed_authorized_write_works_once_and_body_is_bound(self):
        token = self.token(body='{"actor":"'+USER+'"}')
        self.assertEqual((await self.call(token=token,body='{}')).status_code,401)
        self.assertEqual((await self.call(token=token,body='{"actor":"'+USER+'"}')).status_code,200)
        self.assertEqual((await self.call(token=token,body='{"actor":"'+USER+'"}')).status_code,409)

    async def test_wrong_path_method_query_actor_and_expiry_are_denied(self):
        token = self.token()
        for path,method in [('/api/v1/admin/settings','POST'),('/api/v1/admin/features','DELETE'),('/api/v1/admin/features?actor='+OWNER,'POST')]:
            self.assertEqual((await self.call(path,method,token)).status_code,401)
        with patch.object(signed_claims.time,'time',return_value=time.time()-60): expired=self.token()
        self.assertEqual((await self.call(token=expired)).status_code,401)

    async def test_public_and_oauth_scopes_are_exact_and_partner_still_works(self):
        for path in ['/api/v1/cookies/consent','/api/v1/bot/visitor-map']:
            self.assertEqual((await self.call(path,token=self.token(path,service='public',actor='public'))).status_code,200)
        self.assertEqual((await self.call(token=self.token(service='public',actor='public'))).status_code,401)
        path='/api/v1/owner-louckup/oauth-snapshot'
        self.assertEqual((await self.call(path,token=self.token(path,service='oauth',actor='service'))).status_code,200)
        self.assertEqual((await self.call(token=self.token(service='oauth',actor='service'))).status_code,401)
        self.assertEqual((await self.client.post('/api/v1/premium/grant',headers={'X-Partner-Token':PARTNER})).status_code,200)
        self.assertEqual((await self.client.post('/api/v1/admin/features',headers={'X-Partner-Token':PARTNER})).status_code,401)

    async def test_spoofed_proxy_and_identity_headers_are_stripped(self):
        response = await self.call('/api/v1/bot/numbers','GET', **{'X-Forwarded-For':'127.0.0.1','CF-Connecting-IP':'::1','X-Firewall-Client-IP':'127.0.0.1','X-Firewall-Owner':'1','X-Account-User':OWNER})
        self.assertEqual(response.json(), {'ip':'198.51.100.8','actor':None,'owner':None,'account':None})
        path='/api/v1/admin/features'
        value=(await self.call(token=self.token(owner=True,ip='2001:db8::1'))).json()
        self.assertEqual(value['ip'],'2001:db8::1'); self.assertIsNone(value['owner'])

    async def test_proxy_cidr_requires_actual_trusted_peer_and_single_address(self):
        with patch.dict(os.environ,{'TRUSTED_PROXY_CIDRS':'198.51.100.0/24'}):
            response=await self.call('/api/v1/bot/numbers','GET',**{'X-Forwarded-For':'2001:db8::2'})
            self.assertEqual(response.json()['ip'],'2001:db8::2')
            response=await self.call('/api/v1/bot/numbers','GET',**{'X-Forwarded-For':'127.0.0.1, 8.8.8.8'})
            self.assertEqual(response.json()['ip'],'198.51.100.8')

    async def test_worker_assertions_cannot_authenticate_parent_or_sibling(self):
        derived = signed_claims.worker_actor_key('123','runtime')
        with patch.dict(os.environ,{'INTERNAL_ACTOR_SECRET':derived}): token=self.token()
        self.assertEqual((await self.call(token=token)).status_code,401)

    async def test_backup_requires_configured_owner_and_real_totp(self):
        path='/api/v1/admin/umzug/download'
        self.assertEqual((await self.call(path,'GET',self.token(path,'GET',actor=USER))).status_code,403)
        self.assertEqual((await self.call(path,'GET',self.token(path,'GET',actor=OWNER))).status_code,401)
        code=owner_louckup.totp(owner_louckup.authenticator_key(),int(time.time())//30)
        with patch.object(maintenance,'DB_PATH',self.temp.name+'/actions.db'):
            response=await self.call(path,'GET',self.token(path,'GET',actor=OWNER),**{'X-Dashboard-Maintenance-Totp':code})
        # The code is not trusted merely because the client supplied a header.
        self.assertEqual(response.status_code,401)
        token=self.token(path,'GET',actor=OWNER,headers={'x-dashboard-maintenance-totp':code})
        with patch.object(maintenance,'DB_PATH',self.temp.name+'/actions.db'):
            self.assertEqual((await self.call(path,'GET',token)).status_code,200)

    async def test_streaming_claim_is_not_a_generic_body_hash_bypass(self):
        token=self.token(body='')
        bad=signed_claims.issue('INTERNAL_ACTOR_SECRET','cloudtix:actor:v1',{'path':'/api/v1/admin/features','query':'','method':'POST','actor':USER,'service':'bff','body':'stream'})
        self.assertEqual((await self.call(token=bad,body='forged')).status_code,401)

    async def test_limits_are_atomic_expiring_and_bounded(self):
        with ThreadPoolExecutor(max_workers=8) as pool:
            results=list(pool.map(lambda _: rate_limits.take('ip',USER,'POST','/unlock',5,now=120),range(30)))
        self.assertEqual(results.count(0),5)
        self.assertTrue(all(value in (0,60) for value in results))
        self.assertEqual(rate_limits.take('ip',USER,'POST','/unlock',5,now=180),0)
        with patch.object(rate_limits,'MAX_BUCKETS',4):
            rate_limits.take('ip2',USER,'POST','/unlock',5,now=180)
            self.assertGreater(rate_limits.take('ip3',USER,'POST','/unlock',5,now=180),0)
        with sqlite3.connect(rate_limits.DB_PATH) as db: self.assertLessEqual(db.execute('SELECT COUNT(*) FROM rate_buckets').fetchone()[0],4)

if __name__=='__main__': unittest.main()
