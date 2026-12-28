"""Boost rewards with durable consent, source-isolated access and DM outbox.

Only the official member booster status is trusted. Two boosts always need a
staff attestation, including a final check at the 28-day deadline.
"""

from __future__ import annotations

import calendar
from datetime import datetime, timezone
import json
import os
import time
import uuid
from zoneinfo import ZoneInfo

VERSION = "boost-2026-12-28-v2"
HOLD_SECONDS = 28 * 86400
HOME_GUILD_ID = int(os.getenv("HOME_GUILD_ID") or 1530378233579704370)
# Current redemptions can always be withdrawn: the statutory period can run longer
# than 14 days. Ended ones stay available for 14 full days plus a weekend.
CURRENT = ("awaiting_boost", "awaiting_manual", "active", "qualified", "manual_review", "verification_gap")
WITHDRAWAL_SECONDS = 17 * 86400
PLANS = {"one": {"boosts": 1, "months": 2}, "two": {"boosts": 2, "months": 5}}


def ensure_schema(db):
    db.executescript("""
    CREATE TABLE IF NOT EXISTS premium_boost_orders (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL, guild_id INTEGER NOT NULL,
      plan TEXT NOT NULL, boosts INTEGER NOT NULL, months INTEGER NOT NULL,
      status TEXT NOT NULL, created_at INTEGER NOT NULL, language TEXT NOT NULL,
      terms_version TEXT NOT NULL, consent_json TEXT NOT NULL,
      observed_since INTEGER, activated_at INTEGER, hold_until INTEGER,
      premium_expires_at INTEGER, last_checked_at INTEGER,
      manual_checked_at INTEGER, manual_checked_by TEXT NOT NULL DEFAULT '',
      reason TEXT NOT NULL DEFAULT '', ended_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS premium_boost_user ON premium_boost_orders(user_id,created_at);
    CREATE TABLE IF NOT EXISTS premium_boost_episodes (
      guild_id INTEGER NOT NULL,user_id TEXT NOT NULL,observed_since INTEGER NOT NULL,
      order_id TEXT NOT NULL UNIQUE,PRIMARY KEY(guild_id,user_id,observed_since)
    );
    CREATE TABLE IF NOT EXISTS premium_boost_notices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,order_id TEXT NOT NULL,user_id TEXT NOT NULL,
      kind TEXT NOT NULL,created_at INTEGER NOT NULL,attempts INTEGER NOT NULL DEFAULT 0,
      next_attempt_at INTEGER NOT NULL DEFAULT 0,delivered_at INTEGER,last_error TEXT NOT NULL DEFAULT '',
      UNIQUE(order_id,kind)
    );
    CREATE VIEW IF NOT EXISTS premium_effective_accounts AS
    WITH sources AS (
      SELECT user_id,granted_at,expires_at,duration_days,source,note,notice_pending,revoked,lifetime
      FROM premium_accounts
      UNION ALL
      SELECT user_id,activated_at,premium_expires_at,
        CAST((premium_expires_at-activated_at)/86400 AS INTEGER),'boost',id,0,
        CASE WHEN (status='qualified' OR (status='active' AND (boosts=1 OR hold_until>premium_now()))) AND premium_expires_at>premium_now() THEN 0 ELSE 1 END,0
      FROM premium_boost_orders WHERE activated_at IS NOT NULL
    ), ranked AS (
      SELECT *,ROW_NUMBER() OVER(PARTITION BY user_id ORDER BY
        CASE WHEN revoked=0 AND (lifetime=1 OR expires_at>premium_now()) THEN 1 ELSE 0 END DESC,
        CASE WHEN revoked=0 AND (lifetime=1 OR expires_at>premium_now()) THEN expires_at ELSE granted_at END DESC
      ) ranking FROM sources
    ) SELECT user_id,granted_at,expires_at,duration_days,source,note,notice_pending,revoked,lifetime
      FROM ranked WHERE ranking=1;
    """)
    columns = {row[1] for row in db.execute("PRAGMA table_info(premium_boost_orders)")}
    if "withdrawal_json" not in columns:
        db.execute("ALTER TABLE premium_boost_orders ADD COLUMN withdrawal_json TEXT")


def connection():
    from utils import premium_membership as membership

    membership.ensure()
    return membership._connect()


def months_after(timestamp, months):
    date = datetime.fromtimestamp(timestamp, timezone.utc)
    ordinal = date.year * 12 + date.month - 1 + months
    year, month = divmod(ordinal, 12)
    month += 1
    return int(
        date.replace(
            year=year,
            month=month,
            day=min(date.day, calendar.monthrange(year, month)[1]),
        ).timestamp()
    )


def terms(language="en"):
    de = language == "de"
    return {
        "version": VERSION,
        "operator": "Laurenz Spicker",
        "address": "Berliner Straße 4, 13187 Berlin",
        "email": "fufi1925@proton.me",
        "summary": (
            "1 Boost: 2 Kalendermonate Premium. 2 Boosts: 5 Kalendermonate Premium mit manueller Prüfung. Drei Serverplätze. Keine automatische Verlängerung der Prämie."
            if de
            else "1 boost: 2 calendar months of Premium. 2 boosts: 5 calendar months of Premium with manual verification. Three server slots. No automatic reward renewal."
        ),
        "holding": (
            "Mindestens 28 zusammenhängende Tage boosten. Bei einem neuen Boost zählt der von Discord bestätigte Beginn. Für zwei Boosts bestätigt das Team den gemeinsamen Beginn und prüft nach 28 Tagen erneut. Ein früher Entzug beendet die Boost-Prämie. Ohne Abschlussprüfung nach 28 Tagen pausiert das Zwei-Boost-Angebot. Andere unabhängig erworbene Rechte bleiben erhalten."
            if de
            else "Keep boosting for at least 28 consecutive days. A new boost uses the start confirmed by Discord. For two boosts staff verify the shared start and check again after 28 days. Early removal ends the boost reward. The two-boost reward pauses after 28 days until the final check. Independently acquired access is retained."
        ),
        "verification": (
            "Discord zeigt Bots keine Boost-Anzahl pro Nutzer. Ein Verlust aller Boosts wird automatisch erkannt. Der Verlust nur eines von zwei Boosts muss vom Team geprüft werden. API-Ausfälle gelten nicht als Nachweis eines Boost-Verlusts."
            if de
            else "Discord does not expose a per-user boost count to bots. Loss of all boosts is detected automatically. Loss of one of two boosts requires staff verification. API outages are not evidence of boost removal."
        ),
        "costs": (
            "Die Gegenleistung sind 1 oder 2 Server-Boosts auf dem Support-Server. CloudTIX zieht kein Geld ein. Boosts oder Nitro können bei Discord kostenpflichtig sein und sich dort automatisch verlängern. Maßgeblich sind der Preis und die Vertragsbedingungen im Discord-Checkout. Die Weiterleitung kauft noch keinen Boost."
            if de
            else "The consideration is 1 or 2 server boosts on the support server. CloudTIX collects no payment. Boosts or Nitro may cost money and renew automatically at Discord. Discord checkout displays the applicable price and terms. Following the link does not purchase a boost."
        ),
        "withdrawal": (
            "Ein anwendbares gesetzliches Widerrufsrecht bleibt bestehen. Du kannst den Vertrag innerhalb von 14 Tagen ab Registrierung ohne Angabe von Gründen widerrufen. Nutze dafür die Schaltfläche „Vertrag widerrufen“ unter https://cloudtix.vercel.app/dashboard/premium/widerruf oder schreib dem Betreiber eine E-Mail. Formulierung: Hiermit widerrufe ich die Boost-Premium-Einlösung, Bestell-ID, Discord-ID, Datum. Du erhältst unverzüglich eine Eingangsbestätigung mit Inhalt, Datum und Uhrzeit. Discord-Abonnements müssen separat bei Discord verwaltet werden; wir können deren Kosten nicht eigenständig erstatten. Eine Zustimmung zum sofortigen Beginn lässt ein Widerrufsrecht an dieser laufenden Dienstleistung nicht schon mit Freischaltung erlöschen."
            if de
            else "Any applicable statutory withdrawal right is retained. You can withdraw from the contract within 14 days of registering without giving a reason. Use “Withdraw from contract” at https://cloudtix.vercel.app/dashboard/premium/widerruf or email the operator. Suggested wording: I withdraw my Boost Premium redemption, order ID, Discord ID, date. You receive an acknowledgement with the content, date and time without delay. Manage Discord subscriptions separately with Discord; we cannot independently refund their charges. Consent to immediate service does not in itself extinguish a withdrawal right for this ongoing service on activation."
        ),
        "reuse": (
            "Eine zusammenhängende Booster-Phase kann nur einmal eingelöst werden. Bereits länger als 28 Tage bestehende Boosts können beim Ein-Boost-Angebot zählen. Die Prämienlaufzeit beginnt mit der Freischaltung, bei zwei Boosts nach Team-Bestätigung."
            if de
            else "Each continuous boosting period can be redeemed once. Existing boosts older than 28 days can qualify for the one-boost offer. Reward access starts on activation, after staff approval for two boosts."
        ),
    }


def catalog(language="en"):
    from utils.links import support_url

    return {
        "plans": [
            {"id": key, **value, "manual": value["boosts"] == 2}
            for key, value in PLANS.items()
        ],
        "terms": terms(language),
        "support_invite": support_url() or "https://discord.gg/F3TedBAVZT",
        "support_guild_id": str(HOME_GUILD_ID),
        "minimum_days": 28,
        "enabled": bool(launch_settings()["enabled"]),
    }


def _notice(db, order, kind, now):
    db.execute(
        "INSERT OR IGNORE INTO premium_boost_notices(order_id,user_id,kind,created_at) VALUES(?,?,?,?)",
        (order["id"], order["user_id"], kind, now),
    )


def orders(user_id=None):
    with connection() as db:
        if user_id is None:
            rows = db.execute(
                "SELECT * FROM premium_boost_orders ORDER BY created_at DESC,rowid DESC LIMIT 500"
            ).fetchall()
        else:
            rows = db.execute(
                "SELECT * FROM premium_boost_orders WHERE user_id=? ORDER BY created_at DESC,rowid DESC LIMIT 50",
                (str(user_id),),
            ).fetchall()
        return [
            {
                **{key: row[key] for key in row.keys() if key not in ("consent_json", "withdrawal_json")},
                "withdrawable": withdrawable(row),
            }
            for row in rows
        ]


def create_order(user_id, plan, consent, language="en"):
    if not launch_settings()["enabled"]:
        raise ValueError("Boost redemption is not enabled yet.")
    if not isinstance(plan, str) or plan not in PLANS:
        raise ValueError("Invalid boost offer.")
    if (
        not isinstance(consent, dict)
        or consent.get("version") != VERSION
        or any(consent.get(key) is not True for key in ("terms", "costs", "holding"))
        or not isinstance(consent.get("immediate"), bool)
    ):
        raise ValueError(
            "Confirm the current terms, costs, immediate start and minimum holding period."
        )
    now, uid = int(time.time()), str(user_id)
    if not uid.isdigit():
        raise ValueError("A signed-in Discord account is required.")
    snapshot = {
        "accepted_at": now,
        "checks": {
            key: consent[key] for key in ("terms", "costs", "immediate", "holding")
        },
        "terms": terms(language),
    }
    with connection() as db:
        db.execute("BEGIN IMMEDIATE")
        active = db.execute(
            "SELECT 1 FROM premium_effective_accounts WHERE user_id=? AND revoked=0 AND (lifetime=1 OR expires_at>?)",
            (uid, now),
        ).fetchone()
        if active:
            raise ValueError(
                "You already have active Premium. Redeem after it expires."
            )
        existing = db.execute(
            "SELECT * FROM premium_boost_orders WHERE user_id=? AND status IN ('awaiting_boost','awaiting_manual','active','manual_review')",
            (uid,),
        ).fetchone()
        if existing:
            return dict(existing)
        key = uuid.uuid4().hex
        config = PLANS[plan]
        db.execute(
            """INSERT INTO premium_boost_orders(id,user_id,guild_id,plan,boosts,months,status,created_at,language,terms_version,consent_json)
          VALUES(?,?,?,?,?,?,'awaiting_boost',?,?,?,?)""",
            (
                key,
                uid,
                HOME_GUILD_ID,
                plan,
                config["boosts"],
                config["months"],
                now,
                language,
                VERSION,
                json.dumps(snapshot, ensure_ascii=False),
            ),
        )
        row = dict(
            db.execute(
                "SELECT * FROM premium_boost_orders WHERE id=?", (key,)
            ).fetchone()
        )
        _notice(db, row, "registered", now)
        return row


def _activate(db, order, since, now, *, manual_by="", manual_since=None):
    if (
        not json.loads(order["consent_json"])["checks"]["immediate"]
        and now < order["created_at"] + 14 * 86400
    ):
        raise ValueError(
            "Immediate start was not requested; activation is available after 14 days."
        )
    # A continuous period is single-use even when an order is withdrawn.
    used = db.execute(
        "SELECT order_id FROM premium_boost_episodes WHERE guild_id=? AND user_id=? AND observed_since=?",
        (HOME_GUILD_ID, order["user_id"], since),
    ).fetchone()
    if used and used[0] != order["id"]:
        raise ValueError("This continuous boosting period has already been redeemed.")
    db.execute(
        "INSERT OR IGNORE INTO premium_boost_episodes VALUES(?,?,?,?)",
        (HOME_GUILD_ID, order["user_id"], since, order["id"]),
    )
    hold = (manual_since if manual_by else since) + HOLD_SECONDS
    status = "qualified" if hold <= now else "active"
    db.execute(
        """UPDATE premium_boost_orders SET status=?,observed_since=?,activated_at=?,hold_until=?,premium_expires_at=?,last_checked_at=?,
      manual_checked_at=?,manual_checked_by=? WHERE id=?""",
        (
            status,
            since,
            now,
            hold,
            months_after(now, order["months"]),
            now,
            now if manual_by else None,
            manual_by,
            order["id"],
        ),
    )
    _notice(db, order, "activated", now)


def observe(user_id, since, *, definitive_loss=False):
    """Called with an official REST observation or live member event, never a cache miss."""
    now, uid = int(time.time()), str(user_id)
    changed = False
    with connection() as db:
        db.execute("BEGIN IMMEDIATE")
        rows = db.execute(
            "SELECT * FROM premium_boost_orders WHERE user_id=? AND status IN ('awaiting_boost','awaiting_manual','active','manual_review')",
            (uid,),
        ).fetchall()
        for raw in rows:
            order = dict(raw)
            if (
                order["status"] in ("awaiting_boost", "awaiting_manual")
                and now > order["created_at"] + 21 * 86400
            ):
                _end(
                    db, order, "cancelled", "The 21-day redemption window expired.", now
                )
                changed = True
                continue
            if order["status"] == "awaiting_boost" and since:
                if order["boosts"] == 1:
                    if (
                        not json.loads(order["consent_json"])["checks"]["immediate"]
                        and now < order["created_at"] + 14 * 86400
                    ):
                        continue
                    try:
                        _activate(db, order, int(since), now)
                    except ValueError as exc:
                        db.execute(
                            "UPDATE premium_boost_orders SET status='cancelled',reason=?,ended_at=? WHERE id=?",
                            (str(exc), now, order["id"]),
                        )
                        _notice(db, order, "cancelled", now)
                else:
                    db.execute(
                        "UPDATE premium_boost_orders SET status='awaiting_manual',observed_since=?,last_checked_at=? WHERE id=?",
                        (int(since), now, order["id"]),
                    )
                changed = True
                continue
            if order["status"] == "awaiting_manual":
                db.execute(
                    "UPDATE premium_boost_orders SET observed_since=?,last_checked_at=? WHERE id=?",
                    (since, now, order["id"]),
                )
                continue
            if not order["activated_at"]:
                continue
            if order["premium_expires_at"] <= now:
                db.execute(
                    "UPDATE premium_boost_orders SET status='expired',ended_at=? WHERE id=?",
                    (now, order["id"]),
                )
                _notice(db, order, "expired", now)
                changed = True
            elif since == order["observed_since"]:
                status = (
                    "active"
                    if now < order["hold_until"]
                    else ("manual_review" if order["boosts"] == 2 else "qualified")
                )
                db.execute(
                    "UPDATE premium_boost_orders SET status=?,last_checked_at=? WHERE id=?",
                    (status, now, order["id"]),
                )
                if status == "manual_review":
                    _notice(db, order, "manual_review", now)
                changed |= status != order["status"]
            elif (
                order["last_checked_at"]
                and order["last_checked_at"] >= order["hold_until"]
                and order["boosts"] == 1
            ):
                db.execute(
                    "UPDATE premium_boost_orders SET status='qualified' WHERE id=?",
                    (order["id"],),
                )
                changed = True
            elif definitive_loss and now >= order["hold_until"]:
                status = "qualified" if order["boosts"] == 1 else "manual_review"
                db.execute(
                    "UPDATE premium_boost_orders SET status=?,last_checked_at=? WHERE id=?",
                    (status, now, order["id"]),
                )
                if status == "manual_review":
                    _notice(db, order, "manual_review", now)
                changed = True
            elif now < order["hold_until"]:
                _end(
                    db,
                    order,
                    "revoked",
                    "Boost removed before completing the minimum holding period.",
                    now,
                )
                changed = True
            else:
                # After downtime we cannot infer when a boost disappeared.
                # Suspend the reward for review, rather than fabricate a date.
                _end(
                    db,
                    order,
                    "verification_gap",
                    "Boost duration could not be verified after a monitoring gap. Contact support.",
                    now,
                )
                changed = True
    return changed


def _end(db, order, status, reason, now):
    db.execute(
        "UPDATE premium_boost_orders SET status=?,reason=?,ended_at=? WHERE id=?",
        (status, reason, now, order["id"]),
    )
    _notice(db, order, status, now)


def manual_decision(order_id, actor, action, *, both_since=None, note=""):
    now = int(time.time())
    with connection() as db:
        db.execute("BEGIN IMMEDIATE")
        raw = db.execute(
            "SELECT * FROM premium_boost_orders WHERE id=?", (order_id,)
        ).fetchone()
        if not raw:
            raise ValueError("Boost redemption not found.")
        order = dict(raw)
        if action == "reject" and order["status"] in (
            "awaiting_manual",
            "active",
            "manual_review",
            "verification_gap",
        ):
            _end(
                db,
                order,
                "revoked",
                str(note).strip()[:500]
                or "The required boosts could not be confirmed.",
                now,
            )
        elif (
            action == "approve"
            and order["boosts"] == 2
            and order["status"] == "awaiting_manual"
        ):
            if (
                not order["observed_since"]
                or not isinstance(both_since, int)
                or not order["observed_since"] <= both_since <= now
            ):
                raise ValueError(
                    "Confirm when both boosts started; it cannot predate the first boost."
                )
            _activate(
                db,
                order,
                order["observed_since"],
                now,
                manual_by=str(actor),
                manual_since=both_since,
            )
        elif action == "qualify" and (
            (order["boosts"] == 2 and order["status"] in ("active", "manual_review"))
            or order["status"] == "verification_gap"
        ):
            if now < order["hold_until"]:
                raise ValueError("The 28-day minimum holding period has not elapsed.")
            db.execute(
                "UPDATE premium_boost_orders SET status='qualified',manual_checked_at=?,manual_checked_by=? WHERE id=?",
                (now, str(actor), order_id),
            )
            _notice(db, order, "qualified", now)
        else:
            raise ValueError(
                "This action is not available for the current redemption state."
            )
    return next(item for item in orders(order["user_id"]) if item["id"] == order_id)


def withdrawable(order, now=None):
    if order["status"] == "withdrawn":
        return False
    now = int(time.time()) if now is None else now
    return order["status"] in CURRENT or now <= order["created_at"] + WITHDRAWAL_SECONDS


def _local_time(timestamp, de):
    moment = datetime.fromtimestamp(timestamp, ZoneInfo("Europe/Berlin"))
    if de:
        return moment.strftime("%d.%m.%Y, %H:%M:%S Uhr ") + ("(MESZ)" if moment.dst() else "(MEZ)")
    return moment.strftime("%Y-%m-%d, %H:%M:%S ") + f"({moment.tzname()})"


def withdrawal_receipt(order):
    """Readable acknowledgement: content, date and time of receipt. No legal assessment."""
    data = order.get("withdrawal")
    if not data:
        return None
    de = data["language"] == "de"
    offer = terms(data["language"])
    rows = (
        (
            ("Vertrag", f"Boost-Premium, {order['months']} Kalendermonate für {order['boosts']} Server-Boost(s)"),
            ("Bestell-ID", order["id"]),
            ("Registriert am", _local_time(order["created_at"], True)),
            ("Name", data["name"] or "nicht angegeben"),
            ("Discord-ID", order["user_id"]),
            ("Bestätigung an", "Discord-Direktnachricht und Download im Dashboard"),
        )
        if de
        else (
            ("Contract", f"Boost Premium, {order['months']} calendar months for {order['boosts']} server boost(s)"),
            ("Order ID", order["id"]),
            ("Registered on", _local_time(order["created_at"], False)),
            ("Name", data["name"] or "not provided"),
            ("Discord ID", order["user_id"]),
            ("Acknowledgement to", "Discord direct message and dashboard download"),
        )
    )
    return "\n".join(
        [
            "Eingangsbestätigung deines Widerrufs" if de else "Acknowledgement of your withdrawal",
            "",
            ("Eingegangen am: " if de else "Received on: ") + _local_time(data["received_at"], de),
            "",
            "Inhalt deiner Erklärung:" if de else "Content of your declaration:",
            data["declaration"],
            *(f"{label}: {value}" for label, value in rows),
            "",
            (
                "Diese Nachricht bestätigt den Eingang. Dein Discord-Boost und ein Nitro-Abonnement sind damit nicht gekündigt. Verwalte beides bei Discord."
                if de
                else "This message confirms receipt. It does not cancel your Discord boost or a Nitro subscription. Manage both with Discord."
            ),
            "",
            f"{offer['operator']}, {offer['address']}, {offer['email']}",
            "",
        ]
    )


def _record_withdrawal(db, order, name, language, now):
    if not withdrawable(order, now):
        raise ValueError(
            "This redemption has already ended. Contact the operator for withdrawal requests."
        )
    language = language if language in ("de", "en") else order["language"]
    # Only what the declaration needs. Control characters never reach the receipt.
    clean = " ".join("".join(c if c.isprintable() else " " for c in str(name or "")).split())[:120]
    db.execute(
        "UPDATE premium_boost_orders SET withdrawal_json=? WHERE id=?",
        (
            json.dumps(
                {
                    "received_at": now,
                    "name": clean,
                    "language": language,
                    "declaration": (
                        "Hiermit widerrufe ich den von mir abgeschlossenen Vertrag über Boost-Premium."
                        if language == "de"
                        else "I hereby withdraw from my contract for Boost Premium."
                    ),
                },
                ensure_ascii=False,
            ),
            order["id"],
        ),
    )
    _end(db, order, "withdrawn", "Withdrawal requested by the account owner.", now)


def withdraw(user_id, order_id, name="", language=None):
    """Repeating the request returns the first declaration unchanged."""
    now = int(time.time())
    with connection() as db:
        db.execute("BEGIN IMMEDIATE")
        row = db.execute(
            "SELECT * FROM premium_boost_orders WHERE id=? AND user_id=?",
            (order_id, str(user_id)),
        ).fetchone()
        if not row:
            raise ValueError("Boost redemption not found.")
        order = dict(row)
        if order["status"] != "withdrawn":
            _record_withdrawal(db, order, name, language, now)
    return next(item for item in orders(user_id) if item["id"] == order_id)


def monitored_users():
    with connection() as db:
        return [
            str(row[0])
            for row in db.execute(
                "SELECT DISTINCT user_id FROM premium_boost_orders WHERE status IN ('awaiting_boost','awaiting_manual','active','manual_review')"
            )
        ]


def confirmation(user_id, order_id):
    with connection() as db:
        row = db.execute(
            "SELECT * FROM premium_boost_orders WHERE id=? AND user_id=?",
            (order_id, str(user_id)),
        ).fetchone()
        if row is None:
            raise ValueError("Boost redemption not found.")
        result = dict(row)
        snapshot = json.loads(result.pop("consent_json"))
        stored = result.pop("withdrawal_json", None)
        result["withdrawal"] = json.loads(stored) if stored else None
        result["withdrawal_receipt"] = withdrawal_receipt(result)
        result["terms"] = snapshot["terms"]
        result["acceptance"] = {
            key: value for key, value in snapshot.items() if key != "terms"
        }
        return result


def pending_notices():
    with connection() as db:
        return [
            dict(row)
            for row in db.execute(
                "SELECT * FROM premium_boost_notices WHERE delivered_at IS NULL AND attempts<8 AND next_attempt_at<=? ORDER BY id LIMIT 20",
                (int(time.time()),),
            )
        ]


def mark_notice(notice_id, error):
    now = int(time.time())
    with connection() as db:
        if not error:
            db.execute(
                "UPDATE premium_boost_notices SET delivered_at=?,last_error='' WHERE id=?",
                (now, notice_id),
            )
        else:
            db.execute(
                "UPDATE premium_boost_notices SET attempts=attempts+1,next_attempt_at=?,last_error=? WHERE id=?",
                (now + 1800, str(error)[:100], notice_id),
            )


def launch_settings():
    with connection() as db:
        row = db.execute(
            "SELECT value FROM premium_v2_meta WHERE key='boost_launch_v1'"
        ).fetchone()
        result = json.loads(row[0]) if row else {"enabled": False}
        if result.get("terms_version") != VERSION:
            result["enabled"] = False
        return result


def set_launch(enabled, actor, *, monetization=False, terms_reviewed=False):
    if not isinstance(enabled, bool) or (
        enabled and (monetization is not True or terms_reviewed is not True)
    ):
        raise ValueError(
            "Confirm Discord monetization setup and review of the offer terms before activation."
        )
    result = {
        "enabled": enabled,
        "actor": str(actor),
        "changed_at": int(time.time()),
        "terms_version": VERSION,
    }
    with connection() as db:
        db.execute(
            "INSERT INTO premium_v2_meta(key,value) VALUES('boost_launch_v1',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
            (json.dumps(result),),
        )
    return result


def expire_due():
    now = int(time.time())
    affected = []
    with connection() as db:
        db.execute("BEGIN IMMEDIATE")
        rows = db.execute(
            "SELECT * FROM premium_boost_orders WHERE status IN ('active','qualified','manual_review') AND premium_expires_at<=?",
            (now,),
        ).fetchall()
        for row in rows:
            _end(db, dict(row), "expired", "The Premium reward period has ended.", now)
            affected.append(row["user_id"])
    return affected
