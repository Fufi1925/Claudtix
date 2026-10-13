"""Server-owned daily rewards and atomic wallet / Premium redemptions."""
from __future__ import annotations

from contextlib import contextmanager
from datetime import datetime, timezone
import sqlite3
import time
from utils import premium_membership

CLAIM_INTERVAL = 86400
STREAK_WINDOW = 2 * CLAIM_INTERVAL

OFFERS = {
    "1d": {"label": "1 Tag Premium", "cost": 110, "seconds": 86400},
    "3d": {"label": "3 Tage Premium", "cost": 260, "seconds": 259200},
    "7d": {"label": "7 Tage Premium", "cost": 520, "seconds": 604800},
    "30d": {"label": "30 Tage Premium", "cost": 2000, "seconds": 2592000},
}

@contextmanager
def database():
    premium_membership.ensure()
    db = sqlite3.connect(premium_membership.DB_PATH, timeout=10, isolation_level=None)
    db.row_factory = sqlite3.Row
    try:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS coin_wallets (
          user_id TEXT PRIMARY KEY, balance INTEGER NOT NULL DEFAULT 0 CHECK(balance>=0),
          earned INTEGER NOT NULL DEFAULT 0, days_collected INTEGER NOT NULL DEFAULT 0,
          streak INTEGER NOT NULL DEFAULT 0, longest_streak INTEGER NOT NULL DEFAULT 0,
          last_day TEXT, last_claim_at INTEGER NOT NULL DEFAULT 0,
          public INTEGER NOT NULL DEFAULT 0,
          username TEXT NOT NULL DEFAULT '', avatar TEXT NOT NULL DEFAULT '');
        CREATE TABLE IF NOT EXISTS coin_transactions (
          id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL,
          kind TEXT NOT NULL, amount INTEGER NOT NULL, label TEXT NOT NULL,
          created_at INTEGER NOT NULL, source_key TEXT NOT NULL,
          UNIQUE(user_id,kind,source_key));
        CREATE TABLE IF NOT EXISTS coin_redemptions (
          user_id TEXT NOT NULL, request_id TEXT NOT NULL, offer_key TEXT NOT NULL,
          guild_id TEXT NOT NULL, expires_at INTEGER NOT NULL,
          PRIMARY KEY(user_id,request_id));
        CREATE INDEX IF NOT EXISTS coin_history ON coin_transactions(user_id,created_at);
        CREATE TABLE IF NOT EXISTS coin_admin_grants (
          actor_id TEXT NOT NULL, request_id TEXT NOT NULL, user_id TEXT NOT NULL,
          amount INTEGER NOT NULL, reason TEXT NOT NULL, created_at INTEGER NOT NULL,
          PRIMARY KEY(actor_id,request_id));
        """)
        # Preserve the exact last daily reward when upgrading existing wallets.
        columns = {row["name"] for row in db.execute("PRAGMA table_info(coin_wallets)")}
        if "last_claim_at" not in columns:
            db.execute("BEGIN IMMEDIATE")
            columns = {row["name"] for row in db.execute("PRAGMA table_info(coin_wallets)")}
            if "last_claim_at" not in columns:
                db.execute("ALTER TABLE coin_wallets ADD COLUMN last_claim_at INTEGER NOT NULL DEFAULT 0")
                db.execute("""UPDATE coin_wallets SET last_claim_at=COALESCE(
                  (SELECT MAX(created_at) FROM coin_transactions
                   WHERE coin_transactions.user_id=coin_wallets.user_id AND kind='daily'),
                  CAST(strftime('%s',last_day || ' 23:59:59') AS INTEGER),0)""")
            db.commit()
        yield db
    finally:
        if db.in_transaction:
            db.rollback()
        db.close()

def day(now):
    return datetime.fromtimestamp(now, timezone.utc).date()

def ensure_wallet(db, user_id, username="", avatar=""):
    db.execute("INSERT OR IGNORE INTO coin_wallets(user_id) VALUES(?)", (str(user_id),))
    if username:
        db.execute("UPDATE coin_wallets SET username=?,avatar=? WHERE user_id=?", (username[:100], avatar[:500], str(user_id)))

def snapshot(db, user_id, now):
    row = dict(db.execute("SELECT * FROM coin_wallets WHERE user_id=?", (str(user_id),)).fetchone())
    last_claim = row["last_claim_at"]
    next_claim = last_claim + CLAIM_INTERVAL if last_claim else 0
    can_claim = now >= next_claim
    if not last_claim or now > last_claim + STREAK_WINDOW:
        row["streak"] = 0
    history = [dict(r) for r in db.execute("SELECT id,kind,amount,label,created_at FROM coin_transactions WHERE user_id=? ORDER BY id DESC LIMIT 30", (str(user_id),))]
    return {"balance": row["balance"], "earned": row["earned"], "days_collected": row["days_collected"],
            "streak": row["streak"], "longest_streak": row["longest_streak"], "public": bool(row["public"]),
            "can_claim": can_claim, "last_claim_at": last_claim,
            # Compatibility for older dashboards: true throughout the cooldown.
            "claimed_today": not can_claim, "next_claim_at": next_claim,
            "daily_reward": 10, "transactions": history,
            "offers": [{"key": key, **value} for key,value in OFFERS.items()]}

def status(user_id):
    with database() as db:
        ensure_wallet(db, user_id)
        return snapshot(db, user_id, int(time.time()))

def claim(user_id, username, avatar):
    with database() as db:
        db.execute("BEGIN IMMEDIATE")
        now = int(time.time())
        ensure_wallet(db, user_id, username, avatar)
        row = db.execute("SELECT * FROM coin_wallets WHERE user_id=?", (str(user_id),)).fetchone()
        last_claim = row["last_claim_at"]
        awarded = not last_claim or now >= last_claim + CLAIM_INTERVAL
        if awarded:
            streak = row["streak"] + 1 if last_claim and now <= last_claim + STREAK_WINDOW else 1
            db.execute("UPDATE coin_wallets SET balance=balance+10,earned=earned+10,days_collected=days_collected+1,streak=?,longest_streak=MAX(longest_streak,?),last_day=?,last_claim_at=? WHERE user_id=?", (streak, streak, day(now).isoformat(), now, str(user_id)))
            db.execute("INSERT INTO coin_transactions(user_id,kind,amount,label,created_at,source_key) VALUES(?,'daily',10,'Tagesbonus',?,?)", (str(user_id), now, f"claim:{now}"))
        db.commit()
        return {**snapshot(db, user_id, now), "awarded": awarded}

def set_public(user_id, public, username, avatar):
    with database() as db:
        db.execute("BEGIN IMMEDIATE")
        ensure_wallet(db, user_id, username, avatar)
        db.execute("UPDATE coin_wallets SET public=? WHERE user_id=?", (int(public), str(user_id)))
        db.commit()
        return snapshot(db, user_id, int(time.time()))

def grant(actor_id, user_id, amount, reason, request_id, username, avatar):
    """Credit a wallet and keep a durable, idempotent record of the issuer."""
    reason = reason.strip()
    if type(amount) is not int or not 1 <= amount <= 1_000_000 or not 1 <= len(reason) <= 300:
        raise ValueError("Gib 1 bis 1.000.000 Coins und einen Grund an.")
    now = int(time.time())
    with database() as db:
        db.execute("BEGIN IMMEDIATE")
        previous = db.execute("SELECT * FROM coin_admin_grants WHERE actor_id=? AND request_id=?", (str(actor_id), str(request_id))).fetchone()
        if previous:
            if previous["user_id"] != str(user_id) or previous["amount"] != amount or previous["reason"] != reason:
                raise ValueError("Diese Anfrage gehört zu einer anderen Gutschrift.")
            return {"user_id": str(user_id), "username": username, "amount": amount,
                    "balance": snapshot(db, user_id, now)["balance"], "replayed": True}
        ensure_wallet(db, user_id, username, avatar)
        balance = db.execute("SELECT balance FROM coin_wallets WHERE user_id=?", (str(user_id),)).fetchone()[0]
        if balance + amount > 9_000_000_000_000:
            raise ValueError("Das maximale Guthaben würde überschritten.")
        db.execute("UPDATE coin_wallets SET balance=balance+? WHERE user_id=?", (amount, str(user_id)))
        db.execute("INSERT INTO coin_transactions(user_id,kind,amount,label,created_at,source_key) VALUES(?,'admin_grant',?,?,?,?)",
                   (str(user_id), amount, f"Admin-Gutschrift: {reason}", now, f"{actor_id}:{request_id}"))
        db.execute("INSERT INTO coin_admin_grants VALUES(?,?,?,?,?,?)", (str(actor_id), str(request_id), str(user_id), amount, reason, now))
        db.commit()
        return {"user_id": str(user_id), "username": username, "amount": amount,
                "balance": snapshot(db, user_id, now)["balance"], "replayed": False}

def leaderboard(user_id, metric):
    now = int(time.time())
    expression = {"current": "CASE WHEN last_claim_at>0 AND last_claim_at>=? THEN streak ELSE 0 END", "longest": "longest_streak", "earned": "earned"}[metric]
    params = (now-STREAK_WINDOW,) if metric == "current" else ()
    with database() as db:
        rows = [dict(row) for row in db.execute(f"WITH scores AS (SELECT user_id,username,avatar,{expression} AS score FROM coin_wallets WHERE public=1), ranked AS (SELECT *,RANK() OVER(ORDER BY score DESC) AS rank FROM scores) SELECT * FROM ranked ORDER BY score DESC,user_id", params)]
        own = next((row for row in rows if row["user_id"] == str(user_id)), None)
        return {"entries": rows[:50], "own": own, "metric": metric}

def redeem(user_id, guild_id, offer_key, request_id):
    now = int(time.time()); offer = OFFERS[offer_key]
    with database() as db:
        db.execute("BEGIN IMMEDIATE")
        previous = db.execute("SELECT * FROM coin_redemptions WHERE user_id=? AND request_id=?", (str(user_id), str(request_id))).fetchone()
        if previous:
            if previous["offer_key"] != offer_key or previous["guild_id"] != str(guild_id):
                raise ValueError("Diese Anfrage gehört zu einem anderen Tausch.")
            return {"wallet": snapshot(db,user_id,now), "expires_at": previous["expires_at"], "replayed": True}
        ensure_wallet(db, user_id)
        wallet = db.execute("SELECT * FROM coin_wallets WHERE user_id=?", (str(user_id),)).fetchone()
        if wallet["balance"] < offer["cost"]:
            raise ValueError("Für dieses Angebot fehlen dir noch Coins.")
        slot = db.execute("SELECT s.user_id,a.expires_at,a.revoked,a.lifetime FROM premium_slots s LEFT JOIN premium_accounts a ON a.user_id=s.user_id WHERE s.guild_id=?", (int(guild_id),)).fetchone()
        if slot and (premium_membership._tester_access(slot["user_id"]) or (slot["revoked"] == 0 and (slot["lifetime"] or int(slot["expires_at"] or 0) > now))):
            raise ValueError("Dieser Server hat bereits Premium über einen Konto-Platz. Deine Coins bleiben erhalten.")
        current = db.execute("SELECT * FROM premium_server_grants WHERE guild_id=? AND revoked=0", (int(guild_id),)).fetchone()
        if current and current["expires_at"] >= premium_membership.LIFETIME_EXPIRES_AT:
            raise ValueError("Dieser Server hat bereits dauerhaft Premium.")
        expires = max(now, current["expires_at"] if current else now) + offer["seconds"]
        db.execute("UPDATE coin_wallets SET balance=balance-? WHERE user_id=?", (offer["cost"], str(user_id)))
        db.execute("INSERT INTO coin_transactions(user_id,kind,amount,label,created_at,source_key) VALUES(?,'premium',?,?,?,?)", (str(user_id), -offer["cost"], offer["label"], now, str(request_id)))
        db.execute("INSERT INTO coin_redemptions VALUES(?,?,?,?,?)", (str(user_id), str(request_id), offer_key, str(guild_id), expires))
        db.execute("""INSERT INTO premium_server_grants(guild_id,granted_at,expires_at,duration_days,granted_by,owner_user_id,expiry_action,revoked)
          VALUES(?,?,?,?,?,?,'disable',0) ON CONFLICT(guild_id) DO UPDATE SET granted_at=excluded.granted_at,expires_at=excluded.expires_at,
          duration_days=excluded.duration_days,granted_by=excluded.granted_by,owner_user_id=excluded.owner_user_id,expiry_action='disable',revoked=0""",
          (int(guild_id),now,expires,max(1,(offer["seconds"]+86399)//86400),f"coins:{offer_key}",str(user_id)))
        db.execute("INSERT INTO premium_server_notices(user_id,guild_id,kind,created_at) VALUES(?,?,'granted',?)", (str(user_id),int(guild_id),now))
        db.commit()
        return {"wallet": snapshot(db,user_id,now), "expires_at": expires, "replayed": False}
