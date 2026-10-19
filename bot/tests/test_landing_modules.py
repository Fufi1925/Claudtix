"""Current product contracts. Historical design tokens and moved entry points are intentionally not required."""
from dashboard_contracts import assert_contracts


def test_landing_modules_current_contract():
    assert_contracts(
        [('dashboard/app/page.tsx', ('<CloudtixHomepage />',), ()),
         ('dashboard/components/home/cloudtix-homepage.tsx',
          ('id="features"', 'id="setup"', 'id="premium"', 'id="faq"', '/dashboard'),
          ()),
         ('dashboard/lib/workspace-navigation-items.ts',
          ('Tickets & Support', 'Sicherheit', 'Team & Zugriff', 'Voice & Musik'),
          ()),
         ('dashboard/components/home/hero-module-orbit.tsx', ('Ticket', 'Shield'), ())]
    )


if __name__ == "__main__":
    test_landing_modules_current_contract()
