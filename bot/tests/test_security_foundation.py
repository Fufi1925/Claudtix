"""No real credentials, no live services: authentication/crypto negative cases."""
from contextlib import contextmanager
import hashlib
import hmac
import base64
import os
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import patch
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from utils import security_keys, signed_claims
from utils.role_id_lists import parse_role_ids
from api.dependencies import verify_api_key
from fastapi import HTTPException
from starlette.requests import Request
from fastapi.security import HTTPAuthorizationCredentials

KEY_A = 'test-only-Api-7D9da4a732f5bB6510efAbC87302'
KEY_B = 'test-only-OAuth-33e0c9d6A415bfEf7264d8915041'


class FoundationTests(unittest.TestCase):
    def setUp(self):
        environment = patch.dict(os.environ, {'PATH': os.defpath, 'PYTHON_DOTENV_DISABLED': '1'}, clear=True)
        environment.start()
        self.addCleanup(environment.stop)

    def request(self, path='/api/v1/admin/config', method='GET', peer='198.51.100.9', **headers):
        return Request({'type': 'http', 'method': method, 'scheme': 'http', 'path': path, 'query_string': b'',
                        'headers': [(name.lower().encode(), value.encode()) for name, value in headers.items()],
                        'client': (peer, 1000), 'server': ('test', 80)})

    def test_missing_empty_weak_and_wrong_api_keys_never_authenticate(self):
        for secret in ('', 'abc', 'a' * 64, 'OskarBot_2026_super_secret_aaaaaaaaaaaaaa'):
            with patch.dict(os.environ, {'DASHBOARD_API_KEY': secret}):
                with self.assertRaises(HTTPException) as error:
                    verify_api_key(self.request(), HTTPAuthorizationCredentials(scheme='Bearer', credentials=secret or 'x'))
                self.assertEqual(error.exception.status_code, 503)
        with patch.dict(os.environ, {'DASHBOARD_API_KEY': KEY_A}):
            for supplied in (None, HTTPAuthorizationCredentials(scheme='Bearer', credentials='wrong')):
                with self.assertRaises(HTTPException) as error: verify_api_key(self.request(), supplied)
                self.assertEqual(error.exception.status_code, 401)
            self.assertEqual(verify_api_key(self.request(), HTTPAuthorizationCredentials(scheme='Bearer', credentials=KEY_A)), KEY_A)

    def test_development_exception_needs_explicit_loopback_listener_and_peer(self):
        with self.assertRaises(RuntimeError): security_keys.validate_api_startup()
        with patch.dict(os.environ, {'CLOUDTIX_ENV': 'development', 'ALLOW_KEYLESS_API': 'true', 'API_BIND_HOST': '127.0.0.1'}):
            security_keys.validate_api_startup()
            self.assertEqual(verify_api_key(self.request(peer='127.0.0.1'), None), 'no-key-configured')
            with self.assertRaises(HTTPException): verify_api_key(self.request(**{'x-forwarded-for': '127.0.0.1'}), None)
            with patch.dict(os.environ, {'API_BIND_HOST': '0.0.0.0'}):
                with self.assertRaises(RuntimeError): security_keys.validate_api_startup()
                with self.assertRaises(HTTPException): verify_api_key(self.request(peer='127.0.0.1'), None)
            with patch.dict(os.environ, {'CLOUDTIX_ENV': 'production'}):
                with self.assertRaises(RuntimeError): security_keys.validate_api_startup()

    def test_partner_token_has_exact_method_and_route_scope(self):
        with patch.dict(os.environ, {'PREMIUM_PARTNER_TOKEN': KEY_B}):
            self.assertEqual(verify_api_key(self.request('/api/v1/premium/check/123', **{'x-partner-token': KEY_B}), None), 'partner-token')
            for path, method in [('/api/v1/admin/premium/check/123', 'GET'), ('/api/v1/premium/check/123/extra', 'GET'), ('/api/v1/premium/grant', 'GET'), ('/api/v1/admin/config', 'POST')]:
                with self.assertRaises(HTTPException): verify_api_key(self.request(path, method, **{'x-partner-token': KEY_B}), None)

    def test_purpose_keys_and_signed_claims_are_not_interchangeable(self):
        with patch.dict(os.environ, {'INTERNAL_ACTOR_SECRET': KEY_A, 'OAUTH_TOKEN_SECRET': KEY_B}):
            value = signed_claims.issue('INTERNAL_ACTOR_SECRET', 'actor-v1', {'actor': '123'}, now=100)
            self.assertEqual(signed_claims.verify(value, 'INTERNAL_ACTOR_SECRET', 'actor-v1', now=110)['actor'], '123')
            for name, purpose, now in [('OAUTH_TOKEN_SECRET', 'actor-v1', 110), ('INTERNAL_ACTOR_SECRET', 'other', 110), ('INTERNAL_ACTOR_SECRET', 'actor-v1', 131), ('INTERNAL_ACTOR_SECRET', 'actor-v1', 90)]:
                with self.assertRaises(ValueError): signed_claims.verify(value, name, purpose, now=now)
            with self.assertRaises(ValueError): signed_claims.verify(value[:-1] + ('A' if value[-1] != 'A' else 'B'), 'INTERNAL_ACTOR_SECRET', 'actor-v1', now=110)
            with patch.dict(os.environ, {'NEXTAUTH_SECRET': KEY_A}):
                with self.assertRaises(RuntimeError): security_keys.require_key('INTERNAL_ACTOR_SECRET')

    def test_role_lists_reject_expressions_objects_booleans_and_nested_values(self):
        for raw in ["__import__('os').system('echo bad')", '[True]', '[{}]', '[[1]]', '[0]', '[-1]', '[18446744073709551616]', '[1]' * 4096, '[' * 1100 + '1' + ']' * 1100]:
            with self.assertRaises(ValueError): parse_role_ids(raw)
        for raw in ('[123,456]', "['123', '456']", '(123,456)', '123,456'):
            self.assertEqual(parse_role_ids(raw), [123, 456])

        self.assertEqual(parse_role_ids('123'), [123])

    def test_refresh_token_explicit_rotation_never_overwrites_unknown_ciphertext(self):
        from utils import verification_tokens as tokens
        with patch.dict(os.environ, {'OAUTH_TOKEN_SECRET': KEY_A}):
            blob = tokens.encrypt_refresh_token('synthetic-refresh-token')
            self.assertTrue(blob.startswith('v2:'))
        with patch.dict(os.environ, {'OAUTH_TOKEN_SECRET': KEY_B}):
            self.assertIsNone(tokens.decrypt_refresh_token(blob))
            with self.assertRaises(ValueError): tokens.rotate_refresh_token(blob)
            with patch.dict(os.environ, {'OAUTH_TOKEN_LEGACY_KEYS': KEY_A}):
                self.assertEqual(tokens.decrypt_refresh_token(blob), 'synthetic-refresh-token')
                rotated = tokens.rotate_refresh_token(blob)
            self.assertEqual(tokens.decrypt_refresh_token(rotated), 'synthetic-refresh-token')
            self.assertIsNone(tokens.decrypt_refresh_token(rotated[:-4] + 'XXXX'))


    def test_pull_hash_binds_nonce_source_target_expiry_and_never_uses_api_key(self):
        from api.routes.verify import _pull_code_hash
        nonce = 'a'*32
        with patch.dict(os.environ, {'DASHBOARD_API_KEY': KEY_A}):
            with self.assertRaises(RuntimeError): _pull_code_hash(1,2,'1234','expires',nonce)
        with patch.dict(os.environ, {'OAUTH_TOKEN_SECRET': KEY_B}):
            expected = _pull_code_hash(1,2,'1234','expires',nonce)
            self.assertEqual(expected, _pull_code_hash(1,2,'1234','expires',nonce))
            for args in [(2,2,'1234','expires',nonce),(1,3,'1234','expires',nonce),(1,2,'9999','expires',nonce),(1,2,'1234','later',nonce),(1,2,'1234','expires','b'*32)]:
                self.assertNotEqual(expected,_pull_code_hash(*args))
        with patch.dict(os.environ, {'OAUTH_TOKEN_SECRET': KEY_A}):
            self.assertNotEqual(expected,_pull_code_hash(1,2,'1234','expires',nonce))

    def test_custom_bot_legacy_api_identity_is_explicit_decrypt_only(self):
        from cryptography.fernet import Fernet
        from utils import custom_bots
        import json
        old_key = base64.urlsafe_b64encode(hashlib.sha256(('cloudtix-custom-bot-v1:'+KEY_A).encode()).digest())
        old = Fernet(old_key).encrypt(b'synthetic-bot-token').decode()
        with patch.dict(os.environ, {'DASHBOARD_API_KEY':KEY_A,'CUSTOM_BOT_ENCRYPTION_KEY':KEY_B}):
            with self.assertRaises(ValueError): custom_bots.decrypt(old)
            with patch.dict(os.environ, {'CUSTOM_BOT_LEGACY_KEYS':json.dumps([KEY_A])}):
                self.assertEqual(custom_bots.decrypt(old),'synthetic-bot-token')
                rotated = custom_bots.rotate_encrypted_token(old)
            self.assertEqual(custom_bots.decrypt(rotated),'synthetic-bot-token')
            with self.assertRaises(ValueError): custom_bots.decrypt(old)

if __name__ == '__main__': unittest.main()
