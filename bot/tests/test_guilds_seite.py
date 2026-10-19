"""Current product contracts. Historical design tokens and moved entry points are intentionally not required."""
from dashboard_contracts import assert_contracts


def test_guilds_seite_current_contract():
    assert_contracts(
        [('dashboard/app/dashboard/guilds/page.tsx',
          ('getServerSession(authOptions)',
           'fetchUserGuildsStrict(session.accessToken)',
           'GuildLoadRecovery',
           'GuildRecoveryReset',
           '<GuildGrid',
           'g.owner === true'),
          ()),
         ('dashboard/components/dashboard/guild-grid.tsx',
          ('useWebsiteLocale', 'search', 'Link', 'guild', 'invite'),
          ())]
    )


if __name__ == "__main__":
    test_guilds_seite_current_contract()
