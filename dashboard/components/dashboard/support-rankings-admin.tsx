"use client";

/** Support-Team im Vergleich. Grundlage sind abgeschlossene Fälle und Bewertungen der Serverinhaber. */

import React, { useCallback, useState } from "react";
import { api } from "@/lib/api";
import { date, number } from "@/lib/admin-format";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { DashboardReloadAction } from "./dashboard-page-header";
import { Avatar, CopyId, DataTable, Dialog, Empty, Facts, Figures, Loaded, SearchField, Section, Segmented, Stack, Toolbar, useResource } from "./admin-ui";

function dauer(seconds: number) {
  if (!seconds) return "—";
  if (seconds < 60) return `${seconds} Sek.`;
  if (seconds < 3600) return `${Math.round(seconds / 60)} Min.`;
  if (seconds < 86400) return `${number(seconds / 3600, 1)} Std.`;
  return `${number(seconds / 86400, 1)} Tage`;
}
const stars = (agent: any) => agent.ratings_count ? `${number(agent.average_rating, 2)} / 10` : "—";

export function SupportRankingsAdmin() {
  useWebsiteLocale();
  const [period, setPeriod] = useState<"30" | "90" | "365" | "0">("0");
  const [query, setQuery] = useState("");
  const [rated, setRated] = useState<"all" | "rated">("all");
  const [open, setOpen] = useState<any>(null);
  const load = useCallback(() => api.getAdminSupportRankings(Number(period)) as Promise<any>, [period]);
  const resource = useResource(load);
  return (
    <Stack>
      <DashboardReloadAction onReload={() => void resource.reload()} busy={resource.busy} label="Aktualisieren" />
      <Segmented label="Zeitraum" value={period} onChange={setPeriod} options={[{ value: "30", label: "30 Tage" }, { value: "90", label: "90 Tage" }, { value: "365", label: "1 Jahr" }, { value: "0", label: "Gesamt" }]} />
      <Loaded resource={resource} figures={4}>{(data) => {
        const summary = data.summary || {}, ranking: any[] = data.ranking || [], needle = query.trim().toLowerCase();
        const visible = ranking.filter((agent) => (rated === "all" || agent.ratings_count > 0) && (!needle || `${agent.supporter_name} ${agent.supporter_id} ${agent.supporter_role}`.toLowerCase().includes(needle)));
        return <>
          <Figures items={[
            { label: "Fälle", value: number(summary.cases || 0), note: <>{number(summary.pending || 0)} wartend, {number(summary.active || 0)} aktiv</> },
            { label: "Bewertung", value: summary.average_rating ? `${number(summary.average_rating, 2)} / 10` : "—", note: <>{number(summary.ratings || 0)} Stimmen</> },
            { label: "Zufriedenheit", value: `${number(summary.satisfaction_percent || 0)} %` },
            { label: "Bewertete Fälle", value: `${number(summary.rating_coverage_percent || 0)} %`, note: <>von {number(summary.closed || 0)} geschlossenen</> },
          ]} />
          <Section title="Team" surface={false} hint="Rang nach Bewertung, dann Anzahl der Stimmen und geschlossene Fälle.">
            <Toolbar>
              <SearchField value={query} onChange={setQuery} placeholder="Name, ID oder Rolle" />
              <Segmented label="Auswahl" value={rated} onChange={setRated} options={[{ value: "all", label: "Alle" }, { value: "rated", label: "Mit Bewertung" }]} />
            </Toolbar>
            <div className="adm-surface" data-flush>{!visible.length ? <Empty title={ranking.length ? "Niemand gefunden" : "Noch keine Fälle in diesem Zeitraum"} /> : <DataTable label="Support-Team" rows={visible} rowKey={(agent) => agent.supporter_id} onOpen={setOpen} initialSort={{ id: "rank", down: false }} columns={[
              { id: "name", label: "Name", cell: (agent) => <span className="adm-person"><Avatar src={agent.supporter_avatar} name={agent.supporter_name} size={34} /><span><b data-no-translate>{agent.supporter_name || agent.supporter_id}</b><small data-no-translate>{agent.supporter_role}</small></span></span>, sort: (agent) => agent.supporter_name || "" },
              { id: "rank", label: "Rang", align: "end", cell: (agent) => agent.rank, sort: (agent) => agent.rank },
              { id: "rating", label: "Bewertung", align: "end", cell: stars, sort: (agent) => agent.average_rating || 0 },
              { id: "happy", label: "Zufrieden", align: "end", cell: (agent) => `${agent.satisfaction_percent} %`, sort: (agent) => agent.satisfaction_percent },
              { id: "cases", label: "Fälle", align: "end", cell: (agent) => number(agent.total_cases), sort: (agent) => agent.total_cases },
              { id: "speed", label: "Annahmezeit", align: "end", cell: (agent) => dauer(agent.average_response_seconds), sort: (agent) => agent.average_response_seconds || Number.MAX_SAFE_INTEGER },
            ]} />}</div>
          </Section>
        </>;
      }}</Loaded>
      {open && <Dialog size="sheet" title={<span data-no-translate>{open.supporter_name || open.supporter_id}</span>} description={`Rang ${open.rank}`} onClose={() => setOpen(null)}><Agent agent={open} /></Dialog>}
    </Stack>
  );
}

function Agent({ agent }: { agent: any }) {
  const spread = Array.from({ length: 10 }, (_, index) => Number(agent.rating_distribution?.[String(index + 1)] || 0)), max = Math.max(1, ...spread);
  const notes = (agent.recent_feedback || []).filter((entry: any) => entry.note);
  return <>
    <Facts items={[
      ["Discord-ID", <CopyId key="id" value={String(agent.supporter_id)} />],
      ["Fälle", <>{number(agent.total_cases)}, davon {number(agent.closed)} geschlossen, {number(agent.active)} aktiv, {number(agent.pending)} wartend, {number(agent.declined)} abgelehnt</>],
      ["Abschlussquote", `${agent.completion_percent} %`], ["Mittlere Annahmezeit", dauer(agent.average_response_seconds)], ["Bestnoten", number(agent.ten_star_ratings)],
    ]} />
    <div className="adm-block"><h3>Verteilung der Bewertungen</h3>
      {agent.ratings_count ? <div className="adm-histogram" role="img" aria-label={spread.map((count, index) => `${index + 1} Sterne: ${count}`).join(", ")}>{spread.map((count, index) => <div key={index}><i style={{ height: `${Math.max(3, count / max * 100)}%`, opacity: count ? 1 : .25 }} data-tip={`${count}`} />{index + 1}</div>)}</div> : <p className="adm-muted">Noch keine Bewertung.</p>}
    </div>
    <div className="adm-block"><h3>Rückmeldungen</h3>
      {notes.length ? <ul className="adm-thread">{notes.map((entry: any, index: number) => <li key={`${entry.closed_at}-${index}`}><small><span data-no-translate>{entry.guild_name}</span> · {entry.rating} / 10 · {date(entry.closed_at)}</small><p data-no-translate>{entry.note}</p></li>)}</ul> : <p className="adm-muted">Keine schriftliche Rückmeldung im Zeitraum.</p>}
    </div>
  </>;
}
