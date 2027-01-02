#!/usr/bin/env python3
"""Premium administration checks global premium.manage in the bot itself."""
import os, sys, types, unittest
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.dirname(HERE))
from unittest import mock
from fastapi import HTTPException
from api.routes import premium

# Every other Premium route: own account, own server or partner token.
SELF_SERVICE = {
    "/check/{user_id}", "/grant", "/me/{user_id}", "/purchase-request", "/slots/assign", "/slots/{slot_no}/release",
    "/server/{guild_id}", "/server/{guild_id}/branding", "/server/{guild_id}/banner", "/server/{guild_id}/banner/{digest}", "/server/{guild_id}/expiry-action", "/notice/dismiss",
    "/server-notice", "/server-notice/{notice_id}/dismiss", "/redeem", "/codes/servers", "/codes/check", "/codes/redeem",
    "/boosts", "/boosts/orders", "/boosts/check", "/boosts/orders/{order_id}/confirmation", "/boosts/orders/{order_id}/withdraw",
    # These three check the actor in their body.
    "/admin/boosts", "/admin/boosts/{order_id}/decide", "/admin/boosts/settings",
}

def request(actor="5", service="bff"):
    return types.SimpleNamespace(state=types.SimpleNamespace(trusted_actor={"actor": actor, "service": service} if actor else None))

class PremiumStaff(unittest.TestCase):
    def test_every_admin_route_carries_the_check(self):
        guarded = {r.path for r in premium.router.routes if any(d.call is premium._require_premium_staff for d in r.dependant.dependencies)}
        self.assertEqual({r.path for r in premium.router.routes} - guarded, SELF_SERVICE)
        self.assertEqual(guarded & SELF_SERVICE, set())

    def check(self, *assignments, req=None):
        rows = [types.SimpleNamespace(role_key=key, guild_ids=guilds) for key, guilds in assignments]
        with mock.patch.object(premium.dashboard_roles, "is_owner", lambda uid: uid == "1"), \
             mock.patch.object(premium.dashboard_roles, "get_assignments", lambda uid: rows):
            try:
                premium._require_premium_staff(req or request())
            except HTTPException as error:
                return error.status_code
        return 200

    def test_roles(self):
        self.assertEqual(self.check(), 403)
        self.assertEqual(self.check(("tester", [])), 403)
        self.assertEqual(self.check(("premium_manager", ["77"])), 403)
        self.assertEqual(self.check(("premium_manager", [])), 200)
        self.assertEqual(self.check(req=request("1")), 200)

    def test_only_a_signed_dashboard_actor_counts(self):
        self.assertEqual(self.check(("premium_manager", []), req=request(None)), 401)
        self.assertEqual(self.check(req=request("1", "public")), 401)

if __name__ == "__main__":
    unittest.main()
