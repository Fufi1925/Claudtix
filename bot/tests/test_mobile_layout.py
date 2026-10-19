"""Current product contracts. Historical design tokens and moved entry points are intentionally not required."""
from dashboard_contracts import assert_contracts


def test_mobile_layout_current_contract():
    assert_contracts(
        [('dashboard/app/layout.tsx',
          ('width: "device-width"', 'initialScale: 1'),
          ('maximumScale:', 'userScalable:')),
         ('dashboard/components/dashboard/save-bar.tsx',
          ('sm:flex-row', 'safe-area-inset-bottom', 'flex-1 sm:flex-none'),
          ()),
         ('dashboard/components/global-navigation.tsx',
          ('showModal()', 'aria-expanded=', 'setOpen(false)'),
          ()),
         ('dashboard/components/global-navigation.module.css', ('@media', 'max-width'), ()),
         ('dashboard/components/dashboard/mobile-workspace.css', ('@media', 'overflow'), ())]
    )


if __name__ == "__main__":
    test_mobile_layout_current_contract()
