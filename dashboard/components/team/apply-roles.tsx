"use client";

import { type CSSProperties } from "react";
import { ArrowRight, ChevronDown } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { applicationQuestion, applicationRole } from "@/lib/application-copy";
import { answered, roleSky, type ApplyLimits, type ApplyRole } from "@/lib/team-application";
import { TeamCloudy } from "./team-cloudy";
import base from "./base.module.css";
import styles from "./apply.module.css";

/**
 * One sky per role. Wide windows open the chosen sky sideways, phones downwards.
 * Every question is visible before anybody has to sign in or start writing.
 */
export function ApplyRoles({ roles, limits, drafts, selected, signedIn, notice, onSelect, onStart }: {
  roles: ApplyRole[];
  limits: ApplyLimits;
  drafts: Record<string, string[]>;
  selected: string;
  signedIn: boolean;
  notice: string;
  onSelect: (key: string) => void;
  onStart: (role: ApplyRole) => void;
}) {
  const { language } = useLanguage();
  const t = (de: string, en: string) => (language === "de" ? de : en);
  const index = Math.max(0, roles.findIndex((role) => role.key === selected));
  const current = roles[index];
  return (
    <section className={styles.roles} style={{ "--count": roles.length, "--index": index } as CSSProperties} aria-label={t("Rollen", "Roles")}>
      <TeamCloudy className={styles.roleCloudy} beat={selected} lookX={-0.2} lookY={1} action="curious" label={t("Cloudy antippen", "Tap Cloudy")}
        line={notice} bubble={index * 2 >= roles.length ? "left" : "right"} />
      {roles.map((role, position) => {
        const copy = applicationRole(role, language);
        const open = role.key === current.key;
        const written = (drafts[role.key] || []).filter((value) => answered(value, limits)).length;
        return (
          <article key={role.key} className={styles.role} data-open={open || undefined} data-sky={roleSky(role.key, position)} data-theme-fixed
            style={open ? { viewTransitionName: "apply-sky" } : undefined}>
            <h2>
              <button type="button" aria-expanded={open} aria-controls={`role-${role.key}`} onClick={() => onSelect(role.key)}>
                <span>{copy.label}</span>
                {!role.open && <small>{t("Zurzeit geschlossen", "Currently closed")}</small>}
                {role.open && written > 0 && <small>{t("Entwurf gespeichert", "Draft saved")}</small>}
                <ChevronDown size={22} aria-hidden="true" />
              </button>
            </h2>
            <div className={styles.roleMore} id={`role-${role.key}`}>
              <div>
                <p className={styles.roleShort}>{copy.short}</p>
                <h3>{t("Das fragen wir dich", "What we’ll ask you")}</h3>
                <ol className={styles.preview}>
                  {role.question_list.map((question, number) => <li key={number}>{applicationQuestion(question, language)}</li>)}
                </ol>
                {role.open ? (
                  <button type="button" className={`${base.button} ${base.primary}`} onClick={() => onStart(role)}>
                    {!signedIn
                      ? t("Anmelden und bewerben", "Sign in and apply")
                      : written > 0
                        ? t(`Weiterschreiben, ${written} von ${role.question_list.length}`, `Continue, ${written} of ${role.question_list.length}`)
                        : t("Bewerbung beginnen", "Start application")}
                    <ArrowRight size={18} data-move="right" aria-hidden="true" />
                  </button>
                ) : <p className={styles.closed}>{t("Für diese Rolle nehmen wir gerade niemanden auf.", "We’re not taking anyone on for this role right now.")}</p>}
              </div>
            </div>
          </article>
        );
      })}
    </section>
  );
}
