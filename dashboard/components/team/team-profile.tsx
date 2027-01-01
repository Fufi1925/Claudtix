"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { localizedPublicPath } from "@/lib/public-seo";
import type { TeamMember, TeamProfiles } from "@/lib/public-team";
import { TEAM_PATH } from "@/lib/team-paths";
import { Activity, PersonLinks, PersonName, PersonRole, PersonText, Portrait } from "./team-person";
import base from "./base.module.css";
import styles from "./team.module.css";

/** The shareable page of one person. */
export function TeamProfile({ member, next, profiles, activity }: {
  member: TeamMember;
  next: TeamMember | null;
  profiles: Promise<TeamProfiles>;
  activity: Promise<Record<string, number>>;
}) {
  const { language } = useLanguage();
  const t = (de: string, en: string) => (language === "de" ? de : en);
  return (
    <main data-no-translate data-page-layout="profile" className={`${base.page} ${styles.page}`}>
      <div className={base.container}>
        <nav className={styles.trail} aria-label={t("Team", "Team")}>
          <Link className={`${base.button} ${base.plain}`} href={localizedPublicPath(TEAM_PATH, language)}>
            <ArrowLeft size={18} data-move="left" aria-hidden="true" />{t("Ganzes Team", "Whole team")}
          </Link>
          {next && (
            <Link className={`${base.button} ${base.plain}`} href={localizedPublicPath(`/team/${next.id}`, language)}>
              <span className={base.visuallyHidden}>{t("Weiter zu ", "Next: ")}</span><PersonName member={next} profiles={profiles} />
              <ArrowRight size={18} data-move="right" aria-hidden="true" />
            </Link>
          )}
        </nav>
        <article className={styles.profile}>
          <Portrait member={member} profiles={profiles} />
          <div className={styles.details}>
            <h1 className={base.title}><PersonName member={member} profiles={profiles} /></h1>
            <p className={styles.role}><PersonRole member={member} /></p>
            <PersonText member={member} />
            <Activity id={member.id} activity={activity} />
            <PersonLinks member={member} />
          </div>
        </article>
      </div>
    </main>
  );
}
