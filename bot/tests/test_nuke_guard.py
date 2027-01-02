#!/usr/bin/env python3
"""
Der Anti-Nuke: wann er eingreift, wann er schweigt.

Vier Aenderungen, alle vom Nutzer bestellt:

  1. **Kein Eingriff ohne Macht.** Steht die Bot-Rolle unter oder auf
     gleicher Hoehe wie die des Angreifers, oder fehlt das Recht zum
     Bannen und Kicken, passiert **gar nichts** -- kein Versuch, keine
     Meldung. Woertlich: „nie reagiren nie nix machdn".

     Vorher lief der Bot in den Ban, bekam ein ``Forbidden`` und
     meldete „konnte nicht eingreifen" -- bei einem Angriff mit
     vierzig Kanaelen vierzigmal. Wer die Rolle zu tief gehaengt hat,
     wurde von seiner eigenen Fehlkonfiguration zugespamt.

  2. **Selbst-Eskalation auf Administrator.** Eng gefasst, genau wie
     bestellt:

       * hat schon Administrator -> nichts (er koennte es ohnehin)
       * kein Administrator, gibt sich eine Admin-Rolle -> 10 Minuten
         Timeout, Rolle weg, Eintrag im Log-Kanal, **keine DM**
       * gibt sich eine Rolle mit anderen Rechten (bannen, kicken) ->
         **gar nichts**
       * ohne Log-Kanal doch eine DM, sonst merkt es niemand

  3. **Die Aktionen sind einzeln schaltbar** -- das gab es schon: 14
     Stueck im Dashboard-Reiter.

  4. **``TRUSTED_BOTS``**: Discord-IDs bekannter Bots, die nie
     angegriffen werden. Global gesetzt, nicht pro Server -- wer sie
     pro Server pflegen duerfte, koennte den eigenen Zweitbot
     eintragen und den Schutz aushebeln.

Run:  python3 tests/test_nuke_guard.py
"""

import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
BOT = os.path.dirname(HERE)
ROOT = os.path.dirname(BOT)
DASH = os.path.join(ROOT, "dashboard")
ANTINUKE = os.path.join(BOT, "cogs", "antinuke")

sys.path.insert(0, BOT)

failures: list[str] = []


def check(name, ok, extra=""):
    if ok:
        print(f"  ok   {name}")
    else:
        print(f"  FAIL {name} {extra}")
        failures.append(f"{name} {extra}")


def read(pfad: str) -> str:
    if not os.path.exists(pfad):
        return ""
    with open(pfad, encoding="utf-8") as f:
        return f.read()


def module() -> list[str]:
    return sorted(
        n for n in os.listdir(ANTINUKE)
        if n.endswith(".py") and n != "__init__.py"
    )


# ══════════════════════════════════════════════════════════════════════
#  Attrappen -- damit die Entscheidungen wirklich laufen
# ══════════════════════════════════════════════════════════════════════


class Rechte:
    def __init__(self, **kw):
        self.ban_members = kw.get("ban_members", False)
        self.kick_members = kw.get("kick_members", False)
        self.administrator = kw.get("administrator", False)


class Rolle:
    def __init__(self, name, position, **rechte):
        self.name = name
        self.position = position
        self.permissions = Rechte(**rechte)

    def __gt__(self, other):
        return self.position > other.position

    def __lt__(self, other):
        return self.position < other.position


class Mitglied:
    def __init__(self, uid, top_role, guild_permissions=None):
        self.id = uid
        self.top_role = top_role
        self.guild_permissions = guild_permissions or Rechte()


class ExMitglied:
    """Wer den Server verlassen hat: ein ``User``, kein ``Member``.

    Hat gar kein ``top_role`` -- nicht ``None``, sondern das Attribut
    fehlt. Der Unterschied ist wichtig: gegen so jemanden laesst sich
    trotzdem ein Bann aussprechen.
    """

    def __init__(self, uid):
        self.id = uid


class Server:
    def __init__(self, owner_id, me, mitglieder=None):
        self.owner_id = owner_id
        self.me = me
        self._m = mitglieder or {}

    def get_member(self, uid):
        return self._m.get(uid)


OWNER, ANGREIFER, BOT_ID = 1, 2, 999
HOCH = Rolle("hoch", 10)
MITTEL = Rolle("mittel", 5)
TIEF = Rolle("tief", 1)
DARF = Rechte(ban_members=True, kick_members=True)


def server(bot_rolle, gegner_rolle, rechte=None):
    ich = Mitglied(BOT_ID, bot_rolle, rechte if rechte is not None else DARF)
    gegner = Mitglied(ANGREIFER, gegner_rolle)
    return Server(OWNER, ich, {BOT_ID: ich, ANGREIFER: gegner})


# ══════════════════════════════════════════════════════════════════════
#  1. Kein Eingriff ohne Macht
# ══════════════════════════════════════════════════════════════════════


def test_rangfolge():
    print("\nOhne Macht passiert gar nichts")

    from utils import nuke_guard

    g = server(HOCH, MITTEL)
    check("Bot ueber dem Angreifer -> eingreifen",
          nuke_guard.can_act_on(g, g.get_member(ANGREIFER)))

    g = server(TIEF, HOCH)
    check("Bot unter dem Angreifer -> nichts",
          not nuke_guard.can_act_on(g, g.get_member(ANGREIFER)))

    # Discord verweigert auch bei Gleichstand. `>=` waere hier ein
    # stiller Fehler: der Bot haelt sich fuer maechtig und laeuft in
    # jedes Forbidden.
    g = server(Rolle("a", 5), Rolle("b", 5))
    check("gleiche Rollenhoehe -> nichts",
          not nuke_guard.can_act_on(g, g.get_member(ANGREIFER)),
          "Discord verweigert auch gegen Gleichrangige")

    g = server(HOCH, MITTEL, Rechte())
    check("kein Bann- und kein Kick-Recht -> nichts",
          not nuke_guard.can_act_on(g, g.get_member(ANGREIFER)))

    g = server(HOCH, MITTEL, Rechte(kick_members=True))
    check("nur Kick-Recht reicht",
          nuke_guard.can_act_on(g, g.get_member(ANGREIFER)))

    # Der Inhaber bekommt hier ausdruecklich eine TIEFERE Rolle als
    # der Bot. Mit gleicher Rolle scheiterte schon der
    # Rangfolge-Vergleich -- der eigene Riegel gegen den Inhaber
    # haette wegfallen koennen, ohne dass es auffaellt. Genau so ist
    # die Mutation zuerst entwischt.
    g = server(HOCH, MITTEL)
    check("gegen den Server-Inhaber nie -- auch wenn der Bot hoeher steht",
          not nuke_guard.can_act_on(g, Mitglied(OWNER, TIEF)),
          "der Inhaber ist unantastbar, unabhaengig von der Rangfolge")

    g = Server(OWNER, Mitglied(BOT_ID, HOCH, DARF), {})
    check("gegen jemanden, der weg ist, geht ein Bann",
          nuke_guard.can_act_on(g, ExMitglied(ANGREIFER)),
          "ein User ohne top_role ist nicht dasselbe wie top_role=None")


def test_trusted_bots():
    print("\nVertraute Bots aus TRUSTED_BOTS")

    from utils import nuke_guard

    from utils import trusted_bots as tb

    # Die Liste hat inzwischen DREI Quellen: fest eingebaut, die
    # Variable und die Eintraege im Admin-Dashboard. Frueher pruefte
    # dieser Test auf Gleichheit mit der Variablen -- seit die drei
    # eingebauten immer dabei sind, war das nicht mehr richtig.
    # Geprueft wird jetzt „ist enthalten", plus die drei Eingebauten
    # ausdruecklich.
    vorher = os.environ.get("TRUSTED_BOTS")
    try:
        os.environ["TRUSTED_BOTS"] = "155149108183695360, 235148962103951360"
        nuke_guard.reset_cache()
        ids = nuke_guard.trusted_bot_ids()
        check("beide IDs werden gelesen",
              {155149108183695360, 235148962103951360} <= ids, str(ids))
        check("die eingebauten sind immer dabei",
              set(tb.ALWAYS) <= ids,
              "ohne sie wuerde der Rettungsbot gebannt")
        check("ein eingetragener Bot ist vertraut",
              nuke_guard.is_trusted_bot(155149108183695360))
        check("ein fremder nicht", not nuke_guard.is_trusted_bot(123))

        g = server(HOCH, MITTEL)
        check("und er wird uebersprungen",
              nuke_guard.should_skip(
                  g, Mitglied(155149108183695360, TIEF), BOT_ID))

        # Ein Tippfehler darf den Anti-Nuke nicht lahmlegen: waere die
        # Liste dann leer oder wuerfe sie, staende der Server ohne
        # Schutz da.
        os.environ["TRUSTED_BOTS"] = "abc, , 42 ; 77"
        nuke_guard.reset_cache()
        ids = nuke_guard.trusted_bot_ids()
        check("Schrott wird uebersprungen, Zahlen bleiben",
              {42, 77} <= ids and 0 not in ids, str(ids))

        os.environ["TRUSTED_BOTS"] = ""
        nuke_guard.reset_cache()
        ids = nuke_guard.trusted_bot_ids()
        check("ohne Variable bleiben nur die eingebauten",
              ids == frozenset(tb.ALWAYS), str(ids))
    finally:
        if vorher is None:
            os.environ.pop("TRUSTED_BOTS", None)
        else:
            os.environ["TRUSTED_BOTS"] = vorher
        nuke_guard.reset_cache()


def test_dokumentiert():
    from dashboard_contracts import assert_contracts
    assert_contracts(
        [('bot/utils/trusted_bots.py', ('TRUSTED_BOTS',), ()), ('start.sh', ('DATA_DIR',), ())]
    )


def main() -> int:
    test_rangfolge()
    test_trusted_bots()
    test_dokumentiert()

    print()
    if failures:
        print(f"FAILED: {len(failures)}")
        for eintrag in failures:
            print(f"  - {eintrag}")
        return 1
    print("Alles gruen.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
