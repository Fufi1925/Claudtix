"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, RotateCw } from "lucide-react";
import { loginDestination, loginUrl } from "@/lib/auth-navigation";
import { useLanguage } from "@/lib/i18n/LanguageContext";

/** Recover the existing cookie after a transport failure; never restart consent. */
export default function SessionCheckPage() {
  const { language } = useLanguage();
  const t = (de: string, en: string) => language === "en" ? en : de;
  const [attempt, setAttempt] = useState(0);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [waiting, setWaiting] = useState(true);
  const [login, setLogin] = useState("/auth/login");
  useEffect(() => {
    const requested = location.pathname === "/auth/check"
      ? new URLSearchParams(location.search).get("next") : location.pathname + location.search;
    const target = loginDestination(requested, "/dashboard/guilds", location.origin);
    setLogin(loginUrl(target, location.origin));
    let stopped = false, inFlight = false, tries = 0, timer: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | undefined;
    setWaiting(true); setNeedsLogin(false);
    const poll = async () => {
      if (stopped || document.hidden || inFlight) return;
      inFlight = true;
      controller = new AbortController();
      try {
        const response = await fetch("/api/auth/session", { cache: "no-store", credentials: "same-origin",
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]) });
        const session = response.ok ? await response.json() : null;
        if (stopped) return;
        if (session?.user?.id && session.hasDiscordToken && !session.revoked && !session.securityUnavailable) {
          // A valid identity alone does not prove that the firewall transport
          // recovered. Probe the full gate before navigating to avoid a loop.
          const ready = await fetch("/api/session-ready", { cache: "no-store", credentials: "same-origin", redirect: "manual",
            signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]) });
          if (!stopped && ready.status === 204) { location.replace(target); return; }
        }
        if (session?.revoked || (response.ok && !session?.user?.id && tries > 0)) {
          setNeedsLogin(true); setWaiting(false); return;
        }
      } catch { /* Preserve the existing login and retry a bounded number of reads. */ }
      finally { inFlight = false; }
      if (stopped) return;
      tries++;
      if (tries < 12) timer = setTimeout(poll, Math.min(1000 * tries, 5000));
      else setWaiting(false);
    };
    const visible = () => {
      clearTimeout(timer);
      if (document.hidden) controller?.abort();
      else if (tries < 12) void poll();
    };
    void poll(); document.addEventListener("visibilitychange", visible);
    return () => { stopped = true; clearTimeout(timer); controller?.abort(); document.removeEventListener("visibilitychange", visible); };
  }, [attempt]);
  return <main className="grid min-h-[75svh] place-items-center px-6 py-16" data-no-translate>
    <section className="w-full max-w-md rounded-3xl border border-white/10 bg-[var(--cloudtix-card)] p-8 text-center" aria-live="polite" aria-busy={waiting}>
      <RotateCw className={`mx-auto mb-6 h-7 w-7 text-zinc-400 ${waiting ? "animate-spin" : ""}`} aria-hidden="true" />
      <h1 className="text-2xl font-semibold tracking-tight">{t("Anmeldung wird abgeschlossen", "Finishing your sign-in")}</h1>
      <p className="mt-4 text-sm leading-6 text-zinc-400">{needsLogin
        ? t("Deine Sitzung ist abgelaufen. Melde dich bitte erneut mit Discord an.", "Your session has expired. Please sign in with Discord again.")
        : t("Wir stellen die Verbindung wieder her. Deine Anmeldung bleibt erhalten und es geht automatisch weiter.", "We're reconnecting. Your sign-in is kept and we'll continue automatically.")}</p>
      {needsLogin ? <Link href={login} className="mt-7 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-black">{t("Mit Discord anmelden", "Sign in with Discord")}<ArrowRight size={16} /></Link>
        : !waiting && <button onClick={() => setAttempt(value => value + 1)} className="mt-7 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-black">{t("Erneut versuchen", "Try again")}</button>}
      <Link href="/" className="mt-6 block text-xs text-zinc-500 underline underline-offset-4">{t("Zur Startseite", "Back to home")}</Link>
    </section>
  </main>;
}
