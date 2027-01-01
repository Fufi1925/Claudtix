"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronLeft, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useDashboardConfirmation } from "@/components/dashboard/dashboard-confirmation";
import { LoadFailed, Notice } from "@/components/dashboard/event-message";
import { Loading } from "@/components/dashboard/save-bar";
import { api } from "@/lib/api";
import { useCalmMotion } from "@/lib/calm-motion";
import { useCloudyOnDuty, type CloudyMood } from "@/lib/cloudy-duty";
import { openStep, problemOf, problemText, STEPS, stepLabel, type Copy, type CustomBotCheck, type CustomBotStatus, type Step } from "@/lib/custom-bot";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { isMonochromeGuild } from "@/lib/monochrome-workspace";
import { startVisiblePolling } from "@/lib/visible-polling";
import { ActivateStep, CheckStep, ConnectStep, IntroStep } from "./custom-bot-steps";
import { BotCard, DutyTable, Manage, Progress } from "./custom-bot-status";
import type { Busy } from "./custom-bot-parts";

/** What Cloudy says. The same facts always stand on the page as well. */
function cloudy(state: CustomBotStatus | null, step: Step, busy: Busy, checks: CustomBotCheck[] | null, celebrate: boolean, t: Copy): { mood: CloudyMood; line: string } {
  const phase = state?.phase;
  if (busy === "check") return { mood: "curious", line: t("Ich frage kurz bei Discord nach.", "Let me ask Discord.") };
  if (busy === "token") return { mood: "curious", line: t("Ich sehe mir den Token an.", "Let me look at the token.") };
  if (phase === "starting") return { mood: "curious", line: t("Gleich geschafft. Ich halte solange die Stellung.", "Nearly there. I’ll hold the fort until then.") };
  if (phase === "returning") return { mood: "calm", line: t("Ich übernehme wieder.", "I’m taking over again.") };
  if (phase === "error") return { mood: "worried", line: t("Ich bin eingesprungen. Dein Server läuft weiter.", "I stepped in. Your server keeps running.") };
  if (phase === "active") return celebrate ? { mood: "happy", line: t("Geschafft! Ab jetzt antwortet dein Bot.", "Done! Your bot answers from now on.") } : { mood: "happy", line: t("Ich kümmere mich um Musik und Verify-Rollen.", "I take care of music and verified roles.") };
  if (step === "check" && checks) return checks.some((check) => check.state === "blocked") ? { mood: "worried", line: t("Da fehlt noch etwas.", "Something is still missing.") } : { mood: "happy", line: t("Alles bereit.", "Everything is ready.") };
  return { mood: "calm", line: step === "connect" ? t("Der Token bleibt unter Verschluss.", "The token stays locked away.") : t("Ich zeige dir, wer was übernimmt.", "I’ll show you who does what.") };
}

export function CustomBotWorkspace({ guildId }: { guildId: string }) {
  const en = useLanguage().language === "en";
  const t: Copy = useCallback((de, enText) => en ? enText : de, [en]);
  const confirm = useDashboardConfirmation();
  const calm = useCalmMotion();
  const [state, setState] = useState<CustomBotStatus | null>(null);
  const [failed, setFailed] = useState(false);
  const [chosen, setChosen] = useState<Step | null>(null);
  const [back, setBack] = useState(false);
  const [busy, setBusy] = useState<Busy>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [checks, setChecks] = useState<CustomBotCheck[] | null>(null);
  const [celebrate, setCelebrate] = useState(false);
  const acting = useRef(false), last = useRef<string | undefined>(undefined), shown = useRef<HTMLHeadingElement>(null);

  const take = useCallback((next: CustomBotStatus) => {
    if (last.current === "starting" && next.phase === "active") setCelebrate(true);
    last.current = next.phase;
    setState(next); setFailed(false);
    if (next.checks) setChecks(next.checks);
  }, []);
  const moving = state?.phase === "starting" || state?.phase === "returning";
  useEffect(() => startVisiblePolling(async () => {
    if (acting.current) return;
    try { take(await api.getCustomBot(guildId)); } catch (error) { setFailed(true); throw error; }
  }, moving ? 2500 : 30000), [guildId, moving, take]);

  /** One action at a time. Returns what the bot answered, or null. */
  const act = useCallback(async (kind: Exclude<Busy, null>, work: () => Promise<CustomBotStatus>) => {
    if (acting.current) return null;
    acting.current = true;
    setBusy(kind); setProblem(null);
    try {
      const next = await work();
      take(next);
      return next;
    } catch (error) {
      const found = problemOf(error);
      if (found.checks) setChecks(found.checks);
      setProblem(problemText(found.code, t));
      return null;
    } finally { acting.current = false; setBusy(null); }
  }, [t, take]);

  const step = chosen || (state ? openStep(state) : "intro");
  const go = (next: Step) => {
    setBack(STEPS.indexOf(next) < STEPS.indexOf(step));
    setChosen(next); setProblem(null);
    requestAnimationFrame(() => shown.current?.focus({ preventScroll: true }));
  };
  const check = useCallback(() => act("check", () => api.checkCustomBot(guildId)), [act, guildId]);
  // Opening the step asks Discord once, and again when somebody returns from an invite.
  const checking = Boolean(state?.has_token) && step === "check" && (state?.phase === "ready" || state?.phase === "granted");
  const left = useRef(false);
  useEffect(() => {
    if (!checking) return;
    if (!checks) void check();
    const returned = () => { if (document.visibilityState === "visible" && left.current) { left.current = false; void check(); } };
    document.addEventListener("visibilitychange", returned);
    window.addEventListener("focus", returned);
    return () => { document.removeEventListener("visibilitychange", returned); window.removeEventListener("focus", returned); };
  }, [check, checking, checks]);

  const activate = async () => {
    const next = await act("activate", () => api.activateCustomBot(guildId));
    if (next) { setChosen(null); setCelebrate(false); } else setChosen((old) => old === "activate" ? "check" : old);
  };
  const saveToken = async (token: string) => {
    const next = await act("token", () => api.saveCustomBotToken(guildId, token));
    if (next) { setChecks(null); setProblem(null); }
    return Boolean(next);
  };
  const deactivate = async () => {
    if (!await confirm({ title: { de: `${state?.bot_name} ausschalten?`, en: `Turn off ${state?.bot_name}?` },
      message: { de: "CloudTIX übernimmt wieder alle Aufgaben. Panels ziehen mit um. Der Token bleibt gespeichert.", en: "CloudTIX takes over every task again. Panels move along. The token stays saved." },
      confirmLabel: { de: "Ausschalten", en: "Turn off" } })) return;
    if (await act("deactivate", () => api.deactivateCustomBot(guildId))) { setChosen(null); setChecks(null); }
  };
  const remove = async () => {
    if (!await confirm({ title: { de: `Verbindung zu ${state?.bot_name} entfernen?`, en: `Remove the connection to ${state?.bot_name}?` },
      message: { de: "Der gespeicherte Token wird gelöscht und CloudTIX übernimmt wieder alle Aufgaben.", en: "The saved token is deleted and CloudTIX takes over every task again." },
      confirmLabel: { de: "Entfernen", en: "Remove" }, destructive: true })) return;
    if (await act("remove", () => api.removeCustomBot(guildId))) { setChosen(null); setChecks(null); toast.success(t("Verbindung entfernt.", "Connection removed.")); }
  };

  const say = useMemo(() => cloudy(state, step, busy, checks, celebrate, t), [busy, celebrate, checks, state, step, t]);
  const duty = useMemo(() => state?.allowed ? { mood: say.mood } : null, [say.mood, state?.allowed]);
  useCloudyOnDuty(duty);

  if (!state) return failed ? <LoadFailed name="Custom Bot" onRetry={() => { setFailed(false); void api.getCustomBot(guildId).then(take).catch(() => setFailed(true)); }} t={t} /> : <Loading />;
  const server = state.server?.name || t("deinen Server", "your server");
  const bot = state.bot_name || t("Dein Bot", "Your bot");
  const settled = state.phase === "active" || state.phase === "error" || state.phase === "returning";
  const number = STEPS.indexOf(step) + 1;

  return <div className="cloudtix-workspace-server-overview ct-cb" data-calm={calm || undefined} data-phase={state.phase} data-no-translate>
    <section className="ct-hero ct-event-hero ct-cb-hero">
      <div className="ct-hero-copy">
        {!isMonochromeGuild(guildId) && <h1 id="dashboard-tab-title">Custom Bot</h1>}
        <p>{!state.allowed ? t("Mit einem eigenen Bot antwortet CloudTIX unter deinem Namen und mit deinem Bild.", "With a custom bot, CloudTIX answers under your name and with your picture.")
          : state.phase === "active" ? t(`${bot} betreut ${server}.`, `${bot} looks after ${server}.`)
            : state.phase === "error" ? t(`CloudTIX betreut ${server}, bis ${bot} wieder läuft.`, `CloudTIX looks after ${server} until ${bot} runs again.`)
              : t(`Richte einen eigenen Bot für ${server} ein.`, `Set up your own bot for ${server}.`)}</p>
      </div>
      <span className="ct-hero-seat" data-cloudy-seat data-cloudy-perch aria-hidden="true">{state.allowed && <span className="ct-event-bubble" key={say.line}>{say.line}</span>}</span>
    </section>

    {failed && <Notice>{t("Der Bot antwortet gerade nicht. Du siehst den letzten bekannten Stand.", "The bot is not responding right now. You see the last known state.")}</Notice>}

    {!state.allowed ? <section className="ct-overview-card ct-cb-locked"><h2>{t("Noch nicht freigegeben", "Not enabled yet")}</h2>
      <p>{t("Das CloudTIX-Team schaltet eigene Bots einzeln für Server frei. Frag im Support-Server danach. Zum Einrichten brauchst du „Server verwalten“.", "The CloudTIX team enables custom bots for individual servers. Ask on the support server. You need Manage Server for the setup.")}</p></section>
      : state.api !== 2 ? <section className="ct-overview-card ct-cb-locked"><h2>{t("Der Bot braucht noch ein Update", "The bot still needs an update")}</h2>
        <p>{t("Die neue Einrichtung ist verfügbar, sobald CloudTIX aktualisiert wurde. Ein verbundener Bot läuft bis dahin weiter.", "The new setup is available once CloudTIX has been updated. A connected bot keeps running until then.")}</p></section>
        : <div className="ct-cb-grid">
          <div className="ct-cb-main">
            {settled ? <Manage state={state} checks={checks} busy={busy} problem={problem} bot={bot} celebrate={celebrate} onCheck={check} onToken={saveToken} onActivate={activate} onDeactivate={deactivate} onRemove={remove} t={t} />
              : state.phase === "starting" ? <Progress state={state} bot={bot} busy={busy} onStop={deactivate} t={t} />
                : <section className="ct-overview-card ct-cb-step" aria-labelledby="custom-bot-step">
                  <nav className="ct-cb-rail" aria-label={t("Einrichtung", "Setup")}>
                    <p aria-hidden="true">{t(`Schritt ${number} von ${STEPS.length}`, `Step ${number} of ${STEPS.length}`)}</p>
                    <ol>{STEPS.map((item, index) => {
                      const done = index < number - 1, open = index <= STEPS.indexOf(openStep(state)) || done || item === "connect";
                      return <li key={item} data-state={item === step ? "current" : done ? "done" : "open"}>
                        <button type="button" aria-current={item === step ? "step" : undefined} disabled={!open || Boolean(busy)} onClick={() => go(item)}>
                          <i aria-hidden="true">{done ? <Check size={15} /> : index + 1}</i><span>{stepLabel(item, t)}</span></button></li>;
                    })}</ol>
                  </nav>
                  <div className="ct-cb-sheet" key={step} data-back={back || undefined}>
                    <h2 id="custom-bot-step" ref={shown} tabIndex={-1}>{stepLabel(step, t)}</h2>
                    {step === "intro" && <IntroStep bot={bot} t={t} />}
                    {step === "connect" && <ConnectStep state={state} server={server} busy={busy} problem={problem} onSave={saveToken} t={t} />}
                    {step === "check" && <CheckStep state={state} bot={bot} checks={checks} busy={busy} problem={problem} onCheck={check} onLeave={() => { left.current = true; }} onToken={() => go("connect")} t={t} />}
                    {step === "activate" && <ActivateStep bot={bot} server={server} problem={problem} t={t} />}
                    <footer className="ct-cb-actions">
                      {step !== "intro" && <button type="button" className="ct-hero-button is-quiet" disabled={Boolean(busy)} onClick={() => go(STEPS[number - 2])}><ChevronLeft size={18} aria-hidden="true" />{t("Zurück", "Back")}</button>}
                      {step === "intro" && <button type="button" className="ct-hero-button" onClick={() => go(state.has_token ? "check" : "connect")}>{state.has_token ? t("Server prüfen", "Check the server") : t("Bot verbinden", "Connect the bot")}</button>}
                      {step === "connect" && state.has_token && <button type="button" className="ct-hero-button" disabled={Boolean(busy)} onClick={() => go("check")}>{t("Ja, das ist mein Bot", "Yes, this is my bot")}</button>}
                      {step === "check" && <button type="button" className="ct-hero-button" disabled={Boolean(busy) || !checks || checks.some((item) => item.state === "blocked" || item.state === "waiting")} onClick={() => go("activate")}>{t("Weiter", "Continue")}</button>}
                      {step === "activate" && <button type="button" className="ct-hero-button" disabled={Boolean(busy)} aria-busy={busy === "activate"} onClick={() => void activate()}>
                        {busy === "activate" && <Loader2 size={18} className="ct-cb-spin" aria-hidden="true" />}{t(`${bot} aktivieren`, `Activate ${bot}`)}</button>}
                    </footer>
                  </div>
                </section>}
          </div>
          <aside className="ct-cb-side" aria-label={t("Übersicht", "Overview")}>
            <BotCard state={state} bot={bot} server={server} t={t} />
            <DutyTable state={state} bot={bot} t={t} />
          </aside>
        </div>}
  </div>;
}
