"""Confirmed, two-factor owner maintenance, independent recovery and audit."""
import hashlib
import json
import os
from pathlib import Path
import sqlite3
import time
import uuid
from utils.security_keys import require_key
from utils.signed_claims import issue, verify
from utils import owner_louckup

DB_PATH = 'db/security_actions.db'


def owners():
    configured = {x.strip() for x in os.getenv('MAINTENANCE_OWNER_IDS', '').split(',') if x.strip()}
    return configured & owner_louckup.owner_ids()


def challenge(actor, guild):
    if str(actor) not in owners():
        raise PermissionError('Maintenance owner required')
    return issue('MAINTENANCE_CONFIRM_SECRET', 'cloudtix:shift-reset:v1', {'actor': str(actor), 'guild': str(guild)}, ttl=120)


def authorize(actor, guild, token, code):
    if str(actor) not in owners():
        raise PermissionError('Maintenance owner required')
    claim = verify(token, 'MAINTENANCE_CONFIRM_SECRET', 'cloudtix:shift-reset:v1', max_age=120)
    if claim.get('actor') != str(actor) or claim.get('guild') != str(guild):
        raise PermissionError('Confirmation target mismatch')
    owner_louckup.unlock(str(actor), 'maintenance:' + claim['jti'], str(code))
    from api.trusted_actor import consume
    if not consume(claim):
        raise PermissionError('Confirmation already consumed')
    return claim['jti']


def audit(actor, guild, event, detail=''):
    Path(DB_PATH).parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(DB_PATH) as db:
        db.execute('CREATE TABLE IF NOT EXISTS maintenance_audit(id TEXT PRIMARY KEY, actor TEXT, guild TEXT, event TEXT, detail TEXT, created REAL)')
        db.execute('INSERT INTO maintenance_audit VALUES(?,?,?,?,?,?)', (uuid.uuid4().hex, str(actor), str(guild), event, detail, time.time()))


def recovery_copy(source, actor, guild):
    from api.umzug import _konsistente_kopie
    directory = Path('db/backups/maintenance') / uuid.uuid4().hex
    directory.mkdir(parents=True, mode=0o700)
    target = directory / 'team_operations.db'
    _konsistente_kopie(str(source), str(target))
    os.chmod(target, 0o600)
    digest = hashlib.sha256(target.read_bytes()).hexdigest()
    audit(actor, guild, 'shift_reset_backup', str(target) + ':sha256:' + digest)
    return str(target)
