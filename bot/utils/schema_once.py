"""Run an idempotent migration only when the authoritative schema changes."""
import os
import sqlite3
from utils.async_locks import CrossLoopLock


class SchemaOnce:
    def __init__(self):
        self._lock = CrossLoopLock()
        self._key = None

    async def ensure(self, db, path, initialize):
        from database import store
        async with self._lock:
            async with db.execute('PRAGMA schema_version') as cursor:
                version = (await cursor.fetchone())[0]
            key = (os.path.realpath(path), store.scope(), sqlite3.connect, version)
            if key == self._key:
                return
            # Publish the cache key only after migration AND commit succeed.
            # A failed/cancelled migration is retried on the next connection.
            await initialize(db)
            async with db.execute('PRAGMA schema_version') as cursor:
                version = (await cursor.fetchone())[0]
            self._key = (*key[:3], version)
