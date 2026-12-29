#!/usr/bin/env python3
"""Contract checks for the real, session-bound /konto page."""

from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]
DASH = ROOT / "dashboard"
BOT = ROOT / "bot"
failures = []


def check(name, ok):
    print(f"  {'ok  ' if ok else 'FAIL'} {name}")
    if not ok:
        failures.append(name)


page = (DASH / "app/konto/page.tsx").read_text(encoding="utf-8")
gate = (DASH / "components/account-login-gate.tsx").read_text(encoding="utf-8")
navigation = (DASH / "lib/auth-navigation.ts").read_text(encoding="utf-8")
overview = (DASH / "components/account-overview.tsx").read_text(encoding="utf-8")
workspace = (DASH / "components/account-workspace.tsx").read_text(encoding="utf-8")
danger = (DASH / "components/account-danger-zone.tsx").read_text(encoding="utf-8")
proxy = (DASH / "app/api/bot/[...path]/route.ts").read_text(encoding="utf-8")
api = (DASH / "lib/api.ts").read_text(encoding="utf-8")
route = (BOT / "api/routes/bot.py").read_text(encoding="utf-8")
store = (BOT / "utils/leveling_store.py").read_text(encoding="utf-8")
nav = (DASH / "components/global-navigation.tsx").read_text(encoding="utf-8")

check("account page retains a login fallback", "<AccountLoginGate />" in page and 'id="account-login-title"' in gate)
check("login returns through the success screen", "openLoginPanel" in gate and "startDashboardDiscordSignIn(destination()" in (DASH / "app/auth/login/page.tsx").read_text() and "loginCallbackUrl(destination" in (DASH / "lib/dashboard-discord-signin.ts").read_text() and "/auth/success?next=" in navigation)
check("Discord identity comes from the session", "getServerSession(authOptions)" in page and "session.user.id" in page)
check("Discord profile and guilds are fetched live", "/api/users/@me" in page and "fetchUserGuildsStrict(accessToken)" in page and "/api/v10/users/@me/guilds?with_counts=true" in (DASH / "lib/guild-auth.ts").read_text())
check("premium is loaded from the real premium endpoint", "api.getMyPremium(userId)" in page)
check("leveling totals come from the bot API", "api.getMyAccountStats(userId)" in page and "/bot/account/${userId}" in api)
check("the bot aggregates real leveling rows", "SUM(xp)" in store and "SUM(messages)" in store and "MAX(xp)" in store)
check("the backend exposes the account aggregate", '@router.get("/account/{user_id}"' in route)
check("the proxy binds account data to the session id", 'rest[1] !== session.user.id' in proxy and "Only your own account" in proxy)
check("servers, dashboard, Premium, support and sign-out stay reachable", overview.count('href="/dashboard/guilds"') == 2 and all(term in workspace for term in ('"premium"', '"support"', "signOut(")))
check("deletion needs an extra dialog and the exact username", "<AccountDialog" in danger and "Konto wirklich löschen?" in danger and "typed !== username || busy) return" in danger and "disabled={typed !== username || busy}" in danger)
check("the deletion request has a ten-second undo", "Zurücknehmen" in danger and "10 Sekunden" in danger and "api.cancelErasure" in danger)
check("retained data is explained", all(word in danger for word in ("XP", "Voice-Zeit", "Servereinstellungen", "Art. 17 DSGVO", "Abs. 3", "§ 35 BDSG")))
check("the account page is reachable from navigation", 'href="/konto"' in nav and 'aria-label={copy("Mein Konto", "My account")}' in nav)
check("no reference-site demo statistics remain", "Total wealth" not in page and "Commands used" not in page and "Dragon Pearls" not in page)

print(f"\n{len(failures)} failures")
for failure in failures:
    print(f"  {failure}")
sys.exit(1 if failures else 0)
