"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Check, LoaderCircle, Pencil, Send } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { applicationQuestion, applicationRole } from "@/lib/application-copy";
import { answerLength, answered, firstMissing, roleSky, type ApplyLimits, type ApplyRole, type ApplyStep } from "@/lib/team-application";
import { TeamCloudy } from "./team-cloudy";
import { ApplySteps } from "./apply-steps";
import base from "./base.module.css";
import styles from "./apply.module.css";

/** Cloudy flies along the questions, so progress is visible from across the room. */
function FlightPath({ done, count, position, children }: { done: boolean[]; count: number; position: number; children: ReactNode }) {
  return (
    <div className={styles.flight} style={{ "--at": count ? position / count : 0 } as CSSProperties}>
      {children}
      <div className={styles.track} aria-hidden="true">
        <i />
        {Array.from({ length: count + 1 }, (_, index) => (
          <b key={index} style={{ left: `${(index / count) * 100}%` }} data-done={done[index] || undefined} data-current={index === position || undefined} />
        ))}
      </div>
    </div>
  );
}

export function ApplyForm({ role, limits, answers, step, stored, sending, problem, onAnswer, onStep, onLeave, onSubmit }: {
  role: ApplyRole;
  limits: ApplyLimits;
  answers: string[];
  step: ApplyStep;
  /** false when this browser refuses to keep the draft. */
  stored: boolean;
  sending: boolean;
  problem: ReactNode;
  onAnswer: (index: number, value: string) => void;
  onStep: (step: ApplyStep) => void;
  onLeave: () => void;
  onSubmit: () => void;
}) {
  const { language } = useLanguage();
  const t = (de: string, en: string) => (language === "de" ? de : en);
  const count = role.question_list.length;
  const done = answers.map((value) => answered(value, limits));
  const complete = done.filter(Boolean).length;
  const review = step === "review";
  const position = review ? count : step;
  const [refused, setRefused] = useState<number | null>(null);
  const [misses, setMisses] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const [trail, setTrail] = useState({ position, forward: true });
  if (trail.position !== position) setTrail({ position, forward: position > trail.position });
  const mounted = useRef(false);

  useEffect(() => {
    if (!mounted.current) { mounted.current = true; return; }
    // A keyboard keeps writing. On touch screens the question is announced first
    // instead of covering it with the on-screen keyboard.
    const typing = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    (typing && !review ? field.current : heading.current)?.focus({ preventScroll: true });
    const top = heading.current?.getBoundingClientRect().top ?? 0;
    if (top < 90 || top > innerHeight * 0.6) heading.current?.scrollIntoView({ block: "center" });
  }, [position, review]);

  const missing = refused !== null && refused === step && !done[refused];
  const refuse = (index: number) => {
    setRefused(index);
    setMisses((value) => value + 1);
    if (index !== step) onStep(index);
    else field.current?.focus();
  };
  const next = () => {
    if (review) {
      const index = firstMissing(answers, limits);
      if (index >= 0) refuse(index); else onSubmit();
    } else if (!done[step]) refuse(step);
    else onStep(step + 1 < count ? step + 1 : "review");
  };

  const line = missing ? t("Ein bisschen mehr noch.", "A bit more, please.")
    : review ? complete === count ? t("Alles beantwortet!", "All answered!") : ""
      : position === count - 1 ? t("Die letzte Frage.", "The last question.")
        : count > 3 && position === Math.floor(count / 2) ? t("Schon die Hälfte!", "Halfway there!") : "";
  const label = applicationRole(role, language).label;
  const question = review ? "" : applicationQuestion(role.question_list[step], language);
  const value = review ? "" : answers[step];
  const length = answerLength(value);

  return (
    <>
      <ApplySteps stage={review ? "review" : "questions"} />
      <section className={styles.band} data-sky={roleSky(role.key)} data-theme-fixed style={{ viewTransitionName: "apply-sky" }}>
        <div className={styles.bandHead}>
          <div>
            <h1>{t("Bewerbung als ", "Application: ")}{label}</h1>
            <p role="status">{review
              ? t(`${complete} von ${count} Fragen beantwortet`, `${complete} of ${count} questions answered`)
              : t(`Frage ${step + 1} von ${count}`, `Question ${step + 1} of ${count}`)}</p>
          </div>
          <button type="button" className={`${base.button} ${styles.onSky}`} onClick={onLeave}>{t("Andere Rolle", "Change role")}</button>
        </div>
        <FlightPath done={done} count={count} position={position}>
          <TeamCloudy greet={false} className={styles.flyingCloudy} beat={`${position}-${misses}`} gesture={missing ? "droop" : review && complete === count ? "cheer" : "hop"}
            action={missing ? "curious" : "idle"} happy={review && complete === count} lookX={0.1} lookY={missing ? 1 : 0.7}
            label={t("Cloudy antippen", "Tap Cloudy")} line={line} bubble={position * 2 > count ? "left" : "right"} />
        </FlightPath>
      </section>

      <div className={styles.desk}>
        <nav className={styles.index} aria-label={t("Fragen", "Questions")}>
          <ol>
            {role.question_list.map((text, index) => (
              <li key={index}>
                <button type="button" aria-current={index === step ? "step" : undefined} onClick={() => onStep(index)}>
                  <span data-done={done[index] || undefined}>{done[index] ? <Check size={15} strokeWidth={2.6} aria-hidden="true" /> : index + 1}</span>
                  <span>{applicationQuestion(text, language)}{done[index] && <em className={base.visuallyHidden}>{t(", beantwortet", ", answered")}</em>}</span>
                </button>
              </li>
            ))}
            <li><button type="button" aria-current={review ? "step" : undefined} onClick={() => onStep("review")}>
              <span><Send size={14} aria-hidden="true" /></span><span>{t("Prüfen und abschicken", "Review and submit")}</span>
            </button></li>
          </ol>
        </nav>

        <div className={styles.sheet} key={position} data-direction={trail.forward ? "forward" : "back"}>
          {review ? (
            <>
              <h2 ref={heading} tabIndex={-1}>{t("Passt alles?", "All good?")}</h2>
              <ol className={styles.answers}>
                {role.question_list.map((text, index) => (
                  <li key={index} data-missing={!done[index] || undefined}>
                    <h3>{applicationQuestion(text, language)}</h3>
                    <p>{answers[index].trim() || t("Noch keine Antwort", "No answer yet")}</p>
                    <button type="button" className={`${base.button} ${base.plain}`} onClick={() => onStep(index)}>
                      <Pencil size={16} aria-hidden="true" />{done[index] ? t("Ändern", "Edit") : t("Beantworten", "Answer")}
                      <span className={base.visuallyHidden}>{t(`: Frage ${index + 1}`, `: question ${index + 1}`)}</span>
                    </button>
                  </li>
                ))}
              </ol>
              <p className={styles.terms}>{t("Deine Antworten sehen nur du und das zuständige Team. Nach dem Abschicken lassen sie sich nicht mehr ändern, und pro Person gibt es eine Bewerbung.", "Only you and the responsible team members can see your answers. They can’t be changed after submitting, and there is one application per person.")}{" "}
                <a href={language === "de" ? "/privacy?lang=de" : "/privacy"} target="_blank">{t("Datenschutz", "Privacy")}</a>
              </p>
            </>
          ) : (
            <>
              <h2 ref={heading} tabIndex={-1}><label htmlFor="application-answer">{question}</label></h2>
              <textarea id="application-answer" ref={field} value={value} rows={7} maxLength={limits.max} readOnly={sending}
                aria-invalid={missing || undefined} aria-describedby="application-hint"
                onChange={(event) => onAnswer(step, event.target.value)}
                onKeyDown={(event) => { if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); next(); } }} />
              <div className={styles.hint} id="application-hint">
                <p data-state={missing ? "missing" : done[step] ? "done" : undefined}>
                  {done[step]
                    ? stored ? t("Entwurf in diesem Browser gespeichert", "Draft saved in this browser") : t("Dieser Browser speichert keinen Entwurf", "This browser can’t save a draft")
                    : length === 0
                      ? t(`Mindestens ${limits.min} Zeichen`, `At least ${limits.min} characters`)
                      : limits.min - length === 1 ? t("Noch 1 Zeichen", "1 more character") : t(`Noch ${limits.min - length} Zeichen`, `${limits.min - length} more characters`)}
                </p>
                {value.length > limits.max * 0.8 && <p>{value.length} / {limits.max}</p>}
              </div>
            </>
          )}
          {problem}
          <div className={styles.actions}>
            {position > 0 && (
              <button type="button" className={base.button} onClick={() => onStep(position - 1)}>
                <ArrowLeft size={18} data-move="left" aria-hidden="true" />{t("Zurück", "Back")}
              </button>
            )}
            <button type="button" className={`${base.button} ${base.primary}`} aria-disabled={sending || undefined} onClick={() => { if (!sending) next(); }}>
              {review
                ? sending ? <><LoaderCircle className={base.spinner} size={18} aria-hidden="true" />{t("Wird abgeschickt", "Submitting")}</> : <><Send size={18} aria-hidden="true" />{t("Bewerbung abschicken", "Submit application")}</>
                : <>{step + 1 < count ? t("Weiter", "Next") : t("Antworten prüfen", "Review answers")}<ArrowRight size={18} data-move="right" aria-hidden="true" /></>}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
