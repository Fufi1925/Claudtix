"use client";

import { useRef, useState } from "react";
import { ArrowUpRight, Check, ChevronDown, Copy, LoaderCircle, X } from "lucide-react";
import type { CloudyAction } from "@/components/cloudy/cloudy-face";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { applicationQuestion } from "@/lib/application-copy";
import { SUPPORT_INVITE } from "@/lib/legal";
import { roleSky, type ApplicationStatus, type TeamApplication } from "@/lib/team-application";
import { TeamCloudy, type CloudyGesture } from "./team-cloudy";
import { ApplySteps } from "./apply-steps";
import base from "./base.module.css";
import styles from "./apply.module.css";

type Pair = [string, string];
const STATES: Record<ApplicationStatus, { title: Pair; text: Pair; line: Pair; action: CloudyAction; happy?: boolean; gesture: CloudyGesture }> = {
  open: {
    title: ["In Prüfung", "Under review"],
    text: ["Das Team liest deine Antworten. Die Entscheidung erscheint hier, meist bekommst du zusätzlich eine Direktnachricht auf Discord.", "The team is reading your answers. The decision will appear here, and you’ll usually get a direct message on Discord too."],
    line: ["Ich passe solange darauf auf.", "I’ll keep it safe until then."],
    action: "curious", gesture: "nod",
  },
  accepted: {
    title: ["Willkommen im Team", "Welcome to the team"],
    text: ["Deine Bewerbung wurde angenommen. Wie es weitergeht, bespricht das Team mit dir auf dem Support-Server.", "Your application was accepted. The team will talk through the next steps with you on the support server."],
    line: ["Schön, dass du dabei bist!", "Great to have you!"],
    action: "proud", happy: true, gesture: "cheer",
  },
  denied: {
    title: ["Diesmal nicht", "Not this time"],
    text: ["Deine Bewerbung wurde abgelehnt. Für einen neuen Versuch muss das Team sie erst wieder freigeben. Frag dafür auf dem Support-Server nach.", "Your application was declined. To try again, the team has to reopen it first. Ask on the support server."],
    line: ["Danke, dass du es versucht hast.", "Thanks for giving it a try."],
    action: "sad", gesture: "nod",
  },
  withdrawn: {
    title: ["Zurückgezogen", "Withdrawn"],
    text: ["Du hast deine Bewerbung zurückgezogen. Möchtest du es doch noch einmal versuchen, kann das Team sie auf dem Support-Server wieder freigeben.", "You withdrew your application. If you’d like to try again after all, the team can reopen it on the support server."],
    line: ["Du weißt ja, wo du uns findest.", "You know where to find us."],
    action: "idle", gesture: "nod",
  },
};

export function ApplyStatus({ application, justSent, onWithdraw }: {
  application: TeamApplication;
  justSent: boolean;
  /** Resolves with a message when the application could not be withdrawn. */
  onWithdraw: () => Promise<string>;
}) {
  const { language } = useLanguage();
  const t = (de: string, en: string) => (language === "de" ? de : en);
  const pick = (pair: Pair) => pair[language === "de" ? 0 : 1];
  const status: ApplicationStatus = Object.hasOwn(STATES, application.status) ? application.status : "open";
  const state = STATES[status];
  const [line, setLine] = useState("");
  const [copied, setCopied] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [problem, setProblem] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const day = (seconds: number) => new Date(seconds * 1000).toLocaleDateString(language === "de" ? "de-DE" : "en-GB", { day: "numeric", month: "long", year: "numeric" });
  const ended = status === "withdrawn" ? application.updated_at : application.decided_at;
  const title = justSent && status === "open" ? t("Deine Bewerbung ist da", "We’ve got your application") : pick(state.title);

  const copy = async () => {
    try { await navigator.clipboard.writeText(application.ticket); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* the number stays selectable */ }
  };
  const withdraw = async () => {
    if (withdrawing) return;
    setWithdrawing(true);
    const message = await onWithdraw();
    setWithdrawing(false);
    setProblem(message);
    if (!message) dialog.current?.close();
  };

  return (
    <>
      <ApplySteps stage="answer" finished={status !== "open"} />
      <section className={`${styles.band} ${styles.verdict}`} data-sky={roleSky(application.role_key)} data-status={status} data-theme-fixed style={{ viewTransitionName: "apply-sky" }}>
        <div>
          <h1 tabIndex={-1} id="application-status">{title}</h1>
          <p role="status">{pick(state.text)}</p>
          {status !== "open" && (
            <a className={`${base.button} ${styles.onSky}`} href={SUPPORT_INVITE} target="_blank" rel="noopener noreferrer">
              {t("Zum Support-Server", "Open support server")}<ArrowUpRight size={18} data-move="up" aria-hidden="true" />
            </a>
          )}
        </div>
        <TeamCloudy greet={status === "open" && !justSent} celebrate={justSent || status === "accepted"} className={styles.verdictCloudy} beat={`${status}-${justSent}`} gesture={justSent ? "cheer" : state.gesture} action={state.action} happy={state.happy || justSent}
          lookX={-0.8} lookY={0.2} label={t("Cloudy antippen", "Tap Cloudy")} line={line} bubble="left" onTap={() => setLine((value) => (value ? "" : pick(state.line)))} />
      </section>

      <div className={styles.record}>
        <ol className={styles.timeline} aria-label={t("Verlauf", "Timeline")}>
          <li data-state="done"><i aria-hidden="true"><Check size={14} strokeWidth={3} /></i><strong>{t("Eingereicht", "Submitted")}</strong><span>{day(application.created_at)}</span></li>
          <li data-state={status === "open" ? "current" : "done"}><i aria-hidden="true">{status !== "open" && <Check size={14} strokeWidth={3} />}</i>
            <strong>{t("Prüfung durch das Team", "Team review")}</strong><span>{status === "open" ? t("Läuft", "In progress") : t("Beendet", "Finished")}</span></li>
          <li data-state={status === "open" ? "next" : status === "accepted" ? "done" : "ended"}><i aria-hidden="true">{status === "accepted" ? <Check size={14} strokeWidth={3} /> : status !== "open" && <X size={14} strokeWidth={3} />}</i>
            <strong>{status === "accepted" ? t("Angenommen", "Accepted") : status === "denied" ? t("Abgelehnt", "Declined") : status === "withdrawn" ? t("Zurückgezogen", "Withdrawn") : t("Entscheidung", "Decision")}</strong>
            <span>{status === "open" ? t("Steht noch aus", "Still to come") : ended > 0 ? day(ended) : ""}</span></li>
        </ol>

        <div>
          {application.reason && (
            <blockquote className={styles.reason}>
              <h2>{t("Rückmeldung des Teams", "Feedback from the team")}</h2>
              <p>{application.reason}</p>
            </blockquote>
          )}
          <dl className={styles.facts}>
            <div><dt>{t("Rolle", "Role")}</dt><dd>{application.role_label}</dd></div>
            <div><dt>{t("Bewerbungsnummer", "Reference")}</dt><dd>
              <span>{application.ticket}</span>
              <button type="button" className={`${base.button} ${base.plain}`} onClick={copy} aria-label={t("Bewerbungsnummer kopieren", "Copy reference")}>
                {copied ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
              </button>
              <span className={base.visuallyHidden} role="status">{copied ? t("Kopiert", "Copied") : ""}</span>
            </dd></div>
          </dl>
          <details className={styles.sent}>
            <summary>{t("Deine Antworten", "Your answers")}<ChevronDown size={20} aria-hidden="true" /></summary>
            <ol className={styles.answers}>
              {(application.questions || []).map((question, index) => (
                <li key={index}><h3>{applicationQuestion(question, language)}</h3><p>{application.answers?.[index] || "–"}</p></li>
              ))}
            </ol>
          </details>
          {status === "open" && (
            <button type="button" className={base.button} onClick={() => { setProblem(""); dialog.current?.showModal(); }}>{t("Bewerbung zurückziehen", "Withdraw application")}</button>
          )}
        </div>
      </div>

      <dialog ref={dialog} className={styles.dialog} aria-labelledby="withdraw-title" onCancel={(event) => { if (withdrawing) event.preventDefault(); }}>
        <h2 id="withdraw-title">{t(`Bewerbung ${application.ticket} zurückziehen?`, `Withdraw application ${application.ticket}?`)}</h2>
        <p>{t("Das lässt sich nicht rückgängig machen. Neu bewerben kannst du dich erst, wenn das Team dich wieder freigibt.", "This can’t be undone. You can only apply again once the team reopens your application.")}</p>
        {problem && <p className={styles.problem} role="alert">{problem}</p>}
        <div className={styles.actions}>
          <button type="button" className={base.button} autoFocus onClick={() => { if (!withdrawing) dialog.current?.close(); }}>{t("Abbrechen", "Cancel")}</button>
          <button type="button" className={`${base.button} ${base.danger}`} aria-disabled={withdrawing || undefined} onClick={withdraw}>
            {withdrawing && <LoaderCircle className={base.spinner} size={18} aria-hidden="true" />}{t("Zurückziehen", "Withdraw")}
          </button>
        </div>
      </dialog>
    </>
  );
}
