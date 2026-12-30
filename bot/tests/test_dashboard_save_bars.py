#!/usr/bin/env python3
"""
Every guild tab has to have a save bar, and it has to be wired up.

This is a static check over the dashboard sources rather than a
behavioural one -- there is no Node in the test run -- but the four
things it pins down are exactly the ones that went wrong by hand:

  * A tab that edits a draft but has no bar. The change then lives in
    React state until you navigate away, and it is gone with no word.
  * A bar that is rendered but whose `useSaveGuard` was forgotten, so
    leaving is not refused after all.
  * A guard whose bar id does not match the bar's `id`, so the refusal
    scrolls to nothing and the shake never shows.
  * A save bar inside a `{dirty && ...}` wrapper *and* with its own
    `count` check, which used to double up and render an empty bar.

Run:  python3 tests/test_dashboard_save_bars.py
"""

import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
# Repo-Wurzel = zwei Ebenen ueber bot/tests. Der Ordner heisst auf
# GitHub anders als lokal, deshalb darf hier kein Ordnername stehen.
DASH = os.path.join(os.path.dirname(os.path.dirname(HERE)), "dashboard")

failures: list[str] = []


def check(name, ok, extra=""):
    if ok:
        print(f"  ok   {name}")
    else:
        print(f"  FAIL {name} {extra}")
        failures.append(f"{name} {extra}")


def read(path):
    with open(path, encoding="utf-8") as handle:
        return handle.read()


# Tabs whose page is a list of actions with no draft state: nothing is
# ever "unsaved", so a save bar would never appear.
# These newer action-driven pages persist immediately or have their own
# focused form suites; their shared draft guards are still scanned below.
NO_DRAFT = {
    # Focused explicit-save forms plus immediate workflow actions. Covered
    # by their own dashboard suites; do not add a second global save bar.
    "absences", "partnerships", "rp-assistant",
    # These forms use SettingsFormActions with a shared guard, checked below.
    "case-menu", "discord-control", "nicknames",
    "beta-ticket-ki",  # shared StickySaveBar and useSaveGuard; tools/check_support_ai_dashboard.cjs saves a draft
    "transfer",      # ownership transfer requires its own confirmation
    "voice-stats",   # statistics view
    "setup",  # shared StickySaveBar and useSaveGuard scanned below; browser suite exercises drafts
    "activity-check", "ai", "ai-chat", "appeals", "custom-bot", "custom-commands",
    "dashboard-access", "help", "owner-operations", "premium", "review",
    "server-stats", "shifts", "todo",
    "backup",        # ein Knopf; Wiederherstellen fragt in einem Fenster
    "invites",       # read-only statistics
    "giveaways",     # a dialog per giveaway, saved on confirm
    "compose",       # one-shot send
    "emergency",     # buttons that act immediately
    "admin-dashboard",
    "noprefix",      # add/remove entries, each its own request
    "reactionroles", # add/remove entries, each its own request
    "vanityroles",   # add/remove entries, each its own request
    "autoresponder", # add/remove entries, each its own request
    "notify",        # add/remove entries
    "sticky",        # add/remove entries
    "customroles",   # add/remove entries plus its own bar in voice-panels
    "j2c",
    "invcrole",
    "booster",
    "nightmode",
    "jail",
    "counting",
    "tickets",       # dialogs with an explicit save
    # Bewerbungen: Panel-Felder sichern beim Verlassen, Kategorien
    # haben einen eigenen Speichern-Knopf, Entscheidungen sind je
    # ein ausdruecklicher Klick. Eine Leiste haette nichts zu tun.
    "applications",
    "anonchat",      # a bar per channel card
    # Music saves on the spot: every switch, the channel and the
    # playlists are each their own request. A bar would sit there with
    # nothing to save -- the slider is the one place where a draft
    # exists, and it commits on release.
    "music",
    # Die Vorlagen-Reiter kennen keinen Entwurf: hochladen und
    # anwenden sind je ein einzelner, ausdruecklicher Knopf. Eine
    # Speicherleiste haette nichts zu speichern.
    "template-upload",
    "templates",
    # Die Teamliste sichert sofort: jeder Schalter, jede Gruppe und
    # jedes Textfeld sind eine eigene Anfrage. Eine Speicherleiste
    # haette nichts zu speichern -- und waere irrefuehrend, weil die
    # Aenderung ja schon beim Bot ist.
    "teamlist",
    # Team-Update sichert sofort: jeder Schalter, jeder Kanal und jede
    # Rolle sind eine eigene Anfrage. Nur die Vorlagen haben einen
    # eigenen Speichern-Knopf direkt darunter -- bei einem
    # mehrzeiligen Text waere eine Anfrage pro Tastendruck unsinnig.
    "teamupdate",
    "leveling",
    "verification",
    "automod",
    "welcome",
    # Der Abschied speichert sofort: jeder Schalter und jedes Feld
    # sind eine eigene Anfrage. Eine Speicherleiste haette nichts
    # zu speichern.
    "leave",
    "settings",
    "joindm",
    "logging",
    "antinuke",
    "autorole",
    "nickname",
    "tracking",
    "autoreact",     # StickySaveBar/guard pair checked in test_every_panel
    # Speedrun speichert nichts, das man später wiederfinden müsste: die
    # Auswahl gilt für genau einen Durchlauf und wird beim Start
    # mitgeschickt. Eine Speicherleiste würde behaupten, es gäbe einen
    # Entwurf, den man verlieren kann.
    "speedrun",
    # One AnimatedSaveBar covers the waiting room's six sections.
    # Its guard and the actual save flow have separate checks.
    "supportqueue",
    # Der Honeypot ebenso: ein Speichern-Knopf am Ende der Seite. Das
    # Ein- und Ausschalten wirkt ohnehin sofort und ist kein Entwurf --
    # eine Leiste "ungespeicherte Aenderungen" waere dort schlicht
    # falsch.
    "honeypot",
    # Bot-Logs speichert sofort: eine Auswahl im Aufklappmenue geht
    # direkt an den Server. Es gibt keinen Zwischenstand, den man
    # verlieren koennte -- eine Leiste "ungespeicherte Aenderungen"
    # haette dort nichts anzuzeigen.
    "botlogs",
    # Der Design-Reiter hat einen eigenen Speichern-Knopf direkt unter
    # den drei Feldern. Eine eingeblendete Leiste waere ein zweiter
    # Knopf fuer dieselbe Sache -- und ohne Premium gibt es ohnehin
    # nichts zu speichern.
    "design",
}


def test_shared_module():
    print("\nThe shared module")

    path = os.path.join(DASH, "components/dashboard/save-bar.tsx")
    check("save-bar.tsx exists", os.path.exists(path))
    if not os.path.exists(path):
        return
    src = read(path)

    for name in ("StickySaveBar", "useUnsavedGuard", "useSaveGuard", "usePanel",
                 "useDraft", "Loading"):
        check(f"it exports {name}", f"export function {name}" in src)

    # The guard is what makes the bar more than decoration.
    check("the guard catches clicks in the capture phase",
          'document.addEventListener("click", onClick, true)' in src,
          "without capture, Next's Link has already routed")
    check("the guard also covers a reload",
          'window.addEventListener("beforeunload"' in src)
    check("external links are let through",
          "startsWith(window.location.origin)" in src)
    check("a link to the same page is let through",
          "href === window.location.pathname" in src)
    check("the bar keeps save confirmation visible, then hides accessibly",
          "const visible = count > 0 || feedback.saved" in src
          and "useMotionPresence(visible)" in src
          and "aria-hidden={!visible}" in src and "node.inert = !visible" in src)
    check("the listeners are removed again",
          src.count("removeEventListener") == src.count("addEventListener") == 3, str(src.count("removeEventListener")))


def test_every_panel():
    print("\nPanels")

    folder = os.path.join(DASH, "components/dashboard")
    pages = os.path.join(DASH, "app/dashboard/guild/[guildId]")

    files = [os.path.join(folder, f) for f in sorted(os.listdir(folder))
             if f.endswith(".tsx")]
    for entry in sorted(os.listdir(pages)):
        page = os.path.join(pages, entry, "page.tsx")
        if os.path.isfile(page):
            files.append(page)

    for path in files:
        src = read(path)
        name = os.path.relpath(path, DASH)
        if "StickySaveBar" not in src:
            continue
        # save-bar.tsx defines it; it is not a consumer.
        if path.endswith("save-bar.tsx"):
            continue

        check(f"{name}: imports the bar from the shared module",
              any(f'from "{module}"' in src for module in
                  ('@/components/dashboard/save-bar', './save-bar')))

        # Every rendered bar needs an id, and every id needs a guard
        # pointing at it -- otherwise the refusal has nothing to scroll
        # to and the user sees nothing happen at all.
        bar_ids = re.findall(r'<StickySaveBar\b[^<>]*?\bid=(?:"([^"]+)"|\{`([^`]+)`\})', src)
        bar_ids = [literal or template for literal, template in bar_ids]
        rendered = src.count("<StickySaveBar")
        check(f"{name}: every rendered bar carries an id",
              len(bar_ids) == rendered, f"{len(bar_ids)} ids for {rendered} bars")

        guard_ids = re.findall(r'useSaveGuard\([^,]+,\s*[`"]([^`"]+)[`"]\)', src)
        for bar_id in bar_ids:
            check(f"{name}: the guard for {bar_id} matches the bar",
                  bar_id in guard_ids, str(guard_ids))

        check(f"{name}: every bar has a discard",
              src.count("onDiscard=") >= rendered)
        check(f"{name}: every bar has a save",
              src.count("onSave=") >= rendered)
        check(f"{name}: the shake is passed through",
              src.count("shake={") >= rendered,
              "without it the refusal is invisible")

        # A bar inside `{dirty && ...}` on top of its own count check
        # renders nothing but still takes up the sticky slot.
        check(f"{name}: the bar is not double-gated",
              "{dirty && (\n        <StickySaveBar" not in src)


def test_admin_area():
    """
    The admin area has its own tabs, and two of them hold a draft.

    Bot Config is a long list of text fields whose only save button was
    in the header, four screens up. The dashboard notice in the System
    tab was worse: a 30-second poll called setNotification() with the
    server's value, so a longer notice had the text pulled out from
    under the cursor while it was being typed.
    """
    print("\nAdmin area")

    admin = os.path.join(DASH, "components/dashboard/admin-content.tsx")
    src = read(admin)

    check("the admin page has a rendered save bar for the notice",
          "<StickySaveBar" in src and 'id="admin-notice-save-bar"' in src)
    check("the notice save bar has a guard",
          'useSaveGuard(noticeDirty, "admin-notice-save-bar")' in src)
    # The poll must not overwrite an edit in progress.
    check("the 30-second poll leaves an edit in progress alone",
          "setNotification((current) =>" in src,
          "a bare setNotification() call clobbers what is being typed")
    check("and it remembers what the server last sent",
          "savedNotification.current" in src)

    settings = os.path.join(DASH, "components/dashboard/bot-settings-panel.tsx")
    src = read(settings)
    # Both halves: the guard *and* the rendered bar. Checking only for
    # the id string passed even after the whole <StickySaveBar> element
    # was deleted, because the useSaveGuard call still mentioned it.
    check("bot settings has a rendered save bar",
          "<StickySaveBar" in src and 'id="botsettings-save-bar"' in src)
    check("bot settings has the matching guard",
          'useSaveGuard(changed.length, "botsettings-save-bar")' in src)
    check("bot settings counts the changed fields, not just yes/no",
          "const changed = settings.filter(" in src)

    flags = os.path.join(DASH, "components/dashboard/feature-flags-panel.tsx")
    src = read(flags)
    # Not a save bar -- this one saves per switch on purpose -- but the
    # slider was lying about its own value.
    check("the rollout slider is controlled, so its number keeps up",
          "value={rolloutDraft[flag.key] ?? flag.rollout_percent}" in src,
          "defaultValue leaves the label showing the old percentage")
    check("the rollout slider can be moved with the keyboard",
          "onKeyUp=" in src,
          "mouse-up only means arrow keys set nothing")


def test_buttons_that_leave():
    from dashboard_contracts import assert_contracts
    assert_contracts(
        [('dashboard/components/dashboard/giveaway-detail.tsx', ('guard.refuse()', 'onBack'), ()),
         ('dashboard/components/dashboard/ticket-workspace.tsx',
          ('useSaveGuard(dirty', 'safeNavigate', 'setDraft'),
          ())]
    )


def test_dialogs_with_text_fields():
    from dashboard_contracts import assert_contracts
    assert_contracts([
        ('dashboard/components/dashboard/settings-form-actions.tsx',
         ('useUnsavedGuard(dirty', 'onClick={onDiscard}', 'hint.current?.focus('),
         ('window.confirm(', 'localizedConfirm(')),
        *[(f'dashboard/components/dashboard/{panel}-panel.tsx',
           ('<SettingsFormActions', 'dirty={dirty}', 'onDiscard='),
           ('window.confirm(', 'localizedConfirm('))
          for panel in ('case-menu', 'nicknames', 'discord-control', 'claudex')],
    ])
    assert_contracts(
        [('dashboard/components/dashboard/servers-panel.tsx',
          ('closeLeaveDialog',
           'closeRoleDialog',
           'await confirm({',
           'setLeaveReason("")',
           'setNewRoleName("")'),
          ()),
         ('dashboard/components/dashboard/ticket-workspace.tsx',
          ('useSaveGuard', 'useDashboardConfirmation()', '!await ask({', 'Ungespeicherte Ticket-Änderungen verwerfen?'),
          ('localizedConfirm(', 'window.confirm(')),
         ('dashboard/components/dashboard/support-queue-panel.tsx',
          ('useUnsavedGuard(dirty', '<AnimatedSaveBar', 'useDashboardConfirmation()'),
          ('localizedConfirm(', 'window.confirm('))]
    )


def test_shared_fields():
    from dashboard_contracts import assert_contracts
    assert_contracts(
        [('dashboard/components/dashboard/servers-panel.tsx',
          ('leaveTarget', 'leaveReason', 'newRoleName'),
          ()),
         ('dashboard/components/account-danger-zone.tsx',
          ('typed !== username', 'Konto wirklich löschen?', 'Zurücknehmen'),
          ())]
    )


def test_no_tab_was_missed():
    """
    Every tab that keeps an edit in local state needs a bar somewhere.

    The list above is the exception list, and it has to stay honest:
    an entry for a tab that no longer exists means the list is stale.
    """
    print("\nCoverage")

    pages = os.path.join(DASH, "app/dashboard/guild/[guildId]")
    tabs = sorted(
        entry for entry in os.listdir(pages)
        if os.path.isdir(os.path.join(pages, entry))
    )

    stale = [name for name in NO_DRAFT if name not in tabs]
    check("the exception list has no entry for a tab that is gone",
          not stale, str(stale))

    unknown = [t for t in tabs if t not in NO_DRAFT]
    check("every tab is either covered or listed as needing no bar",
          not unknown, str(unknown))


def test_old_bars_are_gone():
    """
    The near-identical local copies each panel used to carry.

    Three of them existed with slightly different wording and none of
    them stopped a navigation. Leaving one behind means that tab quietly
    keeps the old behaviour.
    """
    print("\nNo leftovers")

    folder = os.path.join(DASH, "components/dashboard")
    for entry in sorted(os.listdir(folder)):
        if not entry.endswith(".tsx") or entry == "save-bar.tsx":
            continue
        src = read(os.path.join(folder, entry))
        check(f"{entry}: no local SaveBar definition",
              "function SaveBar(" not in src
              and "function StickySaveBar(" not in src)
        check(f"{entry}: no local unsaved guard",
              "function useUnsavedGuard(" not in src)


def main():
    check("the dashboard folder was found", os.path.isdir(DASH), DASH)
    if not os.path.isdir(DASH):
        return 1

    test_shared_module()
    test_every_panel()
    test_admin_area()
    test_buttons_that_leave()
    test_dialogs_with_text_fields()
    test_shared_fields()
    test_no_tab_was_missed()
    test_old_bars_are_gone()

    print(f"\n{len(failures)} failures")
    for line in failures:
        print(f"   {line}")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
