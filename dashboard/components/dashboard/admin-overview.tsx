"use client";

import React, { useMemo, useState } from "react";
import { ArrowRight, FileText, Gem, Lightbulb } from "lucide-react";
import { useWebsiteLocale, websiteLocale } from "@/lib/i18n/locale";
import { day, number } from "@/lib/admin-format";
import type { AdminStats } from "@/types/api";
import { AdminLineChart, Ranking } from "./admin-chart";
import { Button, Empty, Figures, LoadError, Notice, Row, Rows, Section, Segmented, Skeleton, Split, Stack, Status } from "./admin-ui";

export type AdminActivity = {
  available: boolean;
  days: Array<{ date: string; count: number }>;
  types: Array<{ name: string; count: number }>;
  period_days: number;
};

export type AdminOverviewData = {
  activity?: AdminActivity;
  period_hours: number;
  captured_at: number;
  baseline_at: number;
  totals: { servers: number; users: number; premium_active: number };
  new: { servers: number; users: number; firewall_blocks: number; premium_purchases: number; ideas: number; applications: number };
  pending: { premium_purchases: number; ideas: number; applications: number };
  system: { api_latency_ms: number | null; ready: boolean; guilds_available: boolean };
};

const signed = (value: number) => `${value > 0 ? "+" : value < 0 ? "−" : "±"}${number(Math.abs(value))}`;
const digits = (value?: string) => value && /^\d+$/.test(value) ? Number(value) : null;

export function AdminOverview({ data, stats, error, busy, onRetry, onOpen, canOpen }: {
  data: AdminOverviewData | null; stats: AdminStats | null; error: boolean; busy: boolean;
  onRetry: () => void; onOpen: (tab: string) => void; canOpen: (tab: string) => boolean;
}) {
  useWebsiteLocale();
  if (!data && !stats) return error ? <LoadError busy={busy} onRetry={onRetry} message="Die Admin-Daten sind gerade nicht erreichbar." /> : <Skeleton figures={4} rows={5} />;
  const compared = Boolean(data && data.baseline_at > 0 && data.baseline_at < data.captured_at);
  const hours = data ? Math.max(1, Math.round((data.captured_at - data.baseline_at) / 3600)) : 24;
  const period = hours >= 48 && hours % 24 === 0 ? `in ${hours / 24} Tagen` : `in ${hours} Std.`;
  const open = (tab: string) => canOpen(tab) ? () => onOpen(tab) : undefined;
  const inbox = data ? [
    { tab: "premium", label: "Premium-Käufe", icon: Gem, open: data.pending.premium_purchases, fresh: data.new.premium_purchases },
    { tab: "webapply", label: "Bewerbungen", icon: FileText, open: data.pending.applications, fresh: data.new.applications },
    { tab: "ideas", label: "Ideen", icon: Lightbulb, open: data.pending.ideas, fresh: data.new.ideas },
  ] : [];
  return (
    <Stack>
      {error && <Notice tone="warn" title="Ein Teil der Angaben ist gerade nicht erreichbar." actions={<Button busy={busy} onClick={onRetry}>Erneut versuchen</Button>}>Bereits geladene Werte bleiben sichtbar.</Notice>}
      <Figures items={[
        { label: "Server", value: number(data?.totals.servers ?? digits(stats?.active_servers)), note: compared ? `${signed(data!.new.servers)} ${period}` : undefined, onClick: open("servers") },
        { label: "Erreichte Nutzer", value: number(data?.totals.users ?? digits(stats?.total_users)), note: compared ? `${signed(data!.new.users)} ${period}` : undefined },
        { label: "Premium-Konten", value: number(data?.totals.premium_active), onClick: open("premium") },
        { label: "Abgewehrte Anfragen", value: number(data?.new.firewall_blocks), note: `letzte ${data?.period_hours ?? 24} Std.`, onClick: open("firewall") },
      ]} />
      <Split ratio="main">
        <Activity activity={data?.activity} capturedAt={data?.captured_at} />
        <Stack>
          <Section title="Wartet auf eine Entscheidung" flush>
            {!data ? <Empty title="Noch keine Angaben" /> : inbox.every((item) => !item.open) ? <Empty title="Alles erledigt">Neue Käufe, Bewerbungen und Ideen erscheinen hier.</Empty>
              : <Rows label="Wartet auf eine Entscheidung">{inbox.map((item) => <Row key={item.tab} muted={!item.open} lead={<item.icon size={17} aria-hidden="true" />} title={item.label}
                meta={item.fresh > 0 ? <>{number(item.fresh)} neu in {data.period_hours} Std.</> : undefined} onOpen={open(item.tab)}
                trailing={<><b className="adm-num">{number(item.open)}</b>{canOpen(item.tab) && <ArrowRight size={15} aria-hidden="true" />}</>} />)}</Rows>}
          </Section>
          <Section title="Dienste" flush actions={canOpen("health") && <Button tone="plain" onClick={() => onOpen("health")}>Zustand</Button>}>
            <Rows label="Dienste">
              <Row title="Bot" trailing={<Status tone={!data ? "idle" : data.system.ready ? "ok" : "warn"}>{!data ? "Unbekannt" : data.system.ready ? "Online" : "Startet"}</Status>} />
              <Row title="Serverliste" trailing={<Status tone={!data ? "idle" : data.system.guilds_available ? "ok" : "warn"}>{!data ? "Unbekannt" : data.system.guilds_available ? "Verbunden" : "Noch nicht bereit"}</Status>} />
              <Row title="Antwortzeit" trailing={<span className="adm-num">{data?.system.api_latency_ms == null ? "Nicht gemessen" : `${number(data.system.api_latency_ms)} ms`}</span>} />
            </Rows>
          </Section>
        </Stack>
      </Split>
      {data?.captured_at ? <p className="adm-health-line">Stand {new Date(data.captured_at * 1000).toLocaleTimeString(websiteLocale(), { hour: "2-digit", minute: "2-digit" })}{!compared && <span>Zuwachs erscheint, sobald ein Vergleichswert gespeichert ist.</span>}</p> : null}
    </Stack>
  );
}

function Activity({ activity, capturedAt }: { activity?: AdminActivity; capturedAt?: number }) {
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
