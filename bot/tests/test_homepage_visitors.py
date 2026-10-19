"""Current product contracts. Historical design tokens and moved entry points are intentionally not required."""
from dashboard_contracts import assert_contracts


def test_homepage_visitors_current_contract():
    assert_contracts(
        [('dashboard/components/home/cloudtix-homepage.tsx',
          ('numbers?.commands', 'numbers?.modules', 'setLoadingNumbers(false)'),
          ()),
         ('dashboard/components/home/cloudtix-homepage.tsx',
          ('/api/bot/bot/numbers',
           'AbortController',
           'controller.abort()',
           'numbers?.guilds',
           'numbers?.users'),
          ()),
         ('dashboard/app/page.tsx', ('<CloudtixHomepage />',), ())]
    )


if __name__ == "__main__":
    test_homepage_visitors_current_contract()
