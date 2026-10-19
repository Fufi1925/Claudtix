"""Current account membership and assigned server access; old keys are history."""
import tempfile
import time
import unittest
from unittest.mock import patch
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from utils import premium_membership as membership, premium_store as legacy


class PremiumTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.patches = [patch.object(membership, 'DB_PATH', self.temp.name+'/membership.db'),
            patch.object(legacy, 'DB_PATH', self.temp.name+'/legacy.db')]
        for item in self.patches: item.start()
    def tearDown(self):
        for item in reversed(self.patches): item.stop()
        self.temp.cleanup()

    def test_legacy_key_redemption_does_not_reactivate_retired_entitlements(self):
        key = legacy.create_key(created_by='fixture', duration_days=30)['key']
        legacy.redeem(key, 42)
        self.assertFalse(legacy.status(42)['premium'])
        self.assertFalse(membership.guild_status(100)['runtime'])

    def test_account_activation_requires_explicit_guild_assignment(self):
        membership.grant(42, 30, source='test')
        self.assertTrue(legacy.status(42)['premium'])
        self.assertFalse(membership.guild_status(100)['runtime'])
        membership.assign_slot(42, 100)
        self.assertTrue(membership.guild_status(100)['runtime'])
        self.assertTrue(membership.guild_status(100)['configurable'])

    def test_only_three_slots_and_no_assignment_by_inactive_accounts(self):
        with self.assertRaises(ValueError): membership.assign_slot(43, 100)
        membership.grant(42, 30, source='test')
        for guild in (100,101,102): membership.assign_slot(42, guild)
        with self.assertRaises(ValueError): membership.assign_slot(42, 103)
        self.assertEqual(len(membership.account_status(42)['slots']), 3)

    def test_expiry_keeps_configuration_but_prevents_edits(self):
        membership.grant(42, 30, source='test')
        membership.assign_slot(42, 100)
        with membership._connect() as db:
            db.execute('UPDATE premium_accounts SET expires_at=? WHERE user_id=?', (int(time.time())-1,'42'))
        status = membership.guild_status(100)
        self.assertFalse(status['configurable'])
        self.assertTrue(status['runtime'])
        membership.set_expiry_action(100, 'disable')
        self.assertFalse(membership.guild_status(100)['runtime'])
        self.assertEqual(len(membership.account_status(42)['slots']), 1)

    def test_role_lookup_failure_never_grants_free_access_or_hides_paid_membership(self):
        from utils import dashboard_roles
        membership.grant(42, 30, source='test')
        with patch.object(dashboard_roles, 'is_tester', side_effect=RuntimeError('role fixture unavailable')):
            self.assertTrue(legacy.status(42)['premium'])
            self.assertFalse(legacy.status(43)['premium'])

    def test_lifetime_and_revocation_are_visible_in_compatibility_status(self):
        membership.grant_custom(42, None, source='test')
        self.assertTrue(legacy.status(42)['lifetime'])
        self.assertTrue(membership.revoke(42))
        self.assertFalse(legacy.status(42)['premium'])
        membership.grant_custom(42, 7, source='test')
        self.assertTrue(legacy.status(42)['premium'])
        self.assertFalse(legacy.status(42)['lifetime'])


if __name__ == '__main__':
    unittest.main()
