"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Script from "next/script";
import Link from "next/link";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { Check, Loader2, LockKeyhole, ShieldCheck } from "lucide-react";

type Session = {
  checks: Record<string, boolean>; math_question?: string; captcha_image?: string;
  turnstile_site_key?: string; browser_binding: string; expires: number; remaining_attempts: number;
};
type Turnstile = {
  render: (container: HTMLElement, options: Record<string, unknown>) => string;
  reset: (id: string) => void; remove: (id: string) => void;
};
declare global { interface Window { turnstile?: Turnstile } }

const messages: Record<string, [string, string]> = {
  security_expired: ["Die Prüfung ist abgelaufen. Starte die Verifizierung erneut.", "This check expired. Please restart verification."],
  security_unavailable: ["Ein Prüfdienst ist gerade nicht erreichbar. Bitte versuche es erneut.", "A security service is unavailable. Please try again."],
  security_changed: ["Die Sicherheitsregeln haben sich geändert. Starte die Verifizierung erneut.", "The security requirements changed. Please restart verification."],
  security_busy: ["Die Prüfung läuft bereits. Warte kurz und lade die Seite neu.", "This check is already running. Please wait and reload."],
  math_failed: ["Die Antwort auf die Matheaufgabe stimmt noch nicht.", "The math answer is incorrect."],
  captcha_failed: ["Der Bildcode stimmt noch nicht. Bitte versuche es erneut.", "The image code is incorrect. Please try again."],
  browser_failed: ["Bitte bestätige die Browser-Prüfung erneut.", "Please complete the browser check again."],
  browser_domain_mismatch: ["Diese Website-Domain ist für die Browser-Prüfung nicht freigegeben. Das Serverteam muss die aktuelle Domain im Cloudflare-Turnstile-Widget prüfen.", "This website domain is not authorized for the browser check. The server staff need to check the current domain in the Cloudflare Turnstile widget."],
  browser_configuration: ["Die Cloudflare-Browser-Prüfung ist nicht korrekt eingerichtet. Bitte kontaktiere das Serverteam.", "The Cloudflare browser check is not configured correctly. Please contact the server staff."],
  browser_unavailable: ["Die Cloudflare-Browser-Prüfung konnte nicht geladen werden. Prüfe deine Verbindung und versuche es erneut.", "The Cloudflare browser check could not load. Check your connection and try again."],
  security_ip_unavailable: ["Die Website konnte deine Besucher-IP nicht sicher übermitteln. Es wurden keine Rollen vergeben. Bitte kontaktiere das Serverteam.", "The website could not securely forward your visitor IP. No roles were granted. Please contact the server staff."],
};

function turnstileFailure(code: string) {
  if (code === "200500") return "browser_unavailable";
  if (["110200", "400021"].includes(code)) return "browser_domain_mismatch";
  if (["110100", "110110", "400020", "400070"].includes(code)) return "browser_configuration";
  return "browser_failed";
}

export function VerifySecurity({ guildId, language: initialLanguage }: { guildId: string; language: "de" | "en" }) {
  const { language: websiteLanguage, setLanguage } = useLanguage();
  const [language, selectLanguage] = useState(initialLanguage);
  const initialized = useRef(false);
  useEffect(() => {
    if (initialized.current) selectLanguage(websiteLanguage);
    initialized.current = true;
  }, [websiteLanguage]);
  const de = language === "de";
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState("");
  const [terminal, setTerminal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [math, setMath] = useState("");
  const [captcha, setCaptcha] = useState("");
  const [browserToken, setBrowserToken] = useState("");
  const [scriptReady, setScriptReady] = useState(false);
  const [browserCode, setBrowserCode] = useState("");
  const [widgetVersion, setWidgetVersion] = useState(0);
  const browserBox = useRef<HTMLDivElement>(null);
  const widget = useRef<string | undefined>(undefined);
  const explain = (reason: string) => (messages[reason] || messages.security_unavailable)[de ? 0 : 1];

  useEffect(() => {
    const controller = new AbortController();
    setSession(null); setError(""); setTerminal(false); setBrowserToken(""); setBrowserCode("");
    fetch(`/api/verify/security?guild=${encodeURIComponent(guildId)}`, { cache: "no-store", signal: controller.signal })
      .then(async response => {
        const data = await response.json();
        if (controller.signal.aborted) return;
        if (!response.ok) { setError(data.reason || "security_unavailable"); setTerminal(response.status === 410); return; }
        setSession(data);
      }).catch(e => { if (e.name !== "AbortError") setError("security_unavailable"); });
    return () => controller.abort();
  }, [guildId]);

  useEffect(() => {
    setBrowserToken("");
    if (!scriptReady || !session?.turnstile_site_key || !browserBox.current || !window.turnstile) return;
    let active = true;
    const failed = (raw: unknown) => {
      if (!active) return;
      const code = typeof raw === "string" && /^\d{3,6}$/.test(raw) ? raw : "";
      setBrowserToken(""); setBrowserCode(code); setError(turnstileFailure(code));
    };
    let id: string;
    try { id = window.turnstile.render(browserBox.current, {
      sitekey: session.turnstile_site_key, theme: "dark", size: "compact", action: "cloudtix_verify",
      cData: session.browser_binding, language,
      callback: (value: string) => {
        if (!active) return;
        setBrowserToken(value); setBrowserCode("");
        setError(previous => previous.startsWith("browser_") ? "" : previous);
      },
      "expired-callback": () => { if (active) setBrowserToken(""); },
      "timeout-callback": () => { if (active) { setBrowserToken(""); setError("browser_failed"); } },
      "error-callback": failed,
    }); } catch { failed(""); return () => { active = false; }; }
    widget.current = id;
    return () => {
      active = false;
      try { window.turnstile?.remove(id); } catch { /* SDK may already have removed its frame. */ }
      if (widget.current === id) widget.current = undefined;
    };
  }, [scriptReady, session?.turnstile_site_key, session?.browser_binding, language, widgetVersion]);

  function retryBrowser() {
    setBrowserToken(""); setBrowserCode(""); setError("");
    if (!scriptReady || !window.turnstile) { window.location.reload(); return; }
    setWidgetVersion(version => version + 1);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !session || terminal) return;
    setBusy(true); setError(""); setBrowserCode("");
    try {
      const response = await fetch("/api/verify/security", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ guild_id: guildId, language, math_answer: math, captcha_answer: captcha, browser_token: browserToken }),
      });
      const data = await response.json();
      if (data.redirect) { window.location.assign(data.redirect); return; }
      setError(data.reason || "security_unavailable");
      if (response.status === 410) setTerminal(true);
      if (typeof data.remaining_attempts === "number") setSession(s => s && ({ ...s, remaining_attempts: data.remaining_attempts }));
    } catch { setError("security_unavailable"); }
    finally {
      setBusy(false); setBrowserToken("");
      if (widget.current) {
        try { window.turnstile?.reset(widget.current); }
        catch { setWidgetVersion(version => version + 1); }
      }
    }
  }

  const input = "mt-2 min-h-12 w-full rounded-xl border border-white/15 bg-black/30 px-4 text-base text-white outline-none focus:border-emerald-300/60 focus:ring-2 focus:ring-emerald-300/15";
  return <main data-no-translate className="min-h-screen px-4 py-8 text-white sm:py-14">
    {session?.turnstile_site_key && <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="afterInteractive" onReady={() => setScriptReady(true)} onError={() => { setBrowserToken(""); setError("browser_unavailable"); }} />}
    <div className="mx-auto max-w-xl">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
      <Link href="/" className="inline-flex items-center gap-3 text-lg font-semibold"><ShieldCheck className="h-6 w-6 text-emerald-300" />CloudTIX</Link>
      <div role="group" aria-label={de ? "Sprache" : "Language"} className="flex rounded-xl border border-white/15 p-1">
        {(["de", "en"] as const).map(lang => <button key={lang} type="button" aria-pressed={language === lang} onClick={() => { selectLanguage(lang); setLanguage(lang); setBrowserToken(""); }} className={`rounded-lg px-3 py-2 text-sm ${language === lang ? "bg-white/10 text-white" : "text-slate-400"}`}>{lang === "de" ? "Deutsch" : "English"}</button>)}
      </div>
      </header>
      <section className="overflow-hidden rounded-3xl border border-white/10 bg-[#101113] shadow-2xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/verify-cloudtix-v2.gif" alt={de ? "CloudTIX-Verifizierung" : "CloudTIX verification"} className="aspect-[25/8] w-full object-contain" />
        <div className="p-6 sm:p-8">
          <ol aria-label={de ? "Fortschritt" : "Progress"} className="mb-6 flex flex-wrap items-center gap-3 text-xs text-slate-400">
            <li className="flex items-center gap-1 text-emerald-300"><Check className="h-4 w-4" />Discord</li>
            <li aria-current="step" className="rounded-full border border-emerald-300/30 px-3 py-1 text-white">2 · {de ? "Sicherheit" : "Security"}</li>
            <li>3 · {de ? "Serverzugang" : "Server access"}</li>
          </ol>
          <h1 className="text-2xl font-semibold">{de ? "Noch ein Sicherheitscheck." : "One more security check."}</h1>
          <p className="mt-3 text-sm leading-6 text-slate-400">{de ? "Discord ist autorisiert. Erledige die vom Serverteam aktivierten Prüfungen, bevor deine Rollen vergeben werden." : "Discord is authorized. Complete the checks enabled by this server before your roles are assigned."}</p>
          <p className="mt-3 text-xs leading-5 text-slate-500">{de ? "Die Sitzung gilt 10 Minuten. Es gibt maximal 5 Versuche." : "This session lasts 10 minutes, with a maximum of 5 attempts."}</p>
          {error && <div role="alert" className="mt-5 rounded-xl border border-amber-300/20 bg-amber-300/5 p-3 text-sm text-amber-200"><p>{explain(error)}</p>{browserCode && <p className="mt-2 text-xs">Cloudflare: {browserCode}</p>}{["browser_failed", "browser_unavailable"].includes(error) && session?.checks.security_browser && <button type="button" onClick={retryBrowser} className="mt-3 min-h-10 rounded-lg border border-white/20 px-3 text-sm text-white">{de ? "Browser-Prüfung erneut laden" : "Reload browser check"}</button>}</div>}
          {!session && !error && <p role="status" className="mt-6 flex items-center gap-2 text-sm text-slate-400"><Loader2 className="h-4 w-4 animate-spin" />{de ? "Prüfungen werden geladen …" : "Loading checks…"}</p>}
          {session && !terminal && <form onSubmit={submit} className="mt-6 space-y-6">
            {session.checks.security_math && <label className="block text-sm font-medium">{de ? "Matheaufgabe" : "Math question"}: {session.math_question} = ?
              <input aria-label={de ? "Antwort auf die Matheaufgabe" : "Math answer"} value={math} onChange={e => setMath(e.target.value)} required maxLength={8} inputMode="numeric" autoComplete="off" className={input} />
            </label>}
            {session.checks.security_captcha && <div>
              <label htmlFor="verify-captcha" className="text-sm font-medium">{de ? "Code aus dem Bild eingeben" : "Enter the code from the image"}</label>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={session.captcha_image} alt={de ? "CAPTCHA-Sicherheitscode" : "CAPTCHA security code"} className="mt-3 h-[100px] max-w-full rounded-xl border border-white/10 object-contain" />
              <input id="verify-captcha" value={captcha} onChange={e => setCaptcha(e.target.value)} required maxLength={8} autoComplete="off" autoCapitalize="characters" spellCheck={false} className={input} />
            </div>}
            {session.checks.security_browser && <div><p className="mb-3 text-sm font-medium">{de ? "Browser-Prüfung mit Cloudflare Turnstile" : "Browser check with Cloudflare Turnstile"}</p><div ref={browserBox} className="min-h-16 overflow-x-auto" /></div>}
            {session.checks.security_anti_vpn && <div className="rounded-xl border border-white/10 p-4 text-sm text-slate-400"><p className="font-medium text-white">{de ? "VPN-/Proxy-Prüfung" : "VPN / proxy check"}</p><p className="mt-2">{de ? "Beim Abschließen wird deine IP-Adresse über ProxyCheck auf VPN und Proxy geprüft. Schalte VPN/Proxy aus, falls der Server sie nicht erlaubt." : "When you continue, ProxyCheck checks your IP address for VPN / proxy use. Disable your VPN or proxy if this server does not allow it."}</p></div>}
            <button type="submit" disabled={busy || (session.checks.security_browser && !browserToken)} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 font-semibold text-black disabled:opacity-40">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}{de ? "Prüfen und verifizieren" : "Check and verify"}</button>
            <p className="text-center text-xs text-slate-500">{de ? `${session.remaining_attempts} ${session.remaining_attempts === 1 ? "Versuch übrig" : "Versuche übrig"}` : `${session.remaining_attempts} ${session.remaining_attempts === 1 ? "attempt remaining" : "attempts remaining"}`}</p>
          </form>}
          {(terminal || (!session && error)) && <a className="mt-6 inline-flex min-h-12 items-center rounded-xl border border-white/15 px-4 text-sm" href={`/api/verify/start?guild=${encodeURIComponent(guildId)}&lang=${language}`}>{de ? "Verifizierung erneut starten" : "Restart verification"}</a>}
          <footer className="mt-7 border-t border-white/10 pt-5 text-xs leading-5 text-slate-500"><p className="flex items-center gap-2"><LockKeyhole className="h-4 w-4" />{de ? "Keine Rollen vor bestandener Prüfung." : "No roles are granted before all checks pass."}</p><Link href="/privacy" className="mt-2 inline-block underline">{de ? "Datenschutz und Prüfdienste" : "Privacy and security services"}</Link></footer>
        </div>
      </section>
    </div>
  </main>;
}
