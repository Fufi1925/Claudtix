"use client";

import { useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import { Activity, ArrowLeft, ChevronRight, Clock3, Headphones, Loader2, Search, Users } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { api } from "@/lib/api";
import type { VoiceStats, VoiceStatsMember, VoiceStatsPeriod } from "@/lib/voice-stats";
import { DashboardReloadAction } from "./dashboard-page-header";

const HOUR = 3_600_000;
const control = "min-h-10 min-w-0 rounded-lg border border-white/15 bg-[#1b1b1b] px-3 text-sm text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";
const action = "cloudtix-workspace-action is-secondary";
const card = "cloudtix-workspace-card rounded-xl border border-white/10 bg-[#171717] p-4 sm:p-5";
const buttonFocus = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";

function duration(ms: number) {
  const seconds = Math.ceil(ms / 1000);
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
}

function Metric({ label, value, note, icon }: { label: string; value: ReactNode; note?: string; icon: ReactNode }) {
  return <article className={card}>
    <div className="flex items-center gap-2 text-sm text-[#b7b7b7]">{icon}{label}</div>
    <strong className="mt-2 block text-2xl font-semibold tabular-nums text-white">{value}</strong>
    {note && <p className="mt-1 text-xs text-[#a8a8a8]">{note}</p>}
  </article>;
}

function VoiceTrend({ trend, step, locale, english }: { trend: VoiceStats["trend"]; step: number; locale: string; english: boolean }) {
  const tick = new Intl.DateTimeFormat(locale, step === HOUR
    ? { hour: "2-digit", minute: "2-digit" }
    : { day: "numeric", month: "short" });
  const tooltip = new Intl.DateTimeFormat(locale, { dateStyle: "medium", ...(step === HOUR ? { timeStyle: "short" } : {}) });
  const label = english ? "Voice time" : "Sprachzeit";
  return <section className={card}>
    <h2 className="text-base font-semibold text-white">{english ? "Activity over time" : "Verlauf der Sprachzeit"}</h2>
    <div className="mt-4 h-56 min-w-0">
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <BarChart data={trend} margin={{ top: 8, right: 6, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.10)" />
          <XAxis dataKey="at" tickFormatter={(value: number) => tick.format(value)} minTickGap={26} tick={{ fill: "#b8b8b8", fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis width={60} tickFormatter={(value: number) => duration(value)} tick={{ fill: "#b8b8b8", fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip labelFormatter={value => tooltip.format(Number(value))} formatter={value => [duration(Number(value)), label]}
            contentStyle={{ background: "#242424", borderColor: "#555", borderRadius: 8 }} labelStyle={{ color: "#fff" }} itemStyle={{ color: "#fff" }} />
          <Bar dataKey="ms" fill="#a8c6e1" radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  </section>;
}

export function VoiceStatsPanel({ guildId }: { guildId: string }) {
  const filterId = useId();
  const { language } = useLanguage();
  const english = language === "en";
  const locale = english ? "en-GB" : "de-DE";
  const formatDate = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
  const [period, setPeriod] = useState<VoiceStatsPeriod>("week");
  const [dates, setDates] = useState({ from: "", to: "" });
  const [range, setRange] = useState<{ from: number; to: number } | null>(null);
  const [dateError, setDateError] = useState(false);
  const [searchDraft, setSearchDraft] = useState("");
  const [search, setSearch] = useState("");
  const [channel, setChannel] = useState("");
  const [selected, setSelected] = useState<VoiceStatsMember | null>(null);
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [channels, setChannels] = useState<VoiceStats["tracking_channels"]>([]);
  const [result, setResult] = useState<{ key: string; data?: VoiceStats; error?: string }>();
  const userId = selected?.id;

  const effectivePeriod = period === "custom" && !range ? "week" : period;
  const params = new URLSearchParams({ period: effectivePeriod });
  if (effectivePeriod === "custom" && range) {
    params.set("from_ms", String(range.from));
    params.set("to_ms", String(range.to));
  }
  if (channel) params.set("channel_id", channel);
  if (userId) params.set("user_id", userId);
  else {
    if (search) params.set("search", search);
    if (page > 1) params.set("page", String(page));
  }
  const query = params.toString();
  const requestKey = `${guildId}/${query}/${revision}`;
  const current = result?.key === requestKey ? result : undefined;
  const data = current?.data;
  const busy = !current;

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setSearch(searchDraft.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timeout);
  }, [searchDraft]);

  useEffect(() => {
    const controller = new AbortController();
    api.getVoiceStats(guildId, query, controller.signal).then(response => {
      if (controller.signal.aborted) return;
      setChannels(response.tracking_channels);
      setResult({ key: requestKey, data: response });
    }).catch((error: Error) => {
      if (!controller.signal.aborted) setResult({ key: requestKey, error: error.message });
    });
    return () => controller.abort();
  }, [guildId, query, requestKey]);

  const reload = () => setRevision(value => value + 1);
  const applyDates = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const start = new Date(`${dates.from}T00:00:00`);
    const end = new Date(`${dates.to}T00:00:00`);
    end.setDate(end.getDate() + 1);
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || start >= end || start.getTime() >= Date.now() ||
      end.getTime() - start.getTime() > (366 * 24 + 1) * HOUR || end.getTime() <= Date.now() - 366 * 24 * HOUR) {
      setDateError(true);
      return;
    }
    setDateError(false);
    setPage(1);
    setRange({ from: start.getTime(), to: end.getTime() });
  };
  const words = english
    ? { day: "24 hours", week: "7 days", month: "30 days", year: "365 days", custom: "Custom range" }
    : { day: "24 Stunden", week: "7 Tage", month: "30 Tage", year: "365 Tage", custom: "Eigener Zeitraum" };
  const channelName = (name: string | null) => name || (english ? "Deleted channel" : "Gelöschter Kanal");
  const displayName = (member: VoiceStatsMember) => member.missing ? (english ? "Former member" : "Ehemaliges Mitglied") : member.name;
  const memberDetail = data?.member || selected;
  const pageCount = Math.max(1, Math.ceil((data?.member_count ?? 0) / 15));

  return <div className="grid min-w-0 gap-4" aria-busy={busy}>
    <DashboardReloadAction onReload={reload} busy={busy} label={english ? "Refresh statistics" : "Statistik aktualisieren"} />
    {memberDetail && <section className={card} aria-label={english ? "Member details" : "Mitgliedsdetails"}>
      <button type="button" className={action} onClick={() => setSelected(null)}><ArrowLeft size={16} />{english ? "Back to overview" : "Zurück zur Übersicht"}</button>
      <h2 className="mt-3 break-words text-xl font-semibold text-white" data-no-translate>{displayName(memberDetail)}</h2>
      <p className="mt-1 break-all text-sm text-[#b7b7b7]" data-no-translate>{memberDetail.username ? `@${memberDetail.username}` : memberDetail.id}</p>
    </section>}

    <section className={card} aria-label={english ? "Voice Stats filters" : "Voice-Stats-Filter"}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2 text-sm text-[#c7c7c7]">
          <label htmlFor={`${filterId}-period`}>{english ? "Period" : "Zeitraum"}</label>
          <select id={`${filterId}-period`} className={control} value={period} onChange={event => { setPeriod(event.target.value as VoiceStatsPeriod); setPage(1); }}>
            {Object.entries(words).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </div>
        <div className="grid gap-2 text-sm text-[#c7c7c7]">
          <label htmlFor={`${filterId}-channel`}>{english ? "Voice channel" : "Sprachkanal"}</label>
          <select id={`${filterId}-channel`} className={control} value={channel} onChange={event => { setChannel(event.target.value); setPage(1); }}>
            <option value="">{english ? "All channels" : "Alle Kanäle"}</option>
            {channels.map(item => <option key={item.id} value={item.id} data-no-translate>{item.name}</option>)}
          </select>
        </div>
      </div>
      {period === "custom" && <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={applyDates}>
        <label className="grid gap-2 text-sm text-[#c7c7c7]">{english ? "From" : "Von"}
          <input type="date" className={control} autoComplete="off" required value={dates.from} onChange={event => setDates(value => ({ ...value, from: event.target.value }))} />
        </label>
        <label className="grid gap-2 text-sm text-[#c7c7c7]">{english ? "Through" : "Bis einschließlich"}
          <input type="date" className={control} autoComplete="off" required value={dates.to} onChange={event => setDates(value => ({ ...value, to: event.target.value }))} />
        </label>
        <button className={action} type="submit">{english ? "Apply dates" : "Zeitraum anwenden"}</button>
        {dateError && <p role="alert" className="w-full text-sm text-[#ffd3d3]">{english ? "Choose a valid range within the past 366 days." : "Wähle einen gültigen Zeitraum innerhalb der letzten 366 Tage."}</p>}
      </form>}
      {data && <p className="mt-4 text-xs text-[#b7b7b7] tabular-nums">{formatDate.format(data.start_ms)} – {formatDate.format(data.end_ms)} · {english ? "Local time" : "Ortszeit"}</p>}
    </section>

    {busy && <div className={`${card} flex items-center gap-2 text-sm text-[#c7c7c7]`} role="status"><Loader2 size={17} className="animate-spin" />{english ? "Loading statistics …" : "Statistik wird geladen …"}</div>}
    {current?.error && <div className={card} role="alert">
      <p className="mb-3 text-sm text-white">{current.error}</p>
      <button className={action} type="button" onClick={reload}>{english ? "Try again" : "Erneut laden"}</button>
    </div>}

    {data && <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label={english ? "Voice time" : "Sprachzeit"} value={duration(data.total_ms)} icon={<Clock3 size={16} />} />
        <Metric label={english ? "Channel visits" : "Kanalbesuche"} value={data.session_count.toLocaleString(locale)} icon={<Headphones size={16} />} />
        {userId
          ? <>
            <Metric label={english ? "Longest visit" : "Längster Besuch"} value={duration(data.longest_ms)} icon={<Activity size={16} />} />
            <Metric label={english ? "Average visit" : "Ø Aufenthaltsdauer"} value={duration(data.total_ms / Math.max(1, data.session_count))} icon={<Clock3 size={16} />} />
          </>
          : <>
            <Metric label={english ? "Active members" : "Aktive Mitglieder"} value={data.unique_members.toLocaleString(locale)}
              icon={<Users size={16} />} note={english ? `${data.live_count} connected at last refresh` : `${data.live_count} beim letzten Abruf im Voice`} />
            <Metric label={english ? "Peak occupancy" : "Höchste Belegung"} value={data.peak.toLocaleString(locale)}
              note={data.peak_at === null ? undefined : formatDate.format(data.peak_at)} icon={<Activity size={16} />} />
          </>}
      </div>
      {data.session_count ? <VoiceTrend trend={data.trend} step={data.step_ms} locale={locale} english={english} /> :
        <p role="status" className={`${card} text-sm text-[#c7c7c7]`}>{english ? "No recorded voice activity in this period." : "In diesem Zeitraum wurde keine Sprachaktivität erfasst."}</p>}
      {!!data.channels.length && <section className={card}>
        <h2 className="mb-3 text-base font-semibold text-white">{english ? "Top voice channels" : "Meistgenutzte Sprachkanäle"}</h2>
        <ol className="divide-y divide-white/10">
          {data.channels.slice(0, 10).map(row => <li key={row.id} className="flex min-w-0 items-center justify-between gap-3 py-2.5 text-sm">
            <div className="min-w-0 flex-1">
              <p className="truncate text-white" data-no-translate>{channelName(row.name)}</p>
              <div aria-hidden="true" className="mt-1.5 h-1 w-full rounded bg-white/10"><div className="h-full rounded bg-[#a8c6e1]" style={{ width: `${(row.ms / data.channels[0].ms) * 100}%` }} /></div>
            </div>
            <span className="shrink-0 tabular-nums text-[#dedede]">{duration(row.ms)}</span>
          </li>)}
        </ol>
      </section>}
      {userId ? (
        !!data.recent.length && <section className={card}>
          <h2 className="mb-3 text-base font-semibold text-white">{english ? "Recent channel visits" : "Letzte Kanalbesuche"}</h2>
          <ol className="divide-y divide-white/10">
            {data.recent.map(row => <li key={`${row.channel_id}/${row.start_ms}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
              <div className="min-w-0"><p className="break-words text-white" data-no-translate>{channelName(row.channel_name)}</p><p className="text-xs text-[#b7b7b7]">{formatDate.format(row.start_ms)} – {formatDate.format(row.end_ms)}</p></div>
              <span className="tabular-nums text-[#dedede]">{duration(row.ms)}</span>
            </li>)}
          </ol>
        </section>
      ) : null}
    </>}

    {!userId && !current?.error && <section className={card}>
      <h2 className="text-base font-semibold text-white">{english ? "Most active members" : "Aktivste Mitglieder"}</h2>
      <label className="relative my-3 block">
        <span className="sr-only">{english ? "Search for a member" : "Mitglied suchen"}</span>
        <Search size={16} className="pointer-events-none absolute left-3 top-3 text-[#b7b7b7]" />
        <input type="search" className={`${control} w-full pl-9`} value={searchDraft} maxLength={80} onChange={event => setSearchDraft(event.target.value)}
          placeholder={english ? "Display name, username or ID" : "Anzeigename, Benutzername oder ID"} />
      </label>
      {data && (data.members.length ? <ul className="divide-y divide-white/10">
        {data.members.map(row => <li key={row.id}>
          <button type="button" onClick={() => setSelected(row)} className={`${buttonFocus} flex w-full min-w-0 items-center gap-3 rounded-lg px-2 py-2.5 text-left text-sm hover:bg-white/5`}>
            <span className="min-w-0 flex-1">
              <strong className="block truncate text-white" data-no-translate>{displayName(row)}</strong>
              <span className="block truncate text-xs text-[#b7b7b7]" data-no-translate>{row.username ? `@${row.username}` : row.id}</span>
            </span>
            <span className="shrink-0 tabular-nums text-white">{duration(row.ms)}</span><ChevronRight size={16} aria-hidden="true" />
          </button>
        </li>)}
      </ul> : <p className="py-2 text-sm text-[#b7b7b7]">{english ? "No matching members in this period." : "Keine passenden Mitglieder für diesen Zeitraum."}</p>)}
      {data && (pageCount > 1 || page > 1) && <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-[#b7b7b7]">
        <button type="button" className={action} disabled={page <= 1} onClick={() => setPage(value => value - 1)}>{english ? "Previous" : "Zurück"}</button>
        <span className="tabular-nums">{page} / {pageCount}</span>
        <button type="button" className={action} disabled={page >= pageCount} onClick={() => setPage(value => value + 1)}>{english ? "Next" : "Weiter"}</button>
      </div>}
    </section>}

    <p className="text-xs leading-relaxed text-[#b7b7b7]">{english
      ? "Includes connection time after activation. Bots and the server’s AFK channel are excluded. Connection history is kept for up to 366 days."
      : "Gezählt wird die Verbindungszeit ab Aktivierung. Bots und der AFK-Kanal des Servers bleiben außen vor. Verbindungsdaten bleiben bis zu 366 Tage verfügbar."}</p>
  </div>;
}
