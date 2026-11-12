"""Real temporary challenge storage; synthetic provider replies, no Discord login."""
import asyncio
import hashlib
import json
import os
from pathlib import Path
import sys
import tempfile
import types
import unittest
from unittest.mock import AsyncMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
# The security service only needs the store's path. Do not import host config,
# dotenv, the bot runtime or a production database while testing this module.
import importlib
import aiosqlite

GUILD = '111111111111111111'
ORIGIN = 'https://cloudtix.vercel.app'
SETTINGS = {'security_browser': True, 'security_anti_vpn': True}


class Reply:
    def __init__(self, body, status=200): self.body, self.status = body, status
    async def __aenter__(self): return self
    async def __aexit__(self, *_): pass
    async def json(self):
        await asyncio.sleep(.01)
        if isinstance(self.body, Exception): raise self.body
        return self.body


class Provider:
    def __init__(self, browser=None, vpn=None, status=200):
        self.browser, self.vpn, self.status, self.calls = browser, vpn, status, []
    async def __aenter__(self): return self
    async def __aexit__(self, *_): pass
    def post(self, url, **kwargs):
        self.calls.append(('browser', url, kwargs))
        return Reply(self.browser, self.status)
    def get(self, url, **kwargs):
        self.calls.append(('vpn', url, kwargs))
        return Reply(self.vpn, self.status)


class VerificationSecurity(unittest.IsolatedAsyncioTestCase):
    @classmethod
    def setUpClass(cls):
        global service, dashboard_url, verification_base_url
        package = types.ModuleType('utils')
        package.__path__ = [str(Path(__file__).resolve().parents[1]/'utils')]
        store = types.ModuleType('utils.verify_store'); store.DB_PATH = ':memory:'
        names = ('utils', 'utils.verify_store', 'utils.lookup_activity', 'utils.verification_security',
                 'utils.verification_tokens', 'utils.links', 'utils.security_keys')
        previous = {name: sys.modules.get(name) for name in names}
        def restore():
            for name, module in previous.items():
                if module is None: sys.modules.pop(name, None)
                else: sys.modules[name] = module
        cls.addClassCleanup(restore)
        for name in names: sys.modules.pop(name, None)
        activity = types.ModuleType('utils.lookup_activity'); activity.note = AsyncMock()
        sys.modules.update({'utils': package, 'utils.verify_store': store, 'utils.lookup_activity': activity})
        service = importlib.import_module('utils.verification_security')
        links = importlib.import_module('utils.links')
        dashboard_url, verification_base_url = links.dashboard_url, links.verification_base_url

    def setUp(self):
        self.directory = tempfile.TemporaryDirectory(); self.addCleanup(self.directory.cleanup)
        self.path = str(Path(self.directory.name)/'verify.db')
        for target in (service, service.tokens):
            change = patch.object(target, 'DB_PATH', self.path); change.start(); self.addCleanup(change.stop)
        self.env = patch.dict(os.environ, {
            'OAUTH_TOKEN_SECRET': 'Synthetic-verify-storage-N4p8Z1c7R0a6V9j3K2x5Q8w1',
            'TURNSTILE_SITE_KEY': 'synthetic-site-key', 'TURNSTILE_SECRET_KEY': 'synthetic-site-secret',
            'PROXYCHECK_API_KEY': 'synthetic-proxy-key', 'NEXTAUTH_URL': ORIGIN,
            'DASHBOARD_URL': 'https://retired-dashboard.example.test',
            'VERIFY_TRUSTED_IP_HEADER': '',
        }); self.env.start(); self.addCleanup(self.env.stop)
        self.data = {'guild_id': GUILD, 'user': {'id': '222222222222222222'},
                     'client_ip': '8.8.8.8', 'website_origin': ORIGIN,
                     'refresh_token': 'synthetic-refresh', 'oauth_access_token': 'synthetic-discard-access'}

    async def challenge(self, settings=None, **data):
        result = await service.create({**self.data, **data}, settings or SETTINGS)
        self.assertEqual(result['status'], 'pending', result)
        token = result['challenge_token']
        return token, await service.describe(token, GUILD)

    def providers(self, details, **changes):
        result = {'success': True, 'hostname': 'cloudtix.vercel.app', 'action': 'cloudtix_verify', 'cdata': details['browser_binding']}
        result.update(changes)
        return Provider(result, {'status': 'ok', '8.8.8.8': {'proxy': 'no', 'vpn': 'no'}})

    async def solve(self, token, **data):
        return await service.solve({'token': token, 'guild_id': GUILD, 'client_ip': self.data['client_ip'],
                                    'website_origin': ORIGIN, 'browser_token': 'synthetic-widget-receipt', **data}, SETTINGS)

    def test_capabilities_do_not_require_an_unused_header_on_the_bot(self):
        self.assertTrue(service.capabilities()['anti_vpn'])
        self.assertTrue(service.capabilities()['browser'])

    def test_verify_links_choose_the_oauth_origin_without_changing_other_dashboard_links(self):
        self.assertEqual(verification_base_url(), ORIGIN)
        self.assertEqual(dashboard_url(), 'https://retired-dashboard.example.test')
        with patch.dict(os.environ, {'NEXTAUTH_URL': 'https://cloudtix.up.railway.app'}):
            self.assertEqual(verification_base_url(), ORIGIN)
        self.assertEqual(service.verification_origin('https://CLOUDTIX.vercel.app:443/old/path'), ORIGIN)
        self.assertEqual(service.verification_origin('https://user:password@example.test'), '')

    def test_public_ip_canonicalization_rejects_untrusted_addresses_and_chains(self):
        self.assertEqual(service.public_client_ip('2606:4700:4700:0:0:0:0:1111'), '2606:4700:4700::1111')
        self.assertEqual(service.public_client_ip('::ffff:8.8.8.8'), '8.8.8.8')
        for value in ('', None, '127.0.0.1', '10.0.0.2', '100.64.1.1', '224.0.0.1', '2001:db8::1',
                      '8.8.8.8, 1.1.1.1', '2606:4700:4700::1111%eth0'):
            self.assertEqual(service.public_client_ip(value), '', value)

    async def test_missing_ip_is_reported_before_creating_an_unusable_challenge(self):
        result = await service.create({**self.data, 'client_ip': ''}, SETTINGS)
        self.assertEqual(result, {'status': 'error', 'reason': 'security_ip_unavailable'})
        self.assertFalse(Path(self.path).exists())

    async def test_challenge_contains_no_raw_ip_access_token_or_public_challenge_secret(self):
        token, details = await self.challenge()
        self.assertNotIn(token, json.dumps(details))
        async with aiosqlite.connect(self.path) as db:
            row = await (await db.execute('SELECT payload,ip_hash FROM verification_web_checks')).fetchone()
        payload = json.loads(service.tokens.decrypt_refresh_token(row[0]))
        self.assertNotIn('client_ip', payload); self.assertNotIn('oauth_access_token', payload)
        self.assertEqual(payload['website_origin'], ORIGIN)
        self.assertEqual(payload['refresh_token'], 'synthetic-refresh')
        self.assertNotEqual(row[1], self.data['client_ip'])

    async def test_browser_and_vpn_must_both_pass_and_the_session_is_single_use(self):
        token, details = await self.challenge(); provider = self.providers(details)
        with patch.object(service.aiohttp, 'ClientSession', return_value=provider):
            payload, error = await self.solve(token)
            self.assertIsNone(error); self.assertEqual(payload['user'], self.data['user'])
            self.assertEqual([call[0] for call in provider.calls], ['browser', 'vpn'])
            self.assertEqual(provider.calls[0][2]['data']['remoteip'], '8.8.8.8')
            again, error = await self.solve(token)
            self.assertIsNone(again); self.assertEqual(error['reason'], 'security_expired')

    async def test_origin_is_bound_to_the_challenge_not_a_stale_dashboard_override(self):
        token, details = await self.challenge(); provider = self.providers(details)
        with patch.dict(os.environ, {'NEXTAUTH_URL': 'https://another-origin.example.test'}), \
             patch.object(service.aiohttp, 'ClientSession', return_value=provider):
            payload, error = await self.solve(token)
        self.assertIsNone(error); self.assertIsNotNone(payload)

    async def test_wrong_domain_action_and_session_binding_do_not_release_oauth_payload(self):
        for replacement, reason in [({'hostname': 'retired.example.test'}, 'browser_domain_mismatch'),
                                    ({'action': 'other'}, 'browser_failed'), ({'cdata': 'other'}, 'browser_failed')]:
            token, details = await self.challenge(); provider = self.providers(details, **replacement)
            with patch.object(service.aiohttp, 'ClientSession', return_value=provider):
                payload, error = await self.solve(token)
            self.assertIsNone(payload); self.assertEqual(error['reason'], reason)
            self.assertEqual([call[0] for call in provider.calls], ['browser'])

    async def test_secret_expiry_and_provider_errors_remain_explicit_failures(self):
        for body, reason in [({'success': False, 'error-codes': ['invalid-input-secret']}, 'browser_configuration'),
                             ({'success': False, 'error-codes': ['timeout-or-duplicate']}, 'browser_failed'),
                             ({'success': False, 'error-codes': ['internal-error']}, 'security_unavailable'),
                             ([], 'security_unavailable')]:
            with patch.object(service.aiohttp, 'ClientSession', return_value=Provider(body)):
                self.assertEqual(await service.browser_check('synthetic-token', 'binding', '8.8.8.8', ORIGIN), reason)
        with patch.object(service.aiohttp, 'ClientSession', return_value=Provider({}, status=503)):
            self.assertEqual(await service.browser_check('synthetic-token', 'binding', '', ORIGIN), 'security_unavailable')

    async def test_vpn_denial_is_terminal_even_after_a_valid_browser_check(self):
        token, details = await self.challenge(); provider = self.providers(details)
        provider.vpn['8.8.8.8']['vpn'] = 'yes'
        with patch.object(service.aiohttp, 'ClientSession', return_value=provider):
            payload, error = await self.solve(token)
        self.assertIsNone(payload); self.assertEqual(error['reason'], 'vpn_detected')
        self.assertEqual((await service.describe(token, GUILD))['reason'], 'security_expired')

    async def test_ip_or_origin_change_cannot_reuse_a_session(self):
        for change in ({'client_ip': '1.1.1.1'}, {'website_origin': 'https://another.example.test'}):
            token, _ = await self.challenge()
            with patch.object(service.aiohttp, 'ClientSession', side_effect=AssertionError('No provider call expected')):
                payload, error = await self.solve(token, **change)
            self.assertIsNone(payload); self.assertEqual(error['reason'], 'security_changed')

    async def test_equivalent_ipv6_spellings_do_not_create_a_false_connection_change(self):
        token, details = await self.challenge(client_ip='2606:4700:4700:0:0:0:0:1111')
        provider = self.providers(details); provider.vpn = {'status': 'ok', '2606:4700:4700:0:0:0:0:1111': {'proxy': 'no'}}
        with patch.object(service.aiohttp, 'ClientSession', return_value=provider):
            payload, error = await self.solve(token, client_ip='2606:4700:4700::1111')
        self.assertIsNone(error); self.assertIsNotNone(payload)

    async def test_parallel_submissions_release_the_payload_at_most_once(self):
        token, details = await self.challenge(); provider = self.providers(details)
        with patch.object(service.aiohttp, 'ClientSession', return_value=provider):
            results = await asyncio.gather(self.solve(token), self.solve(token))
        self.assertEqual(sum(payload is not None for payload, _ in results), 1)
        self.assertEqual(len(provider.calls), 2)

    async def test_math_only_verification_stays_available_without_ip_or_provider_keys(self):
        settings = {'security_math': True}
        token, details = await self.challenge(settings, client_ip='')
        answer = str(sum(map(int, details['math_question'].split(' + '))))
        payload, error = await service.solve({'token': token, 'guild_id': GUILD, 'math_answer': answer}, settings)
        self.assertIsNone(error); self.assertIsNotNone(payload)


if __name__ == '__main__': unittest.main()
