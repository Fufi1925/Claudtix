#!/usr/bin/env python3
"""
The legal pages: imprint, privacy policy, terms.

These are the pages that carry legal weight, so the checks here are
mostly about honesty rather than layout.

What went wrong before, and what these tests exist to prevent:

  * The privacy policy claimed "All configuration data is AES-256
    encrypted at rest". It is not -- the data sits in plain SQLite
    files. The only thing in the project named "encryption" is a cog
    that base64-encodes text on request, which is neither encryption
    nor applied to stored data. A false claim about encryption in a
    privacy policy is the kind that matters after an incident.
  * The same page claimed the data is "distributed across global edge
    nodes". It runs in one container on one host.
  * Privacy and terms were English marketing copy on a German site,
    while the imprint next to them was proper German legalese.
  * Each page read the operator's details itself with its own fallback,
    so they could disagree with each other.
  * Two pages hard-coded the support invite and ignored
    NEXT_PUBLIC_SUPPORT_INVITE entirely.

Run:  python3 tests/test_legal_pages.py
"""

import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
BOT = os.path.dirname(HERE)
ROOT = os.path.dirname(BOT)
DASHBOARD = os.path.join(ROOT, "dashboard")

failures: list[str] = []


def check(name, ok, extra=""):
    if ok:
        print(f"  ok   {name}")
    else:
        print(f"  FAIL {name} {extra}")
        failures.append(f"{name} {extra}")


def read(*parts) -> str:
    path = os.path.join(DASHBOARD, *parts)
    if not os.path.exists(path):
        return ""
    return open(path, encoding="utf-8").read()


def strip_comments(source: str) -> str:
    """
    Drop comments before searching.

    Necessary here specifically: the comments in these files *quote* the
    wrong claims they replaced ("AES-256", "neural edge clusters") to
    explain why they are gone. Searching the raw text finds those
    quotations and reports the bug as still present.
    """
    source = re.sub(r"/\*.*?\*/", "", source, flags=re.S)
    source = re.sub(r"\{/\*.*?\*/\}", "", source, flags=re.S)
    return "\n".join(
        line for line in source.splitlines()
        if not line.lstrip().startswith(("*", "//"))
    )


def visible_text(source: str) -> str:
    """
    Roughly what a reader sees: JSX tags removed, whitespace collapsed.

    Searching the raw file for a phrase is unreliable -- the formatter
    breaks lines wherever it likes, so "auf eurem eigenen Server" is
    split across two lines with an <em> in the middle and a plain
    substring search misses it. That cost one false failure here.
    """
    text = strip_comments(source)
    text = re.sub(r"<[^>]+>", " ", text)          # jsx tags
    text = re.sub(r"\{[^{}]*\}", " ", text)        # simple expressions
    text = text.replace("\\n", " ")
    return re.sub(r"\s+", " ", text)


CONTENT = "lib/legal-content"
PAGES = {name: f"{CONTENT}/{name}.ts" for name in ("imprint", "privacy", "terms", "cookies")}


# ══════════════════════════════════════════════════════════════════════
#  One layout, one set of texts, one set of operator details
#
#  Versions, both languages, links, cookies and retention periods are
#  checked in dashboard/tests/legal-content.test.cjs.
# ══════════════════════════════════════════════════════════════════════


def test_structure():
    from dashboard_contracts import assert_contracts
    assert_contracts(
        [('dashboard/lib/legal.ts',
          ('IMPRINT', 'OPERATOR = IMPRINT.operator', 'ADDRESS = IMPRINT.address',
           'EMAIL = IMPRINT.email', 'PRIVACY_EMAIL = EMAIL', 'SUPPORT_INVITE',
           'imprintComplete', 'missingFields'), ()),
         *[(f'dashboard/app/{name}/page.tsx', (f'legalDocument("{name}")', '<LegalPage'), ())
           for name in PAGES],
         ('dashboard/lib/legal-content/imprint.ts', ('OPERATOR', 'ADDRESS', 'EMAIL', '§ 5'), ()),
         ('dashboard/lib/legal-content/privacy.ts', ('DSGVO', 'Art. 6', 'HOSTER', 'EMAIL'), ())]
    )


def test_pages_are_german():
    print("\nThe pages are in German")
    for name in ("privacy", "terms"):
        body = strip_comments(read(PAGES[name]))
        check(f"{name}: cites the applicable rules",
              "DSGVO" in body or "deutsches Recht" in body, "")


def test_support_link_is_configurable():
    """
    Two pages hard-coded the invite and ignored the variable, so setting
    it moved some links and not others.
    """
    print("\nThe support link is configurable everywhere")

    offenders = []
    for base, dirs, names in os.walk(os.path.join(DASHBOARD, "app")):
        dirs[:] = [d for d in dirs if d not in {"node_modules", ".next"}]
        for name in names:
            if not name.endswith(".tsx"):
                continue
            path = os.path.join(base, name)
            body = strip_comments(open(path, encoding="utf-8").read())
            # Per occurrence, not per file. Checking "does this file
            # mention SUPPORT_INVITE anywhere" passed a file that
            # imported it at the top and still hard-coded the link
            # further down -- which is exactly the bug being fixed.
            for line in body.splitlines():
                if "discord.gg/" not in line:
                    continue
                if "SUPPORT_INVITE" in line:
                    continue
                # The shared default lives in lib/legal.ts by design.
                offenders.append(
                    f"{os.path.relpath(path, DASHBOARD)}: {line.strip()[:60]}"
                )

    check("no page hard-codes the invite without the variable",
          not offenders, str(offenders))


# ══════════════════════════════════════════════════════════════════════
#  The privacy policy says what actually happens
# ══════════════════════════════════════════════════════════════════════


def test_privacy_content():
    print("\nThe privacy policy covers what it has to")

    body = strip_comments(read(PAGES["privacy"]))

    required = {
        "who is responsible": "Verantwortlich",
        "what is stored": "speichert",
        "how long": "lange",
        "the user's rights": "DSGVO",
        "the right to complain": "Art. 77",
        "the legal basis": "Art. 6",
        "third parties": "Wer Daten erhält",
        "the hoster": "HOSTER",
    }
    for label, needle in required.items():
        check(f"it covers {label}", needle in body, f"missing {needle!r}")

    # The specific promise that matters most to a server owner.
    check("it states there is no general message archive",
          "Ein allgemeines Archiv gibt es nicht" in body, "")
    # ...and names the one exception honestly. Checked on the substance,
    # not on the word: an "or" over two synonyms passed even when the
    # whole paragraph had been renamed away.
    prose = visible_text(read(PAGES["privacy"]))
    check("and names the logging exception",
          ("Logging" in prose or "Protokoll" in prose)
          and "gelöschte" in prose
          and "in einen Kanal auf diesem Server" in prose,
          "claiming 'we never store messages' while a logging feature "
          "exists would be the same kind of lie as the AES claim")
    check("and says who is responsible for it",
          "dafür selbst verantwortlich" in prose,
          "the admin who switches it on is the controller for that data")

    check("Discord's own policy is linked",
          "discord.com/privacy" in read(PAGES["cookies"]), "")
    check("it says data goes to the USA",
          "USA" in body and "Standardvertragsklauseln" in body,
          "a transfer to a US host needs naming under the GDPR")


def main():
    test_structure()
    test_pages_are_german()
    test_support_link_is_configurable()
    test_privacy_content()

    print(f"\n{len(failures)} failures")
    for line in failures:
        print(f"   {line}")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
