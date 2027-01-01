"""Recheck explicitly authorized server memberships after verification."""
import asyncio
import json
import time
import weakref

import aiohttp
import aiosqlite
import discord

from utils import verification_roles, verification_tokens as tokens, verify_store as store
from utils.verification_cards import Receipt, audit_card, clean, icon

CHECK_INTERVAL = 60
_watch_locks = weakref.WeakKeyDictionary()


def watch_lock(guild_id, user_id):
    locks = _watch_locks.setdefault(asyncio.get_running_loop(), {})
    return locks.setdefault((int(guild_id), int(user_id)), asyncio.Lock())


class RetryLater(Exception):
    def __init__(self, seconds=120):
        self.seconds = max(30, min(3600, float(seconds)))


async def ensure_schema(db):
    await db.execute("""CREATE TABLE IF NOT EXISTS verification_membership_watch (
        guild_id INTEGER NOT NULL, user_id INTEGER NOT NULL, role_ids TEXT NOT NULL,
        requires_verify INTEGER NOT NULL DEFAULT 0, last_checked INTEGER NOT NULL DEFAULT 0,
        next_check INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'active',
        generation INTEGER NOT NULL DEFAULT 0, last_error TEXT NOT NULL DEFAULT '',
        PRIMARY KEY(guild_id,user_id))""")
    async with db.execute("PRAGMA table_info(verification_membership_watch)") as cursor:
        columns = {row[1] for row in await cursor.fetchall()}
    for column, definition in (("generation", "INTEGER NOT NULL DEFAULT 0"), ("last_error", "TEXT NOT NULL DEFAULT ''")):
        if column not in columns:
            await db.execute(f"ALTER TABLE verification_membership_watch ADD COLUMN {column} {definition}")
    await db.commit()


async def register(db, guild_id, user_id, roles, refresh_token, scope):
    async with watch_lock(guild_id, user_id):
        await _register(db, guild_id, user_id, roles, refresh_token, scope)


async def _register(db, guild_id, user_id, roles, refresh_token, scope):
    if not refresh_token or "guilds" not in scope.split():
        raise tokens.OAuthUnavailable("Die Serverlisten-Freigabe muss erneut bestätigt werden.")
    await ensure_schema(db)
    await tokens.ensure_schema(db)
    now = int(time.time())
    async with tokens.user_lock(user_id):
        await tokens.remember(db, user_id, refresh_token, scope, commit=False)
        await db.execute("""INSERT INTO verification_membership_watch
        (guild_id,user_id,role_ids,requires_verify,last_checked,next_check,status,generation)
        VALUES (?,?,?,0,?,?,'active',?)
        ON CONFLICT(guild_id,user_id) DO UPDATE SET role_ids=excluded.role_ids,
        requires_verify=0,last_checked=excluded.last_checked,next_check=excluded.next_check,
        status='active',generation=excluded.generation,last_error=''""",
            (guild_id, user_id, json.dumps([str(role.id) for role in roles]), now, now + CHECK_INTERVAL, time.time_ns()))
        await db.commit()


async def log(guild, settings, user_id, reason, blocked, status):
    channel_id = settings.get("blacklist_log_channel_id") or settings.get("log_channel_id")
    channel = guild.get_channel(int(channel_id)) if channel_id else None
    if channel and hasattr(channel, "send"):
        try:
            label = {"server_blacklist": "Mitgliedschaft auf einem gesperrten Server",
                     "authorization_revoked": "Discord-Freigabe widerrufen"}.get(reason, "Erneute Prüfung nötig")
            detail = f"{icon('security')} **Nachprüfung**\n{label}"
            if blocked:
                detail += f"\nServer-IDs · {', '.join(map(str, blocked))}"
            if status == "role_error":
                detail += "\n\nPrüfe die Rollenreihenfolge und die Berechtigung „Rollen verwalten“."
            await channel.send(view=audit_card(
                user_id, "Rollenänderung fehlgeschlagen" if status == "role_error" else "Erneute Verifizierung nötig",
                detail, symbol="cross" if status == "role_error" else "security"),
                allowed_mentions=discord.AllowedMentions.none())
        except (discord.Forbidden, discord.HTTPException):
            pass


async def revoke(bot, guild_id, user_id, reason, blocked=(), *, generation=None, notify=True):
    async with watch_lock(guild_id, user_id):
        return await _revoke(bot, guild_id, user_id, reason, blocked, generation=generation, notify=notify)


async def _revoke(bot, guild_id, user_id, reason, blocked=(), *, generation=None, notify=True):
    guild = bot.get_guild(int(guild_id))
    if guild is None:
        return
    async with aiosqlite.connect(store.DB_PATH, timeout=30) as db:
        await ensure_schema(db)
        settings = await store.get_settings(db, guild.id)
        if not settings.get("enabled") or not settings.get("server_blacklist_enabled") or not settings.get("blacklisted_guild_ids"):
            return
        async with db.execute("SELECT role_ids,requires_verify,status,generation FROM verification_membership_watch WHERE guild_id=? AND user_id=?",
                              (guild.id, int(user_id))) as cursor:
            old = await cursor.fetchone()
        if generation is not None and (old is None or old[3] != generation):
            return
        role_ids = set(settings.get("verified_role_ids") or [])
        if old:
            role_ids.update(json.loads(old[0]))
        await db.execute("""INSERT INTO verification_membership_watch
            (guild_id,user_id,role_ids,requires_verify,last_checked,next_check,status) VALUES (?,?,?,1,0,0,?)
            ON CONFLICT(guild_id,user_id) DO UPDATE SET requires_verify=1,status=excluded.status""",
            (guild.id, int(user_id), json.dumps(sorted(role_ids)), reason))
        await db.commit()
        member = guild.get_member(int(user_id))
        if member is None:
            try:
                member = await guild.fetch_member(int(user_id))
            except (discord.NotFound, discord.Forbidden, discord.HTTPException):
                return
        roles = [role for role in member.roles if str(role.id) in role_ids and not role.is_default()]
        status = reason
        try:
            if roles:
                await verification_roles.apply(member, remove=roles, reason="CloudTIX: Verifizierungs-Blacklist nachgeprüft")
            unverified_id = settings.get("unverified_role_id")
            unverified = guild.get_role(int(unverified_id)) if unverified_id else None
            if unverified and str(unverified.id) not in role_ids and unverified not in member.roles:
                await verification_roles.apply(member, add=[unverified], reason="CloudTIX: Erneute Verifizierung erforderlich")
        except (discord.Forbidden, discord.HTTPException):
            status = "role_error"
        await db.execute("UPDATE verification_membership_watch SET status=? WHERE guild_id=? AND user_id=?",
                         (status, guild.id, int(user_id)))
        await db.commit()
        changed = old is None or not old[1] or old[2] != status
        if changed:
            from utils import lookup_activity
            await lookup_activity.note(user_id, "verification_review" if status == "role_error" else "verification_removed", "membership_guard", guild_id=guild.id, method="oauth", outcome="role_error" if status == "role_error" else "removed", reason=reason)
            from utils import verification_delivery
            await verification_delivery.deliver(bot, guild.id, "rechecked", user_id=int(user_id), reason=reason,
                                                blocked=[str(item) for item in blocked], status=status)
        if notify and changed and status != "role_error":
            try:
                action = {
                    "server_blacklist": "Du bist auf einem gesperrten Server. Wenn du ihn verlässt, kannst du dich erneut verifizieren.",
                    "authorization_revoked": "Deine Discord-Freigabe ist abgelaufen oder wurde widerrufen. Bestätige den Zugriff auf deine Serverliste erneut.",
                }.get(reason, "Starte die Verifizierung im Server erneut.")
                await member.send(view=Receipt(
                    "security", "Erneute Verifizierung erforderlich",
                    f"Deine Verifizierungsrollen auf **{clean(guild.name)}** wurden entfernt.\n\n{action}"))
            except (discord.Forbidden, discord.HTTPException):
                pass


async def memberships(user_id):
    access, scopes = await tokens.access_token(user_id)
    if "guilds" not in scopes:
        raise tokens.AuthorizationExpired()
    found = set()
    after = ""
    async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=20)) as session:
        while True:
            async with session.get("https://discord.com/api/v10/users/@me/guilds",
                                   params={"limit": "200", **({"after": after} if after else {})},
                                   headers={"Authorization": f"Bearer {access}"}) as response:
                if response.status == 429:
                    data = await response.json()
                    raise RetryLater(data.get("retry_after", 120))
                if response.status == 401:
                    tokens.forget_access(user_id)
                    # Refresh on the next run; one expired access token is
                    # not evidence that the refresh authorization was revoked.
                    raise RetryLater(30)
                if response.status != 200:
                    raise RetryLater()
                batch = await response.json()
            if not isinstance(batch, list):
                raise RetryLater()
            found.update(str(item["id"]) for item in batch if isinstance(item, dict) and "id" in item)
            if len(batch) < 200:
                return found
            next_after = str(batch[-1].get("id") or "")
            if not next_after.isdigit() or next_after == after:
                raise RetryLater()
            after = next_after


async def due_users(limit=24):
    tokens.expire_cached_tokens()
    async with aiosqlite.connect(store.DB_PATH, timeout=30) as db:
        await ensure_schema(db)
        await store.ensure_schema(db)
        # Inactive/removed guild configurations must release authorization
        # even when the only remaining records are inactive rejoin markers.
        await db.execute("""DELETE FROM verification_membership_watch WHERE guild_id IN
            (SELECT guild_id FROM verification_config WHERE enabled=0 OR server_blacklist_enabled=0
            OR blacklisted_guild_ids='[]')""")
        await db.commit()
        await prune_grants(db)
        async with db.execute("""SELECT user_id,MIN(next_check) AS due FROM verification_membership_watch
            GROUP BY user_id HAVING due<=? ORDER BY due LIMIT ?""", (int(time.time()), limit)) as cursor:
            return [row[0] for row in await cursor.fetchall()]


async def check_user(bot, user_id):
    async with aiosqlite.connect(store.DB_PATH, timeout=30) as db:
        await ensure_schema(db)
        async with db.execute("SELECT guild_id,status,requires_verify,generation FROM verification_membership_watch WHERE user_id=?", (int(user_id),)) as cursor:
            watches = await cursor.fetchall()
        active = []
        for guild_id, status, pending, generation in watches:
            from utils.custom_bots import owns
            if not owns(guild_id, getattr(bot.user, "id", None)):
                continue  # Delegation is not a server departure; retain OAuth grants.
            guild = bot.get_guild(guild_id)
            settings = await store.get_settings(db, guild_id)
            if not guild or not settings.get("enabled") or not settings.get("server_blacklist_enabled") or not settings.get("blacklisted_guild_ids"):
                await db.execute("DELETE FROM verification_membership_watch WHERE guild_id=? AND user_id=?", (guild_id, int(user_id)))
                continue
            try:
                member = guild.get_member(int(user_id)) or await guild.fetch_member(int(user_id))
            except discord.NotFound:
                # Keep only the re-verification requirement after leaving the
                # protected server, so a role-restoration module cannot undo it.
                await db.execute("UPDATE verification_membership_watch SET requires_verify=1,status='left',next_check=2147483647 WHERE guild_id=? AND user_id=?",
                                 (guild_id, int(user_id)))
                continue
            except (discord.Forbidden, discord.HTTPException):
                continue
            active.append((guild, settings, pending, status, generation))
        await db.commit()
        if not active:
            await prune_grants(db)
            return
    delay = CHECK_INTERVAL
    error_status = ""
    try:
        # Locally visible memberships can be enforced even during an OAuth
        # outage, and are rechecked after restarts as well as at join events.
        for guild, settings, pending, previous, generation in active:
            local_hits = [gid for gid in settings["blacklisted_guild_ids"]
                          if bot.get_guild(int(gid)) and bot.get_guild(int(gid)).get_member(int(user_id))]
            if local_hits:
                await revoke(bot, guild.id, user_id, "server_blacklist", local_hits, generation=generation)
        current = await memberships(user_id)
        for guild, settings, pending, previous, generation in active:
            hits = current.intersection(settings["blacklisted_guild_ids"])
            if hits:
                await revoke(bot, guild.id, user_id, "server_blacklist", sorted(hits), generation=generation)
            elif pending:
                # Leaving a blocked server never silently restores roles.
                await revoke(bot, guild.id, user_id, "requires_verify", generation=generation)
    except tokens.AuthorizationExpired:
        for guild, settings, pending, previous, generation in active:
            await revoke(bot, guild.id, user_id, "authorization_revoked", generation=generation)
        delay = CHECK_INTERVAL
    except RetryLater as error:
        delay = error.seconds
        error_status = "Discord vorübergehend nicht erreichbar oder Rate-Limit"
        raise
    except (tokens.OAuthUnavailable, aiohttp.ClientError, TimeoutError, RuntimeError):
        delay = 120
        error_status = "Nachprüfung vorübergehend nicht verfügbar"
    finally:
        async with aiosqlite.connect(store.DB_PATH, timeout=30) as db:
            now = int(time.time())
            for guild, settings, pending, previous, generation in active:
                await db.execute("UPDATE verification_membership_watch SET last_checked=?,next_check=?,last_error=? WHERE guild_id=? AND user_id=? AND generation=?",
                                 (now, now + int(delay), error_status, guild.id, int(user_id), generation))
            await db.commit()


async def prune_grants(db):
    await tokens.ensure_schema(db)
    async with db.execute("SELECT 1 FROM sqlite_master WHERE name='verification_pull_authorizations'") as cursor:
        has_pull = await cursor.fetchone()
    condition = "AND user_id NOT IN (SELECT user_id FROM verification_pull_authorizations)" if has_pull else ""
    where = "user_id NOT IN (SELECT user_id FROM verification_membership_watch WHERE status!='left') " + condition
    async with db.execute("SELECT user_id FROM verification_oauth_grants WHERE " + where) as cursor:
        removed = [row[0] for row in await cursor.fetchall()]
    await db.execute("DELETE FROM verification_oauth_grants WHERE " + where)
    await db.commit()
    for user_id in removed:
        tokens.forget_access(user_id)


async def on_join(bot, member):
    if member.bot or member.guild.get_member(member.id) is None:
        return
    async with aiosqlite.connect(store.DB_PATH, timeout=30) as db:
        await ensure_schema(db)
        await store.ensure_schema(db)
        async with db.execute("SELECT guild_id FROM verification_config WHERE enabled=1 AND server_blacklist_enabled=1") as cursor:
            sources = [row[0] for row in await cursor.fetchall()]
        for guild_id in sources:
            settings = await store.get_settings(db, guild_id)
            if str(member.guild.id) not in settings.get("blacklisted_guild_ids", []):
                continue
            async with db.execute("SELECT 1 FROM verification_logs WHERE guild_id=? AND user_id=? LIMIT 1", (guild_id, member.id)) as cursor:
                verified = await cursor.fetchone()
            if verified:
                await revoke(bot, guild_id, member.id, "server_blacklist", [member.guild.id])


async def pending_roles(member):
    async with aiosqlite.connect(store.DB_PATH, timeout=30) as db:
        await ensure_schema(db)
        async with db.execute("SELECT role_ids FROM verification_membership_watch WHERE guild_id=? AND user_id=? AND requires_verify=1",
                              (member.guild.id, member.id)) as cursor:
            row = await cursor.fetchone()
        return set(json.loads(row[0])) if row else set()


async def status(db, guild_id):
    await ensure_schema(db)
    async with db.execute("SELECT COUNT(*),SUM(requires_verify),MAX(last_checked),SUM(last_error!=''),SUM(status='role_error') FROM verification_membership_watch WHERE guild_id=? AND status!='left'", (guild_id,)) as cursor:
        row = await cursor.fetchone()
    async with db.execute("""SELECT COUNT(DISTINCT l.user_id) FROM verification_logs l
        WHERE l.guild_id=? AND NOT EXISTS (SELECT 1 FROM verification_membership_watch w
        WHERE w.guild_id=l.guild_id AND w.user_id=l.user_id)""", (guild_id,)) as cursor:
        legacy = (await cursor.fetchone())[0]
    return {"watched": row[0], "requires_verify": row[1] or 0,
            "last_checked": row[2], "needs_authorization": legacy, "interval_seconds": CHECK_INTERVAL,
            "check_errors": row[3] or 0, "role_errors": row[4] or 0}
