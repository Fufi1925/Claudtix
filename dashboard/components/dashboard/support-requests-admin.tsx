"use client";

/**
 * Hilfe auf fremden Servern. Ohne Zustimmung des Serverinhabers gibt es
 * keinen Zugriff; beim Schließen oder Löschen endet er sofort.
 */

import React, { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { Bug, ExternalLink, Plus, SearchCheck, Send, ShieldCheck, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { ago, dateTime, number } from "@/lib/admin-format";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { useDashboardConfirmation } from "./dashboard-confirmation";
import { DashboardPrimaryAction } from "./dashboard-page-header";
import { Avatar, Button, CopyId, Dialog, Empty, Facts, Field, Figures, Input, Loaded, MasterDetail, Notice, Row, Rows, SearchField, Segmented, Select, Stack, Status, TextArea, Toolbar, useAction, useResource, type Tone } from "./admin-ui";

type State = "all" | "pending" | "accepted" | "declined" | "closed";
type Sort = "priority" | "newest" | "oldest" | "rating";
const LABEL: Record<string, [string, Tone]> = { pending: ["Offen", "warn"], accepted: ["Zugriff aktiv", "ok"], declined: ["Abgelehnt", "bad"], closed: ["Geschlossen", "idle"] };
const ORDER: Record<string, number> = { pending: 0, accepted: 1, declined: 2, closed: 3 };

export function SupportRequestsAdmin() {
  useWebsiteLocale();
  const load = useCallback(async () => ((await api.getAdminSupportCases("all")).cases || []) as any[], []);
  const resource = useResource(load);
  const { busy, run } = useAction();
  const [filter, setFilter] = useState<State>("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("priority");
  const [selected, setSelected] = useState<number | null>(null);
  const [composing, setComposing] = useState(false);
  const [guildId, setGuildId] = useState("");
  const [problem, setProblem] = useState("");
  const cases = useMemo(() => resource.data || [], [resource.data]);
  const count = (state: State) => state === "all" ? cases.length : cases.filter((item) => item.status === state).length;
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return cases
      .filter((item) => (filter === "all" || item.status === filter) && (!needle || [item.guild_name, item.guild_id, item.supporter_name, item.supporter_role, item.problem].join(" ").toLowerCase().includes(needle)))
      .sort((a, b) => sort === "newest" ? b.created_at - a.created_at : sort === "oldest" ? a.created_at - b.created_at
        : sort === "rating" ? Number(b.rating || 0) - Number(a.rating || 0) || b.updated_at - a.updated_at
          : (ORDER[a.status] ?? 9) - (ORDER[b.status] ?? 9) || b.updated_at - a.updated_at);
  }, [cases, filter, query, sort]);
  const rated = cases.filter((item) => Number(item.rating) > 0);
  const waits = cases.filter((item) => item.accepted_at > item.created_at).map((item) => item.accepted_at - item.created_at);
  const current = cases.find((item) => item.id === selected);
  const valid = /^\d{17,20}$/.test(guildId);
  return (
    <Stack>
      <DashboardPrimaryAction><button type="button" onClick={() => setComposing(true)}><Plus size={16} />Neue Anfrage</button></DashboardPrimaryAction>
      <Loaded resource={resource} figures={4}>{() => <>
        <Figures items={[
          { label: "Wartet auf Zustimmung", value: number(count("pending")) }, { label: "Aktiver Zugriff", value: number(count("accepted")) },
          { label: "Bewertung", value: rated.length ? `${number(rated.reduce((sum, item) => sum + Number(item.rating), 0) / rated.length, 2)} / 10` : "—", note: <>{number(rated.length)} Stimmen</> },
          { label: "Zeit bis zur Annahme", value: waits.length ? `${number(waits.reduce((sum, value) => sum + value, 0) / waits.length / 60)} Min.` : "—" },
        ]} />
        <MasterDetail title={current ? <span data-no-translate>{current.guild_name}</span> : "Fall"} onClose={() => setSelected(null)} hint="Wähle einen Fall, um ihn zu bearbeiten."
          detail={current ? <SupportCase key={current.id} item={current} busy={busy} run={run} reload={resource.reload} onDeleted={() => setSelected(null)} /> : null}
          list={<div>
            <Toolbar>
              <SearchField value={query} onChange={setQuery} placeholder="Server, ID oder Problem" />
              <Select aria-label="Sortierung" value={sort} onChange={setSort} options={[{ value: "priority", label: "Offene zuerst" }, { value: "newest", label: "Neueste zuerst" }, { value: "oldest", label: "Älteste zuerst" }, { value: "rating", label: "Beste Bewertung" }]} />
            </Toolbar>
            <div>
              <Segmented label="Status" value={filter} onChange={setFilter} options={[{ value: "all", label: "Alle", count: count("all") }, { value: "pending", label: "Offen" }, { value: "accepted", label: "Aktiv" }, { value: "declined", label: "Abgelehnt" }, { value: "closed", label: "Zu" }]} />
              <div className="adm-surface" data-flush style={{ marginTop: 14 }}>{!visible.length ? <Empty title={cases.length ? "Kein passender Fall" : "Noch keine Fälle"}>{!cases.length && "Mit „Neue Anfrage“ bietest du einem Serverinhaber Hilfe an."}</Empty> : <Rows label="Fälle">{visible.map((item) => <Row key={item.id} selected={selected === item.id} onOpen={() => setSelected(item.id)} lead={<Avatar square src={item.guild_icon} name={item.guild_name} size={34} />}
                title={<span data-no-translate>{item.guild_name}</span>} meta={<><span data-no-translate>{item.supporter_name}</span> · {ago(item.updated_at || item.created_at)}</>} trailing={<Status tone={LABEL[item.status]?.[1]}>{LABEL[item.status]?.[0] || item.status}</Status>} />)}</Rows>}</div>
            </div>
          </div>} />
      </>}</Loaded>
      {composing && <Dialog title="Hilfe anbieten" description="Der Serverinhaber sieht deinen Namen, dein Profilbild, deine Rolle und diese Nachricht. Zugriff erhältst du erst, wenn er zustimmt." busy={busy === "create"} onClose={() => setComposing(false)} footer={<>
        <Button disabled={busy === "create"} onClick={() => setComposing(false)}>Abbrechen</Button>
        <Button tone="primary" icon={Send} busy={busy === "create"} disabled={!valid} onClick={async () => {
          if (await run("create", () => api.createSupportRequest(guildId, problem.trim()), "Anfrage an den Serverinhaber gesendet.")) { setGuildId(""); setProblem(""); setFilter("all"); setComposing(false); await resource.reload(); }
        }}>Anfrage senden</Button></>}>
        <div className="adm-form">
          <Field label="Server-ID" hint="CloudTIX muss auf dem Server sein." error={guildId && !valid && "Eine Server-ID hat 17 bis 20 Ziffern."}><Input data-initial-focus inputMode="numeric" maxLength={20} value={guildId} onChange={(event) => setGuildId(event.target.value.replace(/\D/g, ""))} /></Field>
          <Field label="Nachricht" optional hint={`${problem.length} / 1000`}><TextArea value={problem} maxLength={1000} placeholder="Wobei möchtest du helfen?" onChange={(event) => setProblem(event.target.value)} /></Field>
        </div>
      </Dialog>}
    </Stack>
  );
}

/** Ein Fall mit allen Aktionen. Auch „Zu erledigen“ zeigt ihn. */
export function SupportCase({ item, busy, run, reload, onDeleted }: {
  item: any; busy: string | null; run: ReturnType<typeof useAction>["run"]; reload: () => Promise<boolean>; onDeleted: () => void;
}) {
  const confirm = useDashboardConfirmation();
  const [message, setMessage] = useState("");
  const [scan, setScan] = useState<any>(null);
  const open = item.status === "pending" || item.status === "accepted";
  const send = async () => {
    if (message.trim() && await run("message", () => api.addAdminSupportMessage(item.id, message.trim()))) { setMessage(""); await reload(); }
  };
  const start = (type: "dashboard" | "discord" | "full") => run(`scan-${type}`, async () => setScan(await api.scanAdminSupportCase(item.id, type)));
  return <>
    <Facts items={[
      ["Status", <Status key="s" tone={LABEL[item.status]?.[1]}>{LABEL[item.status]?.[0] || item.status}</Status>], ["Server-ID", <CopyId key="i" value={String(item.guild_id)} />],
      ["Betreut von", <span key="b" data-no-translate>{item.supporter_name} · {item.supporter_role}</span>], ["Erstellt", dateTime(item.created_at)], ["Bewertung", item.rating ? `${item.rating} / 10` : "Noch keine"],
    ]} />
    {item.status === "pending" && <Notice tone="warn">Der Serverinhaber hat noch nicht zugestimmt. Bis dahin besteht kein Zugriff.</Notice>}
    {item.status === "declined" && <Notice>Der Serverinhaber hat abgelehnt. Es bestand kein Zugriff.</Notice>}
    {item.status === "accepted" && <div className="adm-actions" style={{ marginTop: 16 }}>
      <Link href={`/dashboard/guild/${item.guild_id}`} className="adm-btn" data-tone="primary"><ExternalLink size={16} aria-hidden="true" /><span>Server-Dashboard öffnen</span></Link>
      <Button busy={busy === "close"} disabled={Boolean(busy)} onClick={async () => {
        if (await confirm({ title: "Fall schließen?", message: "Dein Zugriff auf den Server endet sofort. Danach kann der Inhaber die Hilfe bewerten.", confirmLabel: "Fall schließen" }) && await run("close", () => api.closeAdminSupportCase(item.id), "Fall geschlossen. Der Zugriff ist beendet.")) await reload();
      }}>Fall schließen</Button>
    </div>}
    {item.status === "accepted" && <div className="adm-block"><h3>Diagnose</h3><p className="adm-small adm-muted" style={{ marginBottom: 12 }}>Alle Prüfungen lesen nur und ändern nichts am Server.</p>
      <div className="adm-actions">
        <Button icon={Bug} busy={busy === "scan-dashboard"} disabled={Boolean(busy)} onClick={() => void start("dashboard")}>Dashboard-Bugs prüfen</Button>
        <Button icon={ShieldCheck} busy={busy === "scan-discord"} disabled={Boolean(busy)} onClick={() => void start("discord")}>Discord-Bugs prüfen</Button>
        <Button icon={SearchCheck} busy={busy === "scan-full"} disabled={Boolean(busy)} onClick={() => void start("full")}>Beides</Button>
      </div>
      <div aria-live="polite">{scan && <ScanResult scan={scan} />}</div>
    </div>}
    <div className="adm-block"><h3>Verlauf</h3>
      {item.messages?.length ? <ul className="adm-thread">{item.messages.map((entry: any) => <li key={entry.id}><small><span data-no-translate>{entry.actor_name || entry.actor_role}</span> · {entry.actor_role} · {dateTime(entry.created_at)}</small><p data-no-translate>{entry.message}</p></li>)}</ul> : <p className="adm-muted">Noch keine Nachricht.</p>}
      {open && <form className="adm-send" onSubmit={(event) => { event.preventDefault(); void send(); }}><Input aria-label="Nachricht" value={message} maxLength={2000} placeholder="Nachricht oder Notiz" onChange={(event) => setMessage(event.target.value)} /><Button type="submit" icon={Send} busy={busy === "message"} disabled={!message.trim() || Boolean(busy)}>Senden</Button></form>}
    </div>
    <div className="adm-block"><Button tone="danger" icon={Trash2} busy={busy === "delete"} disabled={Boolean(busy)} onClick={async () => {
      if (await confirm({ title: "Support-Anfrage löschen?", message: `Der Fall für „${item.guild_name}“ wird mit allen Nachrichten und Bewertungen endgültig gelöscht. Ein aktiver Zugriff endet sofort.`, confirmLabel: "Endgültig löschen", destructive: true }) && await run("delete", () => api.deleteAdminSupportCase(item.id), "Support-Anfrage gelöscht.")) { onDeleted(); await reload(); }
    }}>Anfrage löschen</Button></div>
  </>;
}

function ScanResult({ scan }: { scan: any }) {
  const severity: Record<string, [string, Tone]> = { critical: ["Kritisch", "bad"], high: ["Hoch", "bad"], medium: ["Mittel", "warn"], warning: ["Mittel", "warn"], low: ["Niedrig", "idle"], info: ["Hinweis", "info"] };
  return <div className="adm-form" style={{ marginTop: 18 }}>
    {scan.dashboard && <div><h4 className="adm-small adm-muted">Dashboard und Verbindung</h4><Rows>{(scan.dashboard.checks || []).map((check: any) => <Row key={check.key} title={check.label} meta={check.detail} trailing={<Status tone={check.ok ? "ok" : "bad"}>{check.ok ? "In Ordnung" : "Fehler"}</Status>} />)}</Rows></div>}
    {scan.discord && <div><h4 className="adm-small adm-muted">Discord, Wert {scan.discord.score} / 100</h4>{scan.discord.findings?.length ? <Rows>{scan.discord.findings.map((entry: any, index: number) => <Row key={index} title={entry.title} meta={entry.detail} trailing={<Status tone={severity[entry.severity]?.[1] || "warn"}>{severity[entry.severity]?.[0] || entry.severity}</Status>} />)}</Rows> : <Notice tone="ok">Nichts Auffälliges gefunden.</Notice>}</div>}
  </div>;
}
