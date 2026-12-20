"use client";
import { DashboardHeadingContent, DashboardPrimaryAction } from "@/components/dashboard/dashboard-page-header";

/**
 * ╔══════════════════════════════════════════════════════════════════╗
 * ║                                                                  ║
 * ║   ░█▀▀░█▀█░█▀▄░█▀▀░█░█   ░█▀▄░█▀▀░█░█░█▀▀                     ║
 * ║   ░█░░░█░█░█░█░█▀▀░▄▀▄   ░█░█░█▀▀░▀▄▀░▀▀█                     ║
 * ║   ░▀▀▀░▀▀▀░▀▀░░▀▀▀░▀░▀   ░▀▀░░▀▀▀░░▀░░▀▀▀                     ║
 * ║                                                                  ║
 * ║           © 2026 CloudTIX Devs — All Rights Reserved               ║
 * ║                                                                  ║
 * ║   discord  ──  https://discord.gg/F3TedBAVZT                      ║
 * ║   youtube  ──  https://youtube.com/@UniversityBotDevs                   ║
 * ║                                                                  ║
 * ╚══════════════════════════════════════════════════════════════════╝
 */

import { use, useEffect, useState } from "react";
import { Info, LogOut, Medal, RefreshCcw, UserMinus, UserPlus } from "lucide-react";
import { api } from "@/lib/api";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import styles from "./invites.module.css";

type Invite = { user_id: string; total: number; left: number; fake: number; rejoin: number };
type Result = { revision: number; rows: Invite[]; failed: boolean };

export default function InvitesPage(props: { params: Promise<{ guildId: string }> }) {
  const { guildId } = use(props.params);
  return <InviteBoard key={guildId} guildId={guildId} />;
}

function InviteBoard({ guildId }: { guildId: string }) {
  const { language } = useLanguage();
  const en = language === "en";
  const t = (de: string, english: string) => en ? english : de;
  const number = new Intl.NumberFormat(en ? "en-GB" : "de-DE");
  const [revision, refresh] = useState(0);
  const [result, setResult] = useState<Result>();
  const pending = result?.revision !== revision;

  useEffect(() => {
    let active = true;
    api.getInvites(guildId).then(response => {
      if (!Array.isArray(response.data)) throw new Error("Missing leaderboard");
      if (active) setResult({ revision, rows: response.data, failed: false });
    }).catch(() => {
      if (active) setResult(last => ({ revision, rows: last?.rows ?? [], failed: true }));
    });
    return () => { active = false; };
  }, [guildId, revision]);

  const rows = result?.rows ?? [];
  const sum = (field: "total" | "left" | "fake") => rows.reduce((total, row) => total + row[field], 0);
  const total = t("Gesamt", "Total");
  const left = t("Verlassen", "Left");
  const fake = t("Verdächtig", "Flagged");
  const stats = [
    { label: total, value: sum("total"), icon: UserPlus },
    { label: left, value: sum("left"), icon: LogOut },
    { label: fake, value: sum("fake"), icon: UserMinus },
    { label: t("Höchstwert", "Highest total"), value: rows[0]?.total ?? 0, icon: Medal },
  ];
  return <div className={styles.board}>
    <DashboardHeadingContent><h2>{t("Einladungen", "Invites")}</h2></DashboardHeadingContent>
    <DashboardPrimaryAction>
      <button type="button" disabled={pending} onClick={() => refresh(value => value + 1)}>
        <RefreshCcw size={17} aria-hidden className={pending ? "animate-spin" : undefined} />
        {t("Bestenliste aktualisieren", "Refresh leaderboard")}
      </button>
    </DashboardPrimaryAction>

    {pending && <p role="status">{t("Lade Einladungen …", "Loading invites…")}</p>}
    {!pending && result?.failed && <p role="alert">
      {rows.length ? t("Aktualisierung fehlgeschlagen. Du siehst den letzten Stand.", "Refresh failed. Showing the last available figures.")
        : t("Einladungen konnten nicht geladen werden. Aktualisiere die Bestenliste.", "Couldn’t load invites. Refresh the leaderboard to try again.")}
    </p>}

    {result && !result.failed && !rows.length && <section className={styles.empty}>
      <UserPlus size={24} aria-hidden />
      <h2>{t("Noch keine Einladungen", "No invites yet")}</h2>
      <p>{t("Sobald jemand über eine erfasste Einladung beitritt, erscheint hier die Rangliste.",
        "The leaderboard appears when someone joins using a tracked invite.")}</p>
    </section>}

    {rows.length > 0 && <>
      <dl className={styles.totals} aria-label={t("Zahlen der angezeigten Mitglieder", "Figures for listed members")}>
        {stats.map(({ label, value, icon: Icon }) => <div key={label}>
          <dt><Icon size={16} aria-hidden />{label}</dt>
          <dd>{number.format(value)}</dd>
        </div>)}
      </dl>
      <section className={styles.ranking} aria-labelledby="invite-ranking">
        <h2 id="invite-ranking">{t("Rangliste", "Leaderboard")}</h2>
        <p>{t("Die Zahlen oben beziehen sich auf die bis zu 20 Mitglieder dieser Liste.",
          "The figures above cover up to 20 members on this list.")}</p>
        <ol role="list">
          {rows.map((entry, index) => <li key={entry.user_id}>
            <div className={styles.member}>
              <span className={styles.place}>
                <span className="sr-only">{t("Rang", "Rank")} </span>{index + 1}
              </span>
              <code data-no-translate>{entry.user_id}</code>
            </div>
            <dl className={styles.counts}>
              <div><dt>{total}</dt><dd>{number.format(entry.total)}</dd></div>
              <div><dt>{t("Netto", "Net")}</dt><dd>{number.format(entry.total - entry.left - entry.fake - entry.rejoin)}</dd></div>
              <div><dt>{left}</dt><dd>{number.format(entry.left)}</dd></div>
              <div><dt>{fake}</dt><dd>{number.format(entry.fake)}</dd></div>
              <div><dt>{t("Erneut dabei", "Rejoined")}</dt><dd>{number.format(entry.rejoin)}</dd></div>
            </dl>
          </li>)}
        </ol>
      </section>
    </>}

    <aside className={styles.guide}>
      <h2><Info size={17} aria-hidden />{t("So zählt CloudTIX", "How invite counts work")}</h2>
      <p>{t("CloudTIX erfasst Beitritte automatisch. Für den Nettowert werden Austritte, verdächtige Beitritte und erneute Beitritte abgezogen.",
        "CloudTIX tracks joins automatically. The net count excludes departures, flagged joins and repeat joins.")}</p>
      <p>{t("Mit dem Befehl", "Use")} <code data-no-translate>,invitelogging #channel</code>{" "}
        {t("aktivierst du Live-Protokolle. Admins können die Zahlen korrigieren.",
          "to enable live logs. Admins can adjust the counts.")}</p>
    </aside>
  </div>;
}
