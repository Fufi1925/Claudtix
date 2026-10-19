"""Current product contracts. Historical design tokens and moved entry points are intentionally not required."""
from dashboard_contracts import assert_contracts


def test_website_look_current_contract():
    assert_contracts(
        [('dashboard/app/page.tsx', ('<CloudtixHomepage />',), ()),
         ('dashboard/components/home/cloudtix-homepage.tsx',
          ('id="features"',
           'id="setup"',
           'id="premium"',
           'id="faq"',
           'AbortController',
           'aria-labelledby='),
          ()),
         ('dashboard/components/global-navigation.tsx',
          ('aria-expanded=', 'aria-label=', 'showModal()', '<ThemeToggle', '<LanguageSwitcher'),
          ()),
         ('dashboard/app/layout.tsx',
          ('width: "device-width"', 'initialScale: 1'),
          ('maximumScale:', 'userScalable:'))]
    )


if __name__ == "__main__":
    test_website_look_current_contract()
