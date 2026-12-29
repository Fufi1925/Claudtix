"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, RotateCw } from "lucide-react";
import { loginDestination, loginUrl } from "@/lib/auth-navigation";
import { recoverSession, type RecoveryState } from "@/lib/session-recovery";
import { useLanguage } from "@/lib/i18n/LanguageContext";

/** Recover the existing cookie after a transport failure; never restart consent. */
export default function SessionCheckPage() {
  const { language } = useLanguage();
  const t = (de: string, en: string) => language === "en" ? en : de;
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<RecoveryState>("checking");
  const waiting = state === "checking";
  const login = () => loginUrl(new URLSearchParams(location.search).get("next") || "/dashboard/guilds", location.origin) + "&reauth=1";
  useEffect(() => {
    const requested = new URLSearchParams(location.search).get("next");
    const target = loginDestination(requested, "/dashboard/guilds", location.origin);
    return recoverSession(target, setState, attempt > 0);
  }, [attempt]);
  const [title, message] = {
    checking: [t("Verbindung wird geprüft", "Checking the connection"),
      t("CloudTIX wartet auf die Sicherheitsprüfung. Du musst dich dafür nicht erneut anmelden.", "Waiting for the security check. You don’t need to sign in again.")],
    login: [t("Erneut anmelden", "Sign in again"),
      t("Bitte melde dich erneut mit Discord an.", "Please sign in again with Discord.")],
    denied: [t("Zugriff verweigert", "Access denied"),
      t("Du hast keinen Zugriff auf diese Seite.", "You don’t have access to this page.")],
    unavailable: [t("Verbindung unterbrochen", "Connection interrupted"),
      t("Die Prüfung konnte nicht abgeschlossen werden. Versuche es erneut oder melde dich neu an.", "The check could not finish. Retry or sign in again.")],
  }[state];
  return <main className="grid min-h-[75svh] place-items-center px-6 py-16" data-no-translate>
    <section className="w-full max-w-md rounded-3xl border border-white/10 bg-[var(--cloudtix-card)] p-8 text-center" aria-live="polite" aria-busy={waiting}>
      {waiting && <RotateCw className="mx-auto mb-6 h-7 w-7 text-zinc-400 motion-safe:animate-spin" aria-hidden="true" />}
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-4 text-sm leading-6 text-zinc-400">{message}</p>
      {state === "unavailable" && <button onClick={() => setAttempt(value => value + 1)} className="mt-6 min-h-11 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-black">{t("Erneut versuchen", "Try again")}</button>}
      {(state === "login" || state === "unavailable") && <a href={login()} className="mt-4 flex min-h-11 items-center justify-center gap-2 text-sm font-semibold underline underline-offset-4">{t("Mit Discord anmelden", "Sign in with Discord")}<ArrowRight size={16} /></a>}
      <Link href="/" className="mt-2 flex min-h-11 items-center justify-center text-sm text-zinc-400 underline underline-offset-4">{t("Zur Startseite", "Back to home")}</Link>
    </section>
  </main>;
}
