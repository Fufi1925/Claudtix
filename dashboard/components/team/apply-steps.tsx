"use client";

import { Check } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import base from "./base.module.css";
import styles from "./apply.module.css";

export type Stage = "role" | "questions" | "review" | "answer";
const STAGES: Array<[Stage, string, string]> = [
  ["role", "Rolle", "Role"],
  ["questions", "Fragen", "Questions"],
  ["review", "Prüfen", "Review"],
  ["answer", "Antwort", "Decision"],
];

/** The same four steps stand above every stage of the application. */
export function ApplySteps({ stage, finished = false }: { stage: Stage; finished?: boolean }) {
  const de = useLanguage().language === "de";
  const current = STAGES.findIndex(([id]) => id === stage);
  return (
    <ol className={styles.steps} aria-label={de ? "Ablauf der Bewerbung" : "Application steps"}>
      {STAGES.map(([id, german, english], index) => {
        const done = index < current || (finished && index === current);
        return (
          <li key={id} data-state={done ? "done" : index === current ? "current" : "next"} aria-current={index === current ? "step" : undefined}>
            {done && <Check size={15} strokeWidth={2.6} aria-hidden="true" />}
            {de ? german : english}
            {done && index !== current && <span className={base.visuallyHidden}>{de ? ", erledigt" : ", done"}</span>}
          </li>
        );
      })}
    </ol>
  );
}
