"use client";

import { DashboardPrimaryAction } from "./dashboard-page-header";
import { OperationsWorkspace } from "./operations-workspace";
import { WebsiteSelect } from "@/components/ui/website-select";
import { useEffect, useRef, useState } from "react";
import { Clock, Pause, Play, Square, RefreshCw, ChevronLeft, ChevronRight, Users } from "lucide-react";
import { api } from "@/lib/api";
import type { ShiftStatistics as Statistics, ShiftTeam } from "@/lib/shifts";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import styles from "./team-tool.module.css";

const button = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[var(--card-border)] px-3 py-2 text-sm hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";
const field = "min-h-11 min-w-0 rounded-xl border border-[var(--card-border)] bg-[var(--surface)] px-3 py-2 text-base";

export function ShiftStatistics({ guildId: fixedGuildId, initialGuildId = "" }: { guildId?: string; initialGuildId?: string }) {
  const { language } = useLanguage();
  const s = (de: string, en: string) => language === "de" ? de : en;
  const [servers, setServers] = useState<{ id: string; name: string }[]>([]);
  const [guildId, setGuildId] = useState(fixedGuildId || initialGuildId);
  const [serverInput, setServerInput] = useState("");
  const [data, setData] = useState<Statistics | null>(null);
  const [team, setTeam] = useState<ShiftTeam | null>(null);
  const [showTeam, setShowTeam] = useState(false);
  const [target, setTarget] = useState("");
  const [memberInput, setMemberInput] = useState("");
  const [week, setWeek] = useState("");
  const [page, setPage] = useState(0);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [teamError, setTeamError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [revision, setRevision] = useState(0);
  const [now, setNow] = useState(0);
  const [receivedAt, setReceivedAt] = useState(0);
  const generation = useRef(0);
  const mutating = useRef(false);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(performance.now() / 1000), 1000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (fixedGuildId) return;
    let cancelled = false;
    api.getShiftServers().then(result => {
      if (cancelled) return;
      setServers(result.servers);
      setGuildId(current => current || result.servers[0]?.id || "");
    }).catch(err => { if (!cancelled) setError(err instanceof Error ? err.message : "Could not load servers."); });
    return () => { cancelled = true; };
  }, [fixedGuildId]);

  useEffect(() => {
    if (!guildId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const current = ++generation.current;
    setData(null); setTeam(null); setError(""); setLoading(true);
    const refresh = async () => {
      if (mutating.current) { timer = setTimeout(refresh, 1000); return; }
      try {
        const result = await api.getShiftStatistics(guildId, target, week, page);
        if (cancelled || current !== generation.current) return;
        setData(result); setReceivedAt(performance.now() / 1000); setError("");
        if (showTeam && result.can_manage) {
          try {
            const report = await api.getShiftTeam(guildId, week);
            if (!cancelled && current === generation.current) { setTeam(report); setTeamError(""); }
          } catch (err) {
            if (!cancelled && current === generation.current) { setTeam(null); setTeamError(err instanceof Error ? err.message : "Could not load team statistics."); }
          }
        } else { setTeam(null); }
      } catch (err) {
        if (!cancelled && current === generation.current) { setData(null); setTeam(null); setError(err instanceof Error ? err.message : "Could not load shift statistics."); }
      } finally {
        if (!cancelled && current === generation.current) { setLoading(false); timer = setTimeout(refresh, 15000); }
      }
    };
    void refresh();
    return () => { cancelled = true; generation.current++; clearTimeout(timer); };
  }, [guildId, target, week, page, showTeam, revision]);

  const changeServer = (value: string) => { setGuildId(value); setTarget(""); setWeek(""); setPage(0); setShowTeam(false); };
  const action = async (kind: "on" | "off" | "pause" | "resume") => {
    if (mutating.current || target) return;
    mutating.current = true; generation.current++; setBusy(true); setActionError("");
    try { await api.changeShift(guildId, kind); }
    catch (err) { setActionError(err instanceof Error ? err.message : s("Aktion fehlgeschlagen. Aktualisiere den Status.", "Action failed. Refresh the status.")); }
    finally { mutating.current = false; setBusy(false); setRevision(value => value + 1); }
  };
  const fmt = (seconds: number) => {
    const minutes = Math.floor(Math.max(0, seconds) / 60);
    return language === "de" ? `${Math.floor(minutes / 60)} Std. ${minutes % 60} Min.` : `${Math.floor(minutes / 60)} hr ${minutes % 60} min`;
  };
  const stamp = (value: number) => new Intl.DateTimeFormat(language === "de" ? "de-DE" : "en-GB", { timeZone: "Europe/Berlin", dateStyle: "medium", timeStyle: "short" }).format(new Date(value * 1000));
  const current = data?.current;
  const delta = data ? Math.max(0, now - receivedAt) : 0;
  const activeDelta = current?.status === "on" ? delta : 0;
  const pauseDelta = current?.status === "paused" ? delta : 0;
  const status = current?.absence_id ? s("Abwesend", "Absent") : current ? current.status === "paused" ? s("In Pause", "On break") : s("Im Dienst", "On duty") : s("Außer Dienst", "Off duty");
  const weeklyDelta = data && !data.week.archived ? Math.min(activeDelta, Math.max(0, data.week.ends_at - data.as_of)) : 0;

  const Heading = fixedGuildId ? "h3" : "h2";
  const refresh = <button type="button" className={button} disabled={busy || loading || !guildId}
    onClick={() => setRevision(v => v + 1)}><RefreshCw size={16} />{s("Aktualisieren", "Refresh")}</button>;

  return <div className={styles.page} data-no-translate>
    {fixedGuildId ? <header className="flex flex-wrap items-start justify-between gap-3">
      <h2 className="flex items-center gap-2 text-xl font-semibold"><Clock size={22} />{s("Meine Schichten", "My shifts")}</h2>
      {refresh}
    </header> : <DashboardPrimaryAction>{refresh}</DashboardPrimaryAction>}
    <p className={styles.hint}>{s("Die Woche läuft von Montag bis Sonntag. Alle Zeiten gelten für Berlin.", "The week runs from Monday to Sunday. All times use Berlin time.")}</p>
    {!fixedGuildId && <section className={styles.card}>
      <label className="grid gap-2 text-sm">{s("Server auswählen", "Select server")}<WebsiteSelect className={field} value={guildId} disabled={busy} onChange={event => changeServer(event.target.value)}><option value="">{s("Server auswählen", "Select a server")}</option>{guildId && !servers.some(server => server.id === guildId) && <option value={guildId}>{guildId}</option>}{servers.map(server => <option key={server.id} value={server.id}>{server.name}</option>)}</WebsiteSelect></label>
      <details className="mt-3 text-sm"><summary className="cursor-pointer text-slate-400">{s("Server fehlt in der Liste?", "Server missing from the list?")}</summary><p className={`${styles.hint} mt-2`}>{s("Öffne den Dashboard-Link im Discord-Schichtpanel oder gib die Server-ID ein. Mitgliedschaft und Zugriffsrechte werden geprüft.", "Open the dashboard link in the Discord shift panel or enter the server ID. Membership and access are checked.")}</p><form className="mt-3 flex flex-wrap gap-2" onSubmit={event => { event.preventDefault(); if (/^[1-9][0-9]{16,19}$/.test(serverInput)) changeServer(serverInput); }}><input className={`${field} flex-1`} aria-label={s("Server-ID", "Server ID")} value={serverInput} maxLength={20} inputMode="numeric" pattern="[1-9][0-9]{16,19}" required onChange={event => setServerInput(event.target.value)} /><button className={button} disabled={busy}>{s("Öffnen", "Open")}</button></form></details>
    </section>}
    {error && <p role="alert" className={styles.error}>{error}</p>}
    {actionError && <p role="alert" className={styles.error}>{actionError}</p>}
    {target && !data && !loading && <button className={button} onClick={() => { setTarget(""); setPage(0); setShowTeam(false); }}>{s("Meine Daten anzeigen", "View my data")}</button>}
    {loading && <p role="status" className="flex items-center gap-2 py-4"><RefreshCw size={16} className="animate-spin motion-reduce:animate-none" />{s("Schichtdaten werden geladen …", "Loading shift data …")}</p>}
    {!guildId && <p className={styles.hint}>{s("Deine Team-Server erscheinen hier. Du kannst diesen Bereich auch direkt über das Discord-Schichtpanel öffnen.", "Your team servers appear here. You can also open this page directly from the Discord shift panel.")}</p>}
    {data && <>
      {data.can_manage && <section className={`${styles.card} space-y-3`}><Heading className="flex items-center gap-2 font-medium"><Users size={17} />{s("Ansicht der Teamleitung", "Team management view")}</Heading><p className={styles.hint}>{s("Mit deinen bestehenden Leitungsrechten kannst du andere Mitglieder auswählen. Aktionen gelten ausschließlich für deine eigene Schicht.", "Your existing management permissions let you select other members. Shift actions only affect your own shift.")}</p><form className="flex flex-wrap gap-2" onSubmit={event => { event.preventDefault(); if (/^[1-9][0-9]{16,19}$/.test(memberInput)) { setTarget(memberInput); setPage(0); } }}><input className={`${field} flex-1`} inputMode="numeric" maxLength={20} pattern="[1-9][0-9]{16,19}" required value={memberInput} onChange={event => setMemberInput(event.target.value)} placeholder={s("Discord-Nutzer-ID", "Discord user ID")} aria-label={s("Mitglied auswählen", "Select member")} /><button className={button} disabled={busy}>{s("Mitglied anzeigen", "View member")}</button><button className={button} type="button" disabled={busy || !target} onClick={() => { setTarget(""); setPage(0); }}>{s("Meine Daten", "My data")}</button></form></section>}
      {target && <p className={styles.hint}>{s("Statistiken für", "Statistics for")}: <strong>{data.name}</strong></p>}
      <section className={`${styles.card} space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3"><Heading className="font-semibold">{data.guild.name}</Heading><span className={styles.status}>{status}</span></div>
        {current ? <div className="grid gap-2 text-sm"><p>{s("Schichtbeginn", "Shift started")}: {stamp(current.started_at)}</p><p>{s("Aktive Dienstzeit", "Active duty")}: <strong>{fmt(current.active_seconds + activeDelta)}</strong> · {s("Gesamte Laufzeit", "Elapsed time")}: {fmt(current.elapsed_seconds + delta)}</p><p>{s("Pause in dieser Schicht", "Breaks in this shift")}: {fmt(current.pause_seconds + pauseDelta)}</p>{current.paused_at && <p>{current.absence_id ? s("Abwesend / Pause seit", "Absent / break since") : s("Aktuelle Pause seit", "Current break since")}: {stamp(current.paused_at)} · {fmt(current.current_pause_seconds + pauseDelta)}</p>}</div> : <p className={styles.hint}>{s("Du hast gerade keine aktive Schicht.", "No shift is currently active.")}</p>}
        {!target && <div className="flex flex-wrap gap-2"><button className={button} disabled={busy || !data.module_enabled || !!current || !data.can_start} onClick={() => action("on")}><Play size={15} />{s("Schicht starten", "Start shift")}</button><button className={button} disabled={busy || !data.module_enabled || !current} onClick={() => action("off")}><Square size={15} />{s("Schicht beenden", "End shift")}</button><button className={button} disabled={busy || !data.module_enabled || !current} onClick={() => action(current?.status === "paused" ? "resume" : "pause")}><Pause size={15} />{current?.status === "paused" ? s("Pause beenden", "End break") : s("Pause starten", "Start break")}</button></div>}
        {!data.module_enabled && <p className={styles.hint}>{s("Das Schichtmodul ist deaktiviert. Gespeicherte Statistiken bleiben abrufbar.", "The shift module is disabled. Saved statistics remain available.")}</p>}
      </section>
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label={s("Schichtstatistiken", "Shift statistics")}>{[
        [s("Dienstzeit insgesamt", "Total duty time"), fmt(data.total_active_seconds + activeDelta)],
        [s("Gewählte Woche", "Selected week"), fmt(data.week.active_seconds + weeklyDelta)],
        [s("Abgeschlossene Schichten", "Completed shifts"), String(data.completed_count)],
        [s("Pausen insgesamt", "Total breaks"), fmt(data.total_pause_seconds + pauseDelta)],
      ].map(([label, value]) => <article key={label} className={styles.card}><p className={styles.hint}>{label}</p><p className="mt-3 text-xl font-semibold tabular-nums">{value}</p></article>)}</section>
      <section className={`${styles.card} space-y-5`}>
        <div className="flex flex-wrap items-start justify-between gap-3"><div><Heading className="font-semibold">{s("Wochenübersicht", "Weekly overview")}</Heading><p className={styles.hint}>{data.week.start} · {data.week.archived ? s("Abgeschlossen und archiviert", "Closed and archived") : data.week.ends_at <= data.as_of ? s("Archivierung ausstehend", "Archiving pending") : s("Aktuelle Woche", "Current week")}</p></div><label className="grid gap-1 text-xs">{s("Woche / Archiv", "Week / archive")}<WebsiteSelect className={`${field} text-sm`} value={week} disabled={busy} onChange={event => { setWeek(event.target.value); setPage(0); }}><option value="">{s("Aktuelle Woche", "Current week")}</option>{week && !data.archives.some(item => item.start === week) && <option value={week}>{week}</option>}{data.archives.map(item => <option key={item.start} value={item.start}>{item.start}</option>)}</WebsiteSelect></label></div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-7">{data.week.days.map(day => {
          const max = Math.max(3600, ...data.week.days.map(item => item.active_seconds));
          return <article key={day.date} className="min-w-0 rounded-xl border border-[var(--card-border)] p-3"><p className="text-sm font-medium">{new Intl.DateTimeFormat(language === "de" ? "de-DE" : "en-GB", { weekday: "short", timeZone: "Europe/Berlin" }).format(new Date(`${day.date}T12:00:00Z`))}</p><p className="my-2 text-xs tabular-nums">{fmt(day.active_seconds)}</p><div className="h-1.5 overflow-hidden rounded-full bg-white/5" role="img" aria-label={`${day.date}: ${fmt(day.active_seconds)}`}><div className="h-full rounded-full bg-[var(--user-chart-accent)]" style={{ width: `${day.active_seconds / max * 100}%` }} /></div><p className="mt-2 text-[11px] text-slate-500">{s("Pause", "Break")}: {fmt(day.pause_seconds)}</p></article>;
        })}</div>
        <p className={styles.hint}>{s("Pausen sind abgezogen. Laufende Schichten werden an Tages- und Wochengrenzen aufgeteilt. Der Wochenabschluss erfolgt automatisch; auch nach einem Neustart.", "Breaks are deducted. Running shifts are split at day and week boundaries. Weeks are archived automatically, including after a restart.")}</p>
        {data.can_manage && <button type="button" className={button} disabled={busy} onClick={() => setShowTeam(value => !value)}><Users size={16} />{showTeam ? s("Teamübersicht schließen", "Hide team overview") : s("Teamübersicht öffnen", "Show team overview")}</button>}
        {teamError && showTeam && <p role="alert" className={styles.error}>{teamError}</p>}
        {team && !team.members_complete && <p className={styles.hint}>{s("Die Mitgliederliste ist noch nicht vollständig geladen. Gespeicherte Schichten sind enthalten; Teammitglieder ohne Schichten können in der Liste noch fehlen.", "The member list is not fully loaded yet. Saved shifts are included; team members with no shifts may still be missing from the list.")}</p>}
        {team && data.can_manage && <div className="overflow-x-auto" tabIndex={0}><table className="w-full min-w-[540px] text-left text-sm"><caption className="pb-3 text-left font-medium">{s("Team · gewählte Woche", "Team · selected week")}</caption><thead className="text-xs text-slate-500"><tr><th className="p-2">{s("Mitglied", "Member")}</th><th className="p-2">{s("Dienstzeit", "Duty time")}</th><th className="p-2">{s("Pause", "Break")}</th><th className="p-2">{s("Abgeschlossene Schichten", "Completed shifts")}</th></tr></thead><tbody>{team.members.map(member => <tr key={member.user_id} className="border-t border-[var(--card-border)]"><td className="p-2"><button className="text-left underline underline-offset-4" disabled={busy} onClick={() => { setTarget(member.user_id); setPage(0); }}>{member.name}</button></td><td className="p-2 tabular-nums">{fmt(member.active_seconds)}</td><td className="p-2 tabular-nums">{fmt(member.pause_seconds)}</td><td className="p-2">{member.completed_count}</td></tr>)}{!team.members.length && <tr><td className="p-3 text-slate-500" colSpan={4}>{s("In dieser Woche wurden keine Schichten erfasst.", "No shifts recorded this week.")}</td></tr>}</tbody><tfoot><tr className="border-t border-[var(--card-border)]"><th className="p-2">{s("Gesamt", "Total")}</th><td className="p-2">{fmt(team.members.reduce((sum, member) => sum + member.active_seconds, 0))}</td><td className="p-2">{fmt(team.members.reduce((sum, member) => sum + member.pause_seconds, 0))}</td><td className="p-2">{team.members.reduce((sum, member) => sum + member.completed_count, 0)}</td></tr></tfoot></table></div>}
      </section>
      <section className={`${styles.card} space-y-4`}><Heading className="font-semibold">{s("Schichthistorie", "Shift history")}</Heading><div className="overflow-x-auto" tabIndex={0}><table className="w-full min-w-[580px] text-left text-sm"><thead className="text-xs text-slate-500"><tr><th className="p-2">{s("Start · Europe/Berlin", "Start · Europe/Berlin")}</th><th className="p-2">{s("Ende", "End")}</th><th className="p-2">{s("Dienstzeit", "Duty time")}</th><th className="p-2">{s("Pause", "Break")}</th></tr></thead><tbody>{data.history.map(shift => <tr key={shift.id} className="border-t border-[var(--card-border)]"><td className="p-2">{stamp(shift.started_at)}</td><td className="p-2">{shift.ended_at !== null ? stamp(shift.ended_at) : s("Läuft", "Running")}</td><td className="p-2 tabular-nums">{fmt(shift.active_seconds + (shift.ended_at === null ? activeDelta : 0))}</td><td className="p-2 tabular-nums">{fmt(shift.pause_seconds + (shift.ended_at === null ? pauseDelta : 0))}</td></tr>)}{!data.history.length && <tr><td colSpan={4} className="p-3 text-slate-500">{s("Noch keine Schichten vorhanden.", "No shifts yet.")}</td></tr>}</tbody></table></div><div className="flex flex-wrap items-center justify-between gap-3"><span className={styles.hint}>{s("Seite", "Page")} {page + 1} / {Math.max(1, Math.ceil(data.history_count / 15))} · {data.history_count} {s("Einträge", "entries")}</span><div className="flex gap-2"><button className={button} disabled={busy || page === 0} onClick={() => setPage(value => value - 1)}><ChevronLeft size={16} />{s("Zurück", "Previous")}</button><button className={button} disabled={busy || (page + 1) * 15 >= data.history_count} onClick={() => setPage(value => value + 1)}>{s("Weiter", "Next")}<ChevronRight size={16} /></button></div></div></section>
    </>}
    {data && !target && <OperationsWorkspace key={guildId} guildId={guildId} area="team" />}
  </div>;
}
