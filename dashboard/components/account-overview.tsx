"use client";

import { useId, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Disclosure, Group, LinkRow, Row, Segmented, useAccountCopy } from "@/components/account-ui";

export type AccountStats = {
  guilds: number; total_xp: number; messages: number; highest_level: number; last_active: number; activity?: any;
};

export function AccountHeader({ name, username, image }: { name: string; username: string; image?: string | null }) {
  return (
    <header className="ct-profile">
      <svg className="ct-profile-cloud" viewBox="0 0 120 80" aria-hidden><path d="M29 77C15 77 6 68 6 57c0-10 7-19 18-21 2-13 12-22 25-22 11 0 20 6 25 15 3-2 7-3 11-3 12 0 22 10 22 22v1c6 2 10 7 10 13 0 9-8 15-19 15H29Z" /></svg>
      {/* eslint-disable-next-line @next/next/no-img-element -- Discord avatars are already small and must not pass through the optimizer. */}
      {image ? <img src={image} alt="" width={72} height={72} /> : <span className="ct-initials" aria-hidden>{name.slice(0, 2).toUpperCase()}</span>}
      <div><h1>{name}</h1><p>@{username}</p></div>
    </header>
  );
}

export function AccountServers({ manageable, connected }: { manageable: number | null; connected: number | null }) {
  const { t, number } = useAccountCopy();
  const unavailable = t("Nicht verfügbar", "Unavailable");
  return (
    <Group title="Server">
      <LinkRow href="/dashboard/guilds" label={t("Server verwalten", "Manage servers")}
        detail={manageable === null ? unavailable : connected === null ? undefined : t(`${number(connected)} davon mit CloudTIX`, `${number(connected)} with CloudTIX`)}
        value={number(manageable)} />
      <LinkRow href="/dashboard/guilds" label={t("Dashboard öffnen", "Open dashboard")} />
    </Group>

  );
}

export function AccountOverview({ userId, stats, servers, createdAt }: {
  userId: string; stats: AccountStats | null; servers: React.ReactNode; createdAt: number | null;
}) {
  const { t, number, day } = useAccountCopy();
  const progress = stats?.activity?.best_progress;
  const activeGuild = stats?.activity?.active_guild;
  const percent = Math.max(0, Math.min(100, Number(progress?.percent) || 0));

  const server = (item: any) => item?.guild_name || (item?.guild_id ? `Server ${item.guild_id}` : "–");
  return <>
    {!stats
      ? <Group title="Level"><p className="ct-text">{t("Deine Level-Daten sind gerade nicht erreichbar. Lade die Seite später noch einmal.", "Your level data can’t be reached right now. Reload the page later.")}</p></Group>
      : <Group title={t("Dein bestes Level", "Your best level")}>
        {progress ? <div className="ct-level">
          <p><strong>Level {number(progress.level)}</strong><span>{server(progress)}</span></p>
          <div className="ct-meter" role="progressbar" aria-label={t("Fortschritt zum nächsten Level", "Progress to the next level")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)}><i style={{ width: `${percent}%` }} /></div>
          <p><span>{number(progress.current)} {t("von", "of")} {number(progress.needed)} XP</span><span>{t("bis Level", "to level")} {number(Number(progress.level) + 1)}</span></p>
        </div> : <p className="ct-text">{t("Schreib auf einem Server mit aktivem Level-System, dann siehst du hier deinen Fortschritt.", "Chat on a server that uses leveling and your progress will show up here.")}</p>}
      </Group>}

    {stats && <ActivityChart activity={stats.activity} />}

    <Group title={t("Insgesamt", "All time")} note={t("XP und Nachrichten zählt das Level-System von CloudTIX.", "XP and messages are counted by CloudTIX leveling.")}>
      <Row label={t("Gesammelte XP", "XP earned")} value={number(stats?.total_xp)} detail={stats ? t(`Auf ${number(stats.guilds)} aktiven Servern`, `Across ${number(stats.guilds)} active servers`) : undefined} />
      <Row label={t("Nachrichten", "Messages")} value={number(stats?.messages)} />
      <Row label={t("Aktivster Server", "Most active server")} value={activeGuild ? server(activeGuild) : "–"} />
      <Row label={t("Zuletzt aktiv", "Last active")} value={stats?.last_active ? day(stats.last_active) : "–"} />
    </Group>

    {servers}

    <Group title={t("Discord-Konto", "Discord account")}>
      <Row label={t("Erstellt am", "Created")} value={day(createdAt)} />
      <CopyId userId={userId} />
    </Group>
  </>;
}

function CopyId({ userId }: { userId: string }) {
  const { t } = useAccountCopy();
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  return <Row label={t("Discord-ID", "Discord ID")} detail={<code>{userId}</code>}>
    <button type="button" className="ct-button" data-state={state} onClick={async () => {
      try { await navigator.clipboard.writeText(userId); setState("copied"); } catch { setState("failed"); }
      window.setTimeout(() => setState("idle"), 2200);
    }}>
      {state === "copied" ? <Check className="ct-pop" size={17} aria-hidden /> : <Copy size={17} aria-hidden />}
      <span aria-live="polite">{state === "copied" ? t("Kopiert", "Copied") : state === "failed" ? t("Nicht möglich", "Not possible") : t("Kopieren", "Copy")}</span>
    </button>
  </Row>;
}

type Day = { day: number; known?: boolean; messages?: number; xp?: number };

function ActivityChart({ activity }: { activity: any }) {
  const { t, number, locale } = useAccountCopy();
  const [days, setDays] = useState<7 | 30>(7);
  const [picked, setPicked] = useState<number | null>(null);
  const hint = useId();
  const daily: Day[] = Array.isArray(activity?.daily) ? activity.daily.slice(-days) : [];
  const recorded = daily.some(item => item.known);
  const top = Math.max(1, ...daily.map(item => Number(item.messages || 0)));
  const index = picked === null ? daily.length - 1 : Math.min(picked, daily.length - 1);
  const selected = daily[index];
  const date = (item: Day, long = false) => new Date(Number(item.day) * 86400000).toLocaleDateString(locale, { day: "numeric", month: long ? "long" : "short", weekday: long ? "long" : undefined, timeZone: "UTC" });
  const read = (item: Day) => item.known ? `${number(Number(item.messages || 0))} ${t("Nachrichten", "messages")}, ${number(Number(item.xp || 0))} XP` : t("nicht gemessen", "not measured");
  const pick = (event: React.PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    setPicked(Math.max(0, Math.min(daily.length - 1, Math.floor((event.clientX - box.left) / box.width * daily.length))));
  };
  return (
    <Group title={t("Nachrichten pro Tag", "Messages per day")} action={recorded &&
      <Segmented label={t("Zeitraum", "Time range")} value={days} onChange={value => { setDays(value); setPicked(null); }}
        options={[{ value: 7, label: t("7 Tage", "7 days") }, { value: 30, label: t("30 Tage", "30 days") }]} />}>
      {!recorded || !selected
        ? <p className="ct-text">{t("Der Verlauf beginnt mit deiner nächsten Nachricht auf einem Server mit Level-System.", "Your history starts with your next message on a server that uses leveling.")}</p>
        : <>
          <div className="ct-chart">
            <p className="ct-chart-read"><strong>{selected.known ? number(Number(selected.messages || 0)) : "–"}</strong><span>{date(selected, true)}{selected.known ? `, ${number(Number(selected.xp || 0))} XP` : `, ${t("nicht gemessen", "not measured")}`}</span></p>
            <div className="ct-bars" key={days} role="slider" tabIndex={0} aria-label={t("Tag auswählen", "Choose a day")} aria-describedby={hint}
              aria-valuemin={1} aria-valuemax={daily.length} aria-valuenow={index + 1} aria-valuetext={`${date(selected, true)}: ${read(selected)}`}
              onPointerDown={pick} onPointerMove={event => { if (event.pointerType === "mouse" || event.buttons) pick(event); }}
              onKeyDown={event => {
                const next = { ArrowLeft: index - 1, ArrowDown: index - 1, ArrowRight: index + 1, ArrowUp: index + 1, Home: 0, End: daily.length - 1 }[event.key];
                if (next === undefined) return;
                event.preventDefault();
                setPicked(Math.max(0, Math.min(daily.length - 1, next)));
              }}>
              {daily.map((item, position) => <span key={item.day} data-picked={position === index} data-known={!!item.known}>
                <i style={{ height: item.known && item.messages ? `${Math.max(4, Number(item.messages) / top * 100)}%` : "3px", animationDelay: `${position * (days === 7 ? 28 : 8)}ms` }} />
              </span>)}
            </div>
            <p className="ct-chart-axis" aria-hidden><span>{date(daily[0])}</span><span>{date(daily[daily.length - 1])}</span></p>
            <span id={hint} className="ct-sr">{t("Mit den Pfeiltasten wechselst du den Tag.", "Use the arrow keys to change the day.")}</span>
          </div>
          <Row label={t("Zusammen", "Total")} value={`${number(days === 7 ? activity.messages_7d : activity.messages_30d)} ${t("Nachrichten", "messages")}, ${number(days === 7 ? activity.xp_7d : activity.xp_30d)} XP`} />
          <Disclosure label={t("Werte als Tabelle", "Values as a table")}>
            <table><thead><tr><th scope="col">{t("Tag", "Day")}</th><th scope="col">{t("Nachrichten", "Messages")}</th><th scope="col">XP</th></tr></thead>
              <tbody>{[...daily].reverse().map(item => <tr key={item.day}><th scope="row">{date(item)}</th><td>{item.known ? number(Number(item.messages || 0)) : "–"}</td><td>{item.known ? number(Number(item.xp || 0)) : "–"}</td></tr>)}</tbody></table>
          </Disclosure>
        </>}
    </Group>
  );
}
