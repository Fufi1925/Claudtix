"use client";

import { Suspense, use, useState, type CSSProperties } from "react";
import Link from "next/link";
import { ArrowUpRight, ChevronRight } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { applicationRole } from "@/lib/application-copy";
import { HOSTING_PARTNER_URL } from "@/lib/hosting-partner";
import { SUPPORT_INVITE } from "@/lib/legal";
import type { TeamMember, TeamProfiles } from "@/lib/public-team";
import type { ApplyRole } from "@/lib/team-application";
import { TEAM_APPLY_PATH } from "@/lib/team-paths";
import { Activity, PersonLinks, PersonName, PersonRole, PersonText, Portrait } from "./team-person";
import { TeamCloudy } from "./team-cloudy";
import base from "./base.module.css";
import styles from "./team.module.css";

export type OpenRole = Pick<ApplyRole, "key" | "label" | "short" | "questions">;
const JOIN = "join";

/**
 * Wide windows: the names are the menu and one person stands on the stage.
 * Phones: everybody is listed below each other, nothing has to be opened.
 * Both come from the same markup, so no content is duplicated or loaded twice.
 */
export function TeamDirectory({ team, profiles, roles, activity }: {
  team: TeamMember[];
  profiles: Promise<TeamProfiles>;
  roles: Promise<OpenRole[]>;
  activity: Promise<Record<string, number>>;
}) {
  const { language } = useLanguage();
  const t = (de: string, en: string) => (language === "de" ? de : en);
  const [selected, setSelected] = useState(team[0].id);
  const [line, setLine] = useState("");
  const index = selected === JOIN ? team.length : team.findIndex((member) => member.id === selected);
  const person = team[index];

  const select = (id: string) => { setSelected(id); setLine(""); };
  const talk = (text: string) => setLine((current) => (current ? "" : text));
  const invite = t("Hier ist noch Platz für dich.", "There’s still room for you here.");

  return (
    <main data-no-translate data-page-layout="team" className={`${base.page} ${styles.page}`}>
      <div className={base.container}>
        <header className={styles.head}>
          <h1 className={base.title}>{t("Das Team hinter CloudTIX", "The team behind CloudTIX")}</h1>
          <p className={base.lead}>{t("Wer den Bot entwickelt, betreibt und dir im Support antwortet.", "The people who build the bot, run it and answer you in support.")}</p>
        </header>

        <div className={styles.company} style={{ "--index": index, "--last": team.length } as CSSProperties}>
          <ul className={styles.names} aria-label={t("Teammitglieder", "Team members")}>
            {team.map((member) => (
              <li key={member.id}>
                <button type="button" aria-pressed={selected === member.id} aria-controls={`team-${member.id}`} onClick={() => select(member.id)}>
                  <PersonName member={member} profiles={profiles} />
                </button>
              </li>
            ))}
            <Suspense fallback={null}>
              <JoinName roles={roles} selected={selected === JOIN} onSelect={() => select(JOIN)}>{t("Und du?", "And you?")}</JoinName>
            </Suspense>
          </ul>

          <div className={styles.stage}>
            <TeamCloudy className={styles.stageCloudy} beat={selected} gesture={selected === JOIN ? "cheer" : "hop"}
              happy={selected === JOIN} action={selected === JOIN ? "idle" : "curious"} lookX={-0.5} lookY={0.9}
              label={t("Cloudy antippen", "Tap Cloudy")} line={line} bubble={index * 2 > team.length ? "left" : "right"}
              onTap={() => talk(person ? t(`Das ist ${person.name}.`, `This is ${person.name}.`) : invite)} />
            {team.map((member) => (
              <section key={member.id} id={`team-${member.id}`} className={styles.person} data-active={selected === member.id || undefined} aria-labelledby={`team-${member.id}-name`}>
                <Portrait member={member} profiles={profiles} />
                <div className={styles.identity}>
                  <h2 id={`team-${member.id}-name`}><PersonName member={member} profiles={profiles} /></h2>
                  <p className={styles.role}><PersonRole member={member} /></p>
                </div>
                <div className={styles.details}>
                  <PersonText member={member} />
                  <Activity id={member.id} activity={activity} />
                  <PersonLinks member={member} profile />
                </div>
              </section>
            ))}
            <Suspense fallback={null}>
              <JoinPanel roles={roles} active={selected === JOIN} />
            </Suspense>
          </div>
        </div>

        <ul className={styles.contacts}>
          <li><a href={SUPPORT_INVITE} target="_blank" rel="noopener noreferrer">
            <span><strong>{t("Support-Server", "Support server")}</strong>{t("Fragen stellen, Fehler melden, Ideen teilen", "Ask questions, report bugs, share ideas")}</span>
            <ArrowUpRight size={20} aria-hidden="true" />
          </a></li>
          <li><a href={HOSTING_PARTNER_URL} target="_blank" rel="noopener noreferrer">
            <span><strong>Infynix</strong>{t("Offizieller Hosting-Partner für Bot und Schnittstelle", "Official hosting partner for the bot and API")}</span>
            <ArrowUpRight size={20} aria-hidden="true" />
          </a></li>
        </ul>
      </div>
    </main>
  );
}

/** The free seat only exists while the bot reports an open role. */
function JoinName({ roles, selected, onSelect, children }: { roles: Promise<OpenRole[]>; selected: boolean; onSelect: () => void; children: string }) {
  if (!use(roles).length) return null;
  return <li><button type="button" aria-pressed={selected} aria-controls="team-join" onClick={onSelect}>{children}</button></li>;
}

function JoinPanel({ roles, active }: { roles: Promise<OpenRole[]>; active: boolean }) {
  const open = use(roles);
  const { language } = useLanguage();
  const t = (de: string, en: string) => (language === "de" ? de : en);
  if (!open.length) return null;
  return (
    <section id="team-join" className={styles.join} data-active={active || undefined} aria-labelledby="team-join-title">
      <h2 id="team-join-title">{t("Und du?", "And you?")}</h2>
      <p className={styles.about}>{t("Diese Rollen sind gerade offen. Du bewirbst dich mit deinem Discord-Konto, einmal pro Person.", "These roles are open right now. You apply with your Discord account, once per person.")}</p>
      <ul className={styles.openRoles}>
        {open.map((role) => {
          const copy = applicationRole(role, language);
          return (
            <li key={role.key}><Link href={`${TEAM_APPLY_PATH}?rolle=${encodeURIComponent(role.key)}`} prefetch={false}>
              <span><strong>{copy.label}</strong>{copy.short}</span>
              <ChevronRight size={20} aria-hidden="true" />
            </Link></li>
          );
        })}
      </ul>
    </section>
  );
}
