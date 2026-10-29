"""Erasure cannot be undone by collector completion or an old local backup."""
import asyncio
import io
import os
from pathlib import Path
import sqlite3
import sys
import tempfile
import time
import unittest
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from utils import owner_louckup as store, owner_oauth, privacy_tombstones as ledger, privacy_erasure, account_security
from api import trusted_actor, umzug
USER='111111111111111111'

class PrivacySecurity(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.temp=tempfile.TemporaryDirectory();self.cwd=os.getcwd();os.chdir(self.temp.name)
        self.patches=[patch.object(store,'DB_PATH','db/owner_louckup.db'),patch.object(trusted_actor,'DB_PATH','db/security_actions.db'),
            patch.dict(os.environ,{'BACKUP_SIGNING_KEY':'Synthetic-privacy-backup-key-L7q1nD8vP2mJ9xA0rT6sB3'})]
        for p in self.patches:p.start()
    async def asyncTearDown(self):
        await owner_oauth.stop()
        for p in reversed(self.patches):p.stop()
        os.chdir(self.cwd);self.temp.cleanup()
    def capture(self):
        return store.capture_oauth({'user':{'id':USER,'username':'Synthetic'},'scope':'identify guilds','guilds':[],'access_token':'must-not-persist'})
    async def test_erasure_cancels_collector_and_old_capture_cannot_resurrect_data(self):
        capture=self.capture();task=asyncio.create_task(asyncio.Event().wait());owner_oauth._jobs[USER]=task
        owner_oauth.erase(USER);await asyncio.sleep(0);await asyncio.sleep(0)
        self.assertTrue(task.cancelled());self.assertNotIn(USER,owner_oauth._jobs)
        store.capture_oauth({'user':{'id':USER},'scope':'identify guilds'},capture_id=capture)
        self.assertIsNone(store.oauth_snapshot(USER))
    async def test_expired_and_over_retention_snapshots_are_purged_without_credentials(self):
        self.capture()
        with sqlite3.connect(store.DB_PATH) as db:
            self.assertNotIn('must-not-persist',str(db.execute('SELECT * FROM louckup_oauth').fetchone()))
            db.execute('UPDATE louckup_oauth SET captured=?,expires=?',(time.time()-store.SNAPSHOT_SECONDS-1,time.time()+86400))
        self.assertIsNone(store.oauth_snapshot(USER))
    async def test_restore_reapplies_erasure_and_never_rolls_back_live_ledger(self):
        self.capture()
        out=io.BytesIO();umzug.schreibe_archiv_nach(out)
        archive=out.getvalue()
        privacy_erasure.erase_subject(USER)
        before=ledger.erased_hashes();self.assertIn(ledger.fingerprint(USER),before)
        result=umzug.spiele_archiv_ein(archive,sicherung=False)
        self.assertGreaterEqual(result['wiederangewendete_loeschungen'],1)
        self.assertIsNone(store.oauth_snapshot(USER));self.assertEqual(ledger.erased_hashes(),before)
    async def test_deleting_account_data_does_not_revalidate_old_session_cookie(self):
        old=int(time.time()*1000)-1000
        account_security.erase_subject(USER)
        self.assertGreater(account_security.revoked_before(USER),old)

if __name__=='__main__':unittest.main()
