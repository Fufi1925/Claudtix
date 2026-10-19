"""Current product contracts. Historical design tokens and moved entry points are intentionally not required."""
from dashboard_contracts import assert_contracts


def test_sprachwechsel_current_contract():
    assert_contracts(
        [('dashboard/components/language-switcher.tsx',
          ('useLanguage', 'PopoverLayer', 'aria-label=', 'aria-expanded=', 'sprache.code'),
          ()),
         ('dashboard/lib/i18n/LanguageContext.tsx',
          ('setLanguage', 'localStorage', 'language'),
          ()),
         ('dashboard/lib/i18n/browser-language.ts', ('validLanguage', 'de', 'en'), ())]
    )


if __name__ == "__main__":
    test_sprachwechsel_current_contract()
