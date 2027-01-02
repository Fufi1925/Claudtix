"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, Check, Info, Plus, ShieldAlert, ShieldCheck, X } from "lucide-react";
import { toast } from "sonner";
import { Part } from "@/components/dashboard/event-message";
import { BannerChoice } from "@/components/dashboard/event-message";
import { api } from "@/lib/api";
import { readCard, type BannerDraft, type Copy } from "@/lib/community-events";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import type { Issue } from "@/lib/protection";
import { readServerBanner, type ServerBanner } from "@/lib/server-banner";

/** What keeps a protection from working. Each line says what to do about it. */
export function Issues({ issues }: { issues: readonly Issue[] }) {
  const en = useLanguage().language === "en";
  if (!issues.length) return null;
  return <ul className="ct-hp-issues" role="status" data-no-translate>{issues.map((issue) => {
    const Icon = issue.level === "info" ? Info : AlertTriangle;
    return <li key={issue.code} data-level={issue.level}><Icon size={20} aria-hidden="true" /><p>{issue.text[en ? 1 : 0]}</p></li>;
  })}</ul>;
}

/** The last step of both setups: everything in one place, problems included. */
export function Readiness({ rows, issues, t }: { rows: ReadonlyArray<readonly [name: string, value: string]>; issues: readonly Issue[]; t: Copy }) {
  const blocked = issues.some((issue) => issue.level === "error");
  return <div className="ct-guard-ready">
    <dl>{rows.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
    <p data-blocked={blocked || undefined}>{blocked ? <ShieldAlert size={20} aria-hidden="true" /> : <ShieldCheck size={20} aria-hidden="true" />}
      {blocked ? t("Dem Bot fehlt noch etwas. Du kannst trotzdem starten und es danach beheben.", "The bot is still missing something. You can start anyway and fix it afterwards.") : t("Der Bot hat alle nötigen Rechte.", "The bot has all the permissions it needs.")}</p>
    <Issues issues={issues.filter((issue) => issue.level !== "info")} />
  </div>;
}

export type Option<T extends string> = Readonly<{ value: T; name: string; text: string; icon?: ReactNode; badge?: string }>;

/** One of several, each with its consequence in plain words. */
export function OptionCards<T extends string>({ label, value, options, disabled, onChange }: { label: string; value: T; options: readonly Option<T>[]; disabled?: boolean; onChange: (value: T) => void }) {
  const name = useId();
  return <fieldset className="ct-hp-choices ct-guard-options" disabled={disabled}><legend className="sr-only">{label}</legend>
    {options.map((option) => <label key={option.value} data-checked={value === option.value || undefined}>
      <input type="radio" name={name} value={option.value} checked={value === option.value} onChange={() => onChange(option.value)} />{option.icon}
      <span><b>{option.name}</b>{option.badge && <em>{option.badge}</em>}<small>{option.text}</small></span></label>)}
  </fieldset>;
}

/** Words or addresses, one after the other. Enter or a comma adds one, pasting adds many. */
export function TagField({ label, values, placeholder, limit, clean, problem, onChange, t }: {
  label: string; values: readonly string[]; placeholder: string; limit: number; clean: (value: string) => string | null; problem: string; onChange: (values: string[]) => void; t: Copy;
}) {
  const id = useId();
  const [draft, setDraft] = useState("");
  const [wrong, setWrong] = useState(false);
  const add = (raw: string) => {
    const parts = raw.split(/[,\n]/).map((part) => part.trim()).filter(Boolean);
    if (!parts.length) return;
    const good = parts.map(clean);
    const next = [...new Set([...values, ...good.filter((item): item is string => item !== null)])].slice(0, limit);
    const refused = parts.filter((_, index) => good[index] === null);
    setWrong(refused.length > 0); setDraft(refused.join(", "));
    if (next.length !== values.length) onChange(next);
  };
  return <div className="ct-guard-tags">
    <label htmlFor={id}>{label}</label>
    <div>
      <input id={id} className="ct-settings-text" value={draft} placeholder={placeholder} disabled={values.length >= limit} aria-invalid={wrong || undefined} aria-describedby={wrong ? `${id}-problem` : undefined} autoCapitalize="none" autoCorrect="off" spellCheck={false}
        onChange={(event) => { setWrong(false); if (/[,\n]/.test(event.target.value)) add(event.target.value); else setDraft(event.target.value); }}
        onPaste={(event) => { const text = event.clipboardData.getData("text"); if (/[,\n]/.test(text)) { event.preventDefault(); add(text); } }}
        onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); add(draft); } else if (event.key === "Backspace" && !draft && values.length) onChange(values.slice(0, -1)); }}
        onBlur={() => add(draft)} />
      <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => add(draft)} disabled={!draft.trim() || values.length >= limit} aria-label={t("Hinzufügen", "Add")}><Plus size={19} aria-hidden="true" /></button>
    </div>
    {wrong && <p className="ct-event-problem" id={`${id}-problem`} role="alert">{problem}</p>}
    {values.length > 0 && <ul aria-label={label}>{values.map((value) => <li key={value}><span>{value}</span>
      <button type="button" onClick={() => onChange(values.filter((item) => item !== value))} aria-label={t(`${value} entfernen`, `Remove ${value}`)}><X size={16} aria-hidden="true" /></button></li>)}</ul>}
  </div>;
}

const EMPTY = readCard({});

/** The banner of the whole server, the same control on every page. Saved at once, not with the page. */
export function ServerBannerSettings({ guildId, t, bare = false }: { guildId: string; t: Copy; bare?: boolean }) {
  const [state, setState] = useState<ServerBanner | null>(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    api.getServerBanner(guildId).then((data) => { if (alive.current) setState(readServerBanner(data)); }).catch(() => { if (alive.current) setFailed(true); });
    return () => { alive.current = false; };
  }, [guildId]);
  const choose = async (banner: BannerDraft) => {
    if (!state || saving) return;
    const before = state;
    setSaving(true); setState({ ...state, mode: banner.mode });
    try {
      const next = readServerBanner(await api.setServerBanner(guildId, banner));
      if (alive.current) setState(next);
      toast.success(t("Banner gespeichert. Es gilt für alle Module.", "Banner saved. It applies to all modules."));
    } catch (error: any) {
      if (alive.current) setState(before);
      toast.error(error?.message || t("Das hat nicht geklappt. Versuche es noch einmal.", "That did not work. Try again."));
    } finally { if (alive.current) setSaving(false); }
  };
  const body = failed ? <p className="ct-jail-hint">{t("Die Bannerwahl erscheint nach dem nächsten Update des Bots.", "The banner choice appears after the next bot update.")}</p>
    : !state ? <p className="ct-jail-hint" role="status">{t("Banner wird geladen …", "Loading the banner…")}</p>
      : <div className="ct-guard-banner" aria-busy={saving}>
        <BannerChoice value={{ ...EMPTY, banner: { mode: state.mode, url: state.url } }} image={state.image} path={`/premium/server/${guildId}`} advertising ownAllowed={state.ownAllowed} disabled={saving} onChange={(next) => void choose(next)} t={t} />
        {state.mode === "custom" && !state.ownAllowed && <p className="ct-jail-hint">{t("Premium ist abgelaufen. Bis zur Verlängerung erscheint das CloudTIX-Banner, dein Bild bleibt gespeichert.", "Premium has expired. Until you renew it, the CloudTIX banner appears. Your picture stays saved.")}</p>}
      </div>;
  return bare ? body : <Part title={t("Banner in Nachrichten", "Banner in messages")} text={t("Gilt für alle Module dieses Servers", "Applies to every module on this server")}>{body}</Part>;
}

/** A small number field with plus and minus, big enough for a thumb. */
export function Stepper({ label, value, min, max, unit, disabled, onChange, t }: { label: string; value: number; min: number; max: number; unit: string; disabled?: boolean; onChange: (value: number) => void; t: Copy }) {
  const [draft, setDraft] = useState<string | null>(null);
  const set = (next: number) => onChange(Math.min(max, Math.max(min, next)));
  return <div className="ct-guard-stepper" role="group" aria-label={label}>
    <button type="button" disabled={disabled || value <= min} onClick={() => set(value - 1)} aria-label={t(`${label}: weniger`, `${label}: less`)}>−</button>
    <input type="text" inputMode="numeric" value={draft ?? String(value)} disabled={disabled} aria-label={`${label}, ${unit}`} onChange={(event) => setDraft(event.target.value.replace(/\D/g, "").slice(0, 5))}
      onBlur={() => { if (draft) set(Number(draft)); setDraft(null); }} onKeyDown={(event) => { if (event.key === "ArrowUp") { event.preventDefault(); setDraft(null); set(value + 1); } else if (event.key === "ArrowDown") { event.preventDefault(); setDraft(null); set(value - 1); } else if (event.key === "Enter") event.currentTarget.blur(); }} />
    <button type="button" disabled={disabled || value >= max} onClick={() => set(value + 1)} aria-label={t(`${label}: mehr`, `${label}: more`)}>+</button>
    <span aria-hidden="true">{unit}</span>
  </div>;
}

export function Saved({ children }: { children: ReactNode }) {
  return <p className="ct-event-ready" role="status"><Check size={20} aria-hidden="true" />{children}</p>;
}
