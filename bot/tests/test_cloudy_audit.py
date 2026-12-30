"""Changes through Cloudy appear in the existing audit log, without contents."""
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from utils import cloudy_audit, feature_audit

G = "111111111111111111"


def claim(**headers):
    return {"service": "bff", "actor": "333333333333333333", "headers": headers}


class CloudyAudit(unittest.IsolatedAsyncioTestCase):
    async def test_entry_in_the_admin_log(self):
        folder = self.enterContext(tempfile.TemporaryDirectory())
        self.enterContext(patch.object(feature_audit, "AUDIT_DB", str(Path(folder) / "admin.db")))
        self.enterContext(patch.object(feature_audit.flags, "is_enabled", return_value=True))
        body = json.dumps({"enabled": True, "welcome_message": "geheimer Text", "channel_id": 123456789012345678, "actor": "x"}).encode()
        via = {"x-dashboard-via": "cloudy", "x-dashboard-via-confirmed": "1"}
        await cloudy_audit.record(claim(**via), "PATCH", f"/api/v1/guilds/{G}/welcome", body, 200)
        await cloudy_audit.record(claim(**{"x-dashboard-via": "cloudy-page"}), "POST", f"/api/v1/guilds/{G}/prefix", b"{}", 403)
        # Reads, other services and unmarked requests are not Cloudy's changes.
        await cloudy_audit.record(claim(**via), "GET", f"/api/v1/guilds/{G}/welcome", b"", 200)
        await cloudy_audit.record({**claim(**via), "service": "public"}, "POST", "/api/v1/x", b"", 200)
        await cloudy_audit.record(claim(), "PATCH", f"/api/v1/guilds/{G}/welcome", body, 200)
        entries = sorted(await feature_audit.fetch_audit(), key=lambda item: item["id"])
        self.assertEqual([item["action"] for item in entries], ["cloudy_change", "cloudy_change_failed"])
        self.assertEqual((entries[0]["actor"], entries[0]["guild_id"]), ("333333333333333333", G))
        self.assertIn("über Cloudy (bestätigt)", entries[0]["detail"])
        self.assertIn("enabled=true", entries[0]["detail"])
        for private in ("geheimer Text", "123456789012345678", "actor"):
            self.assertNotIn(private, entries[0]["detail"])

    async def test_entries_expire_and_team_entries_stay(self):
        import sqlite3
        import time
        folder = self.enterContext(tempfile.TemporaryDirectory())
        path = str(Path(folder) / "admin.db")
        self.enterContext(patch.object(feature_audit, "AUDIT_DB", path))
        self.enterContext(patch.object(feature_audit.flags, "is_enabled", return_value=True))
        for action in ("cloudy_change", "premium_grant"):
            await feature_audit.log_action(action, actor="1")
        with sqlite3.connect(path) as db:
            db.execute("UPDATE admin_audit_log SET created_at=?", (int(time.time()) - 91 * 86400,))
        with patch.object(cloudy_audit, "_pruned", 0.0):
            await cloudy_audit.record(claim(**{"x-dashboard-via": "cloudy"}), "PATCH", f"/api/v1/guilds/{G}/modules/tickets", b"{}", 200)
        self.assertEqual(sorted(item["action"] for item in await feature_audit.fetch_audit()), ["cloudy_change", "premium_grant"])

    async def test_marker_only_counts_inside_the_signed_assertion(self):
        import hashlib
        import secrets
        from api import trusted_actor
        from utils import signed_claims
        self.enterContext(patch.dict("os.environ", {"INTERNAL_ACTOR_SECRET": secrets.token_urlsafe(48)}))
        seen, path, body = [], f"/api/v1/guilds/{G}/modules/tickets", b'{"enabled": true}'

        async def record(found, method, where, content, status):
            seen.append((found["headers"].get("x-dashboard-via"), method, where, content, status))

        async def app(scope, receive, send):
            self.assertEqual((await receive())["body"], body)
            await send({"type": "http.response.start", "status": 200, "headers": []})
            await send({"type": "http.response.body", "body": b"{}"})

        async def call(signed, extra=()):
            token = signed_claims.issue("INTERNAL_ACTOR_SECRET", "cloudtix:actor:v1", {
                "service": "bff", "actor": "333333333333333333", "owner": False, "method": "PATCH", "path": path, "query": "",
                "ip": "127.0.0.1", "headers": signed, "body": hashlib.sha256(body).hexdigest()})
            sent, parts = [], [{"type": "http.request", "body": body, "more_body": False}]

            async def receive():
                return parts.pop(0)

            async def send(message):
                sent.append(message)
            await trusted_actor.TrustedActorMiddleware(app)({"type": "http", "method": "PATCH", "path": path, "query_string": b"", "client": ("127.0.0.1", 1),
                "headers": [(b"x-cloudtix-actor", token.encode()), (b"content-length", str(len(body)).encode()), *extra]}, receive, send)
            return sent[0]["status"]

        with patch.object(cloudy_audit, "record", record):
            self.assertEqual(await call({"x-dashboard-via": "cloudy"}), 200)
            self.assertEqual(await call({}, [(b"x-dashboard-via", b"cloudy")]), 200)
        self.assertEqual(seen, [("cloudy", "PATCH", path, body, 200)])

    async def test_logging_never_breaks_the_request(self):
        with patch.object(feature_audit, "log_action", side_effect=RuntimeError("offline")):
            await cloudy_audit.record(claim(**{"x-dashboard-via": "cloudy"}), "PATCH", "/x", b"not json", 200)


if __name__ == "__main__":
    unittest.main()
