"""Current product contracts. Historical design tokens and moved entry points are intentionally not required."""
from dashboard_contracts import assert_contracts


def test_sidebar_complete_current_contract():
    assert_contracts(
        [('dashboard/app/dashboard/layout.tsx',
          ('guildWorkspaceNavigation(currentGuildId', '<WorkspaceNavigation', 'currentGuildId'),
          ()),
         ('dashboard/lib/workspace-navigation-items.ts',
          ('/tickets`',
           '/help`',
           '/appeals`',
           '/review`',
           '/custom-bot`',
           '/owner-operations`',
           '/teamupdate`',
           '/verification`',
           '/server-stats`'),
          ()),
         ('dashboard/lib/workspace-navigation-items.ts',
          ('access.ownerOperations', 'access.customBot', 'access.ai', 'access.supportRequests'),
          ()),
         ('dashboard/components/dashboard/workspace-navigation.tsx',
          ('aria-', 'Link', 'href', 'search'),
          ())]
    )


if __name__ == "__main__":
    test_sidebar_complete_current_contract()
