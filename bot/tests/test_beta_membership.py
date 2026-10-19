"""Beta grants and revocations must use the same membership store as access checks."""
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from utils import premium_membership as membership,premium_store as legacy


class BetaMembershipTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.patches=[patch.object(membership,'DB_PATH',self.temp.name+'/membership.db'),
            patch.object(legacy,'DB_PATH',self.temp.name+'/history.db')]
        for override in self.patches:override.start()
    def tearDown(self):
        for override in reversed(self.patches):override.stop()
        self.temp.cleanup()

    def test_beta_grant_is_immediately_visible_to_membership_and_is_not_duplicated(self):
        granted=legacy.grant_direct(123,duration_days=7,note='Beta regression')
        self.assertTrue(granted['premium'])
        current=membership.account_status(123)
        self.assertTrue(current['premium'])
        self.assertEqual(current['duration_days'],7)
        self.assertTrue(legacy.grant_direct(123,duration_days=7)['already'])
        self.assertEqual(membership.account_status(123)['expires_at'],current['expires_at'])

    def test_revocation_disables_current_account_and_retains_history(self):
        legacy.grant_direct(123,duration_days=30)
        self.assertGreater(legacy.revoke_user(123),0)
        self.assertFalse(membership.account_status(123)['premium'])
        self.assertFalse(legacy.status(123)['premium'])
        with membership._connect() as db:
            self.assertEqual(db.execute('SELECT revoked FROM premium_accounts WHERE user_id=?',('123',)).fetchone()[0],1)
        legacy.grant_direct(123,duration_days=30)
        self.assertTrue(membership.account_status(123)['premium'])


if __name__=='__main__':unittest.main()
