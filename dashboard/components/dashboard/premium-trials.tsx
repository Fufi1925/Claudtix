"use client";

/**
 * Probewochen, die der Template-Bot vergeben hat.
 *
 * Abgelaufene Einträge bleiben stehen: Sie belegen, dass ein Konto seine
 * Probewoche schon hatte. Beenden lässt den Eintrag deshalb stehen,
 * Zurücksetzen entfernt ihn und erlaubt eine weitere.
 */

import React, { useCallback, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { date, number } from "@/lib/admin-format";
import { DashboardReloadAction } from "@/components/dashboard/dashboard-page-header";
import { useDashboardConfirmation } from "./dashboard-confirmation";
import { Button, Column, CopyId, DataTable, Empty, Loaded, SearchField, Section, Segmented, Status, Toolbar, useAction, useResource } from "./admin-ui";

interface TrialRow {
  user_id: string; user_name: string; guild_id: string | null; guild_name: string; granted_at: number; expires_at: number;
  duration_days: number; times_granted: number; reset_by: string; active: boolean; seconds_left: number;
}

/** Am letzten Tag in Stunden: „noch 0 Tage“ wäre falsch. */
function restzeit(sekunden: number) {
  const tage = Math.floor(sekunden / 86400);
  if (tage >= 1) return tage === 1 ? "Noch 1 Tag" : `Noch ${tage} Tage`;
  const stunden = Math.max(1, Math.floor(sekunden / 3600));
  return stunden === 1 ? "Noch 1 Stunde" : `Noch ${stunden} Stunden`;
}

export function PremiumTrials() {
  const confirm = useDashboardConfirmation();
  const load = useCallback(async () => {
    const res = await api.listPremiumTrials(300);
    return { rows: (res?.trials || []) as TrialRow[], stats: res?.stats || {}, tage: Number(res?.trial_days || 7) };
  }, []);
  const resource = useResource(load);
  const { busy, run } = useAction();
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"all" | "active" | "expired">("all");
  const rows = useMemo(() => (resource.data?.rows || []).filter((row) => (view === "all" || row.active === (view === "active"))
    && `${row.user_id} ${row.user_name || ""} ${row.guild_name || ""}`.toLowerCase().includes(query.trim().toLowerCase())), [resource.data, query, view]);
  const tage = resource.data?.tage ?? 7;
  const beenden = async (row: TrialRow) => {
    if (!await confirm({ title: "Probewoche beenden?", confirmLabel: "Beenden", destructive: true, message: `Die Probewoche von ${row.user_name || row.user_id} endet sofort und gilt als verbraucht.` })) return;
    if (await run(row.user_id, () => api.revokePremiumTrial(row.user_id), "Probewoche beendet.")) await resource.reload();
  };
  const zuruecksetzen = async (row: TrialRow) => {
    if (!await confirm({ title: "Probewoche zurücksetzen?", confirmLabel: "Zurücksetzen", message: `${row.user_name || row.user_id} darf danach noch einmal ${tage} Tage kostenlos testen. Sonst geht das nur einmal.` })) return;
    if (await run(row.user_id, () => api.resetPremiumTrial(row.user_id), "Eine neue Probewoche ist möglich.")) await resource.reload();
  };
  const columns: Column<TrialRow>[] = [
    { id: "account", label: "Konto", cell: (row) => <><b data-no-translate>{row.user_name || "—"}</b><br /><CopyId value={row.user_id} /></> },
    { id: "guild", label: "Server", cell: (row) => <span data-no-translate>{row.guild_name || "—"}</span> },
    { id: "state", label: "Stand", cell: (row) => <><Status tone={row.active ? "ok" : "idle"}>{row.active ? restzeit(row.seconds_left) : "Abgelaufen"}</Status>{row.times_granted > 1 && <small className="adm-muted adm-block-line">{row.times_granted}. Probewoche</small>}</> },
    { id: "until", label: "Bis", cell: (row) => date(row.expires_at) },
    { id: "actions", label: "Aktionen", hideLabel: true, align: "end", cell: (row) => <span className="adm-actions adm-actions-end">
      {row.active && <Button tone="danger" disabled={Boolean(busy)} onClick={() => void beenden(row)}>Beenden</Button>}
      <Button disabled={Boolean(busy)} busy={busy === row.user_id} onClick={() => void zuruecksetzen(row)}>Zurücksetzen</Button></span> },
  ];
  return <>
    <DashboardReloadAction onReload={() => void resource.reload()} busy={resource.busy} label="Probewochen aktualisieren" />
    <Loaded resource={resource} rows={6}>{({ rows: all, stats }) => <>
      <Toolbar>
        <SearchField value={query} onChange={setQuery} placeholder="Name, ID oder Server" />
        <Segmented label="Probewochen filtern" value={view} onChange={setView} options={[
          { value: "all", label: "Alle", count: stats.total ?? all.length }, { value: "active", label: "Laufend", count: stats.active ?? 0 }, { value: "expired", label: "Abgelaufen", count: stats.expired ?? 0 }]} />
      </Toolbar>
      <Section title={`${number(rows.length)} Probewochen`} hint={`Der Template-Bot vergibt ${tage} Tage beim Einlösen eines persönlichen Keys, einmal je Konto. Zurücksetzen erlaubt eine weitere.`} flush>
        {rows.length ? <DataTable label="Probewochen" rows={rows} rowKey={(row) => row.user_id} columns={columns} />
          : <Empty title={all.length ? "Kein Eintrag passt" : "Noch keine Probewoche vergeben"}>{!all.length && "Kommt trotz Einlösung nichts an, muss PREMIUM_PARTNER_TOKEN auf beiden Bots gleich sein."}</Empty>}
      </Section>
    </>}</Loaded>
  </>;
}
