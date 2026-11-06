#!/usr/bin/env python3
"""Real SQLite flow for reviewed account erasure and its exclusions."""

import importlib.util
import json
import os
from pathlib import Path
import sqlite3
import sys
import tempfile

BOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("privacy_erasure_isolated", BOT / "utils/privacy_erasure.py")
privacy = importlib.util.module_from_spec(spec)
assert spec and spec.loader
spec.loader.exec_module(privacy)

failures = []
def check(name, ok, detail=""):
    print(f"  {'ok  ' if ok else 'FAIL'} {name} {detail if not ok else ''}")
    if not ok: failures.append(name)

def make(path, statements):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with sqlite3.connect(path) as conn:
        for sql, params in statements:
            conn.execute(sql, params)

def one(path, sql, params=()):
    with sqlite3.connect(path) as conn:
        return conn.execute(sql, params).fetchone()

old = os.getcwd()
with tempfile.TemporaryDirectory() as tmp:
    os.chdir(tmp)
    os.environ["PRIVACY_HASH_PEPPER"] = "test-only-pepper"
    uid, name = "1303627964734246944", "Fufi"

    make("db/admin_config.db", [
        ("CREATE TABLE dashboard_logins(user_id TEXT, username TEXT)", ()),
        ("CREATE TABLE dashboard_bans(user_id TEXT, reason TEXT)", ()),
        ("INSERT INTO dashboard_logins VALUES(?,?)", (uid, name)),
        ("INSERT INTO dashboard_bans VALUES(?,?)", (uid, "security")),
    ])
    make("db/leveling.db", [
        ("CREATE TABLE levels(user_id INTEGER, xp INTEGER, messages INTEGER)", ()),
        ("INSERT INTO levels VALUES(?,?,?)", (int(uid), 900, 42)),
    ])
    make("db/cookie_consent.db", [
        ("CREATE TABLE cookie_consents(user_id TEXT, user_name TEXT)", ()),
        ("INSERT INTO cookie_consents VALUES(?,?)", (uid, name)),
    ])
    make("db/account_preferences.db", [
        ("CREATE TABLE account_preferences(user_id TEXT PRIMARY KEY,language TEXT,theme TEXT,timezone TEXT,number_format TEXT,date_format TEXT,start_page TEXT,updated_at INTEGER)", ()),
        ("INSERT INTO account_preferences VALUES(?,?,?,?,?,?,?,?)", (uid, "en", "light", "UTC", "en-GB", "iso", "/konto", 1)),
    ])
    make("db/web_apply.db", [
        ("CREATE TABLE web_applications(user_id INTEGER PRIMARY KEY,user_name TEXT,avatar TEXT,answers TEXT)", ()),
        ("INSERT INTO web_applications VALUES(?,?,?,?)", (int(uid), name, "avatar", json.dumps(["private"]))),
    ])
    make("db/premium.db", [
        ("CREATE TABLE premium_keys(redeemed_by TEXT,revoked INTEGER)", ()),
        ("INSERT INTO premium_keys VALUES(?,0)", (uid,)),
    ])
    make("db/premium_trial.db", [
        ("CREATE TABLE premium_trials(user_id TEXT PRIMARY KEY,guild_id TEXT,reset_by TEXT)", ()),
        ("INSERT INTO premium_trials VALUES(?,?,?)", (uid, "1", "admin")),
    ])
    make("db/ticket.db", [
        ("CREATE TABLE ticket_ai_coaching(guild_id INTEGER,user_id TEXT,content TEXT)", ()),
        ("CREATE TABLE ticket_ai_memories(guild_id INTEGER,content TEXT)", ()),
        ("INSERT INTO ticket_ai_coaching VALUES(?,?,?)", (42, uid, "my private coaching chat")),
        ("INSERT INTO ticket_ai_coaching VALUES(?,?,?)", (42, "999", "another account's chat")),
        ("INSERT INTO ticket_ai_memories VALUES(?,?)", (42, "Premium costs 5 euros")),
    ])
    make("db/partnerships.db", [
        ("CREATE TABLE partnership_requests(id TEXT,created_by TEXT,state TEXT)", ()),
        ("CREATE TABLE partnership_audit(id INTEGER,actor_id TEXT)", ()),
        ("INSERT INTO partnership_requests VALUES('own',?,'active')", (uid,)),
        ("INSERT INTO partnership_requests VALUES('other','999','active')", ()),
        ("INSERT INTO partnership_audit VALUES(1,?)", (uid,)),
        ("INSERT INTO partnership_audit VALUES(2,'999')", ()),
    ])
    make("db/absences.db", [
        ("CREATE TABLE absence_entries(id TEXT,user_id TEXT,reason TEXT)", ()),
        ("CREATE TABLE absence_special_requests(id TEXT,user_id TEXT,reason TEXT,decided_by TEXT,decision_note TEXT)", ()),
        ("INSERT INTO absence_special_requests VALUES('mine-special',?,'my special reason','888','Decision')", (uid,)),
        ("INSERT INTO absence_special_requests VALUES('reviewed-other','999','reviewed reason',?,'my decision note')", (uid,)),
        ("INSERT INTO absence_special_requests VALUES('unrelated','777','unrelated special reason','888','Other decision')", ()),
        ("CREATE TABLE absence_notifications(id TEXT,user_id TEXT)", ()),
        ("CREATE TABLE absence_chat_logs(entry_id TEXT,user_id TEXT)", ()),
        ("INSERT INTO absence_chat_logs VALUES('mine',?)", (uid,)),
        ("INSERT INTO absence_chat_logs VALUES('other','999')", ()),
        ("CREATE TABLE absence_audit(id INTEGER,user_id TEXT,actor_id TEXT)", ()),
        ("INSERT INTO absence_entries VALUES('mine',?,'my private absence reason')", (uid,)),
        ("INSERT INTO absence_entries VALUES('other','999','other private absence reason')", ()),
        ("INSERT INTO absence_notifications VALUES('mine',?)", (uid,)),
        ("INSERT INTO absence_audit VALUES(1,?,?)", (uid,uid)),
        ("INSERT INTO absence_audit VALUES(2,'999','999')", ()),
    ])
    exported = privacy.subject_export(uid)
    check("absence export contains only own reasons and events", [row["id"] for row in exported["data"]["absence_entries"]] == ["mine"] and "other private absence reason" not in json.dumps(exported) and len(exported["data"]["absence_notifications"]) == 1 and [row["entry_id"] for row in exported["data"]["absence_chat_logs"]] == ["mine"])
    check("special requests export is limited to applicant or reviewer involvement", {r['id'] for r in exported['data']['absence_special_requests']} == {'mine-special','reviewed-other'} and 'unrelated special reason' not in json.dumps(exported))
    check("partnership export is scoped to the acting account", [row["id"] for row in exported["data"]["partnership_requests"]] == ["own"] and [row["id"] for row in exported["data"]["partnership_audit"]] == [1])
    check("personal coaching export excludes other accounts", "my private coaching chat" in json.dumps(exported) and "another account's chat" not in json.dumps(exported))

    request = privacy.create_request(uid, name)
    check("request starts in undo window", request["status"] == "undo")
    check("wrong account cannot cancel", not privacy.cancel(request["id"], "999"))
    check("the owner can cancel within ten seconds", privacy.cancel(request["id"], uid))

    request = privacy.create_request(uid, name)
    with privacy._connect() as conn:
        conn.execute("UPDATE erasure_requests SET status='pending' WHERE id=?", (request["id"],))
    result = privacy.approve(request["id"], "owner")
    check("approved request completes", result and result["status"] == "completed")
    check("absence reasons and queued DMs are deleted for the subject", one("db/absences.db", "SELECT count(*) FROM absence_entries WHERE user_id=?", (uid,)) == (0,) and one("db/absences.db", "SELECT count(*) FROM absence_notifications") == (0,) and one("db/absences.db", "SELECT count(*) FROM absence_chat_logs WHERE user_id=?", (uid,)) == (0,) and one("db/absences.db", "SELECT entry_id FROM absence_chat_logs") == ("other",))
    check("absence audit identities are removed and other users remain", one("db/absences.db", "SELECT user_id,actor_id FROM absence_audit WHERE id=1") == (None,"") and one("db/absences.db", "SELECT reason FROM absence_entries WHERE id='other'") == ("other private absence reason",))
    check("special applicant data is deleted and reviewer identity is anonymised", one("db/absences.db","SELECT count(*) FROM absence_special_requests WHERE user_id=?",(uid,)) == (0,) and one("db/absences.db","SELECT decided_by,decision_note FROM absence_special_requests WHERE id='reviewed-other'") == ('',''))
    check("partnership actors are anonymised without ending server partnerships", one("db/partnerships.db", "SELECT created_by,state FROM partnership_requests WHERE id='own'") == ("", "active") and one("db/partnerships.db", "SELECT actor_id FROM partnership_audit WHERE id=1") == ("",))
    check("other partnership actors remain untouched", one("db/partnerships.db", "SELECT created_by FROM partnership_requests WHERE id='other'") == ("999",) and one("db/partnerships.db", "SELECT actor_id FROM partnership_audit WHERE id=2") == ("999",))
    check("dashboard profile is deleted", one("db/admin_config.db", "SELECT COUNT(*) FROM dashboard_logins")[0] == 0)
    check("cookie link is deleted", one("db/cookie_consent.db", "SELECT COUNT(*) FROM cookie_consents")[0] == 0)
    check("personal preferences are deleted", one("db/account_preferences.db", "SELECT COUNT(*) FROM account_preferences")[0] == 0)
    check("personal coaching chat is erased", one("db/ticket.db", "SELECT COUNT(*) FROM ticket_ai_coaching WHERE user_id=?", (uid,))[0] == 0)
    check("other accounts and shared server facts remain", one("db/ticket.db", "SELECT COUNT(*) FROM ticket_ai_coaching WHERE user_id='999'")[0] == 1 and one("db/ticket.db", "SELECT COUNT(*) FROM ticket_ai_memories")[0] == 1)
    app = one("db/web_apply.db", "SELECT user_id,user_name,avatar,answers FROM web_applications")
    check("application is retained without personal fields", app[0] != int(uid) and app[1:] == (privacy.ANON_LABEL, "", "[]"), str(app))
    premium = one("db/premium.db", "SELECT redeemed_by,revoked FROM premium_keys")
    check("premium is revoked and pseudonymised", premium[1] == 1 and premium[0] != uid)
    check("a deleted account cannot repeat its trial", privacy.trial_already_used(uid))

    # Explicit exclusions requested by the product owner.
    check("XP and message activity remain", one("db/leveling.db", "SELECT xp,messages FROM levels WHERE user_id=?", (int(uid),)) == (900, 42))
    check("security bans remain", one("db/admin_config.db", "SELECT reason FROM dashboard_bans WHERE user_id=?", (uid,)) == ("security",))
    check("completed audit no longer stores raw Discord id", uid not in json.dumps(result))

os.chdir(old)
route_src = (BOT / "api/routes/privacy.py").read_text(encoding="utf-8")
server_src = (BOT / "api/server.py").read_text(encoding="utf-8")
proxy_src = (BOT.parent / "dashboard/app/api/bot/[...path]/route.ts").read_text(encoding="utf-8")
admin_src = (BOT.parent / "dashboard/components/dashboard/admin-content.tsx").read_text(encoding="utf-8")
check("Fufi receives one Discord DM after the undo window", "store.FUFI_ID" in route_src and "pending_notifications" in route_src)
check("restart recovery worker exists", "privacy_worker" in server_src and "privacy.notify_pending" in server_src)
check("only global admins may decide", 'scope === "privacy"' in proxy_src and "Owner access required" in proxy_src)
check("admin dashboard contains the review tab", 'label: "Datenlöschung"' in admin_src and "<PrivacyErasureAdmin />" in admin_src)
print(f"\n{len(failures)} failures")
sys.exit(1 if failures else 0)
