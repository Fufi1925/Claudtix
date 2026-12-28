"use client";

/** Welche Befehle tatsächlich benutzt werden, getrennt nach Slash und Prefix. */

import React, { useCallback, useMemo, useState } from "react";
import { websiteLocale, useWebsiteLocale } from "@/lib/i18n/locale";
import { api } from "@/lib/api";
import { DashboardReloadAction } from "./dashboard-page-header";
import { Ranking } from "./admin-chart";
import { Button, DataTable, Empty, Figures, Loaded, Meter, SearchField, Section, Segmented, Split, Stack, Toolbar, useResource } from "./admin-ui";

interface CommandEntry { command: string; uses: number; failures: number; failure_rate: number }
interface GuildEntry { guild_id: string; guild_name: string | null; uses: number; masked?: boolean }
interface StatsPayload {
  days: number;
  total_uses: number;
  total_failures: number;
  unique_commands: number;
  registered_commands: number;
  commands: CommandEntry[];
  daily: Array<{ day: string; uses: number }>;
  guilds: GuildEntry[];
  unused: string[];
  guilds_masked?: boolean;
}

/** Slash-Befehle werden mit führendem Schrägstrich gezählt. */
const isSlash = (command: string) => command.startsWith("/");

/** Verträgt fehlende Felder, damit eine Teilantwort nicht die ganze Seite kippt. */
function num(value: number | null | undefined) {
  return (value ?? 0).toLocaleString(websiteLocale());
}

export function CommandStatsPanel() {
  useWebsiteLocale();
  const [days, setDays] = useState<"7" | "30" | "90">("30");
  const load = useCallback(() => api.getCommandStats(Number(days)) as Promise<StatsPayload>, [days]);
  const resource = useResource(load);
  return (
    <Section title="Befehle" surface={false} actions={<Segmented label="Zeitraum der Befehle" value={days} onChange={setDays} options={[{ value: "7", label: "7 Tage" }, { value: "30", label: "30 Tage" }, { value: "90", label: "90 Tage" }]} />}>
      <DashboardReloadAction onReload={() => void resource.reload()} busy={resource.busy} label="Aktualisieren" />
      <Loaded resource={resource} figures={4}>{(data) => <CommandStats data={data} />}</Loaded>
    </Section>
  );
}

function CommandStats({ data }: { data: StatsPayload }) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<"all" | "slash" | "prefix">("all");
  const [limit, setLimit] = useState(25);
  const commands = useMemo(() => data.commands ?? [], [data.commands]);
  const slashUses = commands.filter((entry) => isSlash(entry.command)).reduce((sum, entry) => sum + entry.uses, 0);
  const share = data.total_uses ? Math.round(slashUses / data.total_uses * 100) : 0;
  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return commands.filter((entry) => (kind === "all" || (kind === "slash") === isSlash(entry.command)) && entry.command.toLowerCase().includes(needle));
  }, [commands, kind, query]);
  const most = Math.max(1, ...shown.map((entry) => entry.uses));
  const daily = (data.daily ?? []).map((entry) => entry.uses), measured = data.daily?.length ?? 0;
  if (!data.total_uses) return <div className="adm-surface"><Empty title={`Kein Befehl in den letzten ${data.days} Tagen`} /></div>;
  return (
    <Stack>
      <Figures items={[
        { label: "Aufrufe", value: num(data.total_uses), note: measured > 1 ? <>Spitze {num(Math.max(...daily))} an einem Tag</> : undefined },
        { label: "Über Slash", value: `${share} %`, note: <>{num(slashUses)} Aufrufe</> },
        { label: "Benutzte Befehle", value: `${num(data.unique_commands)} / ${num(data.registered_commands)}` },
        { label: "Fehlgeschlagen", value: num(data.total_failures), note: `${Math.round((data.total_failures ?? 0) / data.total_uses * 1000) / 10} % aller Aufrufe` },
      ]} />
      <Split ratio="main">
        <div>
          <Toolbar>
            <SearchField value={query} onChange={setQuery} placeholder="Befehl suchen" />
            <Segmented label="Art des Befehls" value={kind} onChange={setKind} options={[{ value: "all", label: "Alle" }, { value: "slash", label: "Slash" }, { value: "prefix", label: "Prefix" }]} />
          </Toolbar>
          <div className="adm-surface" data-flush>
            {!shown.length ? <Empty title="Kein Befehl gefunden" /> : <DataTable label="Benutzte Befehle" rows={shown.slice(0, limit)} rowKey={(entry) => entry.command} columns={[
              { id: "command", label: "Befehl", cell: (entry) => <code className="adm-code" data-no-translate>{entry.command}</code> },
              { id: "bar", label: "Anteil", hideLabel: true, width: "32%", cell: (entry) => <Meter label={entry.command} value={entry.uses} max={most} /> },
              { id: "uses", label: "Aufrufe", align: "end", cell: (entry) => num(entry.uses) },
              { id: "failures", label: "Fehlerquote", align: "end", cell: (entry) => entry.failures ? <span style={{ color: entry.failure_rate > 25 ? "var(--adm-bad)" : "var(--adm-warn)" }}>{entry.failure_rate} %</span> : <span className="adm-muted">0 %</span> },
            ]} />}
          </div>
          {shown.length > limit && <div className="adm-pager"><Button tone="plain" onClick={() => setLimit(limit + 50)}>Weitere anzeigen</Button><span>{num(limit)} von {num(shown.length)}</span></div>}
        </div>
        <Stack>
          {(data.guilds?.length ?? 0) > 0 && <Section title="Aktivste Server" hint={data.guilds_masked ? "Die Namen sehen nur Owner und Admins." : undefined}>
            <Ranking label="Aktivste Server" items={(data.guilds ?? []).slice(0, 8).map((guild, index) => ({ id: guild.guild_id || String(index), name: guild.masked ? <>Server {index + 1}</> : <span data-no-translate>{guild.guild_name || guild.guild_id}</span>, value: guild.uses }))} />
          </Section>}
          {(data.unused?.length ?? 0) > 0 && <Section title={<>{num(data.unused?.length)} Befehle ohne Aufruf</>}>
            <details><summary>Liste anzeigen</summary><div className="adm-tags" data-no-translate>{(data.unused ?? []).map((command) => <code key={command} className="adm-code">{command}</code>)}</div></details>
          </Section>}
        </Stack>
      </Split>
    </Stack>
  );
}
