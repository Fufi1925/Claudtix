"""Small fixed-algorithm, purpose-separated internal assertions (not user JWTs)."""
import base64
import hashlib
import hmac
import json
import re
import secrets
import time
from utils.security_keys import require_key


def _encode(data):
    return base64.urlsafe_b64encode(data).rstrip(b'=').decode('ascii')


def issue(key_name, purpose, payload, *, ttl=30, now=None):
    now = int(time.time() if now is None else now)
    body = {**payload, 'v': 1, 'iat': now, 'exp': now + ttl, 'jti': secrets.token_hex(16)}
    encoded = _encode(json.dumps(body, separators=(',', ':'), sort_keys=True).encode())
    signature = hmac.new(require_key(key_name).encode(), (purpose + '.' + encoded).encode(), hashlib.sha256).digest()
    return encoded + '.' + _encode(signature)


def verify(value, key_name, purpose, *, max_age=30, now=None):
    if not isinstance(value, str) or len(value) > 8192 or not re.fullmatch(r'[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}', value):
        raise ValueError('Invalid signed assertion')
    encoded, signature = value.split('.')
    expected = _encode(hmac.new(require_key(key_name).encode(), (purpose + '.' + encoded).encode(), hashlib.sha256).digest())
    if not hmac.compare_digest(signature, expected):
        raise ValueError('Invalid signed assertion')
    try:
        body = json.loads(base64.urlsafe_b64decode(encoded + '=' * (-len(encoded) % 4)))
    except (ValueError, UnicodeError):
        raise ValueError('Invalid signed assertion') from None
    now = time.time() if now is None else now
    if (not isinstance(body, dict) or body.get('v') != 1 or type(body.get('iat')) is not int
            or type(body.get('exp')) is not int or not 0 < body['exp'] - body['iat'] <= max_age
            or body['iat'] > now + 5 or body['exp'] <= now
            or not re.fullmatch(r'[a-f0-9]{32}', str(body.get('jti', '')))):
        raise ValueError('Expired or invalid signed assertion')
    return body


def worker_actor_key(guild_id, runtime_id):
    """A worker assertion cannot authenticate requests to its parent or siblings."""
    import hmac
    return hmac.new(require_key('INTERNAL_ACTOR_SECRET').encode(),
                    f'cloudtix:worker-actor:v1:{guild_id}:{runtime_id}'.encode(), hashlib.sha256).hexdigest()
