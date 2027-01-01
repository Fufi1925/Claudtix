"use client";

import { useId, useState } from "react";
import { Check, CircleAlert, ExternalLink, Loader2, Minus, RefreshCw } from "lucide-react";
import { checkText, cleanToken, portalBotPage, type Copy, type CustomBotCheck, type CustomBotStatus } from "@/lib/custom-bot";

export type Busy = "token" | "check" | "activate" | "deactivate" | "remove" | null;

export function RefreshButton({ busy, disabled, onClick, children }: { busy: boolean; disabled?: boolean; onClick: () => void; children: string }) {
  return <button type="button" className="ct-hero-button is-quiet" disabled={disabled || busy} aria-busy={busy} onClick={onClick}>
    <RefreshCw size={17} className={busy ? "ct-cb-spin" : undefined} aria-hidden="true" />{children}</button>;
}

export function OutsideLink({ href, onOpen, quiet = true, children }: { href: string; onOpen?: () => void; quiet?: boolean; children: string }) {
  return <a className={`ct-hero-button${quiet ? " is-quiet" : ""}`} href={href} target="_blank" rel="noreferrer" onClick={onOpen}>{children}<ExternalLink size={16} aria-hidden="true" /></a>;
}

export function Face({ src, name, size = 44 }: { src?: string | null; name: string; size?: number }) {
  const [broken, setBroken] = useState<string | null>(null);
  // eslint-disable-next-line @next/next/no-img-element
  return src && broken !== src ? <img className="ct-cb-face" src={src} alt="" width={size} height={size} onError={() => setBroken(src)} />
    : <span className="ct-cb-face" style={{ width: size, height: size }} aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>;
}

export function Problem({ children }: { children: string | null }) {
  return <div role="alert">{children && <p className="ct-cb-problem" key={children}><CircleAlert size={18} aria-hidden="true" /><span>{children}</span></p>}</div>;
}

/** The field empties itself as soon as the bot has the token. It is never shown again. */
export function TokenForm({ label, button, busy, disabled, onSave, t }: {
  label: string; button: string; busy: boolean; disabled?: boolean; onSave: (token: string) => Promise<boolean>; t: Copy;
}) {
  const id = useId();
  const [token, setToken] = useState("");
  const ready = cleanToken(token).length >= 30;
  return <form className="ct-cb-token" autoComplete="off" onSubmit={async (event) => {
    event.preventDefault();
    if (!ready || busy || disabled) return;
    const value = cleanToken(token);
    setToken("");
    await onSave(value);
  }}>
    <label htmlFor={id}>{label}</label>
    <div><input id={id} type="password" value={token} maxLength={300} autoComplete="new-password" autoCapitalize="off" spellCheck={false} data-1p-ignore data-lpignore="true"
      disabled={busy || disabled} aria-describedby={`${id}-hint`} onChange={(event) => setToken(event.target.value)} />
      <button type="submit" className="ct-hero-button" disabled={!ready || busy || disabled} aria-busy={busy}>{busy && <Loader2 size={18} className="ct-cb-spin" aria-hidden="true" />}{busy ? t("Wird geprüft …", "Checking…") : button}</button></div>
    <small id={`${id}-hint`}>{t("Wird verschlüsselt gespeichert und nie wieder angezeigt. Gib ihn sonst niemandem.", "Stored encrypted and never shown again. Do not give it to anybody else.")}</small>
  </form>;
}

/** Every finding with its state as icon and words, and the one link that helps. */
export function CheckList({ checks, state, bot, onLeave, onToken, t }: {
  checks: CustomBotCheck[]; state: CustomBotStatus; bot: string; onLeave?: () => void; onToken?: () => void; t: Copy;
}) {
  const words = { ok: t("In Ordnung", "OK"), warning: t("Hinweis", "Note"), blocked: t("Fehlt", "Missing"), waiting: t("Wartet", "Waiting"), unused: t("Nicht nötig", "Not needed") };
  return <ul className="ct-cb-checks">{checks.map((check, index) => {
    const text = checkText(check, bot, t);
    return <li key={check.key} data-state={check.state} style={{ animationDelay: `${index * 45}ms` }}>
      <i aria-hidden="true">{check.state === "ok" ? <Check size={16} /> : check.state === "blocked" || check.state === "warning" ? <CircleAlert size={16} /> : <Minus size={16} />}</i>
      <div><b>{text.title}<span className="sr-only">: {words[check.state]}</span></b>{text.text && <p>{text.text}</p>}
        {text.fix === "invite" && state.invite_url && <OutsideLink href={state.invite_url} onOpen={onLeave}>{check.key === "membership" ? t("Bot einladen", "Invite the bot") : t("Rechte über die Einladung geben", "Grant permissions by invite")}</OutsideLink>}
        {text.fix === "portal" && <OutsideLink href={portalBotPage(state.application_id)} onOpen={onLeave}>{t("Developer Portal öffnen", "Open the Developer Portal")}</OutsideLink>}
        {text.fix === "token" && onToken && <button type="button" className="ct-hero-button is-quiet" onClick={onToken}>{t("Neuen Token eintragen", "Enter a new token")}</button>}
        {text.fix === "roles" && <small>{t("In Discord: Servereinstellungen → Rollen", "In Discord: Server Settings → Roles")}</small>}
      </div></li>;
  })}</ul>;
}
