"""Availability must distinguish observed outages from monitor gaps."""
import pathlib
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "statusbot"))
import history
import component_history as components


class ComponentHistoryTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.data = patch.object(history, "DATA_DIR", self.temp.name)
        self.database = patch.object(history, "DB_PATH", str(pathlib.Path(self.temp.name) / "status.db"))
        self.data.start(); self.database.start()
        self.addCleanup(self.data.stop); self.addCleanup(self.database.stop); self.addCleanup(self.temp.cleanup)
        self.start = 20000 * 86400

    def record(self, at, state, component="server"):
        components.record({component: {"state": state, "latency_ms": 50}}, self.start + at)

    def test_state_transitions_are_time_weighted_not_sample_counts(self):
        self.record(0, "operational"); self.record(100, "down"); self.record(200, "operational")
        day = components.daily(1, self.start + 300)["server"][0]
        self.assertEqual(day["known_seconds"], 300)
        self.assertEqual(day["operational_seconds"], 200)
        self.assertEqual(day["down_seconds"], 100)
        self.assertEqual(components.daily(1, self.start + 300)["bot"][0]["known_seconds"], 0)

    def test_monitor_gap_is_not_reported_as_uptime(self):
        self.record(0, "operational")
        self.record(3600, "operational")
        day = components.daily(1, self.start + 3900)["server"][0]
        self.assertEqual(day["known_seconds"], history.SAMPLE_EVERY * 2 + 300)
        self.assertLess(day["known_seconds"], 3900)

    def test_utc_midnight_partial_today_maintenance_and_unknown(self):
        self.record(86300, "operational"); self.record(86450, "maintenance"); self.record(86500, "unknown")
        days = components.daily(2, self.start + 86600)["server"]
        self.assertEqual(days[0]["operational_seconds"], 100)
        self.assertEqual(days[1]["operational_seconds"], 50)
        self.assertEqual(days[1]["maintenance_seconds"], 50)
        self.assertEqual(days[1]["known_seconds"], 100)
        self.assertEqual(days[1]["end"], self.start + 86600)

    def test_unchanged_heartbeats_are_bounded_and_no_legacy_history_is_copied(self):
        self.record(0, "operational"); self.record(30, "operational"); self.record(300, "operational")
        db = components._connect()
        self.assertEqual(db.execute("SELECT COUNT(*) FROM component_samples WHERE component='server'").fetchone()[0], 2)
        db.close()
        history.record("online", self.start)
        self.assertEqual(components.daily(1, self.start + 600)["bot"][0]["known_seconds"], 0)

if __name__ == "__main__":
    unittest.main()
