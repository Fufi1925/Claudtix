"""Current product contracts. Historical design tokens and moved entry points are intentionally not required."""
from dashboard_contracts import assert_contracts


def test_verify_dashboard_current_contract():
    assert_contracts(
        [('dashboard/components/dashboard/verify-panel.tsx',
          ('Verifizierung', 'api.', 'StickySaveBar', 'useSaveGuard'),
          ()),
         ('dashboard/lib/workspace-navigation-items.ts',
          ('/verification`', '/verification/pull`', 'User Pull'),
          ()),
         ('dashboard/app/api/verify/start/route.ts', ('guild', 'state'), ()),
         ('dashboard/app/api/verify/callback/route.ts', ('state', 'refresh', 'guild'), ()),
         ('bot/api/routes/verify.py', ('refresh', 'guilds.join'), ())]
    )


if __name__ == "__main__":
    test_verify_dashboard_current_contract()
