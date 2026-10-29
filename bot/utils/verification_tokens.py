"""Encrypted verification grants; access tokens stay in process memory only."""
import asyncio
import base64
import hashlib
import hmac
import os
import secrets
import time
import weakref

import aiohttp
import aiosqlite
from utils.verify_store import DB_PATH


class AuthorizationExpired(Exception):
    pass


class OAuthUnavailable(Exception):
    pass


_locks = weakref.WeakKeyDictionary()
_access = {}


def user_lock(user_id):
    locks = _locks.setdefault(asyncio.get_running_loop(), {})
    return locks.setdefault(str(user_id), asyncio.Lock())


async def ensure_schema(db, *, commit=True):
    await db.execute("""CREATE TABLE IF NOT EXISTS verification_oauth_grants (
        user_id INTEGER PRIMARY KEY, refresh_token_encrypted TEXT NOT NULL,
        scope TEXT NOT NULL, updated_at INTEGER NOT NULL)""")
    if commit:
        await db.commit()


async def remember(db, user_id, refresh_token, scope, *, commit=True):
    await ensure_schema(db, commit=commit)
    encrypted = encrypt_refresh_token(refresh_token)
    await db.execute("""INSERT INTO verification_oauth_grants VALUES (?,?,?,?)
        ON CONFLICT(user_id) DO UPDATE SET refresh_token_encrypted=excluded.refresh_token_encrypted,
        scope=excluded.scope, updated_at=excluded.updated_at""",
        (int(user_id), encrypted, scope, int(time.time())))
    # A single Discord grant may back several server verifications and Pull.
    # Keep all copies aligned when Discord rotates the refresh token.
    async with db.execute("SELECT 1 FROM sqlite_master WHERE name='verification_pull_authorizations'") as cursor:
        if await cursor.fetchone():
            await db.execute("UPDATE verification_pull_authorizations SET refresh_token_encrypted=? WHERE user_id=?",
                             (encrypted, int(user_id)))
    if commit:
        await db.commit()
    _access.pop(str(user_id), None)


async def access_token(user_id, *, fallback_encrypted=None):
    """Serialize rotating grants on the bot loop, including manual Pull jobs."""
    uid = str(user_id)
    async with user_lock(uid), aiosqlite.connect(DB_PATH, timeout=30) as db:
        await ensure_schema(db)
        async with db.execute("SELECT refresh_token_encrypted,scope FROM verification_oauth_grants WHERE user_id=?", (int(uid),)) as cursor:
            row = await cursor.fetchone()
        if row is None and fallback_encrypted:
            async with db.execute("SELECT 1 FROM sqlite_master WHERE name='verification_pull_authorizations'") as cursor:
                has_pull = await cursor.fetchone()
            if not has_pull:
                raise AuthorizationExpired()
            async with db.execute("SELECT 1 FROM verification_pull_authorizations WHERE user_id=? AND refresh_token_encrypted=? LIMIT 1",
                                  (int(uid), fallback_encrypted)) as cursor:
                if not await cursor.fetchone():
                    raise AuthorizationExpired()
            refresh = decrypt_refresh_token(fallback_encrypted)
            if not refresh:
                raise AuthorizationExpired()
            await remember(db, uid, refresh, "identify guilds guilds.join")
            async with db.execute("SELECT refresh_token_encrypted,scope FROM verification_oauth_grants WHERE user_id=?", (int(uid),)) as cursor:
                row = await cursor.fetchone()
        if row is None:
            raise AuthorizationExpired()
        cached = _access.get(uid)
        if cached and cached[2] > time.time() + 30 and cached[3] == row[0]:
            return cached[0], cached[1]
        refresh = decrypt_refresh_token(row[0])
        if not refresh:
            raise OAuthUnavailable("Die gespeicherte Freigabe kann nicht entschlüsselt werden.")
        client_id = os.getenv("DISCORD_CLIENT_ID", "").strip()
        client_secret = os.getenv("DISCORD_CLIENT_SECRET", "").strip()
        if not client_id or not client_secret:
            raise OAuthUnavailable("Discord OAuth ist nicht konfiguriert.")
        async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=20)) as session:
            async with session.post("https://discord.com/api/v10/oauth2/token", data={
                "client_id": client_id, "client_secret": client_secret,
                "grant_type": "refresh_token", "refresh_token": refresh,
            }) as response:
                data = await response.json(content_type=None)
                if response.status >= 400:
                    # invalid_client and infrastructure failures must not revoke
                    # users' roles. Only Discord's explicit invalid_grant does.
                    if data.get("error") == "invalid_grant":
                        await db.execute("DELETE FROM verification_oauth_grants WHERE user_id=? AND refresh_token_encrypted=?", (int(uid), row[0]))
                        await db.commit()
                        _access.pop(uid, None)
                        raise AuthorizationExpired()
                    raise OAuthUnavailable("Discord OAuth ist vorübergehend nicht verfügbar.")
        access = str(data.get("access_token") or "")
        scopes = set(str(data.get("scope") or "").split())
        if not access:
            raise OAuthUnavailable("Discord lieferte keine nutzbare Freigabe.")
        rotated = str(data.get("refresh_token") or refresh)
        # A deletion/erasure during the network request must not resurrect a
        # refresh grant. Explicit new OAuth callbacks use remember separately.
        async with db.execute("SELECT refresh_token_encrypted FROM verification_oauth_grants WHERE user_id=?", (int(uid),)) as cursor:
            current = await cursor.fetchone()
        if current is None:
            _access.pop(uid, None)
            raise AuthorizationExpired()
        if current[0] != row[0]:
            raise OAuthUnavailable("Die Freigabe wurde zwischenzeitlich erneuert.")
        encrypted = encrypt_refresh_token(rotated)
        result = await db.execute("UPDATE verification_oauth_grants SET refresh_token_encrypted=?,scope=?,updated_at=? WHERE user_id=? AND refresh_token_encrypted=?",
                                  (encrypted, " ".join(sorted(scopes)), int(time.time()), int(uid), row[0]))
        if result.rowcount != 1:
            await db.rollback()
            raise OAuthUnavailable("Die Freigabe wurde während der Erneuerung geändert.")
        async with db.execute("SELECT 1 FROM sqlite_master WHERE name='verification_pull_authorizations'") as cursor:
            if await cursor.fetchone():
                await db.execute("UPDATE verification_pull_authorizations SET refresh_token_encrypted=? WHERE user_id=?", (encrypted, int(uid)))
        await db.commit()
        # remember uses a fresh nonce; read the actual persisted value.
        async with db.execute("SELECT refresh_token_encrypted FROM verification_oauth_grants WHERE user_id=?", (int(uid),)) as cursor:
            encrypted = (await cursor.fetchone())[0]
        _access[uid] = (access, scopes, time.time() + int(data.get("expires_in") or 300), encrypted)
        return access, scopes


def forget_access(user_id):
    _access.pop(str(user_id), None)


def expire_cached_tokens():
    for uid, cached in list(_access.items()):
        if cached[2] <= time.time():
            _access.pop(uid, None)

def _oauth_token_key() -> bytes:
    from utils.security_keys import require_key
    secret = require_key("OAUTH_TOKEN_SECRET")
    return hashlib.sha256(("university-pull:" + secret).encode()).digest()


def _token_keystream(key: bytes, nonce: bytes, length: int) -> bytes:
    out = bytearray()
    counter = 0
    while len(out) < length:
        out += hashlib.sha256(key + nonce + counter.to_bytes(4, "big")).digest()
        counter += 1
    return bytes(out[:length])


def encrypt_refresh_token(token: str) -> str:
    from cryptography.fernet import Fernet
    from utils.security_keys import require_key
    secret = require_key("OAUTH_TOKEN_SECRET")
    key = base64.urlsafe_b64encode(hashlib.sha256(("cloudtix:oauth-refresh:v2:" + secret).encode()).digest())
    return "v2:" + Fernet(key).encrypt(token.encode()).decode()


def decrypt_refresh_token(blob: str) -> str | None:
    from cryptography.fernet import Fernet, InvalidToken
    from utils.security_keys import require_key, legacy_keys
    identities = [require_key("OAUTH_TOKEN_SECRET"), *legacy_keys("OAUTH_TOKEN_LEGACY_KEYS")]
    if not isinstance(blob, str) or len(blob) > 32768:
        return None
    if blob.startswith("v2:"):
        for secret in identities:
            key = base64.urlsafe_b64encode(hashlib.sha256(("cloudtix:oauth-refresh:v2:" + secret).encode()).digest())
            try:
                return Fernet(key).decrypt(blob[3:].encode()).decode()
            except (InvalidToken, ValueError, UnicodeError):
                continue
        return None
    # Read old authenticated blobs only with explicitly configured identities.
    try:
        raw = base64.urlsafe_b64decode(blob.encode())
        if len(raw) < 48:
            return None
        nonce, tag, cipher = raw[:16], raw[16:48], raw[48:]
        for secret in identities:
            key = hashlib.sha256(("university-pull:" + secret).encode()).digest()
            if hmac.compare_digest(tag, hmac.new(key, nonce + cipher, hashlib.sha256).digest()):
                return bytes(a ^ b for a, b in zip(cipher, _token_keystream(key, nonce, len(cipher)))).decode()
    except (ValueError, UnicodeError):
        return None
    return None


def rotate_refresh_token(blob: str) -> str:
    plain = decrypt_refresh_token(blob)
    if plain is None:
        raise ValueError("Refresh-token rotation requires its previous key; data was not changed")
    return encrypt_refresh_token(plain)
