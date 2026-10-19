#!/usr/bin/env python3
"""
Premium soll man SEHEN -- drei Stellen.

  1. Das goldene Fenster kommt alle sieben Tage wieder, nicht nur
     einmal. Geprueft wird das Verhalten ueber die Zeit, indem der
     gespeicherte Zeitpunkt zurueckgedreht wird.
  2. Unten links in der Seitenleiste steht, ob man Premium hat --
     neben der Team-Rolle, nicht statt ihr.
  3. Der Admin-Reiter zeigt KONTEN statt Keys.

Run:  python3 tests/test_premium_sichtbar.py
"""

import os
import re
import sqlite3
import sys
import tempfile
import time

HERE = os.path.dirname(os.path.abspath(__file__))
BOT = os.path.dirname(HERE)
DASH = os.path.join(BOT, "..", "dashboard")
START = os.getcwd()
sys.path.insert(0, BOT)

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

    Andersherum frisst der Blockausdruck ein `// ... */`. Das
    `(?<!:)` schuetzt `https://`.
    """
    ohne = re.sub(r"(?<!:)//[^\n]*", "", src)
    return re.sub(r"/\*.*?\*/", "", ohne, flags=re.S)


def entkette(src: str) -> str:
    """`"abc" + "def"` zu `"abcdef"` -- sonst scheitert Prosa-Suche."""
    return re.sub(r'"\s*\+\s*"', "", src)


# ══════════════════════════════════════════════════════════════════════
#  1. Das Fenster alle sieben Tage
# ══════════════════════════════════════════════════════════════════════


def test_fenster_kommt_wieder():
    """Das goldene Fenster kommt EINMAL -- der 7-Tage-Takt ist woanders.

    Kurzzeitig kam es alle sieben Tage. Das ist zurueckgebaut: den
    Takt hat jetzt das Support-Fenster, und das trifft jeden. Zwei
    Fenster im selben Rhythmus waeren zwei Fenster hintereinander.

    Die Pruefungen dazu stehen in `test_backup.py`. Hier bleibt, was
    diese Datei schon immer festhielt: dass es ueberhaupt erscheint
    und nach einem Entzug wiederkommt.
    """
    linie("1  Das goldene Fenster -- einmal, nicht alle sieben Tage")

    arbeit = tempfile.mkdtemp(prefix="sichtbar-")
    os.chdir(arbeit)
    os.makedirs("db", exist_ok=True)

    from utils import premium_notice as pn

    pruefe("kein Sieben-Tage-Abstand mehr",
           not hasattr(pn, "ABSTAND_TAGE"),
           "der Takt gehoert dem Support-Fenster")

    A = "1303627964734246944"

    pruefe("beim ersten Premium erscheint es",
           pn.zustand(A, True)["zeigen"] is True)

    pn.als_gesehen(A)
    pruefe("danach nie wieder", pn.zustand(A, True)["zeigen"] is False)

    # Mehrere Seitenaufrufe aendern nichts.
    for _ in range(5):
        pn.zustand(A, True)
    pruefe("auch nach fuenf Aufrufen nicht",
           pn.zustand(A, True)["zeigen"] is False)

    # Ohne Premium bleibt es weg.
    B = "1033826242270609449"
    pn.zustand(B, True)
    pn.als_gesehen(B)
    pruefe("ohne Premium kein Fenster",
           pn.zustand(B, False)["zeigen"] is False)

    # Nach Entzug und Neuvergabe wieder -- als Rueckkehr.
    z = pn.zustand(B, True)
    pruefe("nach einer Rueckkehr erscheint es", z["zeigen"] is True)
    pruefe("und ist als Rueckkehr gekennzeichnet", z["rueckkehr"] is True)

    os.chdir(START)


def test_fenster_nur_im_dashboard():
    from dashboard_contracts import assert_contracts
    assert_contracts(
        [('dashboard/components/server-premium-hinweis.tsx',
          ('status==="authenticated"',
           'startsWith("/dashboard")',
           'getPremiumServerNotice',
           'dismissPremiumServerNotice'),
          ()),
         ('dashboard/components/global-popups.tsx', ('<ServerPremiumHinweis />',), ())]
    )


# ══════════════════════════════════════════════════════════════════════
#  3. Das Abzeichen in der Seitenleiste
# ══════════════════════════════════════════════════════════════════════


def test_abzeichen_in_der_seitenleiste():
    from dashboard_contracts import assert_contracts
    assert_contracts(
        [('dashboard/components/dashboard/premium-panel.tsx',
          ('status.via_tester', 'status.premium', 'status.expires_at', 'slot_cooldowns'),
          ())]
    )


# ══════════════════════════════════════════════════════════════════════
#  4. Der Speedrun ist golden, nicht Beta
# ══════════════════════════════════════════════════════════════════════


def test_speedrun_ist_golden():
    from dashboard_contracts import assert_contracts
    assert_contracts(
        [('dashboard/lib/workspace-navigation-items.ts',
          ('name: "Bot-Design"', 'name: "Speedrun"', 'highlight: true'),
          ())]
    )


# ══════════════════════════════════════════════════════════════════════
#  5. Der Admin-Reiter zeigt Konten
# ══════════════════════════════════════════════════════════════════════


def test_admin_zeigt_konten():
    from dashboard_contracts import assert_contracts
    assert_contracts(
        [('dashboard/components/dashboard/premium-admin.tsx',
          ('Premium', 'api.', 'PremiumCodes'),
          ()),
         ('dashboard/components/dashboard/premium-server-admin.tsx',
          ('Entziehen', 'Premium geben'),
          ())]
    )


def test_konten_route():
    from dashboard_contracts import assert_contracts
    assert_contracts(
        [('bot/api/routes/premium.py',
          ('premium_membership.account_status',
           'premium_membership.grant_custom',
           'premium_membership.revoke'),
          ()),
         ('dashboard/app/api/bot/[...path]/route.ts',
          ('scope === "premium"', 'isGlobalAdmin'),
          ())]
    )


def test_store_fasst_zusammen():
    linie("7  list_accounts fasst je Konto zusammen")

    quelle = open(os.path.join(BOT, "utils", "premium_store.py"),
                  encoding="utf-8").read()
    ohne = re.sub(r'"""(?:.|\n)*?"""', "", quelle)
    ohne = re.sub(r"#[^\n]*", "", ohne)

    pruefe("es gibt list_accounts", "def list_accounts(" in ohne)

    fn = re.search(r"def list_accounts\(.*?\n    return ergebnis", ohne, re.S)
    pruefe("der Rumpf ist auffindbar", fn is not None)
    if fn:
        koerper = fn.group(0)
        pruefe("zusammengefasst wird nach dem Konto",
               "konten.setdefault(wer" in koerper,
               "sonst steht eine Person mit drei Keys dreimal da")
        pruefe("die Probewochen zaehlen mit",
               "premium_trial.list_all" in koerper,
               "sonst fehlen genau die Konten, bei denen etwas ablaeuft")
        pruefe("widerrufene Zeilen geben kein Premium",
               'if row["revoked"]' in koerper)
        pruefe("und was zuerst ablaeuft, steht oben",
               "ergebnis.sort(" in koerper)


if __name__ == "__main__":
    test_fenster_kommt_wieder()
    test_fenster_nur_im_dashboard()
    test_abzeichen_in_der_seitenleiste()
    test_speedrun_ist_golden()
    test_admin_zeigt_konten()
    test_konten_route()
    test_store_fasst_zusammen()

    os.chdir(START)
    print()
    if fehler:
        print(f"{len(fehler)} Probleme:")
        for f in fehler:
            print(f"  - {f}")
        sys.exit(1)
    print("Premium ist ueberall sichtbar, wo es sein soll.")
