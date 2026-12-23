"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Script from "next/script";
import Link from "next/link";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { VerifyFrame } from "./verify-frame";
import { Calculator, ScanText, Globe, Network, Loader2, LockKeyhole, ShieldCheck } from "lucide-react";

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

  useEffect(() => {
    const field = error === "math_failed" ? "verify-math" : error === "captcha_failed" ? "verify-captcha" : null;
    if (field) document.getElementById(field)?.focus();
  }, [error, busy]);

  const attempts = session?.remaining_attempts ?? 0;
  const blocked = terminal || (!session && !!error);
  return <VerifyFrame language={language} state={blocked ? "error" : "check"}
    change={lang => { selectLanguage(lang); setLanguage(lang); setBrowserToken(""); }}
    title={blocked ? (de ? "Prüfung unterbrochen" : "Check interrupted") : (de ? "Sicherheitscheck" : "Security check")}
    description={blocked ? (de ? "Dein Serverzugang wurde noch nicht bestätigt." : "Your server access hasn’t been confirmed.")
      : de ? "Discord ist verbunden. Schließe die folgenden Prüfungen innerhalb von 10 Minuten ab."
      : "Discord is connected. Complete these checks within 10 minutes."}>
    {session?.turnstile_site_key && <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="afterInteractive" onReady={() => setScriptReady(true)} onError={() => { setBrowserToken(""); setError("browser_unavailable"); }} />}
    {error && <div className="vx-alert" id="vx-error" role="alert">
      <p>{explain(error)}</p>
      {browserCode && <small>Cloudflare · {browserCode}</small>}
      {["browser_failed", "browser_unavailable"].includes(error) && session?.checks.security_browser &&
        <button type="button" onClick={retryBrowser}>{de ? "Browser-Prüfung erneut laden" : "Reload browser check"}</button>}
    </div>}
    {!session && !error && <p role="status" className="vx-loading"><Loader2 size={18}/>{de ? "Prüfungen werden geladen …" : "Loading checks…"}</p>}
    {session && !terminal && <form onSubmit={submit} aria-busy={busy}>
      <div className="vx-group">
        {session.checks.security_math && <div>
          <label htmlFor="verify-math"><Calculator size={18}/>{de ? "Matheaufgabe" : "Math question"}</label>
          <div className="vx-math"><strong id="vx-question">{session.math_question} =</strong>
            <input id="verify-math" aria-describedby={error === "math_failed" ? "vx-question vx-error" : "vx-question"}
              aria-invalid={error === "math_failed"} value={math} onChange={e => setMath(e.target.value)}
              placeholder="?" required maxLength={8} inputMode="numeric" autoComplete="off" />
          </div>
        </div>}
        {session.checks.security_captcha && <div>
          <label htmlFor="verify-captcha"><ScanText size={18}/>{de ? "Bildcode eingeben" : "Enter the image code"}</label>
          <div className="vx-captcha">
            <img src={session.captcha_image} alt={de ? "CAPTCHA-Sicherheitscode" : "CAPTCHA security code"} />
            <input id="verify-captcha" value={captcha} onChange={e => setCaptcha(e.target.value)}
              aria-invalid={error === "captcha_failed"} aria-describedby={error === "captcha_failed" ? "vx-error" : undefined}
              required maxLength={8} placeholder={de ? "Bildcode" : "Image code"} autoComplete="off" autoCapitalize="characters" spellCheck={false} />
          </div>
        </div>}
        {session.checks.security_browser && <div>
          <h2><Globe size={18}/>{de ? "Browser-Prüfung" : "Browser check"} · Cloudflare Turnstile</h2>
          <div ref={browserBox} className="vx-widget" />
        </div>}
        {session.checks.security_anti_vpn && <div>
          <h2><Network size={18}/>{de ? "VPN- und Proxy-Prüfung" : "VPN and proxy check"}</h2>
          <p>{de ? "Beim Fortfahren prüft ProxyCheck deine IP-Adresse auf VPN- und Proxy-Nutzung." : "When you continue, ProxyCheck checks your IP address for VPN and proxy use."}</p>
        </div>}
      </div>
      <button className="vx-primary" type="submit" disabled={busy || (session.checks.security_browser && !browserToken)}>
        {busy ? <Loader2 size={18}/> : <ShieldCheck size={18}/>}
        {busy ? (de ? "Prüfung läuft …" : "Checking…") : (de ? "Verifizierung abschließen" : "Complete verification")}
      </button>
      <small role="status">{attempts} {de ? attempts === 1 ? "Versuch übrig" : "Versuche übrig" : attempts === 1 ? "attempt left" : "attempts left"}</small>
    </form>}
    {blocked && <a className="vx-primary" href={`/api/verify/start?guild=${encodeURIComponent(guildId)}&lang=${language}`}>{de ? "Verifizierung erneut starten" : "Restart verification"}</a>}
    <footer><p><LockKeyhole size={15}/>{de ? "Rollen erhältst du erst nach bestandener Prüfung." : "Roles are assigned only after you pass all checks."}</p>
      <Link href="/privacy">{de ? "Datenschutz und Prüfdienste" : "Privacy and security services"}</Link>
    </footer>
  </VerifyFrame>;
}
