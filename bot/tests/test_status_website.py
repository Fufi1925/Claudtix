"""Current product contracts. Historical design tokens and moved entry points are intentionally not required."""
from dashboard_contracts import assert_contracts


def test_status_website_current_contract():
    assert_contracts(
        [('dashboard/app/status/page.tsx',
          ('<StatusLive', 'force-dynamic', 'revalidate = 0'),
          ()),
         ('dashboard/components/status-live.tsx',
          ('/api/status',
           'hole("/api/status")',
           'useWebsiteLocale',
           'setInterval',
           'clearInterval'),
          ()),
         ('dashboard/components/ui/uptime-bars.tsx', ('aria-', 'UptimeBars'), ())]
    )


if __name__ == "__main__":
    test_status_website_current_contract()
