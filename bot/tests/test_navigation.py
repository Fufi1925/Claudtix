"""Current product contracts. Historical design tokens and moved entry points are intentionally not required."""
from dashboard_contracts import assert_contracts


def test_navigation_current_contract():
    assert_contracts(
        [('dashboard/components/global-navigation.tsx',
          ('<nav',
           'aria-label=',
           'aria-current=',
           'aria-expanded=',
           'showModal()',
           'dialog.close()',
           'setOpen(false)',
           'focus({ preventScroll: true })'),
          ()),
         ('dashboard/app/dashboard/layout.tsx',
          ('<WorkspaceNavigation', 'guildWorkspaceNavigation'),
          ()),
         ('dashboard/components/dashboard/workspace-navigation.tsx',
          ('aria-', 'href', 'Link'),
          ())]
    )


if __name__ == "__main__":
    test_navigation_current_contract()
