"""Current product contracts. Historical design tokens and moved entry points are intentionally not required."""
from dashboard_contracts import assert_contracts


def test_public_footer_current_contract():
    assert_contracts(
        [('dashboard/app/layout.tsx', ('<PublicFooter', '<AuthProvider>'), ()),
         ('dashboard/components/public-footer.tsx',
          ('pathname.startsWith(path)',
           '"/dashboard"',
           '<footer',
           '/privacy',
           '/terms',
           '/imprint',
           '<LiveStatus',
           'noopener noreferrer'),
          ()),
         ('dashboard/components/public-footer.module.css',
          ('@media', 'grid-template-columns'),
          ())]
    )


if __name__ == "__main__":
    test_public_footer_current_contract()
