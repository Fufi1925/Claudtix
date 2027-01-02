"""Persistent server language, setup visits and setup progress; delivery reads only memory."""
from contextlib import contextmanager
from contextvars import ContextVar
from pathlib import Path
import json
import sqlite3
import time

DB_PATH = "db/prefix.db"
LANGUAGES = ("en", "de")
# The steps of the setup page. Whether one is done follows from the module itself;
# only skipping and the place where somebody stopped are remembered here.
SETUP_STEPS = ("language", "welcome", "roles", "protection", "logs", "tickets")
OPTIONAL_STEPS = SETUP_STEPS[1:]
_languages = {}
_context = ContextVar("cloudtix_guild_language", default=None)


@contextmanager
def _connect():
    Path(DB_PATH).parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(DB_PATH, timeout=10)
    try:
        # The PostgreSQL-backed SQLite adapter otherwise acquires/releases a
        # remote lease for every autocommit statement, including every read.
        # Keep schema checks and related reads/writes in one bounded lease.
        db.execute("BEGIN")
        db.execute("CREATE TABLE IF NOT EXISTS prefixes(guild_id INTEGER PRIMARY KEY, prefix TEXT NOT NULL)")
        db.execute("CREATE TABLE IF NOT EXISTS guild_setup(guild_id INTEGER PRIMARY KEY, language TEXT NOT NULL DEFAULT 'en')")
        db.execute("CREATE TABLE IF NOT EXISTS guild_setup_visits(guild_id INTEGER NOT NULL, user_id INTEGER NOT NULL, PRIMARY KEY(guild_id,user_id))")
        db.execute("CREATE TABLE IF NOT EXISTS guild_setup_progress(guild_id INTEGER PRIMARY KEY, step TEXT NOT NULL DEFAULT '', skipped TEXT NOT NULL DEFAULT '[]', finished_at INTEGER NOT NULL DEFAULT 0)")
        yield db
        db.commit()
    finally:
        db.close()


def initialize():
    with _connect() as db:
        _languages.update({int(gid): lang for gid, lang in db.execute("SELECT guild_id,language FROM guild_setup") if lang in LANGUAGES})


def language(guild_id=None):
    return _languages.get(int(guild_id or _context.get() or 0), "en")


def current_guild():
    return _context.get()


@contextmanager
def scope(guild_id):
    token = _context.set(int(guild_id) if guild_id else None)
    closing = False
    try:
        yield
    except GeneratorExit:
        closing = True
        raise
    finally:
        try:
            _context.reset(token)
        except ValueError:
            # GC may finalize an abandoned generator in a foreign Context.
            # Never overwrite that context's guild. Normal misuse still raises.
            if not closing:
                raise


def _progress(db, guild_id):
    row = db.execute("SELECT step,skipped,finished_at FROM guild_setup_progress WHERE guild_id=?", (int(guild_id),)).fetchone()
    try:
        skipped = json.loads(row[1]) if row else []
    except ValueError:
        skipped = []
    return {"started": row is not None, "finished": bool(row and row[2]),
            "step": row[0] if row and row[0] in SETUP_STEPS else None,
            "skipped": [step for step in OPTIONAL_STEPS if step in skipped]}


def settings(guild_id, user_id=0):
    with _connect() as db:
        row = db.execute("SELECT language FROM guild_setup WHERE guild_id=?", (int(guild_id),)).fetchone()
        prefix = db.execute("SELECT prefix FROM prefixes WHERE guild_id=?", (int(guild_id),)).fetchone()
        seen = db.execute("SELECT 1 FROM guild_setup_visits WHERE guild_id=? AND user_id=?", (int(guild_id), int(user_id or 0))).fetchone()
        progress = _progress(db, guild_id)
    lang = row[0] if row and row[0] in LANGUAGES else "en"
    _languages[int(guild_id)] = lang
    return {"guild_id": str(guild_id), "language": lang, "prefix": prefix[0] if prefix else ">", "seen": bool(seen),
            "language_set": row is not None, "progress": progress}


def save_progress(guild_id, step=None, skip=None, unskip=None, finished=None):
    """Remember where the setup stopped. One lease, so two people cannot lose each other's skips."""
    if step is not None and step not in SETUP_STEPS:
        raise ValueError("Unknown setup step.")
    if any(value is not None and value not in OPTIONAL_STEPS for value in (skip, unskip)):
        raise ValueError("This setup step cannot be skipped.")
    with _connect() as db:
        current = _progress(db, guild_id)
        skipped = [key for key in OPTIONAL_STEPS if (key in current["skipped"] or key == skip) and key != unskip]
        done = current["finished"] if finished is None else bool(finished)
        db.execute("INSERT INTO guild_setup_progress(guild_id,step,skipped,finished_at) VALUES(?,?,?,?) "
                   "ON CONFLICT(guild_id) DO UPDATE SET step=excluded.step,skipped=excluded.skipped,finished_at=excluded.finished_at",
                   (int(guild_id), step or current["step"] or "", json.dumps(skipped), int(time.time()) if done else 0))
        return _progress(db, guild_id)


def mark_seen(guild_id, user_id):
    if not user_id or not str(user_id).isdigit():
        raise ValueError("A signed-in user is required.")
    with _connect() as db:
        db.execute("INSERT OR IGNORE INTO guild_setup_visits(guild_id,user_id) VALUES(?,?)", (int(guild_id), int(user_id)))


def save(guild_id, user_id, lang, prefix):
    if lang not in LANGUAGES:
        raise ValueError("Choose English or German.")
    if not isinstance(prefix, str) or not prefix.strip() or len(prefix) > 10 or any(c.isspace() for c in prefix):
        raise ValueError("The prefix must contain 1–10 characters without spaces.")
    if not user_id or not str(user_id).isdigit():
        raise ValueError("A signed-in user is required.")
    with _connect() as db:
        db.execute("INSERT INTO guild_setup(guild_id,language) VALUES(?,?) ON CONFLICT(guild_id) DO UPDATE SET language=excluded.language", (int(guild_id), lang))
        db.execute("INSERT INTO prefixes(guild_id,prefix) VALUES(?,?) ON CONFLICT(guild_id) DO UPDATE SET prefix=excluded.prefix", (int(guild_id), prefix))
        db.execute("INSERT OR IGNORE INTO guild_setup_visits(guild_id,user_id) VALUES(?,?)", (int(guild_id), int(user_id)))
    _languages[int(guild_id)] = lang
    from utils.Tools import invalidate_prefix_cache
    invalidate_prefix_cache(int(guild_id))
    return settings(guild_id, user_id)


def ai_instruction():
    """Local system instruction; never sent through the translation builder."""
    chosen = "German" if language() == "de" else "English"
    return "Write all explanatory prose in " + chosen + ". Preserve names, code, JSON keys, required schema values, and explicitly requested translation targets."
