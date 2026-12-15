"""Isolated access-store tests; no Discord, credentials or production DB."""
import ast
import concurrent.futures
import os
import re
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch

SOURCE = Path(__file__).resolve().parents[2] / "bot/api/routes/personal_voice.py"
source = SOURCE.read_text(encoding="utf-8")
tree = ast.parse(source)
start = source.index("# Dedicated private Voice Dashboard access store.")
end = source.index('@router.post("/{guild_id}/auth-store")', start)
ns = {"os": os, "re": re, "time": time, "_SNOWFLAKE": re.compile(r"^[1-9][0-9]{16,19}$")}
exec(compile(source[start:end], str(SOURCE), "exec"), ns)
call = ns["_access_operation"]
owner = "123456789012345678"
user = "234567890123456789"
pair = "P" * 43
verifier = "a" * 64
code = "b" * 64
session = "c" * 64

class StoreTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.env = patch.dict(os.environ, {"DATA_DIR": self.temp.name})
        self.env.start()
        self.addCleanup(self.temp.cleanup)
        self.addCleanup(self.env.stop)
        ns["_ACCESS_SCHEMA_READY"].clear()

    def op(self, op, **kwargs):
        return call({"op": op, **kwargs}, owner)

    def put_pair(self):
        self.op("put", kind="pair", id=pair, value={"verifier":verifier,"code":code})

    def test_owner_and_whitelist(self):
        self.assertTrue(self.op("grant",id=owner)["owner"])
        self.assertIsNone(self.op("grant",id=user))
        row = self.op("save_grant",id=user,name="A",permissions={"voice":True,"mute":True,"deafen":"true","owner":True})
        self.assertTrue(row["permissions"]["mute"])
        self.assertFalse(row["permissions"]["deafen"])
        self.assertNotIn("owner",row["permissions"])
        self.assertEqual(len(self.op("list_grants")),1)
        with self.assertRaises(ValueError):
            self.op("save_grant",id=owner,permissions={})

    def test_pair_single_use_and_verifier(self):
        self.put_pair()
        self.assertEqual(self.op("attempt",id=pair,code=code)["status"],"ok")
        self.assertIsNone(self.op("consume_pair",id=pair,verifier="d"*64))
        self.assertEqual(self.op("consume_pair",id=pair,verifier=verifier)["status"],"pending")
        self.assertTrue(self.op("finalize",id=pair,verifier=verifier,decision="approved",user={"id":user,"name":"A"}))
        self.assertFalse(self.op("finalize",id=pair,verifier=verifier,decision="denied"))
        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
            results = list(pool.map(lambda _: self.op("consume_pair",id=pair,verifier=verifier),range(4)))
        self.assertEqual(sum(r is not None for r in results),1)

    def test_attempt_limit(self):
        self.put_pair()
        for _ in range(5):
            self.assertEqual(self.op("attempt",id=pair,code="d"*64)["status"],"wrong")
        self.assertEqual(self.op("attempt",id=pair,code=code)["status"],"limited")

    def test_oauth_expiry_and_replay(self):
        self.op("put",kind="oauth",id=session,value={"pair":None})
        self.assertEqual(self.op("take",kind="oauth",id=session),{"pair":None})
        self.assertIsNone(self.op("take",kind="oauth",id=session))
        self.put_pair()
        with patch.object(time,"time",return_value=time.time()+301):
            self.assertIsNone(self.op("read",kind="pair",id=pair))

    def test_session_revocation_and_changed_rights(self):
        self.op("save_grant",id=user,name="A",permissions={"voice":True,"mute":True})
        self.op("put",kind="session",id=session,value={"id":user,"name":"A"})
        self.assertTrue(self.op("session",id=session)["permissions"]["mute"])
        self.op("save_grant",id=user,name="A",permissions={"voice":True})
        self.assertFalse(self.op("session",id=session)["permissions"]["mute"])
        self.op("remove_grant",id=user)
        self.assertIsNone(self.op("session",id=session))
        self.op("save_grant",id=user,name="A",permissions={"voice":True})
        self.assertIsNone(self.op("session",id=session))

    def test_isolated_path_and_no_generic_operations(self):
        self.op("grant",id=owner)
        self.assertTrue((Path(self.temp.name)/"db/voice_dashboard/access.db").is_file())
        with self.assertRaises(ValueError):
            self.op("execute",sql="SELECT 1")
        with self.assertRaises(ValueError):
            self.op("put",kind="../other",id=session,value={})

if __name__ == "__main__":
    unittest.main()
