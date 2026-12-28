"use client";

/**
 * Community-Vorlagen prüfen.
 *
 * Vorlagen kommen von fremden Servern und landen auf fremden Servern. Hier
 * steht deshalb alles: Herkunft, Zugangscode, Rollen mit weitreichenden
 * Rechten und wer sie angewendet hat. Sperren ist umkehrbar und zeigt dem
 * Hochlader den Grund, Löschen ist endgültig und braucht eine Wartezeit.
 * Zutritt haben nur globale Admins; das prüft der Proxy, nicht diese Seite.
 */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { bytes, date, dateTime, number } from "@/lib/admin-format";
import { DashboardReloadAction } from "@/components/dashboard/dashboard-page-header";
import { Button, CopyId, Dialog, Empty, Facts, Field, Figures, LoadError, MasterDetail, Notice, Row, Rows, SearchField, Section, Select, Skeleton, Status, TextArea, Toolbar, useAction, useResource } from "./admin-ui";

/** Wie lange der Löschen-Knopf gesperrt bleibt. */
const DELETE_DELAY_SECONDS = 10;
const KIND_ICON: Record<string, string> = { text: "#", voice: "Sprache", news: "News", forum: "Forum", stage: "Bühne" };
type Filter = "alle" | "offen" | "code" | "privat" | "gesperrt";
const FILTER: Record<Filter, (entry: any) => boolean> = {
  alle: () => true, gesperrt: (entry) => Boolean(entry.blocked), code: (entry) => !entry.blocked && entry.visibility === "key",
  privat: (entry) => !entry.blocked && entry.visibility === "private", offen: (entry) => !entry.blocked && !["key", "private"].includes(entry.visibility),
};

/**
 * Rollen, die weitreichende Rechte mitbringen. Welche das sind, entscheidet
 * der Bot (`_DANGEROUS_PERMISSIONS`), nicht der Browser.
 */
function riskyRoles(content: any): any[] {
  return (content?.roles || []).filter((role: any) => (role?.dangerous || []).length > 0);
}

/** Kanäle in der Reihenfolge ihrer Kategorien, die ohne Kategorie zuerst. */
function grouped(content: any): Array<{ name: string; items: any[] }> {
  const order: string[] = (content?.categories || []).slice().sort((a: any, b: any) => (a.position ?? 0) - (b.position ?? 0)).map((c: any) => c.name);
  const buckets = new Map<string, any[]>();
  for (const channel of content?.channels || []) buckets.set(channel.category || "", [...(buckets.get(channel.category || "") || []), channel]);
  const out: Array<{ name: string; items: any[] }> = [];
  if (buckets.has("")) out.push({ name: "Ohne Kategorie", items: buckets.get("")! });
  for (const name of order) if (buckets.has(name)) out.push({ name, items: buckets.get(name)! });
  // Kategorie abgewählt, Kanäle mitgenommen: Sie dürfen nicht verschwinden.
  for (const [name, items] of buckets) if (name && !order.includes(name)) out.push({ name, items });
  return out;
}

export function TemplatesAdmin() {
  const [search, setSearch] = useState("");
  const [needle, setNeedle] = useState("");
  const [sort, setSort] = useState<"neu" | "beliebt" | "name">("neu");
  const [filter, setFilter] = useState<Filter>("alle");
  const [openId, setOpenId] = useState<number | null>(null);
  const [detail, setDetail] = useState<Record<number, any>>({});
  const [history, setHistory] = useState<Record<number, any[]>>({});
  const [failed, setFailed] = useState<Record<number, string>>({});
  const [loadingId, setLoadingId] = useState<number | null>(null);
  const [blockFor, setBlockFor] = useState<any | null>(null);
  const [blockReason, setBlockReason] = useState("");
  const [deleteFor, setDeleteFor] = useState<number | null>(null);
  const [countdown, setCountdown] = useState(0);
  const { busy, run } = useAction();

  // Nicht jeder Tastendruck löst eine Abfrage aus.
  useEffect(() => { const timer = window.setTimeout(() => setNeedle(search), 250); return () => window.clearTimeout(timer); }, [search]);
  const load = useCallback(async () => {
    const answer = await api.templateAdminList(needle, sort);
    return { list: (answer?.templates || []) as any[], stats: answer?.stats || {} };
  }, [needle, sort]);
  const resource = useResource(load);
  // Beim Tippen bleibt die letzte Liste stehen, statt bei jeder Eingabe zu verschwinden.
  const [shown, setShown] = useState<{ list: any[]; stats: any } | null>(null);
  useEffect(() => { if (resource.data) setShown(resource.data); }, [resource.data]);
  const list = useMemo(() => (resource.data || shown)?.list || [], [resource.data, shown]);
  const stats = (resource.data || shown)?.stats || {};

  // Die Wartezeit beginnt für jede Vorlage neu. Sonst könnte man einmal
  // warten und danach alles wegklicken.
  useEffect(() => {
    if (deleteFor === null) { setCountdown(0); return; }
    setCountdown(DELETE_DELAY_SECONDS);
    const handle = window.setInterval(() => setCountdown((old) => Math.max(0, old - 1)), 1000);
    return () => window.clearInterval(handle);
  }, [deleteFor]);

  const loadDetail = async (entry: any) => {
    setLoadingId(entry.id);
    try {
      const [content, events] = await Promise.all([api.templateAdminPayload(entry.id), api.templateAdminHistory(entry.id)]);
      setDetail((old) => ({ ...old, [entry.id]: content }));
      setHistory((old) => ({ ...old, [entry.id]: events?.events || [] }));
      setFailed(({ [entry.id]: _gone, ...rest }) => rest);
    } catch (error: any) {
      // Der Grund bleibt stehen; sonst sähe ein Ladefehler aus wie eine leere Vorlage.
      setFailed((old) => ({ ...old, [entry.id]: error?.message || "Unbekannter Fehler." }));
    } finally {
      setLoadingId((current) => current === entry.id ? null : current);
    }
  };
  const toggleOpen = async (entry: any) => {
    setOpenId(entry.id);
    if (detail[entry.id] && !failed[entry.id]) return;
    await loadDetail(entry);
  };
  const runBlock = async (entry: any, blocked: boolean) => {
    if (blocked && !blockReason.trim()) { toast.error("Bitte einen Grund angeben."); return; }
    if (await run(`block${entry.id}`, () => api.templateAdminBlock(entry.id, blocked, blocked ? blockReason.trim() : ""), blocked ? "Vorlage gesperrt." : "Vorlage wieder freigegeben.")) {
      setBlockFor(null); setBlockReason(""); await resource.reload();
    }
  };
  const runDelete = async (entry: any) => {
    if (await run(`del${entry.id}`, () => api.templateAdminDelete(entry.id), "Vorlage endgültig gelöscht.")) { setDeleteFor(null); setOpenId(null); await resource.reload(); }
  };

  const visibleList = useMemo(() => list.filter(FILTER[filter]), [list, filter]);
  const entry = list.find((item) => item.id === openId);
  const deleting = list.find((item) => item.id === deleteFor);
  const state = (item: any) => item.blocked ? <Status tone="bad">Gesperrt</Status> : item.visibility === "key" ? <Status>Mit Code</Status> : item.visibility === "private" ? <Status>Privat</Status> : <Status tone="ok">Öffentlich</Status>;

  const inspect = () => {
    if (!entry) return null;
    const content = detail[entry.id], events = history[entry.id] || [];
    return <>
      <div className="adm-actions" style={{ marginBottom: 16 }}>
        {entry.blocked ? <Button busy={busy === `block${entry.id}`} disabled={Boolean(busy)} onClick={() => void runBlock(entry, false)}>Wieder freigeben</Button>
          : <Button disabled={Boolean(busy)} onClick={() => { setBlockReason(""); setBlockFor(entry); }}>Sperren</Button>}
        <Button tone="danger" icon={Trash2} disabled={Boolean(busy)} onClick={() => setDeleteFor(entry.id)}>Löschen</Button>
      </div>
      {entry.blocked && <Notice tone="bad" title="Diese Vorlage ist gesperrt"><p data-no-translate>{entry.blocked_reason || "—"}</p>{entry.blocked_by && <p>Von <span data-no-translate>{entry.blocked_by}</span></p>}</Notice>}
      {entry.description && <p className="adm-prose" data-no-translate style={{ marginBottom: 14 }}>{entry.description}</p>}
      <Facts items={[
        ["Herkunft", <span key="s"><span data-no-translate>{entry.source_guild_name || "—"}</span>{entry.members ? `, ${number(entry.members)} Mitglieder` : ""}</span>],
        ["Server-ID", entry.source_guild_id ? <CopyId key="g" value={String(entry.source_guild_id)} /> : "—"],
        ["Bot dort", !entry.presence_known ? "Unklar, die gespeicherte ID ist unbrauchbar" : entry.bot_present ? "Ja" : "Nicht mehr"],
        ["Hochgeladen von", entry.author_name || entry.author_id ? <span key="a" data-no-translate>{entry.author_name || entry.author_id}{entry.author_name && entry.author_id ? ` (${entry.author_id})` : ""}</span> : "Nicht erfasst"],
        ["Hochgeladen am", dateTime(entry.created_at)],
        ["Zugangscode", !entry.has_key ? "Keiner" : entry.key ? <CopyId key="k" value={entry.key} label="Code kopieren" /> : "Nicht mehr anzeigbar, damals wurde nur die Prüfsumme gespeichert"],
        ["Zuletzt angewendet", dateTime(entry.last_used)],
        ["Größe", bytes(entry.size_bytes || 0)],
      ]} />
      <div className="adm-block">
        {failed[entry.id] ? <LoadError message={failed[entry.id]} busy={loadingId === entry.id} onRetry={() => void loadDetail(entry)} /> : !content ? <Skeleton rows={4} /> : <>
          {riskyRoles(content).length > 0 && <Notice tone="warn" title="Enthält Rollen mit weitreichenden Rechten">
            <p>Wer die Vorlage anwendet, legt sie auf seinem Server an.</p>
            <ul className="adm-bullets" data-no-translate>{riskyRoles(content).map((role: any) => <li key={role.name}>{role.name}: {role.dangerous.join(", ")}</li>)}</ul>
          </Notice>}
          <h3>Inhalt</h3>
          <p className="adm-muted">{Number(content.counts?.categories ?? 0)} Kategorien, {Number(content.counts?.channels ?? 0)} Kanäle, {Number(content.counts?.roles ?? 0)} Rollen, {Number(content.counts?.features ?? 0)} Funktionen</p>
          {content.source?.name && <p className="adm-muted">Name des Servers beim Hochladen: <span data-no-translate>{content.source.name}</span></p>}
          {(content.roles || []).length > 0 && <details><summary>Rollen</summary><div className="adm-tags" data-no-translate>{content.roles.map((role: any, index: number) => (
            <span key={`${role.name}-${index}`} data-tone={role.dangerous?.length ? "warn" : undefined}><i className="adm-swatch" style={{ background: role.colour || "#99aab5", marginRight: 7 }} />{role.name}</span>))}</div></details>}
          {(content.channels || []).length > 0 && <details><summary>Kanäle</summary><div className="adm-stack" style={{ gap: 14 }}>{grouped(content).map((group) => (
            <div key={group.name}><p className="adm-muted">{group.name === "Ohne Kategorie" ? group.name : <span data-no-translate>{group.name}</span>} ({group.items.length})</p>
              <div className="adm-tags" style={{ marginTop: 6 }}>{group.items.map((channel: any, index: number) => <span key={`${channel.name}-${index}`} data-tip={channel.topic || undefined}><span className="adm-muted">{KIND_ICON[channel.kind] || "#"}</span> <span data-no-translate>{channel.name}</span>{channel.nsfw ? " (NSFW)" : ""}</span>)}</div></div>))}</div></details>}
          {(content.features || []).length > 0 && <details><summary>Dashboard-Einstellungen</summary><div className="adm-tags">{content.features.map((feature: any) => <span key={feature.key}><span>{feature.label}</span> ({feature.entries})</span>)}</div></details>}
          {!(content.roles || []).length && !(content.channels || []).length && !(content.features || []).length && <p>Diese Vorlage ist leer. Beim Anwenden würde nichts passieren.</p>}
          <div className="adm-block"><h3>Angewendet von</h3>{!events.length ? <p className="adm-muted">Noch niemandem</p> : <ul className="adm-timeline">{events.map((event: any, index: number) => (
            <li key={index} data-tone={event.wiped ? "warn" : undefined}><b data-no-translate>{event.guild_name || event.guild_id}</b><p>{dateTime(event.created_at)}{event.actor_id ? <> · durch <span data-no-translate>{event.actor_id}</span></> : null}</p>{event.wiped && <small>Server vorher geleert</small>}</li>))}</ul>}</div>
        </>}
      </div>
    </>;
  };

  return <>
    <DashboardReloadAction onReload={() => void resource.reload()} busy={resource.busy} label="Vorlagen aktualisieren" />
    {!shown && !resource.data ? resource.error ? <LoadError message={resource.error} busy={resource.busy} onRetry={() => void resource.reload()} /> : <Skeleton rows={7} figures={4} /> : <div className="adm-stack">
      {resource.error && <Notice tone="warn" title="Die Anzeige ist nicht mehr aktuell." actions={<Button busy={resource.busy} onClick={() => void resource.reload()}>Erneut versuchen</Button>}>{resource.error}</Notice>}
      <Figures items={[
        { label: "Vorlagen", value: number(stats.total ?? 0) }, { label: "Mit Code", value: number(stats.with_key ?? 0) },
        { label: "Anwendungen", value: number(stats.applies ?? 0) }, { label: "Aufrufe", value: number(stats.uses ?? 0) },
      ]} />
      <MasterDetail title={entry ? <span data-no-translate>{entry.name}</span> : "Vorlage"} onClose={() => setOpenId(null)} hint="Wähle links eine Vorlage zum Prüfen." detail={inspect()} list={<>
        <Toolbar>
          <SearchField value={search} onChange={setSearch} busy={resource.busy && search !== ""} placeholder="Name, Hochlader oder Server-ID" label="Vorlagen durchsuchen" />
          <Select aria-label="Sichtbarkeit" value={filter} onChange={setFilter} options={([["alle", "Alle Vorlagen"], ["offen", "Öffentlich"], ["code", "Mit Code"], ["privat", "Privat"], ["gesperrt", "Gesperrt"]] as const).map(([value, label]) => ({ value, label }))} />
          <Select aria-label="Sortierung" value={sort} onChange={setSort} options={[{ value: "neu", label: "Neueste" }, { value: "beliebt", label: "Meistgenutzt" }, { value: "name", label: "Name A–Z" }]} />
        </Toolbar>
        <Section flush>{!visibleList.length ? <Empty title={search || filter !== "alle" ? "Keine Vorlage passt" : "Noch keine Vorlage hochgeladen"} /> : <Rows label="Vorlagen">{visibleList.map((item) => (
          <Row key={item.id} selected={openId === item.id} muted={item.blocked} onOpen={() => void toggleOpen(item)} title={<span data-no-translate>{item.name}</span>}
            meta={<>{item.summary?.channels ?? 0} Kanäle, {item.summary?.roles ?? 0} Rollen · {number(item.uses ?? 0)} Aufrufe · {date(item.created_at)}</>} trailing={state(item)} />
        ))}</Rows>}</Section>
      </>} />
    </div>}
    {blockFor && <Dialog title={<>Vorlage sperren: <span data-no-translate>{blockFor.name}</span></>} description="Die Vorlage bleibt sichtbar, lässt sich aber nicht mehr anwenden. Der Hochlader sieht den Grund." busy={Boolean(busy)} onClose={() => setBlockFor(null)}
      footer={<><Button disabled={Boolean(busy)} onClick={() => setBlockFor(null)}>Abbrechen</Button><Button tone="danger" busy={Boolean(busy)} disabled={!blockReason.trim()} onClick={() => void runBlock(blockFor, true)}>Sperren</Button></>}>
      <Field label="Grund"><TextArea data-initial-focus rows={3} maxLength={500} value={blockReason} placeholder="Zum Beispiel: Rollennamen verstoßen gegen die Regeln" onChange={(event) => setBlockReason(event.target.value)} /></Field>
    </Dialog>}
    {deleting && <Dialog role="alertdialog" size="small" title={<>Endgültig löschen: <span data-no-translate>{deleting.name}</span></>} description="Die Vorlage verschwindet samt Verlauf. Der Hochlader erfährt davon nichts. Sperren ließe sich zurücknehmen." busy={Boolean(busy)} onClose={() => setDeleteFor(null)}
      footer={<><Button data-initial-focus disabled={Boolean(busy)} onClick={() => setDeleteFor(null)}>Abbrechen</Button>
        <Button tone="danger" busy={busy === `del${deleting.id}`}
          disabled={countdown > 0 || Boolean(busy)}
          onClick={() => runDelete(deleting)}>{countdown > 0 ? `Noch ${countdown} Sekunden` : "Endgültig löschen"}</Button></>} />}
  </>;
}
