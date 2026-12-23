"""Short-lived, single-use web checks between Discord OAuth and role assignment.

Only the authenticated website API may create/read/solve these sessions. OAuth
payloads (without access tokens) are encrypted at rest and removed on completion
or expiry. Answers and raw IP addresses are never returned or stored in logs.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import io
import ipaddress
import json
import os
import secrets
import time
from urllib.parse import urlsplit
from pathlib import Path

import aiohttp
import aiosqlite
from PIL import Image, ImageDraw, ImageFont

from utils import verification_tokens as tokens
from utils.links import normalize_public_url, verification_base_url
from utils.verify_store import DB_PATH

KEYS = ("security_math", "security_captcha", "security_browser", "security_anti_vpn")
TTL = 600
MAX_ATTEMPTS = 5


def capabilities():
    return {
        "math": True, "captcha": True,
        "browser": bool(os.getenv("TURNSTILE_SITE_KEY", "").strip() and os.getenv("TURNSTILE_SECRET_KEY", "").strip()),
        "anti_vpn": bool(os.getenv("PROXYCHECK_API_KEY", "").strip()),
    }


def public_client_ip(value):
    """Canonical public IP from the authenticated website, never a header chain."""
    if not isinstance(value, str) or '%' in value:
        return ""
    try:
        ip = ipaddress.ip_address(value.strip())
        ip = getattr(ip, "ipv4_mapped", None) or ip
        return str(ip) if ip.is_global and not ip.is_multicast else ""
    except ValueError:
        return ""


def verification_origin(value=None):
    """The website supplies its configured origin through signed service calls.

    Older callers use NEXTAUTH_URL, matching the website's own origin policy.
    A separate stale DASHBOARD_URL or a backend tunnel never selects this host.
    """
    if value is None:
        value = verification_base_url()
    if not isinstance(value, str):
        return ""
    normalized = normalize_public_url(value, origin_only=True)
    if not normalized:
        return ""
    parts = urlsplit(normalized)
    host = parts.hostname.lower()
    if ':' in host:
        host = '[' + host + ']'
    port = parts.port
    suffix = f":{port}" if port and port != (443 if parts.scheme == "https" else 80) else ""
    return f"{parts.scheme}://{host}{suffix}"


def required(settings):
    return any(settings.get(key) for key in KEYS)


def policy(settings):
    return {key: bool(settings.get(key)) for key in KEYS}


def digest(token, value):
    return hmac.new(token.encode(), str(value).encode(), hashlib.sha256).hexdigest()


async def schema(db):
    await db.execute("""CREATE TABLE IF NOT EXISTS verification_web_checks (
        token_hash TEXT PRIMARY KEY, guild_id TEXT NOT NULL, user_id TEXT NOT NULL,
        payload TEXT NOT NULL, policy TEXT NOT NULL, question TEXT NOT NULL,
        math_hash TEXT NOT NULL, captcha_hash TEXT NOT NULL, captcha_image TEXT NOT NULL,
        ip_hash TEXT NOT NULL, expires INTEGER NOT NULL, attempts INTEGER DEFAULT 0,
        processing INTEGER DEFAULT 0)""")
    await db.execute("""CREATE TABLE IF NOT EXISTS verification_web_limits (
        guild_id TEXT NOT NULL, user_id TEXT NOT NULL, started INTEGER NOT NULL,
        count INTEGER NOT NULL, PRIMARY KEY (guild_id,user_id))""")
    await db.execute("DELETE FROM verification_web_checks WHERE expires<=?", (int(time.time()),))
    await db.execute("DELETE FROM verification_web_limits WHERE started<=?", (int(time.time()) - TTL,))
    await db.commit()


async def cleanup():
    async with aiosqlite.connect(DB_PATH, timeout=30) as db:
        await schema(db)


def captcha_image(answer):
    image = Image.new("RGB", (300, 100), "#14161e")
    draw = ImageDraw.Draw(image)
    try:
        font = ImageFont.truetype(str(Path(__file__).resolve().parents[1] / "assets/fonts/minecraft.ttf"), 38)
    except OSError:
        font = ImageFont.load_default()
    for _ in range(12):
        draw.line([(secrets.randbelow(300), secrets.randbelow(100)),
                   (secrets.randbelow(300), secrets.randbelow(100))], fill="#394462", width=2)
    for i, char in enumerate(answer):
        draw.text((34 + i * 52, 20 + secrets.randbelow(12)), char, font=font, fill="#eff2ff")
    buf = io.BytesIO()
    image.save(buf, format="PNG")
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()


async def create(data, settings):
    active = policy(settings)
    caps = capabilities()
    if active["security_browser"] and not caps["browser"]:
        return {"status": "error", "reason": "browser_configuration"}
    if active["security_anti_vpn"] and not caps["anti_vpn"]:
        return {"status": "error", "reason": "security_unavailable"}
    client_ip = public_client_ip(data.get("client_ip"))
    if active["security_anti_vpn"] and not client_ip:
        return {"status": "error", "reason": "security_ip_unavailable"}
    origin = verification_origin(data.get("website_origin"))
    if active["security_browser"] and not origin:
        return {"status": "error", "reason": "browser_configuration"}
    token = secrets.token_urlsafe(32)
    now = int(time.time())
    a, b = secrets.randbelow(25) + 5, secrets.randbelow(15) + 2
    answer = "".join(secrets.choice("ABCDEFGHJKLMNPQRSTUVWXYZ23456789") for _ in range(5))
    # Never persist an access token, even in the encrypted temporary payload.
    payload = {key: value for key, value in data.items() if key not in ("oauth_access_token", "client_ip")}
    payload["website_origin"] = origin
    guild_id, user_id = str(data["guild_id"]), str(data["user"]["id"])
    async with aiosqlite.connect(DB_PATH, timeout=30) as db:
        await schema(db)
        await db.execute("BEGIN IMMEDIATE")
        async with db.execute("SELECT count FROM verification_web_limits WHERE guild_id=? AND user_id=?", (guild_id, user_id)) as cursor:
            old = await cursor.fetchone()
        if old and old[0] >= 5:
            await db.rollback()
            return {"status": "error", "reason": "security_rate_limited"}
        await db.execute("""INSERT INTO verification_web_limits VALUES (?,?,?,1)
            ON CONFLICT(guild_id,user_id) DO UPDATE SET count=count+1""", (guild_id, user_id, now))
        await db.execute("DELETE FROM verification_web_checks WHERE guild_id=? AND user_id=?", (guild_id, user_id))
        await db.execute("""INSERT INTO verification_web_checks
            (token_hash,guild_id,user_id,payload,policy,question,math_hash,captcha_hash,captcha_image,ip_hash,expires)
            VALUES (?,?,?,?,?,?,?,?,?,?,?)""", (
                hashlib.sha256(token.encode()).hexdigest(), guild_id, user_id,
                tokens.encrypt_refresh_token(json.dumps(payload)), json.dumps(active),
                f"{a} + {b}", digest(token, a + b), digest(token, answer),
                captcha_image(answer) if active["security_captcha"] else "",
                digest(token, client_ip), now + TTL,
            ))
        await db.commit()
    return {"status": "pending", "challenge_token": token, "guild_id": guild_id}


async def _row(db, token, guild_id):
    db.row_factory = aiosqlite.Row
    async with db.execute("SELECT * FROM verification_web_checks WHERE token_hash=? AND guild_id=? AND expires>?",
                          (hashlib.sha256(token.encode()).hexdigest(), str(guild_id), int(time.time()))) as cursor:
        return await cursor.fetchone()


async def describe(token, guild_id):
    async with aiosqlite.connect(DB_PATH, timeout=30) as db:
        await schema(db)
        row = await _row(db, token, guild_id)
        if row is None:
            return {"status": "error", "reason": "security_expired"}
        active = json.loads(row["policy"])
        return {
            "status": "pending", "guild_id": row["guild_id"], "expires": row["expires"],
            "remaining_attempts": max(0, MAX_ATTEMPTS - row["attempts"]),
            "checks": active,
            "math_question": row["question"] if active["security_math"] else None,
            "captcha_image": row["captcha_image"] or None,
            "turnstile_site_key": os.getenv("TURNSTILE_SITE_KEY", "") if active["security_browser"] else None,
            "browser_binding": row["token_hash"],
        }


async def vpn_check(raw_ip):
    ip = public_client_ip(raw_ip)
    if not ip:
        return "security_ip_unavailable"
    if not capabilities()["anti_vpn"]:
        return "security_unavailable"
    try:
        async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=8)) as session:
            async with session.get(f"https://proxycheck.io/v2/{ip}", params={
                "key": os.environ["PROXYCHECK_API_KEY"], "vpn": "1", "asn": "1",
            }) as response:
                if response.status != 200:
                    return "security_unavailable"
                report = await response.json()
        if not isinstance(report, dict):
            return "security_unavailable"
        entry = report.get(ip)
        if entry is None:
            entry = next((value for key, value in report.items() if public_client_ip(key) == ip), None)
        if not isinstance(entry, dict):
            return "security_unavailable"
        if (report.get("status") not in ("ok", "warning") or entry.get("proxy") not in ("yes", "no")
                or entry.get("vpn") not in (None, "yes", "no")):
            return "security_unavailable"
        return "vpn_detected" if entry["proxy"] == "yes" or entry.get("vpn") == "yes" else None
    except (aiohttp.ClientError, TimeoutError, ValueError, TypeError):
        return "security_unavailable"


async def browser_check(value, binding, raw_ip, origin=None):
    if not capabilities()["browser"]:
        return "browser_configuration"
    if not isinstance(value, str) or not 1 <= len(value) <= 2048:
        return "browser_failed"
    expected_origin = verification_origin(origin)
    if not expected_origin:
        return "browser_configuration"
    client_ip = public_client_ip(raw_ip)
    try:
        async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=8)) as session:
            async with session.post("https://challenges.cloudflare.com/turnstile/v0/siteverify", data={
                "secret": os.environ["TURNSTILE_SECRET_KEY"], "response": value,
                **({"remoteip": client_ip} if client_ip else {}),
            }) as response:
                if response.status != 200:
                    return "security_unavailable"
                result = await response.json()
        if not isinstance(result, dict):
            return "security_unavailable"
        if result.get("success") is not True:
            errors = result.get("error-codes", [])
            if isinstance(errors, list) and any(code in ("missing-input-secret", "invalid-input-secret") for code in errors):
                return "browser_configuration"
            if isinstance(errors, list) and "internal-error" in errors:
                return "security_unavailable"
            return "browser_failed"
        if result.get("hostname") != urlsplit(expected_origin).hostname:
            return "browser_domain_mismatch"
        if result.get("action") != "cloudtix_verify" or result.get("cdata") != binding:
            return "browser_failed"
        return None
    except (aiohttp.ClientError, TimeoutError, ValueError, TypeError):
        return "security_unavailable"


async def refresh_memberships(payload):
    """Refresh blacklist membership after the user spent time solving tasks.

    No access token is persisted. Keep the rotated refresh token in this local
    payload so the existing membership guard can save it after the checks.
    """
    client_id = os.getenv("DISCORD_CLIENT_ID", "")
    client_secret = os.getenv("DISCORD_CLIENT_SECRET", "")
    if not client_id or not client_secret or not payload.get("refresh_token"):
        return False
    try:
        async with tokens.user_lock(payload["user"]["id"]), aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=12)) as session:
            async with session.post("https://discord.com/api/v10/oauth2/token", data={
                "client_id": client_id, "client_secret": client_secret,
                "grant_type": "refresh_token", "refresh_token": payload["refresh_token"],
            }) as response:
                if response.status != 200:
                    return False
                grant = await response.json()
            if not isinstance(grant, dict):
                return False
            access = grant.get("access_token")
            if not access or not grant.get("refresh_token"):
                return False
            payload["refresh_token"] = grant["refresh_token"]
            # A Discord grant can also back another active membership watch
            # or User Pull. Keep those existing copies valid when it rotates,
            # without creating a long-lived grant for a new rejected member.
            async with aiosqlite.connect(DB_PATH, timeout=30) as db:
                await tokens.ensure_schema(db)
                async with db.execute("SELECT 1 FROM verification_oauth_grants WHERE user_id=?", (int(payload["user"]["id"]),)) as cursor:
                    existing = await cursor.fetchone()
                if not existing:
                    async with db.execute("SELECT 1 FROM sqlite_master WHERE name='verification_pull_authorizations'") as cursor:
                        has_pull = await cursor.fetchone()
                    if has_pull:
                        async with db.execute("SELECT 1 FROM verification_pull_authorizations WHERE user_id=? LIMIT 1", (int(payload["user"]["id"]),)) as cursor:
                            existing = await cursor.fetchone()
                if existing:
                    await tokens.remember(db, payload["user"]["id"], grant["refresh_token"], payload.get("oauth_scope", "identify guilds"))
            all_guilds, after = [], ""
            while True:
                async with session.get("https://discord.com/api/v10/users/@me/guilds", params={
                    "limit": "200", **({"after": after} if after else {}),
                }, headers={"Authorization": f"Bearer {access}"}) as response:
                    if response.status != 200:
                        return False
                    batch = await response.json()
                if not isinstance(batch, list):
                    return False
                all_guilds.extend(batch)
                if len(batch) < 200:
                    break
                next_after = str(batch[-1].get("id", ""))
                if not next_after.isdigit() or next_after == after or len(all_guilds) > 10000:
                    return False
                after = next_after
            payload["guilds"] = [{"id": str(g["id"]), "name": str(g.get("name") or g["id"])[:100]} for g in all_guilds]
            return True
    except (aiohttp.ClientError, TimeoutError, ValueError, TypeError, KeyError):
        return False


async def solve(data, settings):
    """Return authenticated OAuth data only after a single-use atomic claim."""
    token, guild_id = str(data.get("token") or "")[:128], str(data.get("guild_id") or "")
    async with aiosqlite.connect(DB_PATH, timeout=30) as db:
        await schema(db)
        await db.execute("BEGIN IMMEDIATE")
        row = await _row(db, token, guild_id)
        if row is None or row["attempts"] >= MAX_ATTEMPTS:
            await db.rollback()
            return None, {"status": "error", "reason": "security_expired"}
        if row["processing"]:
            await db.rollback()
            return None, {"status": "pending", "reason": "security_busy"}
        await db.execute("UPDATE verification_web_checks SET processing=1,attempts=attempts+1 WHERE token_hash=?", (row["token_hash"],))
        await db.commit()
        active = json.loads(row["policy"])
        math_answer = str(data.get("math_answer", "")).strip()
        if math_answer.isascii() and math_answer.isdigit() and len(math_answer) <= 3:
            math_answer = str(int(math_answer))
        encrypted = tokens.decrypt_refresh_token(row["payload"])
        try:
            payload = json.loads(encrypted) if encrypted else None
        except (ValueError, TypeError):
            payload = None
        client_ip = public_client_ip(data.get("client_ip"))
        expected_origin = verification_origin(payload.get("website_origin")) if isinstance(payload, dict) else ""
        supplied_origin = verification_origin(data.get("website_origin"))
        reason = None
        if not isinstance(payload, dict):
            reason = "security_expired"
        elif active != policy(settings):
            reason = "security_changed"
        elif active["security_browser"] and (not expected_origin or not supplied_origin or supplied_origin != expected_origin):
            reason = "security_changed"
        elif active["security_anti_vpn"] and not client_ip:
            reason = "security_ip_unavailable"
        elif active["security_anti_vpn"] and not hmac.compare_digest(row["ip_hash"], digest(token, client_ip)):
            reason = "security_changed"
        elif active["security_math"] and not hmac.compare_digest(row["math_hash"], digest(token, math_answer)):
            reason = "math_failed"
        elif active["security_captcha"] and not hmac.compare_digest(row["captcha_hash"], digest(token, str(data.get("captcha_answer", "")).strip().upper())):
            reason = "captcha_failed"
        elif active["security_browser"]:
            reason = await browser_check(data.get("browser_token"), row["token_hash"], client_ip, expected_origin)
        if not reason and active["security_anti_vpn"]:
            reason = await vpn_check(client_ip)
        remaining = MAX_ATTEMPTS - row["attempts"] - 1
        if reason:
            from utils import lookup_activity
            await lookup_activity.note(row["user_id"], "verification_failed", "verification", guild_id=row["guild_id"], method="oauth", outcome="denied", reason=reason)
            terminal = reason in ("security_changed", "vpn_detected", "security_expired") or remaining <= 0
            if terminal:
                await db.execute("DELETE FROM verification_web_checks WHERE token_hash=?", (row["token_hash"],))
            else:
                await db.execute("UPDATE verification_web_checks SET processing=0 WHERE token_hash=?", (row["token_hash"],))
            await db.commit()
            return None, {"status": "error" if terminal else "pending", "reason": reason, "remaining_attempts": max(0, remaining)}
        # Consume before role assignment: simultaneous/replayed submissions
        # cannot independently complete the same authorization.
        consumed = await db.execute("DELETE FROM verification_web_checks WHERE token_hash=? AND processing=1 AND expires>?",
                                    (row["token_hash"], int(time.time())))
        await db.commit()
        if consumed.rowcount != 1:
            return None, {"status": "error", "reason": "security_expired"}
        return payload, None
