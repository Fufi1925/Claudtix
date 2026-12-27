"use client";
import Link from "next/link";
import { CloudySettings } from "@/components/cloudy/cloudy-settings";
import { Disclosure, useAccountCopy } from "@/components/account-ui";
import { openLoginPanel } from "@/lib/login-panel";

export function AccountLoginGate() {
  const { t } = useAccountCopy();
  return (
    <main className="ct-account ct-gate" data-no-translate>
      <h1 id="account-login-title">{t("Dein CloudTIX-Konto", "Your CloudTIX account")}</h1>
      <p>{t("Melde dich an, um dein Level, Premium und deine Einstellungen zu sehen.", "Sign in to see your level, Premium and settings.")}</p>
      <button type="button" className="ct-button" data-kind="primary" onClick={() => openLoginPanel()}>{t("Mit Discord anmelden", "Sign in with Discord")}</button>
      <Link href="/" className="ct-button" data-kind="plain">{t("Zur Startseite", "Back to home")}</Link>
      <div className="ct-card"><Disclosure label={t("Cloudy anpassen", "Customize Cloudy")} detail={t("Geht auch ohne Anmeldung", "Works without signing in")}><CloudySettings /></Disclosure></div>
    </main>
  );
}
