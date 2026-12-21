import logging
import unittest
from utils.gateway_health import IncidentFormat


class IncidentPrivacy(unittest.TestCase):
    def test_exception_and_arguments_stay_private(self):
        exc = ValueError("private")
        record = logging.LogRecord("api", logging.ERROR, "route.py", 23,
                                   "private %s", ("secret",), (ValueError, exc, None))
        line = IncidentFormat().format(record)
        self.assertTrue(line.endswith("ERROR route:23 ValueError"))
        self.assertNotIn("private", line)
        self.assertNotIn("secret", line)

    def test_only_known_gateway_events_are_recorded(self):
        record = logging.LogRecord("cloudtix.gateway", logging.WARNING, "gateway.py",
                                   1, "resumed", (), None)
        self.assertTrue(IncidentFormat().format(record).endswith("gateway resumed"))
        record.msg = "private"
        self.assertNotIn("private", IncidentFormat().format(record))

    def test_only_numeric_probe_timings_are_logged(self):
        record = logging.LogRecord("cloudtix.gateway", logging.WARNING, "gateway.py",
                                   1, "api_probe", (146, 70, 60), None)
        self.assertTrue(IncidentFormat().format(record).endswith("total_ms=146 firewall_ms=70 limit_ms=60"))
        record.args = (146, "private", 60)
        self.assertNotIn("private", IncidentFormat().format(record))
