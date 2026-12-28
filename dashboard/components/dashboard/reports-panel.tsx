"use client";

/** Berichte: Auswahl links, das Ergebnis rechts in der Form, die zur Frage passt. */

import React, { useCallback, useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import { api } from "@/lib/api";
import { number } from "@/lib/admin-format";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { DashboardPrimaryAction } from "./dashboard-page-header";
import { Ranking } from "./admin-chart";
import { Button, CopyId, DataTable, Empty, Loaded, Meter, Notice, Row, Rows, Section, Split, Status, useResource, type Tone } from "./admin-ui";

type ReportId =
  | "security-score" | "automod-recommendations" | "staff-permissions"
  | "role-risk" | "channel-risk" | "webhook-risk" | "ticket-load"
  | "invite-growth" | "member-retention" | "voice-analytics";

const REPORTS: Array<{ group: string; items: Array<{ id: ReportId; label: string; desc: string }> }> = [
  { group: "Sicherheit", items: [
    { id: "security-score", label: "Sicherheitswert", desc: "Bewertet jeden Server von 0 bis 100 und nennt, was fehlt." },
    { id: "automod-recommendations", label: "AutoMod-Lücken", desc: "Server, auf denen AutoMod-Module nicht eingerichtet sind." },
    { id: "staff-permissions", label: "Team-Rechte", desc: "Mitglieder mit weitreichenden Rechten." },
    { id: "role-risk", label: "Riskante Rollen", desc: "Rollen mit Administrator- oder Verwaltungsrechten." },
    { id: "channel-risk", label: "Offene Kanäle", desc: "Kanäle, in denen alle schreiben können." },
    { id: "webhook-risk", label: "Webhooks", desc: "Server mit auffällig vielen Webhooks." },
  ] },
  { group: "Wachstum", items: [
    { id: "invite-growth", label: "Einladungen", desc: "Ergebnis der Einladungen je Server." },
    { id: "member-retention", label: "Verbleib", desc: "Wie viele Eingeladene geblieben sind." },
  ] },
  { group: "Betrieb", items: [
    { id: "ticket-load", label: "Ticket-Last", desc: "Verteilung offener Tickets auf das Team." },
    { id: "voice-analytics", label: "Sprachzeit", desc: "Zeit in Sprachkanälen je Server." },
  ] },
];
const ALL = REPORTS.flatMap((group) => group.items);
const tone = (score: number): Tone => score >= 80 ? "ok" : score >= 50 ? "warn" : "bad";

export function ReportsPanel({ canExport = false }: { canExport?: boolean }) {
  useWebsiteLocale();
  const [active, setActive] = useState<ReportId>("security-score");
  const load = useCallback(() => api.getAdminReport(active) as Promise<any>, [active]);
  const resource = useResource(load);
  const current = ALL.find((report) => report.id === active)!;
  // Der Export enthält genau das, was auf dem Bildschirm steht.
  const save = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(resource.data, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url; link.download = `${active}-report.json`; link.click();
    URL.revokeObjectURL(url);
  };
  return (
    <Split ratio="aside">
      {canExport && <DashboardPrimaryAction><button type="button" disabled={!resource.data} onClick={save}><Download size={16} />Als JSON sichern</button></DashboardPrimaryAction>}
      <nav className="adm-index adm-sticky" aria-label="Berichte">
        {REPORTS.map((group) => <React.Fragment key={group.group}>
          <p className="adm-index-title">{group.group}</p>
          {group.items.map((report) => <button key={report.id} type="button" aria-current={active === report.id || undefined} onClick={() => setActive(report.id)}><span>{report.label}</span></button>)}
        </React.Fragment>)}
      </nav>
      <Section title={current.label} hint={current.desc} surface={false} actions={<Button tone="plain" icon={RefreshCw} busy={resource.busy} onClick={() => void resource.reload()}>Aktualisieren</Button>}>
        <Loaded resource={resource} rows={6}>{(data) => <ReportBody key={active} id={active} data={data} />}</Loaded>
      </Section>
    </Split>
  );
}

const surface = (content: React.ReactNode, flush = true) => <div className="adm-surface" data-flush={flush || undefined}>{content}</div>;
const server = (entry: any) => <span data-no-translate>{entry.guild_name || entry.guild_id}</span>;

function ReportBody({ id, data }: { id: ReportId; data: any }) {
  if (data.error) return <Notice tone="warn" title="Dieser Bericht ist nicht verfügbar.">{data.error}</Notice>;
  const guilds: any[] = data.guilds || [];

  if (id === "ticket-load") {
    const staff: any[] = data.staff || [];
    return surface(staff.length ? <Ranking label="Offene Tickets je Teammitglied" items={staff.map((entry) => ({ id: entry.staff_id, name: <CopyId value={String(entry.staff_id)} />, value: entry.open_tickets }))} /> : <Empty title="Keine übernommenen Tickets">{data.note}</Empty>, false);
  }
  if (!guilds.length) return surface(<Empty title={({ "automod-recommendations": "Alle Server haben AutoMod eingerichtet", "webhook-risk": "Keine Webhooks gefunden", "member-retention": "Noch keine Daten zum Verbleib", "invite-growth": "Noch keine Einladungen erfasst", "voice-analytics": "Noch keine Sprachzeit erfasst" } as Record<string, string>)[id] || "Nichts Auffälliges gefunden"}>{data.note || (id === "webhook-risk" ? "Dem Bot fehlt möglicherweise das Recht, Webhooks zu verwalten." : null)}</Empty>);

  if (id === "security-score" || id === "member-retention") {
    const score = (entry: any) => id === "security-score" ? entry.score : entry.retention_percent;
    return surface(<Rows>{[...guilds].sort((a, b) => score(a) - score(b)).map((entry) => <Row key={entry.guild_id} title={server(entry)}
      meta={<Meter label={entry.guild_name} value={score(entry)} tone={tone(score(entry))} />}
      trailing={<Status tone={tone(score(entry))}><b className="adm-num">{score(entry)}{id === "security-score" ? " / 100" : " %"}</b></Status>}>
      {id === "member-retention" ? <p className="adm-small adm-muted">{number(entry.joined)} beigetreten, {number(entry.left)} gegangen</p>
        : entry.issues?.length > 0 && <details><summary>{entry.issues.length} Hinweise</summary><ul className="adm-bullets">{entry.issues.map((issue: string) => <li key={issue}>{issue}</li>)}</ul></details>}
    </Row>)}</Rows>);
  }
  if (id === "invite-growth") return surface(<DataTable label="Einladungen je Server" rows={guilds} rowKey={(entry) => entry.guild_id} initialSort={{ id: "total", down: true }} columns={[
    { id: "server", label: "Server", cell: server, sort: (entry) => entry.guild_name || "" },
    { id: "total", label: "Gesamt", align: "end", cell: (entry) => number(entry.total_invites), sort: (entry) => entry.total_invites },
    { id: "fake", label: "Ungültig", align: "end", cell: (entry) => number(entry.fake_invites), sort: (entry) => entry.fake_invites },
    { id: "left", label: "Gegangen", align: "end", cell: (entry) => number(entry.left), sort: (entry) => entry.left },
    { id: "inviters", label: "Einladende", align: "end", cell: (entry) => number(entry.inviters), sort: (entry) => entry.inviters },
  ]} />);
  if (id === "voice-analytics") return surface(<Ranking label="Sprachzeit je Server" items={guilds.map((entry) => ({ id: entry.guild_id, name: server(entry), value: entry.total_minutes, note: "Min." }))} />, false);
  if (id === "webhook-risk") return surface(<Rows>{guilds.map((entry) => <Row key={entry.guild_id} title={server(entry)} trailing={<Status tone={entry.flagged ? "warn" : "idle"}>{number(entry.webhook_count)}{entry.flagged ? <> · über {data.threshold}</> : null}</Status>} />)}</Rows>);

  // Team-Rechte, Rollen, Kanäle und AutoMod-Lücken: Server mit einer Liste von Namen.
  return surface(<Rows>{guilds.map((entry) => {
    const items: Array<{ id: string; name: string; tone?: Tone; note?: number }> = id === "automod-recommendations"
      ? (entry.missing_modules || []).map((name: string) => ({ id: name, name }))
      : (entry.members || entry.roles || entry.channels || []).map((item: any) => ({ id: item.id, name: item.name, note: item.members > 0 ? item.members : undefined, tone: item.level === "administrator" || item.risk === "administrator" ? "bad" as const : undefined }));
    return <Row key={entry.guild_id} title={server(entry)} trailing={<span className="adm-num">{number(entry.staff_count ?? entry.open_channel_count ?? items.length)}</span>}>
      <div className="adm-tags" data-no-translate>{items.map((item) => <span key={item.id} data-tone={item.tone}>{item.name}{item.note ? ` · ${item.note}` : ""}</span>)}</div>
      {items.some((item) => item.tone === "bad") && <p className="adm-small adm-muted" style={{ marginTop: 8 }}>Rot umrandet: Administrator-Recht.</p>}
    </Row>;
  })}</Rows>);
}
