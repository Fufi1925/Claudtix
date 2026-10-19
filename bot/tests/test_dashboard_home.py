"""Current product contracts. Historical design tokens and moved entry points are intentionally not required."""
from dashboard_contracts import assert_contracts


def test_dashboard_home_current_contract():
    assert_contracts(
        [('dashboard/app/dashboard/page.tsx', ('redirect("/dashboard/guilds")',), ()),
         ('dashboard/app/dashboard/guilds/page.tsx',
          ('getServerSession(authOptions)',
           'fetchUserGuildsStrict(session.accessToken)',
           'fetchDelegatedGuilds(session.user.id)',
           'api.listGuilds()',
           'GuildLoadRecovery',
           '<GuildGrid'),
          ()),
         ('dashboard/app/page.tsx', ('<CloudtixHomepage />',), ()),
         ('dashboard/components/home/cloudtix-homepage.tsx',
          ('/api/bot/bot/numbers', 'controller.abort()', 'numbers?.guilds', 'numbers?.users'),
          ())]
    )


if __name__ == "__main__":
    test_dashboard_home_current_contract()
