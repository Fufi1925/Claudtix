"""Private configuration plus the explicitly selected historical public profile."""
import os
import re
from urllib.parse import urlsplit

# Public service configuration published by its operator, not user secrets:
# https://github.com/AjieDev/Free-Lavalink/blob/master/README.md
# These are the same TLS fallback nodes used before the local-node migration.
LEGACY_NODES = (
    ('https://lavalinkv4.serenetia.com', 'https://dsc.gg/ajidevserver'),
    ('https://lavalink.serenetia.com', 'https://dsc.gg/ajidevserver'),
)


def legacy_mode():
    return os.getenv('CLOUDTIX_LAVALINK_PROFILE', 'private').strip().lower() == 'legacy'


class ConfigurationError(ValueError):
    def __init__(self, code, fields):
        self.code, self.fields = code, list(fields)
        super().__init__(code + ': ' + ', '.join(fields))


def nodes():
    host = os.getenv('LAVALINK_HOST', '').strip()
    password = os.getenv('LAVALINK_PASSWORD', '')
    if legacy_mode():
        try:
            hostname = urlsplit(host if '://' in host else 'https://' + host).hostname
        except ValueError:
            hostname = None
        # Never forward a private operator password to a public fallback.
        if not host or hostname in {'lavalink.jirayu.net','lava-v4.ajieblogs.eu.org','lavalinkv4.serenetia.com','lavalink.serenetia.com','127.0.0.1','localhost','::1','lavalink'}:
            return list(LEGACY_NODES)
    if not host:
        return []
    if len(password.strip()) < 16 or any(char in password for char in '\r\n') or password.strip().lower() in {'youshallnotpass', 'https://dsc.gg/ajidevserver'}:
        raise ConfigurationError('invalid_password', ['LAVALINK_PASSWORD'])
    setting = os.getenv('LAVALINK_SECURE', 'true').strip().lower()
    if setting not in ('true', 'false'):
        raise ConfigurationError('invalid_tls_setting', ['LAVALINK_SECURE'])
    secure = setting == 'true'
    uri = host if '://' in host else ('https://' if secure else 'http://') + host
    try:
        parsed = urlsplit(uri)
        current_port = parsed.port
    except ValueError:
        raise ConfigurationError('invalid_host', ['LAVALINK_HOST']) from None
    if any(ord(char) <= 32 for char in host) or not re.fullmatch(r'[A-Za-z0-9.:-]+', parsed.hostname or ''):
        raise ConfigurationError('invalid_host', ['LAVALINK_HOST'])
    if parsed.username or parsed.password or parsed.path not in ('', '/') or parsed.query or parsed.fragment or not parsed.hostname:
        raise ConfigurationError('invalid_host', ['LAVALINK_HOST'])
    if current_port is not None and not 1 <= current_port <= 65535:
        raise ConfigurationError('invalid_port', ['LAVALINK_HOST'])
    if parsed.netloc.endswith(':'):
        raise ConfigurationError('invalid_port', ['LAVALINK_HOST'])
    if parsed.scheme != 'https' and not (parsed.scheme == 'http' and os.getenv('LAVALINK_ALLOW_INSECURE_PRIVATE', 'false').strip().lower() == 'true' and parsed.hostname in {'localhost', '127.0.0.1', '::1', 'lavalink'}):
        raise ConfigurationError('tls_required', ['LAVALINK_HOST', 'LAVALINK_SECURE'])
    port = os.getenv('LAVALINK_PORT', '').strip()
    if port:
        if not port.isdigit() or not 1 <= int(port) <= 65535:
            raise ConfigurationError('invalid_port', ['LAVALINK_PORT'])
        if current_port is not None and current_port != int(port):
            raise ConfigurationError('conflicting_ports', ['LAVALINK_HOST', 'LAVALINK_PORT'])
        if current_port is None:
            uri = uri.rstrip('/') + ':' + port
    return [(uri.rstrip('/'), password)]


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
            'invalid_password': 'LAVALINK_PASSWORD muss mit dem privaten Serverpasswort übereinstimmen und mindestens 16 Zeichen haben. Ein öffentliches Standardpasswort wird nicht verwendet.',
            'invalid_host': 'LAVALINK_HOST muss eine Serveradresse ohne Pfad, eingebettete Zugangsdaten oder zusätzliche Parameter sein.',
            'invalid_port': 'Der Lavalink-Port muss eine Zahl von 1 bis 65535 sein.',
            'conflicting_ports': 'Der Port in LAVALINK_HOST und LAVALINK_PORT widersprechen sich. Nur einen Port eintragen oder beide angleichen.',
            'tls_required': 'Externe Lavalink-Verbindungen benötigen HTTPS. Lokales HTTP benötigt die ausdrückliche private Freigabe.',
            'invalid_tls_setting': 'LAVALINK_SECURE erwartet true oder false.',
        }
        return dict(base, code=error.code, fields=error.fields, detail=details[error.code])
    if not configured:
        return dict(base, code='not_configured', fields=['LAVALINK_HOST', 'LAVALINK_PASSWORD'],
                    detail='Kein Musikserver eingerichtet. Die aktuelle Infynix-start.py richtet bei leerem LAVALINK_HOST einen privaten lokalen Lavalink ein. Alternativ Host und passendes privates Passwort eines eigenen HTTPS-Servers beim Bot eintragen. Warten allein behebt das nicht.')
    code = 'connecting' if phase == 'connecting' or any(str(s).upper() == 'CONNECTING' for s in states.values()) else 'disconnected'
    return dict(base, configured=True, code=code,
                detail='Die Verbindung zum Musikserver wird aufgebaut.' if code == 'connecting' else 'Lavalink ist eingerichtet, aber nicht verbunden. Im Bot-Log Erreichbarkeit, TLS und übereinstimmende Passwörter prüfen.')


def user_message(guild_id=None):
    from utils import guild_locale
    code = diagnostic()['code']
    german = guild_locale.language(guild_id) == 'de'
    if code == 'not_configured' or code.startswith('invalid_') or code in ('tls_required', 'conflicting_ports'):
        return ('Die Musikwiedergabe ist noch nicht korrekt eingerichtet. Der Bot-Betreiber muss den Musikserver verbinden; bloßes Warten behebt das nicht.' if german else
                'Music playback is not set up correctly yet. The bot operator needs to connect the music server; waiting alone will not fix this.')
    if code == 'local_setup_failed':
        return ('Der lokale Musikserver konnte nicht starten. Bitte den Bot-Betreiber informieren; der übrige Bot ist verfügbar.' if german else
                'The local music server could not start. Please contact the bot operator; the rest of the bot is available.')
    return ('Die Verbindung zum Musikserver ist gerade nicht bereit. Bitte später erneut versuchen; bei anhaltenden Problemen den Bot-Betreiber informieren.' if german else
            'The music server connection is not ready. Please try again later; if this continues, contact the bot operator.')
