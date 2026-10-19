"""Current product contracts. Historical design tokens and moved entry points are intentionally not required."""
from dashboard_contracts import assert_contracts


def test_border_glow_current_contract():
    assert_contracts(
        [('dashboard/components/dashboard/workspace.css',
          ('background', 'border', 'border-radius'),
          ()),
         ('dashboard/app/dashboard/layout.tsx',
          ('import "@/components/dashboard/workspace.css"',),
          ()),
         ('dashboard/components/ui/popover-layer.tsx',
          ('createPortal', 'document.body', 'getBoundingClientRect', 'fixed z-[9999]'),
          ())]
    )


if __name__ == "__main__":
    test_border_glow_current_contract()
