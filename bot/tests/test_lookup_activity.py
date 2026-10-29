"""Provenance, owner boundaries and lifecycle recording with synthetic data only."""

import asyncio
import ast
import base64
import importlib
import json
import os
from pathlib import Path
import sqlite3
import sys
import tempfile
import types
import unittest
from unittest.mock import AsyncMock, patch

os.environ["PYTHON_DOTENV_DISABLED"] = "1"
BOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BOT))
if "utils" not in sys.modules:
    package = types.ModuleType("utils")
    package.__path__ = [str(BOT / "utils")]
    sys.modules["utils"] = package
from utils import lookup_activity as activity, owner_louckup as oauth

USER = "1303627964734246944"
OTHER = "1303627964734246945"
GUILD = "1530378233579704370"
ROLE = "1530378233579704371"
OWNER = "870179991462236170"


class ActivityTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.enterContext(
            patch.object(activity, "DB_PATH", str(self.root / "activity.db"))
        )
        self.enterContext(
            patch.object(
                activity,
                "PATHS",
                {key: str(self.root / f"{key}.db") for key in activity.PATHS},
            )
        )
        self.enterContext(patch.object(oauth, "DB_PATH", str(self.root / "oauth.db")))

    def tearDown(self):
        self.doCleanups()
        self.temp.cleanup()

    def sql(self, source, script, args=()):
        with sqlite3.connect(activity.PATHS[source]) as db:
            db.execute(script, args)

    def verification(self):
        self.sql(
            "verification",
            "CREATE TABLE verification_logs(id INTEGER PRIMARY KEY,guild_id INTEGER,user_id INTEGER,verification_method TEXT,verified_at TEXT)",
        )
        self.sql(
            "verification",
            "INSERT INTO verification_logs VALUES(1,?,?,?,?)",
            (int(GUILD), int(USER), "oauth", "2026-10-01T15:30:00+05:30"),
        )
        self.sql(
            "verification",
            "CREATE TABLE verification_config(guild_id INTEGER,verified_role_id INTEGER,verified_role_ids TEXT)",
        )
        self.sql(
            "verification",
            "INSERT INTO verification_config VALUES(?,?,?)",
            (int(GUILD), int(ROLE), json.dumps([ROLE])),
        )

    def test_empty_sources_do_not_invent_signins_or_verifications(self):
        data = activity.report(USER)
        self.assertEqual(data["events"], [])
        self.assertEqual(data["verifications"], [])
        self.assertIsNone(data["login"])
        self.assertIn("not_recorded", [source["status"] for source in data["sources"]])
        self.assertFalse(Path(activity.PATHS["sessions"]).exists())

    def test_typed_records_exclude_arbitrary_fields_and_other_accounts(self):
        activity.record(
            USER,
            "verification_attempt",
            "verification",
            guild_id=GUILD,
            method="oauth",
            outcome="pending",
            actor_id=OTHER,
            scopes=["identify", "guilds", "private_secret"],
        )
        activity.record(OTHER, "verification_removed", "verification", guild_id=GUILD)
        activity.record(USER, "raw_private_secret", "verification")
        data = activity.report(USER)
        self.assertEqual(len(data["events"]), 1)
        self.assertEqual(data["events"][0]["guild_id"], GUILD)
        self.assertEqual(data["events"][0]["actor_id"], OTHER)
        self.assertEqual(data["events"][0]["scopes"], ["guilds", "identify"])
        self.assertNotIn("private_secret", json.dumps(data))
        with self.assertRaises(TypeError):
            activity.record(
                USER, "verification_attempt", "verification", access_token="secret"
            )

    def test_old_timezone_timestamp_is_accurate_and_role_status_is_separate(self):
        self.verification()
        data = activity.report(USER)
        self.assertEqual(data["verifications"][0]["current_status"], "unknown")
        self.assertEqual(data["events"][0]["at"], 1790848800)
        data = activity.report(
            USER, [{"guild_id": GUILD, "role_details": [{"id": ROLE}]}]
        )
        self.assertEqual(data["verifications"][0]["current_status"], "verified")
        data = activity.report(USER, [{"guild_id": GUILD, "role_details": []}])
        self.assertEqual(data["verifications"][0]["current_status"], "not_verified")
        self.assertEqual(data["verifications"][0]["verification_count"], 1)

    def test_retention_and_per_user_bound_are_independent(self):
        with patch.object(activity, "PER_USER", 2):
            for _ in range(3):
                activity.record(USER, "verification_attempt", "verification")
            activity.record(OTHER, "verification_attempt", "verification")
        self.assertEqual(len(activity.report(USER)["events"]), 2)
        self.assertEqual(len(activity.report(OTHER)["events"]), 1)
        with activity.connect() as db:
            db.execute(
                "UPDATE lookup_activity_events SET at=0 WHERE user_id=?", (USER,)
            )
        activity.purge_expired()
        self.assertEqual(activity.report(USER)["events"], [])

    def test_signin_history_no_raw_device_ip_or_credential_fields(self):
        now = int(activity.time.time())
        self.sql(
            "sessions",
            "CREATE TABLE account_sessions(id INTEGER,user_id TEXT,device_class TEXT,created_at INTEGER,unusual INTEGER,entry_path TEXT,device TEXT,user_agent TEXT,access_token TEXT,ip TEXT)",
        )
        self.sql(
            "sessions",
            "INSERT INTO account_sessions VALUES(1,?,?,?,?,?,?,?,?,?)",
            (
                USER,
                "mobile",
                now,
                1,
                "/dashboard?token=private_secret",
                "Chrome auf Android",
                "private_secret",
                "private_secret",
                "192.0.2.1",
            ),
        )
        data = activity.report(USER)
        row = data["events"][0]
        self.assertEqual(row["kind"], "dashboard_sign_in")
        self.assertEqual(row["entry_path"], "")
        self.assertTrue(row["unusual"])
        for forbidden in ("192.0.2.1", "user_agent", "access_token", "private_secret"):
            self.assertNotIn(forbidden, json.dumps(data))

    def test_bad_optional_source_does_not_discard_other_results(self):
        Path(activity.PATHS["sessions"]).write_text("not a database")
        # A corrupt database is reported unavailable, not as an empty confirmed history.
        activity.record(USER, "verification_attempt", "verification")
        data = activity.report(USER)
        self.assertEqual(len(data["events"]), 1)
        self.assertEqual(
            next(row for row in data["sources"] if row["id"] == "sessions")["status"],
            "unavailable",
        )

    def test_email_requires_exact_scope_and_does_not_expand_requested_permissions(self):
        data = {
            "user": {
                "id": USER,
                "email": "person@example.test",
                "verified": True,
                "token": "private_secret",
            },
            "scope": "identify guilds",
        }
        oauth.capture_oauth(data)
        self.assertNotIn("email", oauth.oauth_snapshot(USER)["profile"])
        oauth.capture_oauth({**data, "scope": "identify guilds email"})
        snapshot = oauth.oauth_snapshot(USER)
        self.assertEqual(snapshot["profile"]["email"], "person@example.test")
        self.assertTrue(snapshot["profile"]["email_verified"])
        self.assertNotIn("private_secret", json.dumps(snapshot))
        oauth.capture_oauth(data)
        self.assertNotIn("email", oauth.oauth_snapshot(USER)["profile"])

    def test_large_unknown_discord_id_is_not_bound_as_sqlite_overflow(self):
        self.verification()
        self.assertEqual(activity.report("18446744073709551615")["events"], [])
        with self.assertRaises(ValueError):
            activity.report("18446744073709551616")

    def test_journal_failure_never_prevents_the_main_operation(self):
        with patch.object(
            activity, "record", side_effect=sqlite3.OperationalError("locked")
        ):
            asyncio.run(activity.note(USER, "verification_attempt", "verification"))

    def test_owner_and_authenticator_required_before_activity_is_read(self):
        from fastapi import FastAPI
        from security_api_client import TestClient
        from api.dependencies import get_bot
        from api.routes import owner_louckup as route

        app = FastAPI()
        app.include_router(route.router, prefix='/api/v1/owner-louckup')
        from api.trusted_actor import TrustedActorMiddleware
        app.add_middleware(TrustedActorMiddleware)
        app.dependency_overrides[get_bot] = lambda: types.SimpleNamespace(guilds=[])
        env = {
            "OWNER_IDS": OWNER,
            "DASHBOARD_API_KEY": "Synthetic-lookup-service-key-A1n7mQ0vL3xD6rJ9tP4sB8",
            "OWNER_LOUCKUP_TOTP_SECRET": base64.b32encode(
                b"12345678901234567890"
            ).decode(),
        }
        headers = {
            "Authorization": "Bearer Synthetic-lookup-service-key-A1n7mQ0vL3xD6rJ9tP4sB8",
            "X-Louckup-Actor": OWNER,
            "X-Louckup-Session": "a" * 64,
        }
        data = {"user_id": USER, "found": False, "guilds": [], "bot_ban": None}
        with patch.dict(os.environ, env), TestClient(app) as client, patch.object(
            route.lookup_activity, "report", wraps=activity.report
        ) as read:
            client.fixture_actor = OWNER
            self.assertEqual(
                client.get("/api/v1/owner-louckup/users/" + USER, headers=headers).status_code, 403
            )
            self.assertEqual(
                client.get(
                    "/api/v1/owner-louckup/users/" + USER, headers={**headers, "X-Louckup-Actor": OTHER}
                ).status_code,
                403,
            )
            read.assert_not_called()
            grant = oauth.unlock(
                OWNER,
                "a" * 64,
                oauth.totp(oauth.authenticator_key(), int(activity.time.time()) // 30),
            )["grant"]
            activity.record(
                USER, "verification_attempt", "verification", guild_id=GUILD
            )
            with patch.object(
                route.user_lookup, "lookup", AsyncMock(return_value=data)
            ), patch.object(oauth, "login_summary", return_value=None):
                response = client.get(
                    "/api/v1/owner-louckup/users/" + USER, headers={**headers, "X-Louckup-Grant": grant}
                )
            self.assertEqual(response.status_code, 200)
            self.assertEqual(
                response.json()["activity"]["events"][0]["guild_id"], GUILD
            )
            read.assert_called_once()

    def test_actual_verification_wrapper_records_denial_without_raw_oauth_payload(self):
        tree = ast.parse((BOT / "api/routes/verify.py").read_text())
        wrapper = next(
            node
            for node in tree.body
            if isinstance(node, ast.AsyncFunctionDef)
            and node.name == "_finish_oauth_verification"
        )
        implementation = AsyncMock(
            return_value={"status": "denied", "reason": "server_blacklist"}
        )
        namespace = {"_finish_oauth_verification_impl": implementation}
        exec(
            compile(
                ast.Module(body=[wrapper], type_ignores=[]), "verify-wrapper", "exec"
            ),
            namespace,
        )
        payload = {
            "user": {"id": USER, "password": "private_secret"},
            "guild_id": GUILD,
            "oauth_access_token": "private_secret",
            "client_ip": "192.0.2.1",
        }
        result = asyncio.run(namespace["_finish_oauth_verification"](payload, object()))
        self.assertEqual(result["reason"], "server_blacklist")
        events = activity.report(USER)["events"]
        self.assertEqual(
            {row["kind"] for row in events},
            {"verification_attempt", "verification_denied"},
        )
        self.assertEqual(
            next(row for row in events if row["kind"] == "verification_denied")[
                "reason"
            ],
            "server_blacklist",
        )
        self.assertNotIn("private_secret", json.dumps(events))
        self.assertNotIn("192.0.2.1", json.dumps(events))

    def test_actual_verification_wrapper_records_and_preserves_exception(self):
        tree = ast.parse((BOT / "api/routes/verify.py").read_text())
        wrapper = next(
            node
            for node in tree.body
            if isinstance(node, ast.AsyncFunctionDef)
            and node.name == "_finish_oauth_verification"
        )
        namespace = {
            "_finish_oauth_verification_impl": AsyncMock(
                side_effect=RuntimeError("unavailable")
            )
        }
        exec(
            compile(
                ast.Module(body=[wrapper], type_ignores=[]), "verify-wrapper", "exec"
            ),
            namespace,
        )
        with self.assertRaises(RuntimeError):
            asyncio.run(
                namespace["_finish_oauth_verification"](
                    {"user": {"id": USER}, "guild_id": GUILD}, object()
                )
            )
        self.assertIn(
            "verification_failed",
            {row["kind"] for row in activity.report(USER)["events"]},
        )

    def test_account_export_erasure_and_server_template_exclusion(self):
        from utils import privacy_erasure as privacy, account_security

        original = Path.cwd()
        os.chdir(self.root)
        try:
            # All helpers use disposable databases, including optional adapters.
            with patch.object(
                activity, "DB_PATH", "db/lookup_activity.db"
            ), patch.object(account_security, "DB_PATH", "db/account_security.db"):
                activity.record(USER, "verification_attempt", "verification")
                activity.record(
                    OTHER, "verification_attempt", "verification", actor_id=USER
                )
                privacy.ensure(force=True)
                exported = privacy.subject_export(USER)["data"]
                self.assertEqual(len(exported["lookup_activity"]), 1)
                result = privacy.erase_subject(USER)
                self.assertEqual(result["lookup_activity"], 1)
                self.assertEqual(activity.report(USER)["events"], [])
                self.assertEqual(activity.report(OTHER)["events"][0]["actor_id"], "")
            from api.config_transfer import USER_DATA_TABLES

            self.assertIn("lookup_activity_events", USER_DATA_TABLES)
        finally:
            os.chdir(original)


if __name__ == "__main__":
    unittest.main()
