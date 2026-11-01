"""Restore host-private identities; personal enrollment remains explicit.

Generic update starters carry no keys. They can reuse an already enrolled
private registry, never create a replacement identity on their own.
"""
import base64
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import stat
import subprocess
import sys
import tempfile

SECURITY_BUNDLE = ''
SECURITY_KEYS = (
    'DASHBOARD_API_KEY', 'NEXTAUTH_SECRET', 'INTERNAL_ACTOR_SECRET',
    'VERIFICATION_OAUTH_SECRET', 'OAUTH_TOKEN_SECRET',
    'CUSTOM_BOT_ENCRYPTION_KEY', 'LOUCKUP_SECRET_KEY',
    'BACKUP_SIGNING_KEY', 'MAINTENANCE_CONFIRM_SECRET',
    'OWNER_LOUCKUP_TOTP_SECRET',
)
SECURITY_RINGS = ('CUSTOM_BOT_LEGACY_KEYS', 'OAUTH_TOKEN_LEGACY_KEYS', 'LOUCKUP_LEGACY_KEYS', 'BACKUP_LEGACY_KEYS')


def _private_path(path, directory=False):
    if path.is_symlink():
        raise ValueError('Verknuepfter Sicherheits-Konfigurationspfad; keine Aenderung.')
    if path.exists():
        info = path.stat()
        kind = stat.S_ISDIR(info.st_mode) if directory else stat.S_ISREG(info.st_mode)
        if not kind or info.st_uid != os.getuid() or info.st_mode & 0o077:
            raise ValueError('Sicherheitskonfiguration benoetigt private eigene Dateirechte.')


def _read_private_json(path):
    _private_path(path)
    if path.stat().st_size > 128 * 1024:
        raise ValueError('Sicherheitskonfiguration ist zu gross.')
    try:
        value = json.loads(path.read_text())
    except (ValueError, UnicodeError):
        raise ValueError('Sicherheitskonfiguration unlesbar; bestehende Datei erhalten.') from None
    if not isinstance(value, dict):
        raise ValueError('Ungueltige Sicherheitskonfiguration.')
    return value


def _write_private_once(path, value):
    """Publish a complete private file without replacing an existing identity."""
    _private_path(path.parent, directory=True)
    descriptor, temporary = tempfile.mkstemp(prefix='.security-stage-', dir=path.parent)
    try:
        with os.fdopen(descriptor, 'w') as target:
            json.dump(value, target, ensure_ascii=True, sort_keys=True)
            target.flush()
            os.fsync(target.fileno())
        os.link(temporary, path)  # Exclusive even if another startup races us.
    finally:
        os.unlink(temporary)


def read_previous_security(project):
    """Read only relevant old identities; never log child stdout or exceptions."""
    selected = (*SECURITY_KEYS, *SECURITY_RINGS)
    env_file = project / '.env'
    louckup_file = project / 'louckup/.env'
    for path in (env_file, louckup_file):
        if path.is_symlink():
            raise ValueError('Verknuepfte bestehende ENV-Datei; keine Migration.')
        if path.exists() and (not path.is_file() or path.stat().st_size > 256 * 1024):
            raise ValueError('Bestehende ENV-Datei ungueltig; keine Migration.')
    interpreter = project / '.venv-wispbyte/bin/python'
    # The existing Infynix installation already has python-dotenv in this venv.
    # A new empty installation must configure its panel values independently.
    if env_file.exists() or louckup_file.exists():
        if not interpreter.is_file():
            raise ValueError('Bestehende Python-Laufzeit fehlt; ENV-Migration sicher gestoppt.')
        code = '''import json,os,sys
from dotenv import load_dotenv,dotenv_values
from pathlib import Path
p=Path(sys.argv[1]);names=json.loads(sys.argv[2])
load_dotenv(p/'.env',override=False)
values={k:os.environ.get(k,'') for k in names}
extra=dotenv_values(p/'louckup/.env') if (p/'louckup/.env').is_file() else {}
values['__louckup_previous']=values.get('LOUCKUP_SECRET_KEY') or extra.get('LOUCKUP_SECRET_KEY') or values.get('DASHBOARD_API_KEY','')
required=('TOKEN','AIVEN_DATABASE_URL','AIVEN_CA_CERT','CLOUDTIX_STORAGE_SCOPE','NEXTAUTH_URL','PORT')
values['__missing']=[k for k in required if not os.environ.get(k,'').strip()]
print(json.dumps(values))
'''
        try:
            child = subprocess.run([str(interpreter), '-I', '-c', code, str(project), json.dumps(selected)],
                                   capture_output=True, text=True, timeout=15, check=True)
            if len(child.stdout) > 128 * 1024:
                raise ValueError()
            values = json.loads(child.stdout)
        except (OSError, subprocess.SubprocessError, ValueError):
            raise ValueError('Bisherige ENV konnte nicht sicher gelesen werden; nichts rotiert.') from None
    else:
        values = {key: os.environ.get(key, '') for key in selected}
        values['__louckup_previous'] = values.get('LOUCKUP_SECRET_KEY') or values.get('DASHBOARD_API_KEY', '')
        required = ('TOKEN', 'AIVEN_DATABASE_URL', 'AIVEN_CA_CERT', 'CLOUDTIX_STORAGE_SCOPE', 'NEXTAUTH_URL', 'PORT')
        values['__missing'] = [key for key in required if not os.environ.get(key, '').strip()]
    if values.get('__missing'):
        raise ValueError('Bestehende Pflichtkonfiguration fehlt: ' + ', '.join(values['__missing']))
    if any(not isinstance(v, str) or len(v) > 20000 for k, v in values.items() if k != '__missing'):
        raise ValueError('Ungueltige bisherige Schluesselkonfiguration.')
    return values


def _legacy_ring(raw, previous, current):
    if not raw.strip():
        ring = []
    else:
        try:
            ring = json.loads(raw)
        except ValueError:
            ring = raw.split(',')
    if not isinstance(ring, list) or any(not isinstance(x, str) or not 16 <= len(x.strip()) <= 4096 for x in ring):
        raise ValueError('Bisheriger Legacy-Schluesselring ungueltig; nichts ersetzt.')
    if previous and previous != current:
        if not 16 <= len(previous) <= 4096:
            raise ValueError('Bisherige Verschluesselungsidentitaet ungueltig; nichts ersetzt.')
        ring.append(previous)
    ring = list(dict.fromkeys(x.strip() for x in ring if x.strip() != current))
    if len(ring) > 4:
        raise ValueError('Legacy-Schluesselring voll; keine alte Identitaet verworfen.')
    return json.dumps(ring)


def prepare_security_environment(project):
    proposed = None
    identity = None
    if SECURITY_BUNDLE:
        try:
            proposed = json.loads(base64.b64decode(SECURITY_BUNDLE, validate=True))
        except (ValueError, UnicodeError):
            raise ValueError('Persoenliches Sicherheitspaket ungueltig.') from None
        if not isinstance(proposed, dict) or set(proposed) != set(SECURITY_KEYS) or any(not isinstance(x, str) for x in proposed.values()):
            raise ValueError('Persoenliches Sicherheitspaket unvollstaendig.')
        identity = hashlib.sha256(json.dumps(proposed, sort_keys=True).encode()).hexdigest()
    directory = project / '.security-start'
    _private_path(directory, directory=True)
    marker = directory / 'active.json'
    _private_path(marker)
    if marker.exists():
        saved = _read_private_json(marker)
        fingerprint = saved.get('proposal_sha256')
        if saved.get('version') != 1 or not isinstance(fingerprint, str) or len(fingerprint) != 64 or any(c not in '0123456789abcdef' for c in fingerprint):
            raise ValueError('Gespeicherte Sicherheitsidentitaet ungueltig; keine automatische Rotation.')
        if identity is not None and fingerprint != identity:
            raise ValueError('Andere Sicherheitsidentitaet gespeichert; keine automatische Rotation.')
        if not isinstance(saved.get('values'), dict) or set(saved['values']) != set(SECURITY_KEYS) | set(SECURITY_RINGS):
            raise ValueError('Gespeicherte Sicherheitskonfiguration unvollstaendig.')
        if any(not isinstance(value, str) or len(value) > 20000 for value in saved['values'].values()):
            raise ValueError('Gespeicherte Sicherheitswerte ungueltig.')
        if proposed is not None:
            for key in SECURITY_KEYS:
                if key != 'OWNER_LOUCKUP_TOTP_SECRET' and saved['values'][key] != proposed[key]:
                    raise ValueError('Gespeicherter Schluessel passt nicht zum persoenlichen Starter.')
        return saved
    if proposed is None:
        # No enrollment, no generated key and no fallback to another purpose's
        # identity. The normal required-variable validation still applies.
        return None
    old = read_previous_security(project)
    values = dict(proposed)
    # Preserve an already enrolled authenticator, and do not add maintenance owners.
    values['OWNER_LOUCKUP_TOTP_SECRET'] = old.get('OWNER_LOUCKUP_TOTP_SECRET', '')
    identities = {
        'CUSTOM_BOT_LEGACY_KEYS': (old.get('CUSTOM_BOT_ENCRYPTION_KEY') or old.get('OAUTH_TOKEN_SECRET') or old.get('DASHBOARD_API_KEY'), 'CUSTOM_BOT_ENCRYPTION_KEY'),
        'OAUTH_TOKEN_LEGACY_KEYS': (old.get('OAUTH_TOKEN_SECRET') or old.get('DASHBOARD_API_KEY'), 'OAUTH_TOKEN_SECRET'),
        'LOUCKUP_LEGACY_KEYS': (old.get('__louckup_previous'), 'LOUCKUP_SECRET_KEY'),
        'BACKUP_LEGACY_KEYS': (old.get('BACKUP_SIGNING_KEY'), 'BACKUP_SIGNING_KEY'),
    }
    for ring, (previous, current) in identities.items():
        values[ring] = _legacy_ring(old.get(ring, ''), (previous or '').strip(), values[current])
    previous = {key: old.get(key, '') for key in (*SECURITY_KEYS, *SECURITY_RINGS)}
    previous['LOUCKUP_SECRET_KEY'] = old.get('__louckup_previous', '')
    return {'version': 1, 'proposal_sha256': identity, 'values': values, 'previous': previous}


def activate_security_environment(project, prepared):
    if prepared is None:
        return
    # This runs only AFTER the verified source patch and successful pip check.
    spec = importlib.util.spec_from_file_location('cloudtix_starter_keys', project / 'bot/utils/security_keys.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    values = prepared['values']
    module.validate_values(values, [key for key in SECURITY_KEYS if key != 'OWNER_LOUCKUP_TOTP_SECRET'])
    # Validate every old ring using the same application validator.
    for ring in SECURITY_RINGS:
        _legacy_ring(values[ring], '', '')
    directory = project / '.security-start'
    _private_path(directory, directory=True)
    directory.mkdir(mode=0o700, exist_ok=True)
    marker = directory / 'active.json'
    _private_path(marker)
    if not marker.exists():
        snapshot = directory / 'previous-keys.json'
        _private_path(snapshot)
        if not snapshot.exists():
            _write_private_once(snapshot, prepared['previous'])
        elif _read_private_json(snapshot) != prepared['previous']:
            raise ValueError('Andere vorherige Schluesselsicherung vorhanden; keine Aenderung.')
        _write_private_once(marker, prepared)
    else:
        if _read_private_json(marker) != prepared:
            raise ValueError('Sicherheitskonfiguration hat sich waehrend des Starts geaendert.')
    os.environ.update(values)
    print('[CloudTIX] Sicherheitskonfiguration aktiv; bisherige Identitaeten privat erhalten. Keine Secret-Werte im Log.', flush=True)
