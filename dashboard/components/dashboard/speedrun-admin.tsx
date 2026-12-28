"use client";

/**
 * Speedrun-Zugänge. Entziehen setzt den Eintrag zurück, mit Premium geht es
 * sofort wieder. Sperren gilt auch mit Premium. Beides bricht einen laufenden
 * Umbau sofort ab. Durchgesetzt werden die Rechte im Proxy und im Bot.
 */

import React, { useCallback, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { api } from "@/lib/api";
import { dateTime, number } from "@/lib/admin-format";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { useDashboardConfirmation } from "./dashboard-confirmation";
import { DashboardReloadAction } from "./dashboard-page-header";
import { Button, CopyId, DataTable, Dialog, Empty, Facts, Field, Figures, Loaded, Notice, Row, Rows, SearchField, Section, Segmented, Stack, Status, TextArea, Toolbar, useAction, useResource, type Tone } from "./admin-ui";

const EVENTS: Record<string, [string, Tone]> = { unlocked: ["Freigeschaltet", "ok"], denied: ["Abgelehnt", "warn"], revoked: ["Entzogen", "warn"], banned: ["Gesperrt", "bad"], unbanned: ["Entsperrt", "ok"], run_started: ["Lauf gestartet", "info"] };

export function SpeedrunAdmin() {
  useWebsiteLocale();
  const { data: session } = useSession();
  const actorId = session?.user?.id ?? "";
  const confirm = useDashboardConfirmation();
  const loadGuilds = useCallback(() => api.speedrunAdminGuilds() as Promise<any>, []);
  const loadLog = useCallback(async () => ((await api.speedrunAdminHistory("", 150) as any)?.events ?? []) as any[], []);
  // Getrennt geladen: Fällt der Verlauf aus, bleibt die Liste bedienbar.
  const list = useResource(loadGuilds), log = useResource(loadLog);
  const { busy, run } = useAction();
  const [view, setView] = useState<"server" | "verlauf">("server");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"alle" | "frei" | "gesperrt" | "botweg">("alle");
  const [selected, setSelected] = useState<string | null>(null);
  const [banning, setBanning] = useState(false);
  const [reason, setReason] = useState("");
  const guilds: any[] = useMemo(() => list.data?.guilds ?? [], [list.data]);
  const current = guilds.find((guild) => String(guild.guild_id) === selected);
  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return guilds.filter((guild) => (filter === "alle" || (filter === "frei" && !guild.banned) || (filter === "gesperrt" && guild.banned) || (filter === "botweg" && !guild.bot_present)) && `${guild.name || ""} ${guild.guild_id}`.toLowerCase().includes(needle));
  }, [guilds, query, filter]);
  const refresh = () => { void list.reload(); void log.reload(); };
  const revoke = async (guild: any) => {
    if (await confirm({ title: "Zugang entziehen?", message: `„${guild.name || guild.guild_id}“ wird zurückgesetzt, ein laufender Speedrun bricht sofort ab. Mit Premium lässt sich der Zugang direkt wieder freischalten.`, confirmLabel: "Entziehen", destructive: true })
      && await run("revoke", () => api.speedrunAdminRevoke(guild.guild_id, actorId), (answer) => answer?.run_cancelled ? "Entzogen. Der laufende Speedrun wurde abgebrochen." : "Zugang entzogen.")) refresh();
  };
  const ban = async (guild: any) => {
    if (await run("ban", () => api.speedrunAdminBan(guild.guild_id, actorId, reason.trim()), (answer) => answer?.run_cancelled ? "Gesperrt. Der laufende Speedrun wurde abgebrochen." : "Server gesperrt.")) { setBanning(false); setReason(""); refresh(); }
  };
  return (
    <Stack>
      <DashboardReloadAction onReload={refresh} busy={list.busy || log.busy} label="Aktualisieren" />
      <Loaded resource={list} figures={3} rows={6}>{(data) => <>
        {data.stats && <Figures items={[{ label: "Freigeschaltet", value: number(data.stats.unlocked) }, { label: "Gesperrt", value: number(data.stats.banned) }, { label: "Läufe insgesamt", value: number(data.stats.runs) }, { label: "Bekannte Server", value: number(data.stats.total) }]} />}
        <div>
          <Toolbar>
            <Segmented label="Ansicht" value={view} onChange={setView} options={[{ value: "server", label: "Server", count: guilds.length }, { value: "verlauf", label: "Verlauf" }]} />
            {view === "server" && <><SearchField value={query} onChange={setQuery} placeholder="Name oder ID" />
              <Segmented label="Auswahl" value={filter} onChange={setFilter} options={[{ value: "alle", label: "Alle" }, { value: "frei", label: "Freigeschaltet" }, { value: "gesperrt", label: "Gesperrt" }, { value: "botweg", label: "Ohne Bot" }]} /></>}
          </Toolbar>
          <Section flush>{view === "server" ? !shown.length ? <Empty title={guilds.length ? "Kein Server gefunden" : "Noch kein Server freigeschaltet"} /> : <DataTable label="Server mit Speedrun" rows={shown} rowKey={(guild) => String(guild.guild_id)} selected={selected} onOpen={(guild) => { setBanning(false); setReason(""); setSelected(String(guild.guild_id)); }} columns={[
            { id: "name", label: "Server", cell: (guild) => <span className="adm-person"><span><b data-no-translate>{guild.name || guild.guild_id}</b><small data-no-translate>{guild.guild_id}</small></span></span>, sort: (guild) => guild.name || "" },
            { id: "members", label: "Mitglieder", align: "end", cell: (guild) => number(guild.members || 0), sort: (guild) => guild.members || 0 },
            { id: "runs", label: "Läufe", align: "end", cell: (guild) => number(guild.runs || 0), sort: (guild) => guild.runs || 0 },
            { id: "state", label: "Zugang", align: "end", cell: (guild) => <Status tone={guild.banned ? "bad" : guild.bot_present === false ? "idle" : "ok"}>{guild.banned ? "Gesperrt" : guild.bot_present === false ? "Bot entfernt" : "Freigeschaltet"}</Status>, sort: (guild) => Number(Boolean(guild.banned)) },
          ]} /> : <Loaded resource={log} rows={5}>{(events) => events.length ? <Events events={events} guilds={guilds} /> : <Empty title="Noch kein Verlauf" />}</Loaded>}</Section>
        </div>
      </>}</Loaded>
      {current && <Dialog size="sheet" title={<span data-no-translate>{current.name || current.guild_id}</span>} busy={Boolean(busy)} onClose={() => setSelected(null)} footer={banning ? <><Button disabled={Boolean(busy)} onClick={() => setBanning(false)}>Abbrechen</Button><Button tone="danger" busy={busy === "ban"} onClick={() => void ban(current)}>Dauerhaft sperren</Button></>
        : current.banned ? <Button tone="primary" busy={busy === "unban"} onClick={() => void run("unban", () => api.speedrunAdminUnban(current.guild_id, actorId), "Entsperrt. Mit Premium geht es wieder.").then((ok) => { if (ok) refresh(); })}>Entsperren</Button>
          : <><Button busy={busy === "revoke"} disabled={Boolean(busy)} onClick={() => void revoke(current)}>Zugang entziehen</Button><Button tone="danger" disabled={Boolean(busy)} onClick={() => setBanning(true)}>Sperren</Button></>}>
        <Facts items={[["Server-ID", <CopyId key="i" value={String(current.guild_id)} />], ["Mitglieder", number(current.members || 0)], ["Läufe", number(current.runs || 0)], ["Letzter Lauf", dateTime(current.last_run_at)]]} />
        {current.banned && <Notice tone="bad" title={<>Gesperrt am {dateTime(current.banned_at)}</>}>{current.banned_by && <p>Von <span data-no-translate>{current.banned_by}</span></p>}{current.ban_reason && <p data-no-translate>{current.ban_reason}</p>}</Notice>}
        {banning && <div className="adm-block"><Field label="Begründung" optional hint="Der Server sieht diesen Text. Die Sperre gilt auch mit Premium, ein laufender Speedrun bricht sofort ab."><TextArea value={reason} maxLength={300} onChange={(event) => setReason(event.target.value)} /></Field></div>}
        <div className="adm-block"><h3>Verlauf</h3><Loaded resource={log} rows={2}>{(events) => { const own = events.filter((entry) => String(entry.guild_id) === selected); return own.length ? <Events events={own} /> : <p className="adm-muted">Noch kein Eintrag.</p>; }}</Loaded></div>
      </Dialog>}
    </Stack>
  );
}

function Events({ events, guilds }: { events: any[]; guilds?: any[] }) {
  return <Rows label="Verlauf">{events.map((entry, index) => {
    const [label, tone] = EVENTS[entry.event] ?? [entry.event, "idle" as Tone];
    const name = guilds?.find((guild) => String(guild.guild_id) === String(entry.guild_id))?.name || entry.guild_id;
    return <Row key={entry.id ?? index} title={<Status tone={tone}>{label}</Status>} meta={<>{guilds && <><span data-no-translate>{name}</span> · </>}{entry.user_id ? <>Nutzer <span data-no-translate>{entry.user_id}</span></> : entry.actor_id ? <>Admin <span data-no-translate>{entry.actor_id}</span></> : null}{entry.detail && <> · <span data-no-translate>{entry.detail}</span></>}</>} trailing={dateTime(entry.at)} />;
  })}</Rows>;
}
