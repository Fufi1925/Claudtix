"use client";

/**
 * Firewall. Die Live-Aktualisierung betrifft nur Messwerte und Listen; ein
 * offener Entwurf der Schutzeinstellungen bleibt unberührt. Berichte der KI
 * beraten nur, gesperrt wird ausschließlich durch Regeln oder von Hand.
 */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Download, GitCompare, Pencil, Plus, RotateCcw, Trash2, Undo2 } from "lucide-react";
import { api } from "@/lib/api";
import { ago, dateTime, number } from "@/lib/admin-format";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { startVisiblePolling } from "@/lib/visible-polling";
import { AdminLineChart, Ranking } from "./admin-chart";
import { useDashboardConfirmation } from "./dashboard-confirmation";
import { DashboardReloadAction } from "./dashboard-page-header";
import { StickySaveBar, useSaveGuard } from "./save-bar";
import { Button, CopyId, Dialog, Empty, Facts, Field, Figures, IconButton, Input, Loaded, Notice, Row, Rows, SearchField, Section, Segmented, Select, Setting, Skeleton, Split, Stack, Status, TextArea, Toggle, Toolbar, useAction, useResource, type Tone } from "./admin-ui";

type View = "status" | "events" | "rules" | "protection" | "history" | "check";
type Rule = { id: number; kind: string; value: string; note: string; created_at: number; expires_at: number | null; created_by: string; enabled: number; priority: number };
type Event = { id: number; ip: string; actor_id?: string; method: string; path: string; category: string; severity: string; created_at: number; request_count: number; blocked: number; note?: string };
type Run = ReturnType<typeof useAction>["run"];
type Shared = { data: any; busy: string | null; run: Run; reload: () => Promise<boolean> };

const KINDS: Record<string, string> = { block: "IP oder Netz sperren", user_block: "Nutzer sperren", country: "Land sperren", user_agent: "User-Agent sperren", path: "Pfad sperren", method: "HTTP-Methode sperren", allow: "IP oder Netz erlauben", user_allow: "Nutzer erlauben" };
const KIND_OPTIONS = Object.entries(KINDS).map(([value, label]) => ({ value, label, group: value.endsWith("allow") ? "Erlauben" : "Sperren" }));
const isAllow = (rule: Rule) => rule.kind === "allow" || rule.kind === "user_allow";
const PLACEHOLDER: Record<string, string> = { block: "203.0.113.10 oder 203.0.113.0/24", allow: "203.0.113.10 oder 203.0.113.0/24", user_block: "Discord-ID", user_allow: "Discord-ID", country: "DE", user_agent: "Teil des User-Agents", path: "/wp-admin", method: "TRACE" };
const DURATIONS = [["0", "Dauerhaft"], ["60", "1 Stunde"], ["1440", "1 Tag"], ["10080", "7 Tage"], ["43200", "30 Tage"]].map(([value, label]) => ({ value, label }));

export function FirewallPanel() {
  useWebsiteLocale();
  const load = useCallback(() => api.getFirewallOverview() as Promise<any>, []);
  const resource = useResource(load);
  const { reload } = resource;
  const { busy, run } = useAction();
  const [view, setView] = useState<View>("status");
  useEffect(() => {
    let first = true;
    return startVisiblePolling(async () => { if (first) { first = false; return; } if (!await reload()) throw new Error("unavailable"); }, 15000);
  }, [reload]);
  const change = (next: View) => {
    if (next !== view && window.dispatchEvent(new CustomEvent("dashboard-before-tab", { cancelable: true }))) setView(next);
  };
  return (
    <Stack>
      <DashboardReloadAction onReload={() => void reload()} busy={resource.busy} label="Aktualisieren" />
      <Segmented label="Bereich" value={view} onChange={change} options={[
        { value: "status", label: "Lage", count: resource.data?.active_incidents?.length || undefined }, { value: "events", label: "Ereignisse" }, { value: "rules", label: "Regeln" },
        { value: "protection", label: "Schutz" }, { value: "history", label: "Verlauf" }, { value: "check", label: "Prüfen" },
      ]} />
      <Loaded resource={resource} figures={4} rows={5}>{(data) => {
        const props = { data, busy, run, reload };
        return view === "status" ? <StatusView {...props} /> : view === "events" ? <EventsView {...props} /> : view === "rules" ? <RulesView {...props} />
          : view === "protection" ? <ProtectionView {...props} /> : view === "history" ? <HistoryView {...props} /> : <CheckView {...props} />;
      }}</Loaded>
    </Stack>
  );
}

/* ── Lage ─────────────────────────────────────────────────────────── */

function StatusView(props: Shared) {
  const { data } = props, settings = data.settings || {}, hourly: any[] = data.hourly || [];
  const incidents: Event[] = data.active_incidents || [];
  return <>
    {!settings.enabled && <Notice tone="bad" title="Die Firewall ist ausgeschaltet.">Regeln und Alarme wirken nicht. Einschalten kannst du sie unter Schutz.</Notice>}
    {settings.emergency_mode && <Notice tone="warn" title="Der Notfallmodus läuft.">Pro Minute sind {number(settings.emergency_rpm)} Anfragen je Quelle erlaubt.</Notice>}
    <Figures items={[
      { label: "Alarme, 24 Std.", value: number(data.stats?.alarms_24h || 0), tone: data.stats?.alarms_24h ? "warn" : undefined }, { label: "Blockiert, 24 Std.", value: number(data.stats?.blocked_24h || 0) },
      { label: "Quellen, 24 Std.", value: number(data.stats?.unique_ips_24h || 0) }, { label: "Aktive Sperren", value: number(data.stats?.manual_bans || 0), note: settings.auto_block_enabled ? "Automatik an" : "Nur von Hand" },
    ]} />
    <Section title="Offene Alarme" flush>{incidents.length ? <Rows label="Offene Alarme">{incidents.slice(0, 12).map((event) => <EventRow key={event.id} event={event} {...props} />)}</Rows> : <Empty title="Kein offener Alarm">Normale Aufrufe werden nicht protokolliert.</Empty>}</Section>
    <Split ratio="main">
      <Section title="Ereignisse je Stunde">{hourly.length > 1 ? <AdminLineChart label="Ereignisse je Stunde" labels={hourly.map((item) => `${String(item.hour).slice(11, 13)} Uhr`)} series={[{ key: "events", name: "Ereignisse", values: hourly.map((item) => item.count ?? 0) }, { key: "blocked", name: "Blockiert", values: hourly.map((item) => item.blocked ?? 0) }]} /> : <Empty title="Noch zu wenig Messwerte" />}</Section>
      <Section title="Auffälligste Quellen">{data.top_sources?.length ? <Ranking label="Auffälligste Quellen" items={data.top_sources.slice(0, 6).map((item: any) => ({ id: item.ip, name: <CopyId value={item.ip} label="IP kopieren" />, value: item.count, note: item.blocked ? <>{number(item.blocked)} blockiert</> : undefined }))} /> : <Empty title="Keine Quellen" />}</Section>
    </Split>
    <Split>
      <Section title="Häufigste Pfade">{data.top_paths?.length ? <Ranking label="Häufigste Pfade" items={data.top_paths.slice(0, 6).map((item: any) => ({ id: item.path, name: <code className="adm-code" data-no-translate>{item.path}</code>, value: item.count }))} /> : <Empty title="Keine Daten" />}</Section>
      <Section title="Kategorien, Länder, Methoden">{[["top_categories", "category", "Kategorien"], ["top_countries", "country", "Länder"], ["top_methods", "method", "Methoden"]].map(([list, key, label]) => data[list]?.length > 0 && <div key={list} className="adm-block"><h3 className="adm-small adm-muted">{label}</h3><Ranking label={label} items={data[list].slice(0, 4).map((item: any) => ({ id: item[key], name: <span data-no-translate>{item[key]}</span>, value: item.count }))} /></div>)}</Section>
    </Split>
  </>;
}

/* ── Ereignisse ───────────────────────────────────────────────────── */

function EventRow({ event, busy, run, reload }: Shared & { event: Event }) {
  const [open, setOpen] = useState(false);
  return <>
    <Row onOpen={() => setOpen(true)} title={<code className="adm-code" data-no-translate>{event.method} {event.path}</code>}
      meta={<><span data-no-translate>{event.ip} · {event.category}</span> · {number(event.request_count)} Anfragen · {ago(event.created_at)}{event.note && <><br /><span data-no-translate>{event.note}</span></>}</>}
      trailing={<Status tone={event.blocked ? "bad" : event.category === "rate_alarm" ? "warn" : "idle"}>{event.blocked ? "Blockiert" : "Alarm"}</Status>} />
    {open && <EventDialog event={event} busy={busy} run={run} reload={reload} onClose={() => setOpen(false)} />}
  </>;
}

function EventDialog({ event, busy, run, reload, onClose }: { event: Event; busy: string | null; run: Run; reload: () => Promise<boolean>; onClose: () => void }) {
  const confirm = useDashboardConfirmation();
  const [note, setNote] = useState("");
  const [report, setReport] = useState("");
  const act = async (key: string, task: () => Promise<unknown>, text: string) => { if (await run(key, task, text)) { onClose(); await reload(); } };
  return (
    <Dialog size="sheet" title={`Ereignis #${event.id}`} description={event.blocked ? "Diese Anfrage wurde blockiert." : "Diese Anfrage hat nur einen Alarm ausgelöst."} busy={Boolean(busy)} onClose={onClose}>
      <Facts items={[["Anfrage", <code key="r" className="adm-code" data-no-translate>{event.method} {event.path}</code>], ["IP-Adresse", <CopyId key="i" value={event.ip} label="IP kopieren" />], ["Discord-Nutzer", event.actor_id ? <CopyId key="u" value={event.actor_id} /> : "Nicht angemeldet"], ["Kategorie", <span key="c" data-no-translate>{event.category}</span>], ["Anfragen", number(event.request_count)], ["Zeitpunkt", dateTime(event.created_at)]]} />
      <div className="adm-block"><h3>War das ein Fehlalarm?</h3><p className="adm-small adm-muted" style={{ marginBottom: 10 }}>Vertrauen schließt den Alarm, hebt eine Sperre auf und legt eine Erlaubnis an, die du jederzeit löschen kannst.</p>
        <div className="adm-actions"><Button busy={busy === "ack"} disabled={Boolean(busy)} onClick={() => void act("ack", () => api.acknowledgeFirewallIncident(event.id), "Alarm geschlossen. Niemand wurde gesperrt.")}>Nur schließen</Button>
          <Button busy={busy === "trust-ip"} disabled={Boolean(busy)} onClick={() => void act("trust-ip", () => api.trustFirewallIncident(event.id, "ip"), "IP-Adresse wird vertraut.")}>IP vertrauen</Button>
          {event.actor_id && <Button busy={busy === "trust-user"} disabled={Boolean(busy)} onClick={() => void act("trust-user", () => api.trustFirewallIncident(event.id, "user"), "Nutzer wird vertraut.")}>Nutzer vertrauen</Button>}</div></div>
      <div className="adm-block"><h3>War das ein Angriff?</h3><div className="adm-actions"><Button tone="danger" busy={busy === "stop"} disabled={Boolean(busy)} onClick={async () => {
        if (await confirm({ title: "Quelle sperren?", message: `${event.ip} wird dauerhaft gesperrt. Eigene und vertraute Netze lehnt der Server ab. Aufheben kannst du die Sperre unter Regeln.`, confirmLabel: "Sperren", destructive: true })) await act("stop", () => api.stopFirewallIncident(event.id), "Quelle gesperrt.");
      }}>IP sperren</Button><Button busy={busy === "report"} disabled={Boolean(busy)} onClick={() => void run("report", async () => setReport((await api.analyzeFirewallIncident(event.id) as any).report))}>KI-Bericht erstellen</Button></div>
        {report && <div style={{ marginTop: 14 }}><Notice title="Nur eine Einschätzung. Die KI hat nichts gesperrt."><p className="adm-prose" data-no-translate>{report}</p></Notice></div>}</div>
      <form className="adm-block" onSubmit={(submit) => { submit.preventDefault(); if (note.trim()) void act("note", () => api.annotateFirewallEvent(event.id, note.trim()), "Notiz gespeichert."); }}><h3>Notiz</h3>{event.note && <p className="adm-prose" data-no-translate>{event.note}</p>}<div className="adm-send"><Input aria-label="Notiz" value={note} maxLength={500} onChange={(change) => setNote(change.target.value)} /><Button type="submit" busy={busy === "note"} disabled={!note.trim() || Boolean(busy)}>Speichern</Button></div></form>
    </Dialog>
  );
}

function EventsView(props: Shared) {
  const events: Event[] = useMemo(() => props.data.events || [], [props.data.events]);
  const [query, setQuery] = useState("");
  const [state, setState] = useState<"all" | "alarm" | "blocked">("all");
  const [category, setCategory] = useState("all");
  const [limit, setLimit] = useState(50);
  const categories = useMemo(() => [...new Set(events.map((event) => event.category))].sort(), [events]);
  const shown = events.filter((event) => (state === "all" || (state === "blocked") === Boolean(event.blocked)) && (category === "all" || event.category === category)
    && `${event.ip} ${event.actor_id || ""} ${event.path} ${event.category} ${event.note || ""}`.toLowerCase().includes(query.trim().toLowerCase()));
  const save = () => {
    // Führende Formelzeichen entschärfen, damit eine Tabelle fremde Pfade nicht ausführt.
    const quote = (value: unknown) => `"${String(value ?? "").replace(/^([=+\-@\t\r])/, "'$1").replaceAll('"', '""')}"`;
    const rows = [["Zeit", "IP", "Nutzer", "Methode", "Pfad", "Kategorie", "Blockiert", "Notiz"], ...shown.map((event) => [dateTime(event.created_at), event.ip, event.actor_id, event.method, event.path, event.category, event.blocked ? "Ja" : "Nein", event.note])];
    download(new Blob([`\ufeff${rows.map((row) => row.map(quote).join(";")).join("\n")}`], { type: "text/csv;charset=utf-8" }), `firewall-events-${new Date().toISOString().slice(0, 10)}.csv`);
  };
  return <div>
    <Toolbar>
      <SearchField value={query} onChange={setQuery} placeholder="IP, Nutzer, Pfad oder Notiz" />
      <Segmented label="Ergebnis" value={state} onChange={setState} options={[{ value: "all", label: "Alle" }, { value: "alarm", label: "Alarm" }, { value: "blocked", label: "Blockiert" }]} />
      <Select aria-label="Kategorie" value={category} onChange={setCategory} options={[{ value: "all", label: "Alle Kategorien" }, ...categories.map((value) => ({ value, label: value }))]} />
      <Button icon={Download} disabled={!shown.length} onClick={save}>CSV</Button>
    </Toolbar>
    <Section hint={<>{number(shown.length)} von {number(events.length)} Ereignissen der letzten 90 Tage</>} flush>{shown.length ? <Rows label="Ereignisse">{shown.slice(0, limit).map((event) => <EventRow key={event.id} event={event} {...props} />)}</Rows> : <Empty title="Kein Ereignis gefunden" />}</Section>
    {shown.length > limit && <div className="adm-pager"><Button tone="plain" onClick={() => setLimit(limit + 50)}>Weitere anzeigen</Button></div>}
  </div>;
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob), link = document.createElement("a");
  link.href = url; link.download = name; link.click();
  URL.revokeObjectURL(url);
}

/* ── Regeln ───────────────────────────────────────────────────────── */

function RulesView({ data, busy, run, reload }: Shared) {
  const confirm = useDashboardConfirmation();
  const rules: Rule[] = data.rules || [];
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "deny" | "allow" | "off">("all");
  const [editing, setEditing] = useState<Rule | null>(null);
  const [draft, setDraft] = useState({ kind: "block", value: "", note: "", minutes: "0" });
  const [unban, setUnban] = useState({ kind: "ip", value: "" });
  const shown = rules.filter((rule) => (filter === "all" || (filter === "off" ? !rule.enabled : Boolean(rule.enabled) && isAllow(rule) === (filter === "allow"))) && `${rule.value} ${rule.note} ${KINDS[rule.kind]}`.toLowerCase().includes(query.trim().toLowerCase()));
  const bulk = async (value: string, title: string, message: string) => {
    if (await confirm({ title, message, confirmLabel: "Entfernen", destructive: true }) && await run(value, () => api.bulkUnbanFirewall(value), (result) => `Entfernte Regeln: ${result?.removed ?? 0}`)) await reload();
  };
  return <Split ratio="main">
    <div>
      <Toolbar><SearchField value={query} onChange={setQuery} placeholder="Wert oder Notiz" /><Segmented label="Regeln" value={filter} onChange={setFilter} options={[{ value: "all", label: "Alle", count: rules.length }, { value: "deny", label: "Sperren" }, { value: "allow", label: "Erlaubt" }, { value: "off", label: "Aus" }]} /></Toolbar>
      <Section flush>{shown.length ? <Rows label="Regeln">{shown.map((rule) => <Row key={rule.id} muted={!rule.enabled} title={<code className="adm-code" data-no-translate>{rule.value}</code>} meta={<>{KINDS[rule.kind] || rule.kind} · {rule.expires_at ? <>bis {dateTime(rule.expires_at)}</> : "dauerhaft"} · Priorität {rule.priority || 100}{rule.note && <><br /><span data-no-translate>{rule.note}</span></>}</>}
        trailing={<><Status tone={!rule.enabled ? "idle" : isAllow(rule) ? "ok" : "bad"}>{!rule.enabled ? "Aus" : isAllow(rule) ? "Erlaubt" : "Gesperrt"}</Status><IconButton icon={Pencil} label={`Regel für ${rule.value} bearbeiten`} disabled={Boolean(busy)} onClick={() => setEditing(rule)} />
          <IconButton icon={Trash2} tone="danger" label={`Regel für ${rule.value} entfernen`} busy={busy === `rule-${rule.id}`} disabled={Boolean(busy)} onClick={async () => {
            if (await confirm({ title: isAllow(rule) ? "Erlaubnis entfernen?" : "Sperre aufheben?", message: rule.value, confirmLabel: "Entfernen", destructive: true }) && await run(`rule-${rule.id}`, () => api.deleteFirewallRule(rule.id), "Regel entfernt.")) await reload();
          }} /></>} />)}</Rows> : <Empty title={rules.length ? "Keine Regel gefunden" : "Keine Regeln angelegt"} />}</Section>
      <details style={{ marginTop: 14 }}><summary>Mehrere Sperren aufheben</summary><div className="adm-surface" data-flush>
        <Setting title="Befristete Regeln" hint="Entfernt nur Regeln mit Ablaufzeit."><Button busy={busy === "temporary"} disabled={Boolean(busy)} onClick={() => void bulk("temporary", "Befristete Regeln entfernen?", "Jede Regel mit Ablaufzeit gilt sofort nicht mehr.")}>Entfernen</Button></Setting>
        <Setting title="Automatische Sperren" hint="Eigene Regeln bleiben erhalten."><Button busy={busy === "automatic"} disabled={Boolean(busy)} onClick={() => void bulk("automatic", "Automatische Sperren entfernen?", "Von Hand angelegte Sperren und Erlaubnisse bleiben erhalten.")}>Entfernen</Button></Setting>
        <Setting title="Alle IP- und Nutzersperren" hint="Pfad- und Scanner-Regeln bleiben."><Button tone="danger" busy={busy === "ip_user"} disabled={Boolean(busy)} onClick={() => void bulk("ip_user", "Alle IP- und Nutzersperren aufheben?", "Alle gesperrten IP-Adressen und Discord-Nutzer haben sofort wieder Zugang.")}>Aufheben</Button></Setting>
        <Setting title="Alle Sperren" hint="Auch Länder, Pfade, User-Agents und Methoden."><Button tone="danger" busy={busy === "all_denies"} disabled={Boolean(busy)} onClick={() => void bulk("all_denies", "Wirklich alle Sperren entfernen?", "Die Firewall bleibt an, hat danach aber keine einzige Sperrregel mehr.")}>Entfernen</Button></Setting>
      </div></details>
    </div>
    <Stack>
      <Section title="Neue Regel"><form className="adm-form" onSubmit={async (event) => {
        event.preventDefault();
        if (await run("add", () => api.addFirewallRule({ ...draft, value: draft.value.trim(), note: draft.note.trim(), minutes: Number(draft.minutes) }), "Regel ist aktiv.")) { setDraft({ ...draft, value: "", note: "" }); await reload(); }
      }}>
        <Field label="Art"><Select value={draft.kind} onChange={(kind) => setDraft({ ...draft, kind })} options={KIND_OPTIONS} /></Field>
        <Field label="Wert"><Input value={draft.value} placeholder={PLACEHOLDER[draft.kind]} autoComplete="off" spellCheck={false} onChange={(event) => setDraft({ ...draft, value: event.target.value })} /></Field>
        <Field label="Dauer"><Select value={draft.minutes} onChange={(minutes) => setDraft({ ...draft, minutes })} options={DURATIONS} /></Field>
        <Field label="Notiz" optional><Input value={draft.note} maxLength={300} onChange={(event) => setDraft({ ...draft, note: event.target.value })} /></Field>
        <div className="adm-form-end"><Button type="submit" tone="primary" icon={Plus} busy={busy === "add"} disabled={!draft.value.trim() || Boolean(busy)}>Regel anlegen</Button></div>
      </form></Section>
      <Section title="Entsperren" hint="Entfernt jede Sperre für genau diesen Wert."><form className="adm-form" onSubmit={async (event) => { event.preventDefault(); if (await run("unban", () => api.unbanFirewall({ ...unban, value: unban.value.trim() }), "Sperre entfernt.")) { setUnban({ ...unban, value: "" }); await reload(); } }}>
        <Segmented label="Art" value={unban.kind as "ip" | "user"} onChange={(kind) => setUnban({ ...unban, kind })} options={[{ value: "ip", label: "IP oder Netz" }, { value: "user", label: "Discord-ID" }]} />
        <div className="adm-send" style={{ marginTop: 0 }}><Input aria-label="Gesperrter Wert" value={unban.value} autoComplete="off" onChange={(event) => setUnban({ ...unban, value: event.target.value })} /><Button type="submit" busy={busy === "unban"} disabled={!unban.value.trim() || Boolean(busy)}>Entsperren</Button></div>
      </form></Section>
    </Stack>
    {editing && <RuleDialog key={editing.id} rule={editing} busy={busy} run={run} onClose={() => setEditing(null)} onDone={() => { setEditing(null); void reload(); }} />}
  </Split>;
}

function RuleDialog({ rule, busy, run, onClose, onDone }: { rule: Rule; busy: string | null; run: Run; onClose: () => void; onDone: () => void }) {
  const [draft, setDraft] = useState(() => ({ minutes: String(rule.expires_at ? Math.max(1, Math.ceil((rule.expires_at - Date.now() / 1000) / 60)) : 0), note: rule.note || "", enabled: Boolean(rule.enabled), priority: String(rule.priority || 100) }));
  const [clone, setClone] = useState("");
  const minutes = Number(draft.minutes), priority = Number(draft.priority);
  const valid = Number.isInteger(minutes) && minutes >= 0 && draft.minutes !== "" && Number.isInteger(priority) && priority >= 1 && priority <= 1000;
  return (
    <Dialog title="Regel bearbeiten" description={`${KINDS[rule.kind] || rule.kind}: ${rule.value}`} busy={Boolean(busy)} onClose={onClose} footer={<><Button disabled={Boolean(busy)} onClick={onClose}>Abbrechen</Button><Button tone="primary" busy={busy === "edit"} disabled={!valid || Boolean(busy)} onClick={async () => { if (await run("edit", () => api.editFirewallRule(rule.id, { ...draft, minutes, priority }), "Regel gespeichert.")) onDone(); }}>Speichern</Button></>}>
      <div className="adm-form">
        <div className="adm-surface" data-flush><Setting title="Regel aktiv" hint="Eine ausgeschaltete Regel bleibt gespeichert."><Toggle label="Regel aktiv" checked={draft.enabled} onChange={(enabled) => setDraft({ ...draft, enabled })} /></Setting></div>
        <div className="adm-target"><Field label="Restdauer in Minuten" hint="0 bedeutet dauerhaft."><Input type="number" min={0} value={draft.minutes} onChange={(event) => setDraft({ ...draft, minutes: event.target.value })} /></Field><Field label="Priorität" hint="1 wird zuerst geprüft."><Input type="number" min={1} max={1000} value={draft.priority} onChange={(event) => setDraft({ ...draft, priority: event.target.value })} /></Field></div>
        <Field label="Notiz" optional><Input value={draft.note} maxLength={300} onChange={(event) => setDraft({ ...draft, note: event.target.value })} /></Field>
        <form className="adm-block" onSubmit={async (event) => { event.preventDefault(); if (clone.trim() && await run("clone", () => api.cloneFirewallRule(rule.id, { value: clone.trim(), minutes: valid ? minutes : 0 }), "Regel kopiert.")) onDone(); }}><h3>Für einen weiteren Wert übernehmen</h3><div className="adm-send" style={{ marginTop: 0 }}><Input aria-label="Neuer Wert" value={clone} placeholder={PLACEHOLDER[rule.kind]} onChange={(event) => setClone(event.target.value)} /><Button type="submit" busy={busy === "clone"} disabled={!clone.trim() || Boolean(busy)}>Kopieren</Button></div></form>
      </div>
    </Dialog>
  );
}

/* ── Schutz ───────────────────────────────────────────────────────── */

const NUMBERS: Array<[string, string, string]> = [
  ["requests_per_minute", "Anfragen pro Minute", "Je Quelle, danach ein Alarm"], ["burst_10_seconds", "Anfragen in 10 Sekunden", "Für kurze Spitzen"], ["confirmations_required", "Bestätigungen vor einer Sperre", "So viele Alarme braucht die Automatik"],
  ["confirmation_window_seconds", "Zeitfenster der Bestätigungen", "In Sekunden"], ["auto_block_minutes", "Dauer automatischer Sperren", "In Minuten"], ["emergency_rpm", "Grenze im Notfallmodus", "Anfragen pro Minute"],
];
const LISTS = ["trusted_networks", "protected_paths", "country_blocklist"] as const;
const toLines = (value: string) => value.split(/[\n,]/).map((entry) => entry.trim()).filter(Boolean);
const PRESETS: Array<[string, string, string]> = [["safe", "Sehr zurückhaltend", "Nur Alarme, 1.200 pro Minute, 5 Bestätigungen"], ["balanced", "Ausgewogen", "Nur Alarme, 900 pro Minute, 4 Bestätigungen"], ["guarded", "Bewacht", "Sperrt automatisch, 700 pro Minute, 4 Bestätigungen"], ["emergency", "Notfall", "Sperrt automatisch, 120 pro Minute"]];

/** Eingaben bleiben Text, bis gespeichert wird. Nur so lassen sich Zeilen und Zahlen frei tippen. */
function draftOf(settings: any): Record<string, string | boolean> {
  return {
    enabled: Boolean(settings.enabled), auto_block_enabled: Boolean(settings.auto_block_enabled), block_bad_bots: Boolean(settings.block_bad_bots), emergency_mode: Boolean(settings.emergency_mode),
    ...Object.fromEntries(NUMBERS.map(([key]) => [key, String(settings[key] ?? "")])), ...Object.fromEntries(LISTS.map((key) => [key, (settings[key] || []).join("\n")])),
  };
}

function ProtectionView({ data, busy, run, reload }: Shared) {
  const confirm = useDashboardConfirmation();
  const settings = useMemo(() => data.settings || {}, [data.settings]);
  const saved = useMemo(() => draftOf(settings), [settings]);
  const [changes, setChanges] = useState<Record<string, string | boolean>>({});
  const [minutes, setMinutes] = useState("30");
  const changed = Object.keys(changes).filter((key) => changes[key] !== saved[key]);
  const guard = useSaveGuard(changed.length, "firewall-save-bar");
  const value = (key: string) => changes[key] ?? saved[key];
  const set = (key: string) => (next: string | boolean) => setChanges((old) => ({ ...old, [key]: next }));
  const wrong = NUMBERS.filter(([key]) => !/^\d+$/.test(String(value(key))) || Number(value(key)) < 1).map(([key]) => key);
  const save = async () => {
    const next = Object.fromEntries(changed.map((key) => [key, typeof changes[key] === "boolean" ? changes[key] : LISTS.includes(key as any) ? toLines(changes[key] as string) : Number(changes[key])]));
    if (next.auto_block_enabled === true && !await confirm({ title: "Automatisch sperren?", message: "Die Firewall sperrt Quellen dann nach mehreren Alarmen ohne Rückfrage.", confirmLabel: "Einschalten", destructive: true })) return;
    if (await run("settings", () => api.updateFirewallSettings({ ...settings, ...next }), "Schutz gespeichert.")) { await reload(); setChanges({}); }
  };
  const preset = async (name: string, label: string) => {
    if (await confirm({ title: `Profil „${label}“ übernehmen?`, message: "Grenzwerte und Automatik werden ersetzt, laufende Zähler beginnen neu. Regeln, Erlaubnisse und vertraute Netze bleiben.", confirmLabel: "Übernehmen", destructive: name === "guarded" || name === "emergency" })
      && await run(`preset-${name}`, () => api.applyFirewallPreset(name), "Profil übernommen.")) { setChanges({}); await reload(); }
  };
  const emergency = async (duration: number) => {
    if (duration && !await confirm({ title: "Notfallmodus starten?", message: `Für ${duration} Minuten gilt die strenge Grenze. Auch normale Besucher können ausgebremst werden. Danach endet der Modus von selbst.`, confirmLabel: "Starten", destructive: true })) return;
    if (await run("emergency", () => api.setTimedFirewallEmergency(duration), duration ? "Notfallmodus läuft." : "Notfallmodus beendet.")) await reload();
  };
  const toggles: Array<[string, string, string]> = [["enabled", "Firewall", "Wendet Regeln an und meldet Auffälligkeiten."], ["auto_block_enabled", "Automatisch sperren", "Ausgeschaltet bleibt jede Überschreitung ein Alarm."], ["block_bad_bots", "Scanner blockieren", "Weist bekannte Angriffswerkzeuge ab."]];
  return <>
    <Split ratio="main">
      <Stack>
        <Section title="Verhalten" flush>{toggles.map(([key, label, hint]) => <Setting key={key} title={label} hint={hint}><Toggle label={label} checked={Boolean(value(key))} disabled={Boolean(busy)} onChange={set(key)} /></Setting>)}</Section>
        <Section title="Grenzwerte"><div className="adm-form-row">{NUMBERS.map(([key, label, hint]) => <Field key={key} label={label} hint={hint} error={wrong.includes(key) && "Bitte eine Zahl ab 1 eingeben."}><Input type="number" min={1} value={String(value(key))} disabled={Boolean(busy)} onChange={(event) => set(key)(event.target.value)} /></Field>)}</div></Section>
        <Section title="Netze, Pfade und Länder"><div className="adm-form">
          <Field label="Vertraute Netze" hint="Eine IP oder ein Netz je Zeile. Wird nie gezählt, gemeldet oder gesperrt."><TextArea className="adm-code" spellCheck={false} value={String(value("trusted_networks"))} onChange={(event) => set("trusted_networks")(event.target.value)} /></Field>
          <div className="adm-target"><Field label="Geschützte Pfade" hint="Ein Anfang je Zeile."><TextArea className="adm-code" spellCheck={false} value={String(value("protected_paths"))} onChange={(event) => set("protected_paths")(event.target.value)} /></Field>
            <Field label="Gesperrte Länder" hint="ISO-Kürzel, eins je Zeile, zum Beispiel XX."><TextArea className="adm-code" spellCheck={false} value={String(value("country_blocklist"))} onChange={(event) => set("country_blocklist")(event.target.value)} /></Field></div>
        </div></Section>
      </Stack>
      <Stack>
        <Section title="Notfallmodus" hint="Strenge Grenze für einen laufenden Angriff."><div className="adm-form">
          <Status tone={settings.emergency_mode ? "warn" : "idle"}>{settings.emergency_mode ? "Läuft" : "Aus"}</Status>
          {settings.emergency_mode ? <Button busy={busy === "emergency"} disabled={Boolean(busy)} onClick={() => void emergency(0)}>Jetzt beenden</Button> : <><Field label="Dauer"><Select value={minutes} onChange={setMinutes} options={[["15", "15 Minuten"], ["30", "30 Minuten"], ["60", "1 Stunde"], ["120", "2 Stunden"], ["360", "6 Stunden"]].map(([key, label]) => ({ value: key, label }))} /></Field><Button tone="danger" busy={busy === "emergency"} disabled={Boolean(busy)} onClick={() => void emergency(Number(minutes))}>Starten</Button></>}
        </div></Section>
        <Section title="Fertige Profile" flush><Rows label="Fertige Profile">{PRESETS.map(([name, label, hint]) => <Row key={name} title={label} meta={hint} trailing={<Button busy={busy === `preset-${name}`} disabled={Boolean(busy)} onClick={() => void preset(name, label)}>Übernehmen</Button>} />)}</Rows></Section>
        <Section title="Immer geschützt"><ul className="adm-bullets"><li>Owner lassen sich nicht sperren.</li><li>Die Firewall-Verwaltung sperrt sich nicht selbst aus.</li><li>Interne Aufrufe des Bots werden nicht gezählt.</li></ul></Section>
      </Stack>
    </Split>
    <StickySaveBar id="firewall-save-bar" count={changed.length} busy={busy === "settings"} shake={guard.shake} blocked={wrong.length ? "Bitte korrigiere zuerst die Grenzwerte." : null} onSave={() => void save()} onDiscard={() => setChanges({})} />
  </>;
}

/* ── Verlauf ──────────────────────────────────────────────────────── */

const show = (value: unknown) => value == null ? "—" : typeof value === "string" ? value : JSON.stringify(value, null, 2);
const Compare = ({ before, after, labels = ["Vorher", "Nachher"] }: { before: unknown; after: unknown; labels?: [string, string] }) => <div className="adm-compare">{[before, after].map((value, index) => <div key={index}><small>{labels[index]}</small><pre data-no-translate>{show(value)}</pre></div>)}</div>;

function HistoryView({ busy, run, reload }: Shared) {
  const confirm = useDashboardConfirmation();
  const load = useCallback(async () => {
    const [saved, log] = await Promise.all([api.getFirewallSnapshots(), api.getFirewallAudit()]) as any[];
    return { snapshots: (saved.snapshots || []) as any[], entries: (log.entries || []) as any[] };
  }, []);
  const resource = useResource(load);
  const [name, setName] = useState("");
  const [comparison, setComparison] = useState<any>(null);
  const [rollback, setRollback] = useState<any>(null);
  const [reason, setReason] = useState("");
  const refresh = () => { void resource.reload(); void reload(); };
  const restore = async (snapshot: any) => {
    if (await confirm({ title: "Stand wiederherstellen?", message: `„${snapshot.name}“ ersetzt Einstellungen und Regeln. Der jetzige Stand wird vorher gesichert, Ereignisse bleiben.`, confirmLabel: "Wiederherstellen", destructive: true })
      && await run(`restore-${snapshot.id}`, () => api.restoreFirewallSnapshot(snapshot.id), "Stand wiederhergestellt.")) { setComparison(null); refresh(); }
  };
  return <Loaded resource={resource} rows={6}>{({ snapshots, entries }) => <Split ratio="main">
    <Section title="Änderungen" flush>{entries.length ? <Rows label="Änderungen">{entries.map((entry) => <Row key={entry.id} title={entry.reason || <code className="adm-code" data-no-translate>{entry.action}</code>} meta={<><span data-no-translate>{entry.actor || "Dashboard"}</span> · {dateTime(entry.created_at)}</>}
      trailing={entry.rolled_back_at ? <Status tone="idle">Zurückgenommen</Status> : ["rule", "setting"].includes(entry.target_type) && <Button icon={RotateCcw} disabled={Boolean(busy)} onClick={() => { setReason(""); setRollback(entry); }}>Zurücknehmen</Button>}>
      <details><summary>Werte vergleichen</summary><Compare before={entry.before} after={entry.after} /></details>
    </Row>)}</Rows> : <Empty title="Noch keine Änderung" />}</Section>
    <Section title="Gesicherte Stände" hint="Einstellungen und Regeln, höchstens 30. Ereignisse sind nicht enthalten." flush>
      <form className="adm-send" style={{ margin: 0, padding: 14, borderBottom: "1px solid var(--adm-line)" }} onSubmit={async (event) => { event.preventDefault(); if (await run("snapshot", () => api.createFirewallSnapshot(name.trim() || "Manuelle Sicherung"), "Stand gesichert.")) { setName(""); void resource.reload(); } }}><Input aria-label="Name der Sicherung" value={name} maxLength={100} placeholder="Name, zum Beispiel: Vor dem Umbau" onChange={(event) => setName(event.target.value)} /><Button type="submit" busy={busy === "snapshot"} disabled={Boolean(busy)}>Sichern</Button></form>
      {snapshots.length ? <Rows label="Gesicherte Stände">{snapshots.map((snapshot) => <Row key={snapshot.id} title={<span data-no-translate>{snapshot.name}</span>} meta={dateTime(snapshot.created_at)} trailing={<>
        <IconButton icon={GitCompare} label="Mit jetzt vergleichen" busy={busy === `compare-${snapshot.id}`} disabled={Boolean(busy)} onClick={() => void run(`compare-${snapshot.id}`, async () => setComparison(await api.compareFirewallSnapshot(snapshot.id)))} />
        <IconButton icon={Undo2} label="Wiederherstellen" busy={busy === `restore-${snapshot.id}`} disabled={Boolean(busy)} onClick={() => void restore(snapshot)} />
        <IconButton icon={Trash2} tone="danger" label="Löschen" busy={busy === `delete-${snapshot.id}`} disabled={Boolean(busy)} onClick={async () => { if (await confirm({ title: "Sicherung löschen?", message: `„${snapshot.name}“ wird endgültig entfernt. Aktive Regeln ändern sich nicht.`, confirmLabel: "Löschen", destructive: true }) && await run(`delete-${snapshot.id}`, () => api.deleteFirewallSnapshot(snapshot.id), "Sicherung gelöscht.")) void resource.reload(); }} />
      </>} />)}</Rows> : <Empty title="Noch kein Stand gesichert" />}
      <Setting title="Als Datei sichern" hint="JSON mit Einstellungen und Regeln, ohne IP-Verlauf."><Button icon={Download} busy={busy === "export"} disabled={Boolean(busy)} onClick={() => void run("export", async () => download(new Blob([JSON.stringify(await api.exportFirewallConfiguration(), null, 2)], { type: "application/json" }), `firewall-config-${new Date().toISOString().slice(0, 10)}.json`))}>Herunterladen</Button></Setting>
    </Section>
    {comparison && <Dialog size="large" title={<>Vergleich mit „<span data-no-translate>{comparison.snapshot.name}</span>“</>} description={`Unterschiede: ${comparison.total_changes}`} onClose={() => setComparison(null)} footer={<><Button onClick={() => setComparison(null)}>Schließen</Button><Button tone="danger" busy={Boolean(busy)} onClick={() => void restore(comparison.snapshot)}>Diesen Stand wiederherstellen</Button></>}>
      {!comparison.total_changes ? <Empty title="Beide Stände sind gleich" /> : <>
        {comparison.settings?.length > 0 && <div className="adm-block"><h3>Einstellungen</h3>{comparison.settings.map((item: any) => <div key={item.key}><code className="adm-code" data-no-translate>{item.key}</code><Compare before={item.snapshot} after={item.current} labels={["Gesichert", "Jetzt"]} /></div>)}</div>}
        {([["rules_added", "Neu seit der Sicherung"], ["rules_removed", "Seit der Sicherung entfernt"]] as const).map(([key, label]) => comparison[key]?.length > 0 && <div key={key} className="adm-block"><h3>{label}</h3><div className="adm-tags">{comparison[key].map((item: any, index: number) => <span key={index}>{KINDS[item.kind] || item.kind}: <span data-no-translate>{item.value}</span></span>)}</div></div>)}
        {comparison.rules_changed?.length > 0 && <div className="adm-block"><h3>Geänderte Regeln</h3>{comparison.rules_changed.map((item: any) => <div key={item.key}><code className="adm-code" data-no-translate>{item.key}</code><Compare before={item.snapshot} after={item.current} labels={["Gesichert", "Jetzt"]} /></div>)}</div>}
      </>}
    </Dialog>}
    {rollback && <Dialog title="Änderung zurücknehmen?" description={rollback.reason} busy={busy === "rollback"} onClose={() => setRollback(null)} footer={<><Button disabled={busy === "rollback"} onClick={() => setRollback(null)}>Abbrechen</Button><Button tone="danger" busy={busy === "rollback"} onClick={async () => { if (await run("rollback", () => api.rollbackFirewallAudit(rollback.id, reason.trim() || `Rollback Audit #${rollback.id}`), "Änderung zurückgenommen.")) { setRollback(null); refresh(); } }}>Zurücknehmen</Button></>}>
      <div className="adm-form"><Compare before={rollback.after} after={rollback.before} labels={["Gilt jetzt", "Gilt danach"]} /><Field label="Grund" optional><Input value={reason} maxLength={300} onChange={(event) => setReason(event.target.value)} /></Field></div>
    </Dialog>}
  </Split>}</Loaded>;
}

/* ── Prüfen ───────────────────────────────────────────────────────── */

function CheckView({ data, busy, run, reload }: Shared) {
  const confirm = useDashboardConfirmation();
  const [request, setRequest] = useState({ ip: "", actor_id: "", path: "/dashboard", country: "", user_agent: "", method: "GET" });
  const [answer, setAnswer] = useState<any>(null);
  const [health, setHealth] = useState<{ diagnostics: any; audit: any; test: any } | null>(null);
  const field = (key: keyof typeof request) => ({ value: request[key], onChange: (event: { target: { value: string } }) => { setRequest({ ...request, [key]: event.target.value }); setAnswer(null); } });
  return <Split>
    <Section title="Was würde passieren?" hint="Prüft eine gedachte Anfrage. Es entsteht kein Ereignis, niemand wird gesperrt."><form className="adm-form" onSubmit={(event) => { event.preventDefault(); void run("inspect", async () => setAnswer(await api.inspectFirewall(request))); }}>
      <div className="adm-form-row"><Field label="IP-Adresse"><Input {...field("ip")} placeholder="203.0.113.10" /></Field><Field label="Pfad"><Input {...field("path")} /></Field><Field label="Methode"><Select value={request.method} onChange={(method) => { setRequest({ ...request, method }); setAnswer(null); }} options={["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"].map((value) => ({ value, label: value }))} /></Field><Field label="Discord-ID" optional><Input {...field("actor_id")} inputMode="numeric" /></Field><Field label="Land" optional><Input {...field("country")} maxLength={2} placeholder="DE" /></Field><Field label="User-Agent" optional><Input {...field("user_agent")} /></Field></div>
      <div className="adm-form-end"><Button type="submit" busy={busy === "inspect"} disabled={!request.ip.trim() || Boolean(busy)}>Prüfen</Button></div>
      <div aria-live="polite">{answer && <Notice tone={answer.allowed ? "ok" : "bad"} title={answer.allowed ? "Würde durchgelassen" : "Würde blockiert"}>{answer.reason}{answer.rule && <> · Regel #{answer.rule.id}</>}</Notice>}</div>
    </form></Section>
    <Stack>
      <Section title="Selbsttest" hint="Prüft Verbindung, Einstellungen und den Schutz vor eigener Aussperrung." actions={<Button busy={busy === "health"} disabled={Boolean(busy)} onClick={() => void run("health", async () => { const [diagnostics, audit, test] = await Promise.all([api.getFirewallDiagnostics(), api.getFirewallSafetyAudit(), api.runFirewallSelfProtectionTest()]); setHealth({ diagnostics, audit, test }); })}>Test starten</Button>}>
        {busy === "health" ? <Skeleton rows={3} /> : !health ? <p className="adm-muted">Noch nicht ausgeführt.</p> : <>
          <Facts items={[["Verbindung", <Status key="v" tone={health.diagnostics?.status === "healthy" ? "ok" : "bad"}>{health.diagnostics?.status === "healthy" ? "In Ordnung" : "Gestört"}</Status>], ["Aktive Regeln", number(health.diagnostics?.active_rules)], ["Aufbewahrung", <>{number(health.diagnostics?.retention_days)} Tage</>], ["Sicherheitswert", <Status key="s" tone={health.audit?.score >= 80 ? "ok" : health.audit?.score >= 50 ? "warn" : "bad"}>{health.audit?.score} / 100</Status>]]} />
          {(health.audit?.findings || []).map((finding: any, index: number) => <div key={index} style={{ marginTop: 12 }}><Notice tone="warn" title={finding.title}>{finding.detail}</Notice></div>)}
          <div className="adm-block"><h3>Schutz vor Aussperrung</h3><Rows>{(health.test?.cases || []).map((item: any, index: number) => <Row key={index} title={item.name} trailing={<Status tone={(item.passed ? "ok" : "bad") as Tone}>{item.passed ? "Bestanden" : "Fehlgeschlagen"}</Status>} />)}</Rows></div>
        </>}
      </Section>
      <Section title="Laufende Zähler"><Facts items={[["Beobachtete Quellen", number(data.runtime?.tracked_sources || 0)], ["Wartende Bestätigungen", number(data.runtime?.pending_confirmations || 0)], ["Ausgeschaltete Regeln", number(data.stats?.disabled_rules || 0)]]} />
        <div className="adm-form-end" style={{ marginTop: 14 }}><Button busy={busy === "reset"} disabled={Boolean(busy)} onClick={async () => { if (await confirm({ title: "Zähler zurücksetzen?", message: "Aktuelle Zählerstände und wartende Bestätigungen verfallen. Regeln und Ereignisse bleiben.", confirmLabel: "Zurücksetzen" }) && await run("reset", () => api.resetFirewallCounters(), "Zähler zurückgesetzt.")) await reload(); }}>Zurücksetzen</Button></div></Section>
    </Stack>
  </Split>;
}
