"use client";

/** Zustand: zuerst die Antwort „läuft alles?“, dann jede Verbindung einzeln. */

import React, { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { ago, dateTime, duration, number } from "@/lib/admin-format";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { startVisiblePolling } from "@/lib/visible-polling";
import { DashboardReloadAction } from "./dashboard-page-header";
import { DataTable, Empty, Facts, Figures, Loaded, Meter, Notice, Row, Rows, SearchField, Section, Segmented, Split, Stack, Status, useResource, type Tone } from "./admin-ui";

interface HealthPayload {
  bot_ready: boolean;
  uptime_seconds: number;
  flags: Record<string, boolean>;
  shard_latency: Record<string, number>;
  lavalink_nodes: Record<string, string>;
  lavalink_reconnects: number;
  lavalink?: { ready: boolean; code: string; detail: string };
  discord_status: string;
  discord_incidents: string[];
  integrity: Record<string, string>;
  last_backup_at: number | null;
  last_cleanup_removed: number;
  failed_extensions: string[];
  recovered_extensions: string[];
  oauth_errors: number;
  session_warning: string | null;
  command_errors: Record<string, number>;
}
type LogEntry = { time: string; level: string; message: string };

const latencyTone = (value: number): Tone => value < 200 ? "ok" : value < 500 ? "warn" : "bad";
const connected = (status: string) => status.trim().split(".").pop()?.toUpperCase() === "CONNECTED";

export function SystemHealthPanel() {
  useWebsiteLocale();
  const load = useCallback(() => api.getAdminHealth() as Promise<HealthPayload>, []);
  const health = useResource(load);
  const { reload } = health;
  useEffect(() => {
    // Der erste Abruf läuft bereits; hier beginnt nur die Wiederholung.
    let first = true;
    return startVisiblePolling(async () => {
      if (first) { first = false; return; }
      if (!await reload()) throw new Error("unavailable");
    }, 30000);
  }, [reload]);
  return <>
    <DashboardReloadAction onReload={() => void reload()} busy={health.busy} label="Aktualisieren" />
    <Loaded resource={health} figures={4} rows={5}>{(data) => <Health data={data} />}</Loaded>
  </>;
}

function Health({ data }: { data: HealthPayload }) {
  const shards = Object.entries(data.shard_latency || {}), nodes = Object.entries(data.lavalink_nodes || {});
  const databases = Object.entries(data.integrity || {}), broken = databases.filter(([, value]) => value !== "ok");
  const errors = Object.entries(data.command_errors || {}).sort((a, b) => b[1] - a[1]);
  const incidents = data.discord_incidents || [], failed = data.failed_extensions || [], recovered = data.recovered_extensions || [];
  const problems = [
    !data.bot_ready && "Der Bot ist noch nicht vollständig verbunden.",
    incidents.length > 0 && "Discord meldet eine Störung.",
    broken.length > 0 && "Mindestens eine Datenbank hat die Prüfung nicht bestanden.",
    failed.length > 0 && "Mindestens ein Modul ließ sich nicht laden.",
    data.session_warning,
  ].filter(Boolean) as string[];
  const average = shards.length ? Math.round(shards.reduce((sum, [, value]) => sum + value, 0) / shards.length) : null;
  return (
    <Stack>
      {problems.length > 0
        ? <Notice tone="warn" title="Das braucht Aufmerksamkeit"><ul>{problems.map((problem) => <li key={problem}>{problem}</li>)}</ul></Notice>
        : <Notice tone="ok" title="Alle geprüften Dienste laufen." />}
      <Figures items={[
        { label: "Laufzeit", value: duration(data.uptime_seconds || 0) },
        { label: "Antwortzeit", value: average == null ? "—" : `${number(average)} ms`, tone: average == null ? undefined : latencyTone(average) === "ok" ? undefined : latencyTone(average), note: "Mittel aller Shards" },
        { label: "Discord", value: incidents.length ? "Gestört" : data.discord_status ? "Erreichbar" : "—", note: <span>{data.discord_status}</span>, tone: incidents.length ? "warn" : undefined },
        { label: "Letzte Sicherung", value: ago(data.last_backup_at), note: data.last_backup_at ? dateTime(data.last_backup_at) : "Noch keine" },
      ]} />
      {incidents.length > 0 && <Section title="Störungen bei Discord"><ul className="adm-form">{incidents.map((incident) => <li key={incident}>{incident}</li>)}</ul></Section>}
      <Split>
        <Section title="Shards" flush>
          {!shards.length ? <Empty title="Die Überwachung ist ausgeschaltet" />
            : <Rows label="Shards">{shards.map(([id, latency]) => <Row key={id} title={<>Shard {id}</>} meta={<Meter label={`Shard ${id}`} value={latency} max={500} tone={latencyTone(latency)} />}
              trailing={<Status tone={latencyTone(latency)}>{number(latency)} ms</Status>} />)}</Rows>}
        </Section>
        <Section title="Musikserver" hint={nodes.length ? <>{number(data.lavalink_reconnects)} automatische Neuverbindungen</> : undefined} flush>
          {nodes.length ? <Rows label="Musikserver">{nodes.map(([id, status]) => <Row key={id} title={<span data-no-translate>{id}</span>} trailing={<Status tone={connected(status) ? "ok" : "warn"}>{connected(status) ? "Verbunden" : status}</Status>} />)}</Rows>
            : <Empty title="Kein Musikserver verbunden">{data.lavalink?.detail || "Prüfe die Lavalink-Konfiguration des Bots."}</Empty>}
          {nodes.length > 0 && data.lavalink && !data.lavalink.ready && <div style={{ padding: 16 }}><Notice tone="warn">{data.lavalink.detail}</Notice></div>}
        </Section>
      </Split>
      <Split>
        <Section title="Datenbanken" hint={databases.length ? <>{number(databases.length - broken.length)} von {number(databases.length)} fehlerfrei</> : undefined} flush>
          {!databases.length ? <Empty title="Noch keine Prüfung gelaufen" />
            : !broken.length ? <Empty title="Alle Datenbanken sind in Ordnung" />
              : <Rows label="Auffällige Datenbanken">{broken.map(([name, value]) => <Row key={name} title={<span data-no-translate>{name}</span>} meta={<span data-no-translate>{value}</span>} trailing={<Status tone="bad">Fehler</Status>} />)}</Rows>}
        </Section>
        <Section title="Module" flush>
          {!failed.length ? <Empty title="Alle Module sind geladen">{recovered.length > 0 && <>Nach einem Fehler wieder geladen: {recovered.join(", ")}</>}</Empty>
            : <Rows label="Nicht geladene Module">{failed.map((name) => <Row key={name} title={<span data-no-translate>{name}</span>} trailing={<Status tone="bad">Nicht geladen</Status>} />)}</Rows>}
        </Section>
      </Split>
      {errors.length > 0 && <Section title="Befehle mit Fehlern" hint="Seit dem letzten Start des Bots." flush>
        <DataTable label="Befehle mit Fehlern" rows={errors.slice(0, 20)} rowKey={([name]) => name} columns={[
          { id: "name", label: "Befehl", cell: ([name]) => <code className="adm-code" data-no-translate>{name}</code> },
          { id: "count", label: "Fehler", align: "end", cell: ([, count]) => number(count) },
        ]} />
      </Section>}
      <Section title="Wartung"><Facts items={[["Entfernte verwaiste Einträge", number(data.last_cleanup_removed)], ["OAuth-Fehler", number(data.oauth_errors)]]} /></Section>
      {data.flags?.railway_log_watch && <Logs />}
    </Stack>
  );
}

function Logs() {
  const load = useCallback(async () => ((await api.getAdminLogs(100))?.entries || []) as LogEntry[], []);
  const logs = useResource(load);
  const [level, setLevel] = useState<"all" | "error" | "warn">("all");
  const [query, setQuery] = useState("");
  const isError = (entry: LogEntry) => entry.level === "ERROR" || entry.level === "CRITICAL";
  return (
    <Section title="Meldungen des Bots" actions={<>
      <SearchField value={query} onChange={setQuery} placeholder="Meldung suchen" />
      <Segmented label="Stufe" value={level} onChange={setLevel} options={[{ value: "all", label: "Alle" }, { value: "error", label: "Fehler" }, { value: "warn", label: "Warnungen" }]} />
    </>} flush>
      <Loaded resource={logs}>{(entries) => {
        const shown = entries.filter((entry) => (level === "all" || (level === "error") === isError(entry)) && entry.message.toLowerCase().includes(query.trim().toLowerCase()));
        return shown.length ? <div className="adm-scroll"><Rows label="Meldungen">{shown.map((entry, index) => <Row key={index} title={<span className="adm-code" data-no-translate>{entry.message}</span>} meta={<span data-no-translate>{entry.time}</span>}
          trailing={<Status tone={isError(entry) ? "bad" : "warn"}>{isError(entry) ? "Fehler" : "Warnung"}</Status>} />)}</Rows></div> : <Empty title="Keine Meldung gefunden" />;
      }}</Loaded>
    </Section>
  );
}
