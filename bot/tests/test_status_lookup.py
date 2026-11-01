"""Single-use Discord lookup proofs; no Discord login or production secrets."""
import importlib.util
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location("lookup_requests", Path(__file__).resolve().parents[2] / "statusbot/lookup_requests.py")
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class LookupProofTests(unittest.TestCase):
    def setUp(self):
        self.now = 100.0
        self.requests = module.LookupRequests(lambda: self.now)

    def test_proof_binds_actual_actor_and_guild_once(self):
        token = self.requests.issue(1530378233579704370, 1303627964734246944)
        self.assertRegex(token, r"^[a-f0-9]{64}$")
        self.assertIsNone(self.requests.consume("0" * 64))
        self.assertEqual(self.requests.consume(token), {"guild_id": "1530378233579704370", "actor_id": "1303627964734246944"})
        self.assertIsNone(self.requests.consume(token))

    def test_expiry_restart_and_cleanup_revoke_proofs(self):
        token = self.requests.issue(123, 456)
        self.now += 30
        self.assertIsNone(self.requests.consume(token))
        token = self.requests.issue(123, 456)
        self.requests.discard(token)
        self.assertIsNone(self.requests.consume(token))
        self.assertIsNone(module.LookupRequests().consume(token))

    def test_rate_limit_and_capacity_bound_memory(self):
        self.requests.issue(123, 456)
        with self.assertRaises(RuntimeError):
            self.requests.issue(789, 456)
        self.now += 5
        self.requests.issue(789, 456)
        for actor in range(1, 127):
            self.requests.issue(123, actor)
        with self.assertRaises(RuntimeError):
            self.requests.issue(123, 999)
        self.now += 30
        self.requests.issue(123, 999)
        self.assertEqual(len(self.requests.pending), 1)

    def test_untrusted_or_out_of_range_ids_never_issue_proofs(self):
        for guild, actor in ((True, 1), (1, "123"), (0, 1), (2**64, 1), (1, -1)):
            with self.assertRaises(ValueError):
                self.requests.issue(guild, actor)
        self.assertEqual(self.requests.pending, {})


if __name__ == "__main__":
    unittest.main()
