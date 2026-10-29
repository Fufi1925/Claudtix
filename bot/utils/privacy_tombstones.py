"""A restore must not undo a completed subject erasure or its audit ledger."""
import hashlib
from pathlib import Path
import re
import sqlite3
import time
import sys
from contextlib import contextmanager

PROTECTED_FILE = 'db/security_actions.db'

def ledger_path():
    module = sys.modules.get('api.trusted_actor')
    return getattr(module, 'DB_PATH', PROTECTED_FILE)

@contextmanager
def connection():
    Path(ledger_path()).parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(ledger_path(), timeout=10) as db:
        db.execute('CREATE TABLE IF NOT EXISTS privacy_erased(subject_hash TEXT PRIMARY KEY, erased_at REAL NOT NULL)')
        yield db


def fingerprint(user_id):
    return hashlib.sha256(('cloudtix:erased-subject:v1:' + str(user_id)).encode()).hexdigest()


def mark(user_id):
    with connection() as db:
        db.execute('INSERT INTO privacy_erased VALUES(?,?) ON CONFLICT(subject_hash) DO UPDATE SET erased_at=MAX(erased_at,excluded.erased_at)', (fingerprint(user_id), time.time()))


def erased_hashes():
    if not Path(ledger_path()).is_file(): return set()
    with sqlite3.connect(ledger_path(), timeout=10) as db:
        if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='privacy_erased'").fetchone(): return set()
        return {row[0] for row in db.execute('SELECT subject_hash FROM privacy_erased')}


def merge_ledger(source):
    """Import only validated tombstones, never replace live nonces, rights or audit."""
    with sqlite3.connect('file:' + str(Path(source).resolve()) + '?mode=ro', uri=True) as old:
        table = old.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='privacy_erased'").fetchone()
        rows = old.execute('SELECT subject_hash,erased_at FROM privacy_erased LIMIT 100001').fetchall() if table else []
    if len(rows) > 100000 or any(not re.fullmatch(r'[a-f0-9]{64}', str(h)) or not isinstance(t,(int,float)) or t < 0 or t > time.time()+60 for h,t in rows):
        raise ValueError('Invalid privacy tombstone ledger')
    with connection() as db:
        db.executemany('INSERT INTO privacy_erased VALUES(?,?) ON CONFLICT(subject_hash) DO UPDATE SET erased_at=MAX(erased_at,excluded.erased_at)',rows)


def reapply():
    """After restoring, reapply historical erasures before reporting success."""
    erased = erased_hashes()
    if not erased: return 0
    from api.config_transfer import iter_database_files
    targets = set(); scanned = 0; deadline = time.monotonic()+120
    for path in iter_database_files():
        with sqlite3.connect(path, timeout=10) as db:
            tables = [row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")]
            for table in tables:
                quoted = '"' + table.replace('"','""') + '"'
                columns = {row[1] for row in db.execute('PRAGMA table_info('+quoted+')')}
                for column in columns & {'user_id','owner_id','actor_id','author_id','created_by','redeemed_by'}:
                    for (uid,) in db.execute('SELECT DISTINCT CAST("'+column+'" AS TEXT) FROM '+quoted+' WHERE "'+column+'" IS NOT NULL'):
                        scanned += 1
                        if scanned > 1000000 or time.monotonic() > deadline: raise ValueError('Privacy restore scan limit exceeded')
                        if re.fullmatch(r'[0-9]{1,20}',uid or '') and fingerprint(uid) in erased: targets.add(uid)
    from utils.privacy_erasure import erase_subject
    for uid in targets: erase_subject(uid)
    return len(targets)
