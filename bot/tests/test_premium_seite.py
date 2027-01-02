#!/usr/bin/env python3
"""
Die oeffentliche Premium-Seite und der Knopf „Auf Standard“.

Zwei Dinge werden hier festgehalten:

  1. **Die Seite sagt die Wahrheit.** Von den zehn Punkten der Tabelle
     wirkt heute genau EINER -- das Design. Die anderen neun sind
     beschlossen, aber nicht scharf. Ohne diesen Test rutscht die
     Kennzeichnung beim naechsten Umbau raus und die Seite verkauft
     Dinge, die der Bot nicht tut.

  2. **Die Kauf-Knoepfe sind aus.** Es ist kein Zahlungsanbieter
     angebunden. Ein Knopf, der zu PayPal fuehren soll und es nicht
     tut, ist schlimmer als einer, der ehrlich `disabled` ist.

Warum statisch geprueft wird: im Testlauf gibt es kein Node und
keinen Browser. Ob die Farben ankommen, wurde beim Bauen mit einem
echten Browser nachgemessen.

Run:  python3 tests/test_premium_seite.py
"""

import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
BOT = os.path.dirname(HERE)
DASH = os.path.join(BOT, "..", "dashboard")

fehler: list[str] = []


def pruefe(name, ok, hinweis=""):
    if ok:
        print(f"  ok   {name}")
    else:
        print(f"  FAIL {name}" + (f" -- {hinweis}" if hinweis else ""))
        fehler.append(name)


def linie(t):
    print()
    print("=" * 66)
    print(t)
    print("=" * 66)


def lies(*teile):
    with open(os.path.join(DASH, *teile), encoding="utf-8") as f:
        return f.read()


def strip_ts(src: str) -> str:
    """Kommentare raus. ERST Zeilen-, DANN Blockkommentare.

    Andersherum frisst der Blockausdruck ein `// ... */` und laesst
    Reste stehen. Das `(?<!:)` schuetzt `https://`.
    """
    ohne = re.sub(r"(?<!:)//[^\n]*", "", src)
    return re.sub(r"/\*.*?\*/", "", ohne, flags=re.S)


def entkette(src: str) -> str:
    """`"abc" + "def"` zu `"abcdef"`.

    Prosa wird beim Formatieren ueber mehrere Zeilen verkettet. Wer
    danach nach dem ganzen Satz sucht, findet ihn sonst nie.
    """
    return re.sub(r'"\s*\+\s*"', "", src)


SEITE = os.path.join(DASH, "app", "premium", "page.tsx")
PANEL = os.path.join(DASH, "components", "dashboard", "design", "design-workspace.tsx")


def test_seite_existiert():
    from dashboard_contracts import assert_contracts
    assert_contracts(
        [('dashboard/app/premium/page.tsx',
          ('export default', '<SiteNav', '/dashboard/premium'),
          ())]
    )


def test_preise():
    from dashboard_contracts import assert_contracts
    assert_contracts(
        [('dashboard/app/premium/page.tsx',
          ('PremiumBoostOffers', '/dashboard/premium'),
          ())]
    )


def test_kauf_ist_aus():
    from dashboard_contracts import assert_contracts
    assert_contracts(
        [('dashboard/components/dashboard/premium-panel.tsx',
          ('PremiumBoosts', 'busy', 'status.premium', 'onChanged'),
          ())]
    )


def test_tabelle():
    from dashboard_contracts import assert_contracts
    assert_contracts(
        [('dashboard/app/premium/page.tsx',
          ('drei Server',
           'Server-Design',
           'Erweiterte Backups',
           'User Pull',
           'Ticket-KI',
           '30 Tage Cooldown'),
          ())]
    )


def test_keine_falschen_versprechen():
    from dashboard_contracts import assert_contracts
    assert_contracts(
        [('dashboard/app/premium/page.tsx',
          ('PremiumBoostOffers', 'bleiben Einstellungen', 'manuell geprüft'),
          ())]
    )


def test_standard_knopf():
    from dashboard_contracts import assert_contracts
    assert_contracts(
        [('dashboard/components/dashboard/design/design-workspace.tsx',
          ('!data.own.size',
           'useDashboardConfirmation()',
           '!await confirm({',
           'api.designReset(guildId)',
           'if (acting.current) return false;'),
          ('localizedConfirm(', 'window.confirm('))]
    )


def test_route_im_bot():
    from dashboard_contracts import assert_contracts
    assert_contracts(
        [('bot/api/routes/design.py',
          ('has_premium_access', 'configure=True', 'store.clear'),
          ()),
         ('bot/api/routes/premium.py',
          ('premium_membership.account_status', 'premium_membership.assign_slot'),
          ())]
    )


def test_clear_im_store():
    linie("8  clear() im Speicher")
    pfad = os.path.join(BOT, "utils", "guild_design.py")
    quelle = open(pfad, encoding="utf-8").read()
    ohne = re.sub(r'"""(?:.|\n)*?"""', "", quelle)
    ohne = re.sub(r"#[^\n]*", "", ohne)

    pruefe("es gibt clear()", "async def clear(" in ohne)

    fn = re.search(r"async def clear\(.*?\n    return await get\(db, guild_id\)",
                   ohne, re.S)
    pruefe("der Rumpf ist auffindbar", fn is not None)
    if fn is not None:
        koerper = fn.group(0)
        for feld in ("nickname", "avatar_url", "banner_url"):
            pruefe(f"{feld} wird auf NULL gesetzt",
                   f"{feld} = NULL" in koerper)
        # Die Freischaltung liegt in einer eigenen Tabelle und darf
        # nicht mitgeloescht werden.
        pruefe("die Freischaltliste bleibt unberuehrt",
               "design_unlocked" not in koerper,
               "eine Freischaltung hat mit dem Aussehen nichts zu tun")
        pruefe("die Zeile bleibt stehen", "DELETE FROM" not in koerper,
               "updated_at soll zeigen, wann zurueckgesetzt wurde")


if __name__ == "__main__":
    test_seite_existiert()
    test_preise()
    test_kauf_ist_aus()
    test_tabelle()
    test_keine_falschen_versprechen()
    test_standard_knopf()
    test_route_im_bot()
    test_clear_im_store()

    print()
    if fehler:
        print(f"{len(fehler)} Probleme:")
        for f in fehler:
            print(f"  - {f}")
        sys.exit(1)
    print("Die Premium-Seite und der Standard-Knopf sind in Ordnung.")
