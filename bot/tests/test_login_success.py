"""Current product contracts. Historical design tokens and moved entry points are intentionally not required."""
from dashboard_contracts import assert_contracts


def test_login_success_current_contract():
    assert_contracts(
        [('dashboard/app/auth/success/page.tsx',
          ('useSession',
           'recordAccountSession',
           'getAccountPreferences',
           'loginDestination',
           'aria-busy={!verified}',
           'window.location'),
          ()),
         ('dashboard/lib/auth-navigation.ts',
          ('/auth/success?next=', 'loginDestination', 'loginUrl'),
          ()),
         ('dashboard/components/global-popups.tsx',
          ('pathname.startsWith("/auth/")', 'return null'),
          ())]
    )


if __name__ == "__main__":
    test_login_success_current_contract()
