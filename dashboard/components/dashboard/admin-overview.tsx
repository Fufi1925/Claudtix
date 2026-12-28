"use client";

import { websiteLocale, useWebsiteLocale } from "@/lib/i18n/locale";
import React from "react";
import type { AdminStats } from "@/types/api";
import { useMemo, useState } from "react";
import { day, number } from "@/lib/admin-format";
import { AdminLineChart, Ranking } from "./admin-chart";
import { Button, Empty, LoadError, Notice, Section, Segmented, Skeleton } from "./admin-ui";
import {
  Activity,
  ArrowRight,
  Bot,
  ChevronRight,
  Crown,
  Database,
  FileText,
  Globe,
  Layers,
  Lightbulb,
  List,
  Server,
  ShieldCheck,
  Users,
  Inbox,
} from "lucide-react";
import {
  AreaChart,
  Area,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
export type AdminActivity = {
  available: boolean;
  days: Array<{ date: string; count: number }>;
  types: Array<{ name: string; count: number }>;
  period_days: number;
};



type Sample = {
  at: number;
  servers: number;
  users: number;
  premium: number | null;
  blocked: number | null;
  latency: number | null;
};

export type AdminOverviewData = {
  activity?: AdminActivity;
  history?: Sample[];
  recent?: { at: number; category: string }[];
  period_hours: number;
  captured_at: number;
  baseline_at: number;
  net?: { servers: number; users: number };
  totals: { servers: number; users: number; premium_active: number };
  new: {
    servers: number;
    users: number;
    firewall_blocks: number;
    premium_purchases: number;
    ideas: number;
    applications: number;
  };
  pending: { premium_purchases: number; ideas: number; applications: number };
  system: {
    api_latency_ms: number | null;
    ready: boolean;
    guilds_available: boolean;
  };
};

type OpenTab = (tab: string) => void;
const format = (value: number | undefined) =>
  value == null ? "—" : value.toLocaleString(websiteLocale());

function Spark({ values }: { values: number[] }) {
  const id = React.useId().replace(/:/g, "");
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const span = Math.max(...values) - min;
  const line = values
    .map(
      (value, i) =>
        `${i ? "L" : "M"}${(i * 260) / (values.length - 1)},${span ? 36 - (29 * (value - min)) / span : 22}`,
    )
    .join(" ");
  return (
    <svg
      className="mid-spark"
      viewBox="0 0 260 48"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={id} x2="0" y2="100%">
          <stop stopColor="currentColor" stopOpacity=".33" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={line + " L260 48 L0 48Z"} fill={`url(#${id})`} />
      <path
        d={line}
        fill="none"
        stroke="currentColor"
        strokeLinejoin="round"
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export function AdminOverview({ data, stats, error, busy, onRetry, onOpen, canOpen }: {
  data: AdminOverviewData | null; stats: AdminStats | null; error: boolean; busy: boolean;
  onRetry: () => void; onOpen: (tab: string) => void; canOpen: (tab: string) => boolean;
}) {
  useWebsiteLocale();
  if (!data && !stats) return error ? <LoadError busy={busy} onRetry={onRetry} message="Die Admin-Daten sind gerade nicht erreichbar." /> : <Skeleton figures={4} rows={5} />;
  return <>
    {error && <Notice tone="warn" title="Ein Teil der Angaben ist gerade nicht erreichbar." actions={<Button busy={busy} onClick={onRetry}>Erneut versuchen</Button>}>Bereits geladene Werte bleiben sichtbar.</Notice>}
    <OverviewBoard data={data} stats={stats} loading={busy} onOpen={onOpen} stale={error} can={canOpen}/>
  </>;
}

function OverviewBoard({
  data,
  stats,
  loading,
  onOpen,
  stale,
  can,
}: {
  data: AdminOverviewData | null;
  stats?: AdminStats | null;
  loading: boolean;
  onOpen: OpenTab;
  stale?: boolean;
  can: (id:string)=>boolean;
}) {
  const locale = useWebsiteLocale();
  const [range, setRange] = React.useState(30);
  const [filter, setFilter] = React.useState("all");
  const count = (value?: string) =>
    value && /^\d+$/.test(value) ? Number(value) : undefined;
  const show = (n?: number) => (loading && !data ? "…" : format(n));
  const stamp = (ts: number) =>
    new Date(ts * 1000).toLocaleString(locale, {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  const history = data?.history ?? [];
  const now = data?.captured_at ?? 0;
  const recent = history.filter((p) => p.at >= now - 86400);
  const pings = recent.filter(
    (p): p is Sample & { latency: number } => p.latency != null,
  );
  const peak = Math.max(1, ...pings.map((p) => p.latency));
  const samples = history.filter((p) => p.at >= now - range * 86400);
  const hours = data ? Math.round((now - data.baseline_at) / 3600) : 0;
  const delta = (n?: number) =>
    hours && n != null ? `${n > 0 ? "+" : ""}${format(n)} · ${hours} h` : "";
  const metrics = [
    {
      key: "servers",
      icon: Layers,
      label: "Server",
      tab: "servers",
      value: data?.totals.servers ?? count(stats?.active_servers),
      note: delta(data?.net?.servers ?? data?.new.servers),
    },
    {
      key: "users",
      icon: Users,
      label: "Nutzer",
      tab: "dashusers",
      value: data?.totals.users ?? count(stats?.total_users),
      note: delta(data?.net?.users ?? data?.new.users),
    },
    {
      key: "premium",
      icon: Crown,
      label: "Premium",
      tab: "premium",
      value: data?.totals.premium_active,
      note: data ? `${format(data.new.premium_purchases)} Anfragen · 24 h` : "",
    },
    {
      key: "blocked",
      icon: ShieldCheck,
      label: "Abgewehrte Anfragen",
      tab: "firewall",
      value: data?.new.firewall_blocks,
      note: "Letzte 24 Stunden",
    },
  ] as const;
  const tasks = [
    {
      tab: "premium",
      label: "Premium-Anfragen",
      short: "Premium",
      icon: Crown,
      open: data?.pending.premium_purchases,
      added: data?.new.premium_purchases,
    },
    {
      tab: "ideas",
      label: "Community-Ideen",
      short: "Ideen",
      icon: Lightbulb,
      open: data?.pending.ideas,
      added: data?.new.ideas,
    },
    {
      tab: "webapply",
      label: "Bewerbungen",
      short: "Bewerbungen",
      icon: FileText,
      open: data?.pending.applications,
      added: data?.new.applications,
    },
  ].filter((t) => can(t.tab));
  const pending = tasks.reduce((sum, t) => sum + (t.open ?? 0), 0);
  const system = data?.system;
  const health = [
    {
      icon: Bot,
      name: "Discord-Bot",
      ok: system?.ready,
      detail:
        system?.api_latency_ms != null
          ? format(system.api_latency_ms) + " ms"
          : "—",
    },
    {
      icon: Server,
      name: "Server",
      ok: system?.guilds_available,
      detail: show(data?.totals.servers),
    },
    {
      icon: Globe,
      name: "Admin-API",
      ok: data ? !stale : undefined,
      detail: data ? stamp(now) : "—",
    },
    {
      icon: Database,
      name: "Datenbank",
      ok:
        stats?.nodes?.find((n) => n.icon === "Database")?.status === "Healthy"
          ? true
          : stats?.nodes?.some((n) => n.icon === "Database")
            ? false
            : undefined,
      detail: stats?.db_size ?? "—",
    },
  ];

  const allOK = !stale && health.every((row) => row.ok);
  return (
    <div className="mid-board" aria-busy={loading}>
      <div className="mid-metrics">
        {metrics.map((m) => (
          <button
            type="button"
            className="mid-card mid-metric"
            key={m.key}
            disabled={!can(m.tab)}
            onClick={() => onOpen(m.tab)}
          >
            <span className="mid-icon">
              <m.icon size={22} />
            </span>
            <span className="mid-label">{m.label}</span>
            <strong>{show(m.value)}</strong>
            <small className={m.note.startsWith("+") ? "mid-positive" : ""}>
              {m.note}
            </small>
            <Spark
              values={recent
                .map((p) => p[m.key])
                .filter((n): n is number => n != null)}
            />
          </button>
        ))}
      </div>
      <div className="mid-grid">
        <section className="mid-card">
          <header>
            <h2>
              <Layers />
              Serverwachstum
            </h2>
            <select
              aria-label="Zeitraum für Serverwachstum"
              value={range}
              onChange={(e) => setRange(Number(e.target.value))}
            >
              {[1, 7, 14, 30].map((days) => (
                <option key={days} value={days}>
                  {days === 1 ? "Letzte 24 Stunden" : `Letzte ${days} Tage`}
                </option>
              ))}
            </select>
          </header>
          {samples.length > 1 ? (
            <div
              className="mid-plot"
              role="group"
              aria-label={`Server von ${format(samples[0].servers)} auf ${format(samples[samples.length - 1].servers)}`}
            >
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={samples}
                  margin={{ top: 12, right: 16, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="ct-admin-growth" x2="0" y2="100%">
                      <stop stopColor="currentColor" stopOpacity=".46" />
                      <stop
                        offset="1"
                        stopColor="currentColor"
                        stopOpacity=".01"
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    vertical={false}
                    stroke="currentColor"
                    strokeOpacity={0.13}
                  />
                  <XAxis
                    dataKey="at"
                    type="number"
                    domain={["dataMin", "dataMax"]}
                    minTickGap={18}
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 11, fill: "currentColor" }}
                    tickFormatter={(v) =>
                      new Date(v * 1000).toLocaleString(
                        locale,
                        range === 1
                          ? { hour: "2-digit", minute: "2-digit" }
                          : { day: "numeric", month: "short" },
                      )
                    }
                  />
                  <YAxis
                    allowDecimals={false}
                    domain={["dataMin - 1", "dataMax + 1"]}
                    width={52}
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 11, fill: "currentColor" }}
                  />
                  <Tooltip
                    labelFormatter={(v) => stamp(Number(v))}
                    contentStyle={{
                      background: "var(--mid-panel)",
                      border: "1px solid var(--mid-line)",
                      borderRadius: 12,
                    }}
                  />
                  <Area
                    dataKey="servers"
                    name="Server"
                    type="monotone"
                    stroke="currentColor"
                    fill="url(#ct-admin-growth)"
                    strokeWidth={2.6}
                    animationDuration={550}
                    dot={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="mid-empty">
              {loading
                ? "Messwerte werden geladen …"
                : "Für die Kurve werden mindestens zwei stündliche Messungen benötigt."}
            </p>
          )}
        </section>
        <section className="mid-card">
          <header>
            <h2>
              <Activity />
              Systemstatus
            </h2>
            {allOK && (
              <small className="mid-positive">Alle Systeme bereit</small>
            )}
          </header>
          {health.map((row) => (
            <div key={row.name} className="mid-status">
              <span>
                <row.icon />
                {row.name}
              </span>
              <span className={!stale && row.ok ? "mid-online" : ""}>
                {stale || row.ok == null
                  ? "Unbekannt"
                  : row.ok
                    ? "Online"
                    : "Prüfen"}
              </span>
              <small>{row.detail}</small>
            </div>
          ))}
          {pings.length > 1 && (
            <div className="mid-pings">
              <small>Bot-Latenz · 24 h</small>
              <div
                role="img"
                aria-label={`Höchste gemessene Latenz: ${format(peak)} ms`}
              >
                {pings.map((p) => (
                  <i
                    key={p.at}
                    title={`${stamp(p.at)} · ${format(p.latency)} ms`}
                    style={{ height: Math.max(3, (22 * p.latency) / peak) }}
                  />
                ))}
              </div>
            </div>
          )}
          {can("health") && (
            <button className="mid-link" onClick={() => onOpen("health")}>
              Systemkontrolle <ArrowRight />
            </button>
          )}
        </section>
      </div>
      <div className="mid-grid mid-lower">
        <section className="mid-card">
          <header>
            <h2>
              <Inbox />
              Offene Aufgaben
            </h2>
          </header>
          {tasks.length ? (
            <>
              <div
                className="mid-filters"
                role="group"
                aria-label="Aufgaben filtern"
              >
                {[
                  {
                    tab: "all",
                    short: "Alle",
                    open: data ? pending : undefined,
                  },
                  ...tasks,
                ].map((t) => (
                  <button
                    type="button"
                    key={t.tab}
                    aria-pressed={filter === t.tab}
                    onClick={() => setFilter(t.tab)}
                  >
                    {t.short} <b>{show(t.open)}</b>
                  </button>
                ))}
              </div>
              {tasks
                .filter((t) => filter === "all" || filter === t.tab)
                .map((t) => (
                  <button
                    type="button"
                    className="mid-task"
                    key={t.tab}
                    onClick={() => onOpen(t.tab)}
                  >
                    <span className="mid-icon">
                      <t.icon />
                    </span>
                    <span>
                      <strong>{t.label}</strong>
                      <small>
                        {show(t.added)} neu in den letzten 24 Stunden
                      </small>
                    </span>
                    <b>{show(t.open)} offen</b>
                    <ChevronRight />
                  </button>
                ))}
            </>
          ) : (
            <p className="mid-empty">
              Keine Aufgabenbereiche für deine Rolle freigegeben.
            </p>
          )}
        </section>
        <section className="mid-card">
          <header>
            <h2>
              <List />
              Aktivitätsprotokoll
            </h2>
          </header>
          {data?.recent?.length ? (
            data.recent.slice(0, 4).map((event, i) => (
              <div className="mid-event" key={i}>
                <time>{stamp(event.at)}</time>
                <strong>{event.category}</strong>
              </div>
            ))
          ) : (
            <p className="mid-empty">
              {loading
                ? "Protokoll wird geladen …"
                : "Keine aktuellen Einträge verfügbar."}
            </p>
          )}
          {can("audit") && (
            <button className="mid-link" onClick={() => onOpen("audit")}>
              Protokoll öffnen <ArrowRight />
            </button>
          )}
        </section>
      </div>
      <details className="mid-card mid-details">
        <summary>Aktivität im Verlauf und nach Bereichen</summary>
        <AdminActivityCharts
          activity={data?.activity}
          capturedAt={data?.captured_at}
        />
      </details>
    </div>
  );
}

function AdminActivityCharts({ activity, capturedAt }: { activity?: AdminActivity; capturedAt?: number }) {
  const [range, setRange] = useState<"7" | "30" | "90">("30");
  const series = useMemo(() => {
    if (!activity?.available || !capturedAt) return [];
    const counts = new Map(activity.days.map((entry) => [entry.date, entry.count])), end = Math.floor(capturedAt / 86400), size = Number(range);
    return Array.from({ length: size }, (_, index) => {
      const iso = new Date((end - size + 1 + index) * 86400000).toISOString().slice(0, 10);
      return { iso, count: counts.get(iso) || 0 };
    });
  }, [activity, capturedAt, range]);
  const total = series.reduce((sum, entry) => sum + entry.count, 0);
  const types = [...(activity?.types || [])].sort((a, b) => b.count - a.count);
  return (
    <Section title="Admin-Aktionen" hint={activity?.available ? `${number(total)} im Zeitraum, im Schnitt ${number(total / Number(range), 1)} pro Tag` : undefined}
      actions={<Segmented label="Zeitraum" value={range} onChange={setRange} options={[{ value: "7", label: "7 Tage" }, { value: "30", label: "30 Tage" }, { value: "90", label: "90 Tage" }]} />}>
      {!activity?.available ? <Empty title="Noch keine Protokolldaten">Sobald im Dashboard Aktionen ausgeführt werden, erscheint hier der Verlauf.</Empty>
        : total === 0 ? <Empty title="Keine Aktion in diesem Zeitraum" />
          : <AdminLineChart label={`Admin-Aktionen, letzte ${range} Tage`} labels={series.map((entry) => day(entry.iso))} series={[{ key: "count", name: "Aktionen", values: series.map((entry) => entry.count) }]} />}
      {types.length > 0 && <div style={{ marginTop: 20 }}>
        <h3 className="adm-small adm-muted" style={{ marginBottom: 12 }}>Nach Art, letzte {activity!.period_days || 90} Tage</h3>
        <Ranking label="Aktionen nach Art" items={types.slice(0, 6).map((type) => ({ id: type.name, name: type.name, value: type.count }))} />
      </div>}
    </Section>
  );
}
