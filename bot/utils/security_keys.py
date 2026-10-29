"""Purpose-specific configuration and explicit decrypt-only legacy key rings."""
import ipaddress
import json
import os
import re

PURPOSE_KEYS = ('DASHBOARD_API_KEY', 'NEXTAUTH_SECRET', 'OAUTH_TOKEN_SECRET',
                'CUSTOM_BOT_ENCRYPTION_KEY', 'LOUCKUP_SECRET_KEY', 'INTERNAL_ACTOR_SECRET',
                'BACKUP_SIGNING_KEY', 'MAINTENANCE_CONFIRM_SECRET', 'VERIFICATION_OAUTH_SECRET', 'OWNER_LOUCKUP_TOTP_SECRET')
PLACEHOLDER = re.compile(r'change.?me|placeholder|your[_ -]|super[_ -]?secret|local-pull-confirmation', re.I)


def strong(value):
    return (isinstance(value, str) and value == value.strip() and 32 <= len(value) <= 4096
            and len(set(value)) >= 12 and not PLACEHOLDER.search(value))


def require_key(name, value=None):
    value = os.getenv(name, '') if value is None else value
    if not strong(value):
        raise RuntimeError(f'{name} must contain at least 32 unpredictable characters; no default is permitted')
    for other in PURPOSE_KEYS:
        if other != name and os.getenv(other, '').strip() == value:
            raise RuntimeError(f'{name} and {other} must use independent secrets')
    return value


def legacy_keys(name):
    """Explicitly supplied previous identities are ONLY used to decrypt data."""
    raw = os.getenv(name, '').strip()
    if not raw:
        return []
    try:
        values = json.loads(raw)
    except ValueError:
        values = raw.split(',')
    if not isinstance(values, list) or len(values) > 4 or any(not isinstance(key, str) or not 16 <= len(key.strip()) <= 4096 for key in values):
        raise RuntimeError(f'{name} must be a list of at most four previous keys')
    return list(dict.fromkeys(key.strip() for key in values))


def api_bind_host():
    return os.getenv('API_BIND_HOST', os.getenv('API_HOST', '0.0.0.0')).strip()


def explicit_local_development():
    if os.getenv('CLOUDTIX_ENV', 'production') not in {'development', 'test'} or os.getenv('ALLOW_KEYLESS_API', 'false').lower() != 'true':
        return False
    try:
        return ipaddress.ip_address(api_bind_host()).is_loopback
    except ValueError:
        return False


def validate_api_startup():
    if not os.getenv('DASHBOARD_API_KEY') and explicit_local_development():
        return
    require_key('DASHBOARD_API_KEY')
    require_key('INTERNAL_ACTOR_SECRET')


def validate_values(values, names):
    for name in names:
        value = values.get(name, '')
        if not strong(value): raise RuntimeError(f'{name} requires an independent unpredictable secret')
        for other in PURPOSE_KEYS:
            if other != name and values.get(other) == value:
                raise RuntimeError(f'{name} and {other} must be independent')
