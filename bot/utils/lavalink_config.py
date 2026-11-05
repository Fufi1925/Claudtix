"""Operator-configured Lavalink v4 endpoints. Never select public defaults."""
import json
import os
import re
from dataclasses import dataclass, field
from urllib.parse import urlsplit


def legacy_mode():
    # Preserve the old direct-track playback preference, never its public hosts.
    return os.getenv('CLOUDTIX_LAVALINK_PROFILE', 'external').strip().lower() == 'legacy'


class ConfigurationError(ValueError):
    def __init__(self, code, fields):
        self.code, self.fields = code, list(fields)
        super().__init__(code + ': ' + ', '.join(fields))


def limit(name, default, low, high):
    try:
        return max(low, min(high, int(os.getenv(name, str(default)))))
    except (TypeError, ValueError):
        return default


@dataclass(frozen=True)
class NodeConfig:
    identifier: str
    uri: str
    password: str = field(repr=False)


def _node(host, port, password, secure, identifier, field_name):
    def bad(code):
        raise ConfigurationError(code, [field_name])
    if not isinstance(host, str) or not host.strip(): bad('invalid_host')
    host = host.strip()
    if not isinstance(password, str) or not password.strip() or any(c in password for c in '\r\n'):
        bad('invalid_password')
    # Existing Egg passwords remain usable; recommend a long random value in docs.
    if isinstance(secure, bool): secure = str(secure).lower()
    if str(secure).lower() not in ('true', 'false'): bad('invalid_tls_setting')
    secure = str(secure).lower() == 'true'
    uri = host if '://' in host else ('https://' if secure else 'http://') + host
    try:
        parsed = urlsplit(uri)
        current_port = parsed.port
    except ValueError:
        bad('invalid_host')
    if (any(ord(c) <= 32 for c in host) or not re.fullmatch(r'[A-Za-z0-9.:-]+', parsed.hostname or '')
        or parsed.username or parsed.password or parsed.path not in ('', '/') or parsed.query or parsed.fragment):
        bad('invalid_host')
    if parsed.scheme != ('https' if secure else 'http'): bad('tls_mismatch')
    if current_port == 0 or parsed.netloc.endswith(':'): bad('invalid_port')
    port = str(port or '').strip()
    if port:
        if not port.isdigit() or not 1 <= int(port) <= 65535: bad('invalid_port')
        if current_port is not None and current_port != int(port): bad('conflicting_ports')
        if current_port is None: uri = uri.rstrip('/') + ':' + port
    if not isinstance(identifier, str) or not re.fullmatch(r'[A-Za-z0-9_-]{1,64}', identifier): bad('invalid_node_id')
    return NodeConfig(identifier, uri.rstrip('/'), password)


def configurations():
    result = []
    host = os.getenv('LAVALINK_HOST', '').strip()
    if host:
        result.append(_node(host, os.getenv('LAVALINK_PORT', ''), os.getenv('LAVALINK_PASSWORD', ''),
                            os.getenv('LAVALINK_SECURE', 'true').strip().lower(),
                            os.getenv('LAVALINK_NODE_ID', 'infynix-primary'), 'LAVALINK_HOST / PORT / PASSWORD / SECURE'))
    raw = os.getenv('LAVALINK_FALLBACK_NODES', '').strip()
    if raw:
        try:
            if len(raw) > 16384: raise ValueError()
            fallbacks = json.loads(raw)
            if not isinstance(fallbacks, list) or len(fallbacks) > 3: raise ValueError()
            for index, entry in enumerate(fallbacks):
                if not isinstance(entry, dict): raise ValueError()
                result.append(_node(entry.get('host', ''), entry.get('port', ''), entry.get('password', ''),
                                    entry.get('secure', True), entry.get('id', f'fallback-{index+1}'), 'LAVALINK_FALLBACK_NODES'))
        except (ValueError, TypeError) as error:
            if isinstance(error, ConfigurationError): raise
            raise ConfigurationError('invalid_fallbacks', ['LAVALINK_FALLBACK_NODES']) from None
    if len({node.identifier for node in result}) != len(result) or len({node.uri for node in result}) != len(result):
        raise ConfigurationError('duplicate_nodes', ['LAVALINK_NODE_ID', 'LAVALINK_FALLBACK_NODES'])
    return result


def nodes():
    """Compatibility shape for the existing health/dashboard interfaces."""
    return [(node.uri, node.password) for node in configurations()]


def connected(status):
    return str(getattr(status, 'name', status)).strip().rsplit('.', 1)[-1].upper() == 'CONNECTED'


def node_states():
    try:
        import wavelink
        return {str(key): str(getattr(node.status, 'name', node.status))
                for key, node in dict(wavelink.Pool.nodes).items()}
    except (ImportError, AttributeError, TypeError):
        return {}


def diagnostic(phase=None):
    states = node_states()
    ready = any(connected(state) for state in states.values())
    base = {'ready': ready, 'nodes': states, 'fields': [], 'configured': False}
    if ready:
        return dict(base, configured=True, code='connected', detail='Lavalink ist verbunden.')
    if os.getenv('CLOUDTIX_LOCAL_LAVALINK_STATUS') == 'setup_failed':
        return dict(base, code='local_setup_failed', detail='Der lokale Musikserver konnte nicht starten. Im Infynix-Projekt das private Log .lavalink-runtime/console.log und freien Speicher prüfen; der übrige Bot läuft weiter.')
    try:
        configured = bool(nodes())
    except ConfigurationError as error:
        details = {
            'invalid_password': 'LAVALINK_PASSWORD fehlt oder enthält ungültige Zeilenumbrüche. Es muss dem Passwort der Lavalink-Vorlage entsprechen.',
            'invalid_host': 'LAVALINK_HOST muss eine Serveradresse ohne Pfad, eingebettete Zugangsdaten oder zusätzliche Parameter sein.',
            'invalid_port': 'Der Lavalink-Port muss eine Zahl von 1 bis 65535 sein.',
            'conflicting_ports': 'Der Port in LAVALINK_HOST und LAVALINK_PORT widersprechen sich. Nur einen Port eintragen oder beide angleichen.',
            'tls_mismatch': 'URL und LAVALINK_SECURE widersprechen sich. Bei HTTPS true, bei einem HTTP-Port false eintragen.',
            'invalid_node_id': 'Node-IDs dürfen nur Buchstaben, Ziffern, Unterstrich und Bindestrich enthalten.',
            'invalid_fallbacks': 'LAVALINK_FALLBACK_NODES erwartet eine JSON-Liste mit höchstens drei eigenen Servern.',
            'duplicate_nodes': 'Node-ID und Adresse müssen je Musikserver eindeutig sein.',
            'invalid_tls_setting': 'LAVALINK_SECURE erwartet true oder false.',
        }
        return dict(base, code=error.code, fields=error.fields, detail=details[error.code])
    if not configured:
        return dict(base, code='not_configured', fields=['LAVALINK_HOST', 'LAVALINK_PASSWORD'],
                    detail='Kein Musikserver eingerichtet. Host, Port, Passwort und TLS des separaten Lavalink-Servers beim Bot eintragen. Es wird kein öffentlicher oder lokaler Ersatzserver gestartet. Warten allein behebt das nicht.')
    code = 'connecting' if phase == 'connecting' or any(str(s).upper() == 'CONNECTING' for s in states.values()) else 'disconnected'
    return dict(base, configured=True, code=code,
                detail='Die Verbindung zum Musikserver wird aufgebaut.' if code == 'connecting' else 'Lavalink ist eingerichtet, aber nicht verbunden. Im Bot-Log Erreichbarkeit, TLS und übereinstimmende Passwörter prüfen.')


def user_message(guild_id=None):
    from utils import guild_locale
    code = diagnostic()['code']
    german = guild_locale.language(guild_id) == 'de'
    if code == 'not_configured' or code.startswith('invalid_') or code in ('tls_mismatch', 'conflicting_ports', 'duplicate_nodes'):
        return ('Die Musikwiedergabe ist noch nicht korrekt eingerichtet. Der Bot-Betreiber muss den Musikserver verbinden; bloßes Warten behebt das nicht.' if german else
                'Music playback is not set up correctly yet. The bot operator needs to connect the music server; waiting alone will not fix this.')
    if code == 'local_setup_failed':
        return ('Der lokale Musikserver konnte nicht starten. Bitte den Bot-Betreiber informieren; der übrige Bot ist verfügbar.' if german else
                'The local music server could not start. Please contact the bot operator; the rest of the bot is available.')
    return ('Die Verbindung zum Musikserver ist gerade nicht bereit. Bitte später erneut versuchen; bei anhaltenden Problemen den Bot-Betreiber informieren.' if german else
            'The music server connection is not ready. Please try again later; if this continues, contact the bot operator.')
