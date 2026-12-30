"use client";

/** Ideen der Community: lesen, beantworten, belohnen. Jede Entscheidung geht als DM an den Einreicher. */

import React, { useCallback, useEffect, useState } from "react";
import { ExternalLink, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { number } from "@/lib/admin-format";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { useDashboardConfirmation } from "./dashboard-confirmation";
import { DashboardReloadAction } from "./dashboard-page-header";
import { Button, CopyId, Empty, Facts, Field, Figures, Loaded, MasterDetail, Row, Rows, SearchField, Section, Select, Setting, Stack, Status, TextArea, Toggle, Toolbar, useAction, useResource, type Tone } from "./admin-ui";

const STATUS: Record<string, [string, Tone]> = {
  open: ["Offen", "warn"], needs_info: ["Infos benötigt", "warn"], planned: ["Geplant", "info"], working: ["In Bearbeitung", "info"], implemented: ["Umgesetzt", "ok"], rejected: ["Abgelehnt", "idle"],
};
const OPTIONS = Object.entries(STATUS).map(([value, [label]]) => ({ value, label }));

export function IdeasAdmin() {
  useWebsiteLocale();
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState<any>(null);
  useEffect(() => { const timer = window.setTimeout(() => setSearch(query.trim()), 250); return () => window.clearTimeout(timer); }, [query]);
  const load = useCallback(() => {
    const params = new URLSearchParams();
    if (filter !== "all") params.set("status", filter);
    if (search) params.set("q", search);
    return api.ideasAdminOverview(params.toString()) as Promise<any>;
  }, [filter, search]);
  const resource = useResource(load);
  // Beim Suchen bleibt die bisherige Liste stehen, bis die neue da ist.
  const [last, setLast] = useState<any>(null);
  useEffect(() => { if (resource.data) setLast(resource.data); }, [resource.data]);
  const shown = { ...resource, data: resource.data || (resource.error ? null : last), loading: resource.loading && !last };
  const { busy, run } = useAction();
  const unblock = (userId: string) => run(`block-${userId}`, () => api.blacklistIdeaUser({ target_user_id: userId, enabled: false, reason: "" }), "Sperre aufgehoben.").then((ok) => { if (ok) void resource.reload(); });
  return (
    <Stack>
      <DashboardReloadAction onReload={() => void resource.reload()} busy={resource.busy} label="Aktualisieren" />
      <Loaded resource={shown} figures={4} rows={6}>{(data) => {
        const count = (key: string) => Number(data.counts?.[key] || 0), blocked: any[] = data.blacklisted || [];
        return <>
          <Figures items={[{ label: "Zu prüfen", value: number(count("open") + count("needs_info")) }, { label: "In Arbeit", value: number(count("planned") + count("working")) }, { label: "Umgesetzt", value: number(count("implemented")) }, { label: "Abgelehnt", value: number(count("rejected")) }]} />
          <MasterDetail title={selected ? <span data-no-translate>{selected.title}</span> : "Idee"} hint="Wähle eine Idee, um sie zu beantworten." onClose={() => setSelected(null)}
            detail={selected && <IdeaCase key={selected.id} idea={selected} blocked={blocked.some((entry) => entry.user_id === selected.user_id)} onChanged={(deleted) => { if (deleted) setSelected(null); void resource.reload(); }} />}
            list={<div>
              <Toolbar><SearchField value={query} onChange={setQuery} placeholder="Titel, Text oder ID" busy={resource.busy && Boolean(query)} /><Select aria-label="Status" value={filter} onChange={setFilter} options={[{ value: "all", label: "Alle Status" }, ...OPTIONS]} /></Toolbar>
              <div className="adm-surface" data-flush>{!data.ideas?.length ? <Empty title="Keine Idee gefunden" /> : <Rows label="Ideen">{data.ideas.map((idea: any) => <Row key={idea.id} selected={selected?.id === idea.id} onOpen={() => setSelected(idea)} title={<span data-no-translate>{idea.title}</span>}
                meta={<><span data-no-translate>{idea.user_name}</span> · {number(idea.upvotes || 0)} dafür, {number(idea.downvotes || 0)} dagegen · {number(idea.comment_count || 0)} Kommentare</>} trailing={<Status tone={STATUS[idea.status]?.[1]}>{STATUS[idea.status]?.[0] || idea.status}</Status>} />)}</Rows>}</div>
              <p className="adm-small" style={{ marginTop: 12 }}><a className="adm-link" href="/ideas" target="_blank" rel="noopener">Öffentliche Seite ansehen</a></p>
            </div>} />
          {blocked.length > 0 && <Section title="Blacklist" hint="Gesperrte Nutzer können weder einreichen noch abstimmen oder kommentieren." flush><Rows label="Gesperrte Nutzer">{blocked.map((entry) => <Row key={entry.user_id} title={<CopyId value={String(entry.user_id)} />} meta={entry.reason ? <span data-no-translate>{entry.reason}</span> : "Ohne Begründung"} trailing={<Button busy={busy === `block-${entry.user_id}`} disabled={Boolean(busy)} onClick={() => void unblock(entry.user_id)}>Entsperren</Button>} />)}</Rows></Section>}
        </>;
      }}</Loaded>
    </Stack>
  );
}

/** Eine Idee samt Antwort. Auch „Zu erledigen“ zeigt sie. */
export function IdeaCase({ idea, blocked, onChanged }: { idea: any; blocked: boolean; onChanged: (deleted: boolean) => void }) {
  const confirm = useDashboardConfirmation();
  const { busy, run } = useAction();
  const [current, setCurrent] = useState<any>(idea);
  useEffect(() => {
    let active = true;
    api.getIdea(idea.id).then((detail: any) => { if (active && detail?.idea) setCurrent(detail.idea); })
      .catch(() => { if (active) toast.info("Einzelheiten konnten nicht nachgeladen werden. Gezeigt wird der Stand der Liste."); });
    return () => { active = false; };
  }, [idea.id]);
  return <Decision idea={current} blocked={blocked} busy={busy}
    onSave={(values) => run("save", async () => { const result = await api.decideIdea(current.id, values); setCurrent(result.idea); }, values.reward ? "Gespeichert. Belohnung und Nachricht sind unterwegs." : "Gespeichert. Die Nachricht ist unterwegs.").then((ok) => { if (ok) onChanged(false); })}
    onBlock={async (note) => {
      if (await confirm({ title: "Nutzer sperren?", message: `${current.user_name} kann danach keine Ideen einreichen, abstimmen oder kommentieren.`, confirmLabel: "Sperren", destructive: true })
        && await run("block", () => api.blacklistIdeaUser({ target_user_id: current.user_id, enabled: true, reason: note || "Vom Ideen-System ausgeschlossen" }), "Nutzer gesperrt.")) onChanged(false);
    }}
    onUnblock={() => void run("unblock", () => api.blacklistIdeaUser({ target_user_id: current.user_id, enabled: false, reason: "" }), "Sperre aufgehoben.").then((ok) => { if (ok) onChanged(false); })}
    onDelete={async () => {
      if (await confirm({ title: "Idee löschen?", message: `„${current.title}“ wird mit allen Stimmen und Kommentaren endgültig gelöscht.`, confirmLabel: "Endgültig löschen", destructive: true })
        && await run("delete", () => api.deleteIdea(current.id), "Idee gelöscht.")) onChanged(true);
    }} />;
}

function Decision({ idea, blocked, busy, onSave, onBlock, onUnblock, onDelete }: {
  idea: any; blocked: boolean; busy: string | null; onSave: (values: { status: string; note: string; reward: boolean }) => void;
  onBlock: (note: string) => void; onUnblock: () => void; onDelete: () => void;
}) {
  const [status, setStatus] = useState(idea.status || "open");
  const [note, setNote] = useState(idea.admin_note || "");
  const [reward, setReward] = useState(Boolean(idea.reward_granted));
  useEffect(() => { setStatus(idea.status || "open"); setNote(idea.admin_note || ""); setReward(Boolean(idea.reward_granted)); }, [idea.status, idea.admin_note, idea.reward_granted]);
  return <>
    <Facts items={[["Von", <span key="u"><span data-no-translate>{idea.user_name}</span><br /><CopyId value={String(idea.user_id)} /></span>], ["Stimmen", <>{number(idea.upvotes || 0)} dafür, {number(idea.downvotes || 0)} dagegen</>], ["Öffentlich", <a key="l" className="adm-link" href={`/ideas/${idea.id}`} target="_blank" rel="noopener">Idee öffnen <ExternalLink size={13} style={{ display: "inline" }} aria-hidden="true" /></a>]]} />
    <div className="adm-block"><p className="adm-prose" data-no-translate>{idea.description}</p>
      {idea.images?.length > 0 && <div className="adm-images">{idea.images.map((image: string, index: number) => (
        // eslint-disable-next-line @next/next/no-img-element
        <a key={image} href={image} target="_blank" rel="noopener noreferrer"><img src={image} alt={`Bild ${index + 1} zur Idee`} loading="lazy" /></a>
      ))}</div>}
    </div>
    <form className="adm-block adm-form" onSubmit={(event) => { event.preventDefault(); onSave({ status, note, reward }); }}>
      <Field label="Status"><Select value={status} onChange={setStatus} options={OPTIONS} /></Field>
      <Field label="Antwort" hint="Steht öffentlich an der Idee und in der Nachricht."><TextArea value={note} onChange={(event) => setNote(event.target.value)} /></Field>
      <div className="adm-inset"><Setting title="3 Tage Premium" hint={idea.reward_granted ? "Die Belohnung wurde bereits vergeben." : "Einmalige Belohnung mit Einlöse-Link."}><Toggle label="3 Tage Premium vergeben" checked={reward} disabled={Boolean(busy) || Boolean(idea.reward_granted)} onChange={setReward} /></Setting></div>
      <div className="adm-form-end"><Button type="submit" tone="primary" busy={busy === "save"} disabled={Boolean(busy)}>Speichern und DM senden</Button></div>
    </form>
    <div className="adm-block adm-actions">
      {blocked ? <Button disabled={Boolean(busy)} onClick={onUnblock}>Nutzer entsperren</Button> : <Button busy={busy === "block"} disabled={Boolean(busy)} onClick={() => onBlock(note)}>Nutzer sperren</Button>}
      <Button tone="danger" icon={Trash2} busy={busy === "delete"} disabled={Boolean(busy)} onClick={onDelete}>Idee löschen</Button>
    </div>
  </>;
}
