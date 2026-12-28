"""Current product contracts. Historical design tokens and moved entry points are intentionally not required."""
from dashboard_contracts import assert_contracts


def test_line_chart_current_contract():
    assert_contracts(
        [('dashboard/components/ui/line-chart.tsx',
          ('export function LineChart',
           'p.wert === null',
           'weicherPfad',
           'websiteLocale()',
           'aria-label=',
           'WEBSITE_REDUCED_MOTION_QUERY'),
          ()),
         ('dashboard/components/dashboard/command-stats-panel.tsx', ('Ranking', 'getCommand'), ()),
         ('dashboard/lib/website-motion.ts', ('WEBSITE_REDUCED_MOTION_QUERY',), ())]
    )


if __name__ == "__main__":
    test_line_chart_current_contract()
