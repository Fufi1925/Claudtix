"use client";

/** Protokoll: Änderungen, Ereignisse des Bots und Hinweise im Dashboard. */

import React, { useCallback, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { ago, dateTime } from "@/lib/admin-format";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { DashboardReloadAction } from "./dashboard-page-header";
import { CopyId, Empty, Loaded, Row, Rows, SearchField, Section, Segmented, Stack, Status, Toolbar, useResource } from "./admin-ui";

interface AuditEntry { id: number; created_at: number; actor: string; guild_id: string; action: string; detail: string; suspicious: number }
type View = "audit" | "timeline" | "broadcasts";

export function AuditPanel({ guilds = [] }: { guilds?: Array<{ id: string; name: string }> }) {
  useWebsiteLocale();
  const [view, setView] = useState<View>("audit");
  const [flagged, setFlagged] = useState<"all" | "flagged">("all");
  const [query, setQuery] = useState("");
  const load = useCallback(async (): Promise<any[]> => {
    if (view === "audit") return (await api.getAdminAudit(150, flagged === "flagged")).entries || [];
    if (view === "timeline") return (await api.getAdminTimeline(80)).events || [];
    return (await api.getNotificationHistory(50)).history || [];
  }, [view, flagged]);
  const resource = useResource(load);
  const names = useMemo(() => new Map(guilds.map((guild) => [String(guild.id), guild.name])), [guilds]);
  const needle = query.trim().toLowerCase();
  const matches = (...values: unknown[]) => !needle || values.join(" ").toLowerCase().includes(needle);
  return (
    <div>
      <DashboardReloadAction onReload={() => void resource.reload()} busy={resource.busy} label="Aktualisieren" />
      <Toolbar>
        <Segmented label="Ansicht" value={view} onChange={(next) => { setView(next); setQuery(""); }} options={[{ value: "audit", label: "Änderungen" }, { value: "timeline", label: "Ereignisse" }, { value: "broadcasts", label: "Dashboard-Hinweise" }]} />
        <SearchField value={query} onChange={setQuery} placeholder="Aktion, Person oder Server" />
        {view === "audit" && <Segmented label="Auswahl" value={flagged} onChange={setFlagged} options={[{ value: "all", label: "Alle" }, { value: "flagged", label: "Auffällige" }]} />}
      </Toolbar>
      <div>
        <Loaded resource={resource} rows={8}>{(items) => {
          if (view === "audit") {
            const shown = (items as AuditEntry[]).filter((entry) => matches(entry.action, entry.detail, entry.actor, entry.guild_id, names.get(entry.guild_id)));
            return <div className="adm-surface" data-flush>{shown.length ? <Rows label="Änderungen">{shown.map((entry) => <Row key={entry.id} title={<code className="adm-code" data-no-translate>{entry.action}</code>}
              meta={<><span data-no-translate>{entry.detail}</span><br />{/^\d{15,22}$/.test(entry.actor) ? <CopyId value={entry.actor} /> : <span data-no-translate>{entry.actor}</span>}{entry.guild_id && <> · <span data-no-translate>{names.get(entry.guild_id) || entry.guild_id}</span></>}</>}
              trailing={<>{Boolean(entry.suspicious) && <Status tone="warn">Auffällig</Status>}<time dateTime={new Date(entry.created_at * 1000).toISOString()} data-tip={dateTime(entry.created_at)}>{ago(entry.created_at)}</time></>} />)}</Rows>
              : <Empty title={needle ? "Nichts gefunden" : flagged === "flagged" ? "Keine auffällige Änderung" : "Noch keine Änderung protokolliert"} />}</div>;
          }
          if (view === "timeline") {
            const shown = items.filter((entry) => matches(entry.summary, entry.detail, entry.kind));
            return <div className="adm-surface">{shown.length ? <ol className="adm-timeline">{shown.map((entry, index) => <li key={index} data-tone={entry.severity === "critical" ? "bad" : ["warning", "error"].includes(entry.severity) ? "warn" : undefined}>
              <b>{entry.summary}</b>{entry.detail && entry.detail !== entry.summary && <p className="adm-muted">{entry.detail}</p>}<small>{entry.kind} · {ago(entry.timestamp)}</small>
            </li>)}</ol> : <Empty title="Keine Ereignisse" />}</div>;
          }
          const shown = items.filter((entry) => matches(entry.message));
          return <div className="adm-surface" data-flush>{shown.length ? <Rows label="Dashboard-Hinweise">{shown.map((entry) => <Row key={entry.id} title={entry.message ? <span data-no-translate>{entry.message}</span> : <span className="adm-muted">Hinweis entfernt</span>} trailing={ago(entry.created_at)} />)}</Rows> : <Empty title="Noch kein Hinweis veröffentlicht" />}</div>;
        }}</Loaded>
      </div>
    </div>
  );
}
