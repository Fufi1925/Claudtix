"""Current product contracts. Historical design tokens and moved entry points are intentionally not required."""
from dashboard_contracts import assert_contracts


def test_admin_stil_current_contract():
    assert_contracts(
        [('dashboard/components/dashboard/admin-workspace.css',
          ('background', 'border', 'color'),
          ()),
         ('dashboard/components/dashboard/admin-navigation.tsx', ('Link', 'aria-', 'href'), ()),
         ('dashboard/app/dashboard/layout.tsx',
          ('isAdminRoute', 'isAdmin', 'admin-workspace.css'),
          ()),
         ('dashboard/components/dashboard/workspace.css', ('--', 'background'), ())]
    )


if __name__ == "__main__":
    test_admin_stil_current_contract()
