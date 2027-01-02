"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Check, ChevronRight, Minus } from "lucide-react";
import { StickySaveBar, useSaveGuard } from "@/components/dashboard/save-bar";
import { SETUP_STEPS, setupProblem, STEP_MODULE, validPrefix, type Copy, type GuildSetup, type OptionalStep, type SetupLanguage, type SetupStep, type StepState } from "@/lib/guild-setup";
import { LanguageChoice, PrefixField, Problem, STEP_ICONS, stepName } from "./setup-steps";

export const stateName = (state: StepState, step: SetupStep, t: Copy) => state === "done" ? t("Eingerichtet", "Set up") : state === "skipped" ? t("Übersprungen", "Skipped") : step === "language" ? t("Erforderlich", "Required") : t("Optional", "Optional");

/** Afterwards this is the place for language and prefix, and for everything that was left out. */
export function SetupOverview({ guildId, setup, states, canEdit, onOpen, onSaveLanguage, t }: {
  guildId: string; setup: GuildSetup; states: Record<SetupStep, StepState>; canEdit: boolean;
  onOpen: (step: OptionalStep) => void; onSaveLanguage: (language: SetupLanguage, prefix: string) => Promise<void>; t: Copy;
}) {
  const [language, setLanguage] = useState(setup.language), [prefix, setPrefix] = useState(setup.prefix);
  const [busy, setBusy] = useState(false), [failure, setFailure] = useState<unknown>(null);
  const saving = useRef(false);
  useEffect(() => { setLanguage(setup.language); setPrefix(setup.prefix); }, [setup.language, setup.prefix]);
  const dirty = Number(language !== setup.language) + Number(prefix !== setup.prefix);
  const guard = useSaveGuard(dirty, "server-setup");
  const save = async () => {
    if (saving.current || !validPrefix(prefix)) return;
    saving.current = true; setBusy(true); setFailure(null);
    try { await onSaveLanguage(language, prefix); } catch (error) { setFailure(error); } finally { saving.current = false; setBusy(false); }
  };
  return <><div className="ct-su-overview">
    <section className="ct-overview-card">
      <div className="ct-card-heading"><div><h2>{t("Deine Bereiche", "Your areas")}</h2></div></div>
      <ul className="ct-su-areas">{SETUP_STEPS.filter((step): step is OptionalStep => step !== "language").map((step) => {
        const Icon = STEP_ICONS[step], state = states[step], done = state === "done";
        const inner = <><Icon size={22} aria-hidden="true" /><b>{stepName(step, t)}</b>
          <span data-state={state}>{done ? <Check size={16} strokeWidth={2.6} aria-hidden="true" /> : state === "skipped" ? <Minus size={16} aria-hidden="true" /> : null}{done ? stateName(state, step, t) : t("Einrichten", "Set up")}</span><ChevronRight size={18} aria-hidden="true" /></>;
        return <li key={step}>{done ? <Link href={`/dashboard/guild/${guildId}/${STEP_MODULE[step].page}`}>{inner}</Link> : <button type="button" onClick={() => onOpen(step)}>{inner}</button>}</li>;
      })}</ul>
    </section>
    <section className="ct-overview-card ct-su-server">
      <div className="ct-card-heading"><div><h2>{t("Serversprache", "Server language")}</h2><p>{t("Für das Dashboard und alles, was CloudTIX selbst schreibt.", "For the dashboard and everything CloudTIX writes itself.")}</p></div></div>
      <LanguageChoice value={language} onChange={setLanguage} disabled={busy || !canEdit} t={t} />
      <details className="ct-su-more"><summary>{t("Erweiterte Einstellungen", "Advanced settings")}</summary><PrefixField value={prefix} onChange={setPrefix} disabled={busy || !canEdit} t={t} /></details>
      {!canEdit && <p className="ct-su-note">{t("Ändern kann das, wer auf diesem Server „Server verwalten“ hat.", "Anyone with “Manage Server” on this server can change this.")}</p>}
      <Problem>{failure === null ? null : setupProblem(failure, t)}</Problem>
    </section>
  </div>
    <StickySaveBar id="server-setup" count={dirty} busy={busy} shake={guard.shake} headerAction={false} onSave={() => void save()} onDiscard={() => { setLanguage(setup.language); setPrefix(setup.prefix); setFailure(null); }} />
  </>;
}
