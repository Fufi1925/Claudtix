"use client";

import { VerifyFrame } from "./verify-frame";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Ban, RefreshCw, LockKeyhole, ArrowUpRight } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import type { Language } from "@/lib/i18n/translations";
import type { VerifyResult as Outcome } from "@/lib/verification-oauth";

export const verificationCopy = {
  de: {
    label: "Discord-Verifizierung", successTitle: "Du bist verifiziert!", deniedTitle: "Verifizierung abgelehnt", errorTitle: "Verifizierung nicht abgeschlossen",
    successText: "Dein Konto wurde geprüft. Deine Serverrollen wurden erfolgreich vergeben.",
    deniedText: "Du erfüllst die Verifizierungsanforderungen dieses Servers nicht. Wende dich an das Serverteam, wenn du Hilfe benötigst.",
    errorText: "Die sichere Discord-Prüfung konnte nicht abgeschlossen werden. Starte sie erneut oder wende dich an das Serverteam.",
    invalid: "Dieser Ergebnislink ist ungültig oder abgelaufen. Starte die Verifizierung erneut über das Discord-Panel.",
    server: "Dein Server", roles: "Vergebene Rollen", blocked: "Eingeschränkte Server", next: "Deine nächsten Schritte",
    successNext: "Öffne deinen Server in Discord. Die freigeschalteten Kanäle hängen von deinen Rollen ab.",
    deniedNext: "Wende dich an das Serverteam, wenn du Hilfe mit den Anforderungen benötigst.",
    errorNext: "Du kannst die Prüfung erneut starten. Es werden dadurch keine zusätzlichen Rechte angefordert.",
    discord: "Zurück zu Discord", retry: "Erneut mit Discord prüfen", home: "Zur Website", privacy: "Datenschutz", secure: "Sicher mit Discord OAuth2",
    privacyText: "Die Prüfung nutzt die von dir freigegebenen Discord-Daten. Access-Tokens werden nicht dauerhaft gespeichert. Für eine aktive Server-Blacklist oder ausdrücklich aktivierten User Pull bleibt eine verschlüsselte, widerrufbare Refresh-Freigabe erhalten. Eine spätere Blacklist-Mitgliedschaft entfernt die Verifizierungsrollen. Weitere gespeicherte OAuth-Daten sind in der Datenschutzerklärung beschrieben.",
    reasons: {
      server_blacklist: "Du bist Mitglied auf einem Server, den das Team für die Verifizierung gesperrt hat.",
      not_a_member: "Du bist auf diesem Discord-Server kein Mitglied. Tritt ihm bei, bevor du dich verifizierst.",
      account_too_young: "Dein Discord-Konto erfüllt das vom Serverteam eingestellte Mindestalter noch nicht.",
      vpn_detected: "Die VPN-/Proxy-Prüfung hat deine Verbindung abgelehnt. Deaktiviere VPN oder Proxy und starte die Verifizierung erneut.",
      security_unavailable: "Ein aktivierter Sicherheitsdienst ist momentan nicht verfügbar. Es wurden keine Rollen vergeben.",
      browser_domain_mismatch: "Die Website-Domain passt nicht zur Cloudflare-Browser-Prüfung. Bitte kontaktiere das Serverteam.",
      browser_configuration: "Die Cloudflare-Browser-Prüfung ist nicht korrekt eingerichtet. Bitte kontaktiere das Serverteam.",
      security_ip_unavailable: "Die Website konnte deine Besucher-IP nicht sicher übermitteln. Bitte kontaktiere das Serverteam.",
      security_expired: "Die Sicherheitsprüfung ist abgelaufen oder wurde bereits verwendet. Starte die Verifizierung erneut.",
      security_changed: "Die Sicherheitsregeln oder deine Verbindung haben sich geändert. Starte die Verifizierung erneut.",
      security_rate_limited: "Zu viele neue Prüfungen. Bitte warte bis zu zehn Minuten und starte dann erneut.",
      security_busy: "Die Sicherheitsprüfung läuft bereits. Warte kurz, bevor du neu startest.",
      math_failed: "Die Matheaufgabe wurde nicht bestanden. Starte die Verifizierung erneut.",
      captcha_failed: "Das CAPTCHA wurde nicht bestanden. Starte die Verifizierung erneut.",
      browser_failed: "Die Browser-Prüfung wurde nicht bestanden. Starte die Verifizierung erneut.",
      not_configured: "Die Verifizierung ist auf diesem Server noch nicht vollständig eingerichtet.",
      role_unavailable: "CloudTIX kann die Verifiziert-Rolle aktuell nicht vergeben. Das Serverteam muss Rollen-Hierarchie und Bot-Berechtigungen prüfen.",
      blacklist_monitor_unavailable: "Die laufende Server-Blacklist-Prüfung konnte nicht eingerichtet werden. Versuche es später erneut oder kontaktiere das Serverteam.",
      oauth_token_failed: "Discord hat den Anmeldecode nicht akzeptiert. Starte die Prüfung bitte erneut.",
      oauth_identity_failed: "Discord konnte Identität oder Servermitgliedschaften vorübergehend nicht bereitstellen.",
      verification_failed: "Die Verbindung zur Verifizierung ist vorübergehend fehlgeschlagen. Starte die Prüfung bitte erneut.",
      oauth_cancelled: "Die Verifizierung wurde abgebrochen. Du kannst sie jederzeit erneut starten.",
      oauth_unavailable: "Die Discord-Verifizierung ist gerade nicht verfügbar. Bitte versuche es später erneut.",
    } as Record<string, string>,
  },
  en: {
    label: "Discord verification", successTitle: "You're verified!", deniedTitle: "Verification declined", errorTitle: "Verification incomplete",
    successText: "Your account was checked. Your server roles were assigned successfully.",
    deniedText: "You do not meet this server's verification requirements. Contact the server staff if you need help.",
    errorText: "The secure Discord check could not be completed. Try again or contact the server staff.",
    invalid: "This result link is invalid or has expired. Start verification again from the Discord panel.",
    server: "Your server", roles: "Assigned roles", blocked: "Restricted servers", next: "Your next steps",
    successNext: "Open your server in Discord. Your roles determine which channels you can access.",
    deniedNext: "Contact the server staff if you need help with the requirements.",
    errorNext: "You can restart the check. This does not request any additional permissions.",
    discord: "Return to Discord", retry: "Verify with Discord again", home: "Visit website", privacy: "Privacy", secure: "Secured with Discord OAuth2",
    privacyText: "Verification uses the Discord data you authorize. Access tokens are not persisted. An active server blacklist or explicitly enabled User Pull retains an encrypted, revocable refresh grant. Joining a restricted server later removes verification roles. Other retained OAuth data are described in the privacy policy.",
    reasons: {
      server_blacklist: "You belong to a server that this team has restricted for verification.",
      not_a_member: "You aren’t a member of this Discord server. Join it before verifying.",
      account_too_young: "Your Discord account does not yet meet this server's minimum account age.",
      vpn_detected: "Your connection was rejected by the VPN / proxy check. Disable your VPN or proxy and restart verification.",
      security_unavailable: "An enabled security service is unavailable. No roles were granted.",
      browser_domain_mismatch: "The website domain does not match the Cloudflare browser check. Please contact the server staff.",
      browser_configuration: "The Cloudflare browser check is not configured correctly. Please contact the server staff.",
      security_ip_unavailable: "The website could not securely forward your visitor IP. Please contact the server staff.",
      security_expired: "The security session expired or has already been used. Please restart verification.",
      security_changed: "The security requirements or your connection changed. Please restart verification.",
      security_rate_limited: "Too many new checks. Please wait up to ten minutes before trying again.",
      security_busy: "The security check is already running. Please wait before restarting.",
      math_failed: "The math check was not passed. Please restart verification.",
      captcha_failed: "The CAPTCHA was not passed. Please restart verification.",
      browser_failed: "The browser check was not passed. Please restart verification.",
      not_configured: "Verification has not been fully configured on this server yet.",
      role_unavailable: "CloudTIX cannot assign the verified role right now. The server staff need to check the role hierarchy and bot permissions.",
      blacklist_monitor_unavailable: "Ongoing server blacklist checks could not be set up. Try again later or contact the server staff.",
      oauth_token_failed: "Discord did not accept the authorization code. Please start verification again.",
      oauth_identity_failed: "Discord temporarily could not provide your identity or server memberships.",
      verification_failed: "The verification connection temporarily failed. Please try again.",
      oauth_cancelled: "Verification was cancelled. You can start it again at any time.",
      oauth_unavailable: "Discord verification is currently unavailable. Please try again later.",
    } as Record<string, string>,
  },
};

export function VerifyResult({ guildId, language: initialLanguage, outcome }: { guildId: string; language: Language; outcome: Outcome | null }) {
  const { language, setLanguage } = useLanguage();
  const [selected, setSelected] = useState(initialLanguage);
  const initialized = useRef(false);
  useEffect(() => {
    if (initialized.current) setSelected(language);
    initialized.current = true;
  }, [language]);
  const c = verificationCopy[selected];
  const status = outcome?.status || "error";
  const success = status === "success";
  const denied = status === "denied";
  const de = selected === "de";
  const restricted = denied && outcome?.reason === "server_blacklist";
  const title = restricted ? (de ? "Serverzugang gesperrt" : "Server access blocked")
    : success ? c.successTitle : denied ? c.deniedTitle : c.errorTitle;
  const text = !outcome ? c.invalid : success ? c.successText
    : c.reasons[outcome.reason || ""] || (denied ? c.deniedText : c.errorText);
  const retryAvailable = (status === "error" || restricted) && /^\d{17,20}$/.test(guildId);
  const next = restricted ? (de
    ? "Wenn du die aufgeführten Server verlässt, kannst du die Prüfung erneut starten. Bei Fragen hilft dir das Serverteam."
    : "If you leave the listed servers, you can try again. Contact the server team if you think this is a mistake.")
    : success ? c.successNext : denied ? c.deniedNext : c.errorNext;
  const roles = outcome?.role_names?.length ? outcome.role_names : outcome?.role_name ? [outcome.role_name] : [];
  return <VerifyFrame language={selected} change={lang => { setSelected(lang); setLanguage(lang); }}
    state={status} title={title} description={text}>
    {outcome && <div className="vx-group">
      <div className="vx-server">
        {outcome.guild_icon ? <img src={outcome.guild_icon} alt="" width="44" height="44"/> :
          <span aria-hidden="true">{(outcome.guild_name || "D").slice(0, 1)}</span>}
        <div><small>{c.server}</small><strong>{outcome.guild_name || "Discord"}</strong></div>
        {success && <Check size={20} aria-hidden="true"/>}
      </div>
      {success && roles.length > 0 && <div><small>{c.roles}</small>
        <ul className="vx-list">{roles.map((role,i) => <li key={i}><Check size={16}/>{role}</li>)}</ul>
      </div>}
      {restricted && !!outcome.blocked?.length && <div><small>{c.blocked}</small>
        <ul className="vx-list">{outcome.blocked.map(item => <li key={item.id}><Ban size={16}/>{item.name}</li>)}</ul>
      </div>}
    </div>}
    {outcome && <div className="vx-next"><h2>{c.next}</h2><p>{next}</p></div>}
    <div className="vx-actions">
      {success && <a className="vx-primary" href={`https://discord.com/channels/${encodeURIComponent(guildId)}`}>{c.discord}<ArrowUpRight size={18}/></a>}
      {retryAvailable && <a className="vx-primary" href={`/api/verify/start?guild=${encodeURIComponent(guildId)}&lang=${selected}`}><RefreshCw size={17}/>{c.retry}</a>}
      <Link href="/">{c.home}<ArrowRight size={17}/></Link>
    </div>
    <footer><details><summary><LockKeyhole size={16}/>{c.secure}</summary><p>{c.privacyText}</p></details>
      <Link href="/privacy">{c.privacy}</Link></footer>
  </VerifyFrame>;
}
