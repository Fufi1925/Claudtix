"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Check, Minus, RefreshCw } from "lucide-react";
import { Loading } from "@/components/dashboard/save-bar";
import { api } from "@/lib/api";
import { useCalmMotion } from "@/lib/calm-motion";
import { useCloudyOnDuty, type CloudyDuty } from "@/lib/cloudy-duty";
import { firstView, languageSet, nextStep, SETUP_STEPS, setupProblem, STEP_MODULE, stepStates, type Copy, type ModuleState, type OptionalStep, type ProgressPatch, type SetupStep, type SetupView } from "@/lib/guild-setup";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { isMonochromeGuild } from "@/lib/monochrome-workspace";
import { useGuildSetup } from "./setup-boundary";
import { SetupOverview, stateName } from "./setup-overview";
import { Busy, newDraft, Problem, saveStep, STEP_ICONS, stepButton, StepFields, stepName, stepReady, stepWords, type SetupDraft } from "./setup-steps";

/** The welcome moves once per visit of the website, not again with every change of tab. */
const greeted = new Set<string>();

export function SetupWorkspace({ guildId }: { guildId: string }) {
  const context = useGuildSetup(), router = useRouter(), calm = useCalmMotion();
  const { language } = useLanguage();
  const t = useCallback<Copy>((de, en) => language === "de" ? de : en, [language]);
  const [modules, setModules] = useState<ModuleState[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [view, setView] = useState<SetupView | null>(null);
  const [draft, setDraft] = useState<SetupDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);
  const [unsaved, setUnsaved] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  const [back, setBack] = useState(false);
  const working = useRef(false), moved = useRef(false), heading = useRef<HTMLHeadingElement>(null);
  const setup = context?.setup ?? null, progress = context?.progress;

  const load = useCallback(async () => {
    setFailed(false);
    try { setModules((await api.getModuleStatus(guildId)).modules ?? []); } catch { setFailed(true); }
  }, [guildId]);
  useEffect(() => { void load(); }, [load]);
  const states = useMemo(() => setup && progress && modules ? stepStates(setup, progress, modules) : null, [setup, progress, modules]);
  useEffect(() => {
    if (!states || !setup || !progress) return;
    setView((old) => old ?? firstView(progress, states));
    setDraft((old) => old ?? newDraft(setup));
  }, [states, setup, progress]);
  // The language may have been chosen in the dialog while this page was already open.
  const serverLanguage = setup?.language, serverPrefix = setup?.prefix;
  useEffect(() => { if (serverLanguage && serverPrefix) setDraft((old) => old && { ...old, language: serverLanguage, prefix: serverPrefix }); }, [serverLanguage, serverPrefix]);
  useEffect(() => {
    if (!moved.current || !heading.current) return;
    moved.current = false;
    heading.current.focus({ preventScroll: true });
    if (heading.current.getBoundingClientRect().top < 0) heading.current.scrollIntoView({ block: "center" });
  }, [view]);
  const fresh = view === "intro" && !greeted.has(guildId);
  useEffect(() => {
    if (view !== "intro") return;
    const timer = setTimeout(() => greeted.add(guildId), 1200);
    return () => { clearTimeout(timer); greeted.add(guildId); };
  }, [view, guildId]);

  const step = view && view !== "intro" && view !== "overview" ? view : null;
  const line = !view ? "" : view === "intro" ? t("Ich bleibe bei jedem Schritt dabei.", "I will stay with you at every step.")
    : failure !== null ? t("Das hat nicht geklappt. Deine Eingaben sind noch da.", "That did not work. Your input is still here.")
      : step ? stepWords(step, t).cloudy : celebrate ? t("Gut gemacht. Ich passe ab jetzt auf.", "Well done. I will take it from here.") : t("Hier kannst du alles noch ändern.", "You can still change everything here.");
  const mood: CloudyDuty["mood"] = failure !== null ? "worried" : view === "intro" || celebrate ? "happy" : "curious";
  useCloudyOnDuty(useMemo(() => ({ mood }), [mood]));

  const title = !isMonochromeGuild(guildId);
  const seat = <><p className="ct-su-say" aria-hidden="true" key={line}>{line}</p><span className="ct-hero-seat" data-cloudy-seat data-cloudy-perch aria-hidden="true" /></>;
  if (!context || !setup || failed) return <div className="cloudtix-workspace-server-overview ct-setup" data-calm={calm || undefined} data-no-translate><section className="ct-hero"><div className="ct-hero-copy">
    {title && <h1 id="dashboard-tab-title">{t("Einrichtung", "Setup")}</h1>}
    <p role="alert">{t("Der Bot antwortet gerade nicht. Deine Einstellungen bleiben gespeichert.", "The bot is not responding right now. Your settings stay saved.")}</p>
    <div className="ct-hero-actions"><button type="button" className="ct-hero-button" onClick={() => { if (!setup) router.refresh(); void load(); }}><RefreshCw size={18} aria-hidden="true" />{t("Erneut versuchen", "Try again")}</button></div></div></section></div>;
  if (!states || !view || !draft) return <Loading />;

  const show = (next: SetupView, patch?: ProgressPatch) => {
    const order = (value: SetupView) => value === "intro" ? -1 : value === "overview" ? SETUP_STEPS.length : SETUP_STEPS.indexOf(value);
    setBack(order(next) < order(view)); setFailure(null); moved.current = true; setView(next);
    if (patch) { setUnsaved(false); context.saveProgress(patch).catch(() => setUnsaved(true)); }
  };
  const forward = (from: SetupStep, known: typeof states, patch: ProgressPatch = {}) => {
    // Somebody who opened one area from the overview goes back there.
    const next = progress!.finished ? null : nextStep(known, from);
    if (next) return show(next, { ...patch, step: next });
    setCelebrate(!progress!.finished);
    show("overview", { ...patch, finished: true });
  };
  const save = async () => {
    if (!step || working.current || !stepReady(step, draft)) return;
    working.current = true; setBusy(true); setFailure(null);
    try {
      if (step === "language") await context.saveLanguage(draft.language, draft.prefix);
      else {
        const { status, page } = STEP_MODULE[step];
        await saveStep(step, guildId, draft, modules!.find((module) => module.key === status), t);
        setModules((old) => [...(old ?? []).filter((module) => module.key !== status), { key: status, configured: true, enabled: true }]);
        window.dispatchEvent(new CustomEvent("guild-module-state", { detail: { guildId, module: page, enabled: true } }));
      }
      forward(step, { ...states, [step]: "done" }, step !== "language" && states[step] === "skipped" ? { unskip: step } : {});
    } catch (error) { setFailure(error); } finally { working.current = false; setBusy(false); }
  };

  const notice = unsaved && <p className="ct-su-note" role="status">{t("Dein Stand ließ sich nicht speichern. Die Einstellungen selbst sind gespeichert.", "Your progress could not be stored. The settings themselves are saved.")}</p>;
  if (view === "intro") return <div className="cloudtix-workspace-server-overview ct-setup" data-calm={calm || undefined} data-no-translate data-fresh={fresh || undefined}>
    <section className="ct-hero ct-su-welcome">
      <div className="ct-hero-copy">
        {title ? <h1 id="dashboard-tab-title" ref={heading} tabIndex={-1}>{t(`Richten wir ${context.guildName || "deinen Server"} ein`, `Let’s set up ${context.guildName || "your server"}`)}</h1> : <h2 ref={heading} tabIndex={-1}>{t("Willkommen", "Welcome")}</h2>}
        <p>{t("Ein paar kurze Fragen. Du kannst jederzeit aufhören und später weitermachen.", "A few short questions. You can stop at any time and continue later.")}</p>
        <div className="ct-hero-actions">
          <button type="button" className="ct-hero-button" onClick={() => { const next = nextStep(states); if (next) show(next, { step: next }); else show("overview", { finished: true }); }}>{t("Los geht’s", "Get started")}<ArrowRight size={18} aria-hidden="true" /></button>
          <button type="button" className="ct-hero-button is-quiet" onClick={() => show("overview", { finished: true })}>{t("Ohne Anleitung", "Without guidance")}</button>
        </div>
      </div>
      {seat}
    </section>
    <ol className="ct-su-preview" aria-label={t("Schritte", "Steps")}>{SETUP_STEPS.map((key) => { const Icon = STEP_ICONS[key]; return <li key={key} data-state={states[key]}>
      <Icon size={24} aria-hidden="true" /><b>{stepName(key, t)}</b><small>{stateName(states[key], key, t)}</small></li>; })}</ol>
  </div>;

  if (!step) {
    const waiting = nextStep(states), count = SETUP_STEPS.filter((key) => states[key] === "done").length;
    return <div className="cloudtix-workspace-server-overview ct-setup" data-calm={calm || undefined} data-no-translate data-celebrate={celebrate || undefined}>
      <section className="ct-hero ct-su-finish">
        <div className="ct-hero-copy">
          {celebrate && <svg className="ct-su-tick" viewBox="0 0 52 52" fill="none" aria-hidden="true"><circle cx="26" cy="26" r="23" pathLength={1} /><path d="m15.5 27 7.3 7.2L37 19" pathLength={1} /></svg>}
          {title ? <h1 id="dashboard-tab-title" ref={heading} tabIndex={-1}>{celebrate ? t("Alles bereit", "All set") : t("Einrichtung", "Setup")}</h1> : <h2 ref={heading} tabIndex={-1}>{celebrate ? t("Alles bereit", "All set") : t("Übersicht", "Overview")}</h2>}
          <p role={celebrate ? "status" : undefined}>{celebrate
            ? count === SETUP_STEPS.length ? t("CloudTIX ist vollständig eingerichtet.", "CloudTIX is completely set up.") : t("CloudTIX arbeitet. Was du übersprungen hast, wartet hier.", "CloudTIX is at work. Whatever you skipped is waiting here.")
            : t(`${count} von ${SETUP_STEPS.length} Bereichen sind eingerichtet.`, `${count} of ${SETUP_STEPS.length} areas are set up.`)}</p>
          <div className="ct-hero-actions">
            {waiting && !progress!.finished && <button type="button" className="ct-hero-button" onClick={() => show(waiting, { step: waiting })}>{t("Weiter einrichten", "Continue setup")}<ArrowRight size={18} aria-hidden="true" /></button>}
            <Link className={`ct-hero-button${waiting && !progress!.finished ? " is-quiet" : ""}`} href={`/dashboard/guild/${guildId}`}>{t("Zur Serverübersicht", "Go to server overview")}</Link>
          </div>
        </div>
        {seat}
      </section>
      {notice}
      {!languageSet(setup) && context.canEdit && <p className="ct-su-note">{t("Die Serversprache ist noch nicht gewählt. Bis dahin schreibt CloudTIX auf Englisch.", "The server language has not been chosen yet. Until then CloudTIX writes in English.")} <button type="button" onClick={() => show("language", { step: "language" })}>{t("Sprache wählen", "Choose language")}</button></p>}
      <SetupOverview guildId={guildId} setup={setup} states={states} canEdit={context.canEdit} onOpen={(key: OptionalStep) => show(key, { step: key })} onSaveLanguage={context.saveLanguage} t={t} />
    </div>;
  }

  const index = SETUP_STEPS.indexOf(step), words = stepWords(step, t), done = step !== "language" && states[step] === "done", guided = !progress!.finished, last = !guided || !nextStep({ ...states, [step]: "done" }, step);
  return <div className="cloudtix-workspace-server-overview ct-setup" data-calm={calm || undefined} data-no-translate>
    <section className="ct-hero ct-su-head"><div className="ct-hero-copy">{title && <h1 id="dashboard-tab-title">{t("Einrichtung", "Setup")}</h1>}
      <p>{t("Dein Stand wird automatisch gespeichert.", "Your progress is saved automatically.")}</p></div>{seat}</section>
    <div className="ct-su-body">
      {/* A group, not a nav: navigation is a wall for the flying Cloudy, and this one spans the page between him and his seat. */}
      <div className="ct-su-rail" role="group" aria-label={t("Schritte", "Steps")}>
        <ol>{SETUP_STEPS.map((key) => { const state = states[key]; return <li key={key} data-state={state} data-current={key === step || undefined}>
          <button type="button" data-cloudy-perch disabled={busy} aria-current={key === step ? "step" : undefined} aria-label={`${stepName(key, t)}, ${stateName(state, key, t)}`} onClick={() => { if (key !== step) show(key, { step: key }); }}>
            <i aria-hidden="true">{state === "done" ? <Check size={16} strokeWidth={2.8} /> : state === "skipped" ? <Minus size={16} /> : SETUP_STEPS.indexOf(key) + 1}</i>
            <span><b>{stepName(key, t)}</b><small>{stateName(state, key, t)}</small></span></button></li>; })}</ol>
      </div>
      <form className="ct-overview-card ct-su-card" key={step} data-back={back || undefined} aria-busy={busy} onSubmit={(event) => { event.preventDefault(); if (done) forward(step, states); else void save(); }}>
        <div className="ct-su-question">
          <p>{t(`Schritt ${index + 1} von ${SETUP_STEPS.length}`, `Step ${index + 1} of ${SETUP_STEPS.length}`)} · {step === "language" ? t("Erforderlich", "Required") : t("Optional", "Optional")}</p>
          <h2 ref={heading} tabIndex={-1}>{done ? t(`${stepName(step, t)} ist eingerichtet`, `${stepName(step, t)} is set up`) : words.title}</h2>
          <p>{done ? <>{t("Texte und alles Weitere findest du auf der eigenen Seite.", "Texts and everything else are on its own page.")} <Link href={`/dashboard/guild/${guildId}/${STEP_MODULE[step as OptionalStep].page}`}>{t("Einstellungen öffnen", "Open settings")}</Link></> : words.text}</p>
        </div>
        {!done && <div className="ct-su-fields"><StepFields step={step} guildId={guildId} draft={draft} change={(patch) => { setFailure(null); setDraft({ ...draft, ...patch }); }} disabled={busy} canEdit={context.canEdit} t={t} /></div>}
        <Problem>{failure === null ? null : setupProblem(failure, t)}</Problem>
        {step === "language" && !context.canEdit && <p className="ct-su-note">{t("Ändern kann das, wer auf diesem Server „Server verwalten“ hat.", "Anyone with “Manage Server” on this server can change this.")}</p>}
        {notice}
        <div className="ct-su-actions">
          {(index > 0 || !guided) && <button type="button" className="ct-su-back" disabled={busy} onClick={() => guided ? show(SETUP_STEPS[index - 1], { step: SETUP_STEPS[index - 1] }) : show("overview")}>{t("Zurück", "Back")}</button>}
          {guided && step !== "language" && !done && <button type="button" className="ct-su-skip" disabled={busy} onClick={() => forward(step, { ...states, [step]: "skipped" }, { skip: step })}>{t("Überspringen", "Skip")}</button>}
          {step === "language" && !context.canEdit
            ? <button type="button" className="ct-hero-button" onClick={() => forward(step, { ...states, language: "done" })}>{t("Weiter", "Continue")}</button>
            : <button type="submit" className="ct-hero-button" disabled={busy || (!done && !stepReady(step, draft))}>{busy && <Busy />}<span>{busy ? t("Wird gespeichert …", "Saving…") : done ? last ? t("Abschließen", "Finish") : t("Weiter", "Continue") : stepButton(step, t)}</span></button>}
        </div>
      </form>
    </div>
  </div>;
}
