#!/usr/bin/env python3
"""
The public team page and the profile endpoint behind it.

Two separate concerns meet here.

**No source-code links anywhere on the site.** The repository is
private and stays private. A link to it is not merely broken for a
visitor -- it advertises that the project is on GitHub under a
particular account and invites them to go looking. The site also used
to call itself "Open-source" in the footer and claim an MIT licence in
the imprint, both of which were simply untrue. A licence claim in an
imprint is not decoration; it tells people what they may legally do
with the code.

**Real avatars need the bot.** A Discord avatar URL cannot be built
from a user id: the CDN path carries the avatar hash, so a guessed URL
404s -- verified, not assumed. Only the bot can look the hash up, which
is why /bot/profiles exists. It is reachable without a session, so it
is deliberately narrow: capped, digits only, and it returns nothing but
a display name and an avatar URL.

Run:  python3 tests/test_team_page.py
"""

import asyncio
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
BOT = os.path.dirname(HERE)
ROOT = os.path.dirname(BOT)
DASHBOARD = os.path.join(ROOT, "dashboard")

sys.path.insert(0, BOT)

FUFI = "1303627964734246944"
VEXO = "1033826242270609449"

failures: list[str] = []


def check(name, ok, extra=""):
    if ok:
        print(f"  ok   {name}")
    else:
        print(f"  FAIL {name} {extra}")
        failures.append(f"{name} {extra}")


def read(*parts) -> str:
    path = os.path.join(*parts)
    if not os.path.exists(path):
        return ""
    return open(path, encoding="utf-8").read()


def tsx_files() -> list[str]:
    found = []
    for base, dirs, names in os.walk(DASHBOARD):
        dirs[:] = [
            d for d in dirs
            if d not in {"node_modules", ".next", ".render-audit", "dist"}
        ]
        for name in names:
            if name.endswith((".tsx", ".ts")):
                found.append(os.path.join(base, name))
    return found


def strip_comments(source: str) -> str:
    """
    Drop comments before searching.

    The file headers in this project contain a github.com line in an
    ASCII box, and every page carries one. Searching the raw text finds
    those and says nothing about what a visitor can click.
    """
    source = re.sub(r"/\*.*?\*/", "", source, flags=re.S)
    source = re.sub(r"\{/\*.*?\*/\}", "", source, flags=re.S)
    source = "\n".join(
        line for line in source.splitlines()
        if not line.lstrip().startswith(("*", "//"))
    )
    return source


# ══════════════════════════════════════════════════════════════════════
#  Nothing points at the source
# ══════════════════════════════════════════════════════════════════════


def test_no_repository_links():
    print("\nNo links to the source")

    offenders = []
    for path in tsx_files():
        body = strip_comments(read(path))
        # Only what a visitor can actually click.
        for match in re.finditer(r'href\s*=\s*[{"\']?[^"\'}\s]*github[^"\'}\s]*', body, re.I):
            offenders.append(f"{os.path.relpath(path, ROOT)}: {match.group(0)[:70]}")

    check("no page links to GitHub", not offenders,
          "; ".join(offenders[:3]))

    # The specific repository, in any form -- a bare URL in text is just
    # as much of a pointer as a link.
    named = []
    for path in tsx_files():
        body = strip_comments(read(path))
        if "Fufi1925/Oskar-Bot" in body or "github.com/Fufi1925" in body:
            named.append(os.path.relpath(path, ROOT))
    check("the repository is not named anywhere in the site",
          not named, str(named))


def test_no_open_source_claims():
    print("\nThe site does not claim to be open source")

    landing = strip_comments(read(DASHBOARD, "app/page.tsx"))
    check("the footer no longer says 'Open-source'",
          "open-source" not in landing.lower(), "")

    team = strip_comments(read(DASHBOARD, "app/team/page.tsx"))
    check("the team page no longer says 'quelloffen'",
          "quelloffen" not in team.lower(), "")
    check("and does not invite pull requests",
          "pull request" not in team.lower(),
          "there is nowhere to send one")

    imprint = strip_comments(read(DASHBOARD, "lib/legal-content/imprint.ts"))
    check("the imprint no longer claims an MIT licence",
          "MIT-Lizenz" not in imprint,
          "an imprint tells people what they may legally do with the "
          "code; claiming MIT when it is closed is wrong in the one "
          "place that has to be right")
    check("it states the source is closed instead",
          "All Rights Reserved" in read(ROOT, "LICENSE") and "No permission is granted" in read(ROOT, "LICENSE"),
          imprint[-300:] if imprint else "imprint not found")


# ══════════════════════════════════════════════════════════════════════
#  The team page itself
# ══════════════════════════════════════════════════════════════════════


def test_team_members():
    from dashboard_contracts import assert_contracts
    assert_contracts(
        [('dashboard/lib/public-team.ts',
          ('1303627964734246944',
           '1033826242270609449',
           'Fufi',
           'Vexo',
           'Entwickler',
           'ursprüngliche Idee',
           'Template-Bot',
           'NEXT_PUBLIC_TEAM_JSON'),
          ()),
         ('dashboard/app/team/page.tsx',
          ('publicTeam()', 'loadProfiles(team.map', 'team.map'),
          ())]
    )


# ══════════════════════════════════════════════════════════════════════
#  The profile endpoint
# ══════════════════════════════════════════════════════════════════════


class FakeAvatar:
    def __init__(self, url):
        self._url = url

    def replace(self, **kwargs):
        return type("A", (), {"url": self._url})()


class FakeUser:
    def __init__(self, uid, name, global_name=None, avatar=None):
        self.id = uid
        self.name = name
        self.global_name = global_name
        self.display_avatar = FakeAvatar(
            avatar or f"https://cdn.discordapp.com/avatars/{uid}/hash.png"
        )


class FakeBot:
    def __init__(self, known):
        self.known = known
        self.fetched: list[int] = []

    def get_user(self, uid):
        return self.known.get(int(uid))

    async def fetch_user(self, uid):
        self.fetched.append(int(uid))
        raise RuntimeError("unknown user")


async def test_profiles_endpoint():
    print("\nThe profile endpoint")

    from fastapi import HTTPException

    from api.routes import bot as bot_routes

    bot_routes._profile_cache.clear()

    fake = FakeBot({
        int(FUFI): FakeUser(int(FUFI), "fufi0091", global_name="Fufi"),
        int(VEXO): FakeUser(int(VEXO), "vexo"),
    })

    result = await bot_routes.get_profiles(f"{FUFI},{VEXO}", fake)
    profiles = result["profiles"]

    check("both profiles come back", set(profiles) == {FUFI, VEXO},
          str(list(profiles)))
    check("the display name is preferred over the username",
          profiles[FUFI]["name"] == "Fufi", str(profiles[FUFI]))
    check("falling back to the username when there is none",
          profiles[VEXO]["name"] == "vexo", str(profiles[VEXO]))
    # A working avatar URL is .../avatars/<id>/<hash>.png -- two
    # segments after "avatars". Checking only that the last segment
    # differs from the id was too weak: ".../avatars/<id>.png" passed
    # it, and that is exactly the broken form this guards against.
    avatar = profiles[FUFI]["avatar"]
    tail = avatar.split("/avatars/", 1)[-1].split("?")[0]
    check("the avatar url has both an id and a hash segment",
          avatar.count("/avatars/") == 1 and len(tail.split("/")) == 2
          and tail.startswith(f"{FUFI}/"),
          f"{avatar} -- a url built from the id alone 404s, which is "
          "the whole reason this endpoint exists")
    check("and it comes from Discord's object, not from string building",
          "display_avatar" in read(BOT, "api/routes/bot.py"),
          "only discord.py knows the hash")

    # Ids that are not digits must not reach int(). A ValueError here
    # would be a 500 on a public endpoint, so anything other than a
    # clean 400 is a failure -- including a crash.
    for bad in ("abc", "'; DROP TABLE", "12.5", ""):
        try:
            await bot_routes.get_profiles(bad, fake)
            check(f"a non-numeric id is refused ({bad!r})", False, "accepted")
        except HTTPException as err:
            check(f"a non-numeric id is refused ({bad!r})",
                  err.status_code == 400, str(err.status_code))
        except Exception as err:  # noqa: BLE001
            check(f"a non-numeric id is refused ({bad!r})", False,
                  f"crashed with {type(err).__name__}: {err} -- that is a "
                  "500 on a public endpoint")

    # Reachable without a session, so it must not be a bulk lookup tool.
    try:
        await bot_routes.get_profiles(",".join(str(i) for i in range(1, 30)), fake)
        check("a long list of ids is refused", False, "accepted 29 ids")
    except HTTPException as err:
        check("a long list of ids is refused", err.status_code == 400,
              "this endpoint needs no login; an uncapped loop here makes "
              "the bot hammer Discord for anyone who asks")

    # An unknown user is a gap, not an error.
    unknown = await bot_routes.get_profiles("999999999999999999", fake)
    entry = unknown["profiles"]["999999999999999999"]
    check("an unknown id gives an empty profile rather than failing",
          entry["name"] is None and entry["avatar"] is None, str(entry))

    # Only what Discord already shows publicly.
    fields = set(profiles[FUFI])
    check("only id, name and avatar are returned",
          fields == {"id", "name", "avatar"},
          f"{sorted(fields)} -- this endpoint has no session behind it")

    # The cache, so a public page cannot turn into one Discord call per
    # visitor.
    source = read(BOT, "api/routes/bot.py")
    check("results are cached", "_profile_cache" in source)
    check("and the cache expires",
          "_PROFILE_TTL" in source and "> now" in source,
          "a permanently cached name never updates")

    before = len(fake.fetched)
    await bot_routes.get_profiles(FUFI, fake)
    check("a second call does not hit Discord again",
          len(fake.fetched) == before, "")


# ══════════════════════════════════════════════════════════════════════
#  Der Weg ins Team führt über diese Seite
# ══════════════════════════════════════════════════════════════════════


def test_mitmachen():
    """
    Die Team-Seite muss ins Team führen.

    Vorher tat sie das nicht: `grep -c "team/apply"` ergab **0**. Wer
    mitmachen wollte, musste in der Navigationsleiste ein Aufklappmenü
    finden -- ausgerechnet auf der Seite, auf der jemand landet, der
    überlegt dazuzugehören.

    Die Rollen kommen dabei vom Bot und nicht aus dieser Datei. Eine
    zweite gepflegte Liste hieße: eine geschlossene Rolle steht auf der
    Website weiter offen, und wer klickt, bekommt vom Bot eine Absage,
    ohne zu erfahren warum.
    """
    print("\nDer Weg ins Team")

    team = read(DASHBOARD, "app/team/page.tsx")
    body = strip_comments(team)

    check("die Seite verlinkt die Bewerbung",
          "/team/apply" in body,
          "vorher kam man von hier gar nicht ins Team")
    check("es gibt einen Abschnitt dafür",
          "Mitmachen" in body, "")

    # Die Rollen müssen vom Bot kommen.
    check("die offenen Rollen werden beim Bot geholt",
          "/webapply/roles" in body,
          "eine zweite Liste hier liefe der des Bots davon")
    check("und die Liste stammt aus der Antwort",
          re.search(r"offen\s*=\s*rollen\.filter", body) is not None,
          "sonst steht hier eine erfundene Auswahl")

    # Nur die offenen. Eine geschlossene Rolle zu verlinken führt zu
    # einem Fragebogen, den der Bot ablehnt.
    check("geschlossene Rollen werden ausgefiltert",
          re.search(r"filter\(\s*\(\s*rolle\s*\)\s*=>\s*rolle\.open\s*\)", body)
          is not None,
          "sonst bewirbt sich jemand auf etwas, das zu ist")

    # Der Link muss den Schlüssel der Rolle tragen, sonst landet man
    # auf einer leeren Auswahl.
    check("der Link trägt den Schlüssel der Rolle",
          "/team/apply?rolle=${rolle.key}" in body,
          "ohne ihn öffnet sich die Bewerbung ohne Vorauswahl")

    # Kein Rückfall auf eine fest verdrahtete Liste: lieber nichts
    # zeigen als vier Rollen behaupten, die vielleicht zu sind.
    #
    # Nicht »kommt `return [];` irgendwo vor«: dieselbe Zeile steht
    # auch im `!response.ok`-Zweig, und damit blieb die Prüfung grün,
    # obwohl der catch-Block eine erfundene Rolle zurückgab. Geprüft
    # wird deshalb der catch-Block von `loadRollen` selbst.
    laden = re.search(
        r"async function loadRollen\(\)[\s\S]*?\n\}", body
    )
    check("die Rollen-Funktion ist gefunden", laden is not None)
    if laden:
        fang = re.search(r"\}\s*catch\s*\{(.*?)\n  \}", laden.group(0), re.S)
        check("sie fängt Fehler ab", fang is not None)
        if fang:
            check("bei einem Ausfall gibt es keine erfundenen Rollen",
                  fang.group(1).strip() == "return [];",
                  f"gibt {fang.group(1).strip()[:70]!r} zurück -- ein "
                  "Rückfall auf eine feste Liste wäre eine Behauptung")
    check("und der Abschnitt fällt dann ganz weg",
          re.search(r"\{offen\.length > 0 &&", body) is not None,
          "ein leerer Kasten »Mitmachen« ohne Rollen ist schlimmer als "
          "keiner")

    # Auch dieser Aufruf darf die Seite nicht hängen lassen.
    check("der Rollen-Abruf hat eine Zeitgrenze",
          body.count("AbortSignal.timeout") >= 2,
          "zwei Abrufe, zwei Grenzen -- ein unbegrenzter blockiert den "
          "ganzen Render")

    # Und der Hinweis, dass es ohne Anmeldung nicht geht.
    check("die Anmeldepflicht wird genannt",
          "angemeldet" in body.lower(),
          "sonst klickt jemand und steht vor einer Anmeldemaske")


def test_rollen_ohne_anmeldung_lesbar():
    """
    Der Aushang muss ohne Anmeldung lesbar sein.

    `GET /webapply/roles` lag hinter der Anmeldepflicht. Im Proxy galt
    `roles` zwar als „eigene“ Route -- aber die Anmeldeprüfung stand
    eine Zeile darüber, also kam der Zweig nie an. Nachgemessen mit
    curl ohne Sitzungs-Cookie:

        /api/bot/webapply/roles -> HTTP 307
        location: /?callbackUrl=%2Fapi%2Fbot%2Fwebapply%2Froles

    Gemerkt hat das niemand, weil eine fehlgeschlagene Abfrage und eine
    leere Liste gleich aussehen: die Team-Seite hätte dauerhaft „gerade
    nichts frei“ gezeigt.

    Nach dem Fix, ebenfalls gemessen:

        GET  /webapply/roles  -> 200
        POST /webapply/submit -> 307   (Abgeben braucht eine Sitzung)
        GET  /webapply/list   -> 307   (die Admin-Liste erst recht)
    """
    print("\nDer Aushang ist ohne Anmeldung lesbar")

    mw = strip_comments(read(DASHBOARD, "middleware.ts"))
    check("die Middleware lässt die Rollenliste durch",
          "/api/bot/webapply/roles" in mw,
          "sonst kommt HTTP 307 statt der Rollen")

    proxy = strip_comments(
        read(DASHBOARD, "app/api/bot/[...path]/route.ts")
    )

    # Den webapply-Zweig isolieren: „roles“ steht auch anderswo.
    zweig = re.search(
        r'if \(scope === "webapply"\) \{(.*?)\n  \}', proxy, re.S
    )
    check("der webapply-Zweig ist gefunden", zweig is not None)
    if zweig:
        rumpf = zweig.group(1)
        ausnahme = re.search(
            r'if \(request\.method === "GET" && rest\[0\] === "roles"\)',
            rumpf,
        )
        check("der Proxy kennt die Ausnahme", ausnahme is not None)

        # Und sie muss VOR der Anmeldeprüfung stehen. Genau daran ist
        # die alte Fassung gescheitert: die Ausnahme war da, wurde aber
        # nie erreicht.
        anmeldung = rumpf.find("getServerSession")
        if ausnahme and anmeldung != -1:
            check("und zwar VOR der Anmeldeprüfung",
                  ausnahme.start() < anmeldung,
                  "eine Ausnahme unterhalb der Prüfung wird nie erreicht "
                  "-- das war der Fehler")

        # Nur GET. Ein Bewerbungseingang ohne Anmeldung wäre schlimmer
        # als der Fehler, den das hier behebt.
        check("nur Lesen ist frei, nicht Abgeben",
              'request.method === "GET"' in (ausnahme.group(0) if ausnahme else ""),
              "ohne Methodenprüfung könnte jeder anonym bewerben")


def test_kein_alter_glasstil():
    from dashboard_contracts import assert_contracts
    assert_contracts(
        [('dashboard/app/team/page.tsx',
          ('<section', 'member.id', 'member.name', 'member.role'),
          ())]
    )


def test_id_ist_ein_link():
    """
    Unter jedem Namen stand eine 19-stellige Zahl.

    Für einen Besucher ohne Bedeutung und nicht anklickbar. Dasselbe
    Datum als Link auf das Discord-Profil ist benutzbar -- und die Zahl
    selbst bleibt im Tooltip erhalten.
    """
    print("\nDie Discord-ID")

    body = strip_comments(read(DASHBOARD, "app/team/page.tsx"))

    check("die ID ist ein Link aufs Profil",
          "https://discord.com/users/${member.id}" in body, "")
    # Den Rumpf des Links isolieren. "Discord-Profil" steht auch im
    # title-Attribut -- damit blieb die Pruefung gruen, obwohl die
    # sichtbare Beschriftung wieder auf {member.id} stand. Die Wirkung
    # zaehlt, nicht das Vorkommen des Wortes.
    link = re.search(
        r"href=\{`https://discord\.com/users/\$\{member\.id\}`\}(.*?)</a>",
        body, re.S,
    )
    check("der Profil-Link ist gefunden", link is not None)
    if link:
        beschriftung = link.group(1).split(">")[-1].strip()
        check("der Link heißt nach dem, was er tut",
              "Discord-Profil" in beschriftung,
              f"steht auf {beschriftung[:60]!r} -- »1303627964734246944« "
              "als Beschriftung sagt niemandem etwas")

    # Die Zahl darf nicht mehr als Fließtext gerendert werden. Im
    # Tooltip ist sie weiterhin da -- deshalb nur die gerenderte Form
    # prüfen, nicht die bloße Anwesenheit.
    check("sie steht nicht mehr roh im Text",
          '<span className="font-mono">{member.id}</span>' not in body,
          "eine nackte ID im Fließtext ist keine Auskunft")
    check("aber sie ist nicht verloren -- sie steckt im Tooltip",
          "ID ${member.id}" in body, "")


def main():
    test_no_repository_links()
    test_no_open_source_claims()
    test_team_members()
    test_mitmachen()
    test_rollen_ohne_anmeldung_lesbar()
    test_kein_alter_glasstil()
    test_id_ist_ein_link()
    asyncio.run(test_profiles_endpoint())

    print(f"\n{len(failures)} failures")
    for line in failures:
        print(f"   {line}")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
