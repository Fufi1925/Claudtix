"""No public nodes or public passwords are silently contacted."""
import os
from urllib.parse import urlsplit


def nodes():
    host = os.getenv('LAVALINK_HOST', '').strip()
    password = os.getenv('LAVALINK_PASSWORD', '').strip()
    if not host:
        return []
    if len(password) < 16 or password.lower() in {'youshallnotpass', 'https://dsc.gg/ajidevserver'}:
        raise ValueError('LAVALINK_PASSWORD requires a private unpredictable secret of at least 16 characters')
    secure = os.getenv('LAVALINK_SECURE', 'true').lower() == 'true'
    uri = host if '://' in host else ('https://' if secure else 'http://') + host
    parsed = urlsplit(uri)
    if parsed.username or parsed.password or parsed.path not in ('', '/') or parsed.query or parsed.fragment or not parsed.hostname:
        raise ValueError('Invalid LAVALINK_HOST')
    if parsed.scheme != 'https' and not (parsed.scheme == 'http' and os.getenv('LAVALINK_ALLOW_INSECURE_PRIVATE', 'false').lower() == 'true' and parsed.hostname in {'localhost', '127.0.0.1', '::1', 'lavalink'}):
        raise ValueError('Lavalink requires TLS; private local HTTP requires explicit opt-in')
    port = os.getenv('LAVALINK_PORT', '').strip()
    if port and not parsed.port:
        if not port.isdigit() or not 1 <= int(port) <= 65535: raise ValueError('Invalid LAVALINK_PORT')
        uri = uri.rstrip('/') + ':' + port
    return [(uri.rstrip('/'), password)]
