"""Current product contracts. Historical design tokens and moved entry points are intentionally not required."""
from dashboard_contracts import assert_contracts


def test_theme_toggle_current_contract():
    assert_contracts(
        [('dashboard/app/layout.tsx',
          ('data-theme="dark"', "localStorage.getItem('dashboard-theme')"),
          ()),
         ('dashboard/components/theme-toggle.tsx',
          ('applyTheme(selected)',
           'changeTheme(next)',
           'aria-pressed=',
           'aria-busy=',
           'Enable light mode',
           'Enable dark mode',
           'removeEventListener'),
          ()),
         ('dashboard/lib/theme.ts',
          ('localStorage.setItem("dashboard-theme", next)',
           'root.dataset.theme = theme',
           'root.style.colorScheme = theme',
           'THEME_CHANGE',
           'THEME_BUSY'),
          ())]
    )


if __name__ == "__main__":
    test_theme_toggle_current_contract()
