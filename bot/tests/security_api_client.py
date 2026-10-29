"""Authenticated synthetic BFF for feature tests, not an application auth bypass.

Negative authentication/proxy tests must use the ordinary TestClient/ASGITransport.
This client signs exactly the request bytes that httpx constructed and retains
all real application dependencies and middleware.
"""
import atexit
import hashlib
import json
import os
import sys
from pathlib import Path
import tempfile
from urllib.parse import parse_qs
from fastapi.testclient import TestClient as BaseClient
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from utils.signed_claims import issue

os.environ.setdefault('DASHBOARD_API_KEY', 'Synthetic-feature-api-key-N7q1cD8vL0mS3rA6xP9tB4')
os.environ.setdefault('INTERNAL_ACTOR_SECRET', 'Synthetic-feature-actor-key-A2s6mV9qD0nL4jP7rT1xB8')
_temporary = tempfile.TemporaryDirectory(prefix='cloudtix-feature-security-')
atexit.register(_temporary.cleanup)
from api import trusted_actor, rate_limits
trusted_actor.DB_PATH = str(Path(_temporary.name) / 'actions.db')
rate_limits.DB_PATH = str(Path(_temporary.name) / 'limits.db')

class TestClient(BaseClient):
    fixture_actor = '111111111111111111'
    def build_request(self, method, url, **kwargs):
        request = super().build_request(method, url, **kwargs)
        if request.url.path.startswith('/api/v1/'):
            body = request.read()
            actor = parse_qs(request.url.query.decode()).get('actor', [''])[0]
            if not actor:
                try: actor = str(json.loads(body).get('actor') or '')
                except (ValueError, AttributeError): pass
            if not actor.isdigit(): actor = self.fixture_actor
            payload = {'actor':actor,'owner':False,'service':'bff','method':request.method,'path':request.url.path,
                'query':request.url.query.decode(), 'body':hashlib.sha256(body).hexdigest(), 'headers':{k:v for k,v in request.headers.items() if k.startswith(('x-dashboard-', 'x-account-', 'x-louckup-'))}}
            request.headers.setdefault('Authorization', 'Bearer ' + os.environ['DASHBOARD_API_KEY'])
            request.headers.setdefault('X-Cloudtix-Actor', issue('INTERNAL_ACTOR_SECRET','cloudtix:actor:v1',payload))
        return request
