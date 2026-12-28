"use client";

/**
 * Beta: heute die Freigabe je Server, darunter die früheren persönlichen
 * Anträge. Annehmen vergibt dort sofort Premium und schickt eine Nachricht.
 */

import React, { useCallback, useState } from "react";
import { api } from "@/lib/api";
import { dateTime } from "@/lib/admin-format";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { useDashboardConfirmation } from "./dashboard-confirmation";
import { ServerBetaAdmin } from "./server-beta-admin";
import { Avatar, Button, CopyId, Dialog, Empty, Facts, Field, Loaded, Notice, Row, Rows, Section, Segmented, Status, TextArea, useAction, useResource, type Tone } from "./admin-ui";

interface Antrag {
  id: number; user_id: string; user_name: string; avatar: string; warum: string; gut: string; besser: string; schluss: string;
  status: string; grund: string; created_at: number; decided_at: number | null; decided_by: string; dm_state: string;
}
type Daten = { applications: Antrag[]; counts: Record<string, number> };
const DM_TEXT: Record<string, string> = { sent: "Nachricht zugestellt", dms_closed: "Direktnachrichten geschlossen", unknown_user: "Konto nicht erreichbar", failed: "Nachricht fehlgeschlagen" };
const STATES: Record<string, [string, Tone]> = { offen: ["Offen", "warn"], angenommen: ["Angenommen", "ok"], abgelehnt: ["Abgelehnt", "idle"] };

export function BetaAdmin() {
  const [view, setView] = useState<"server" | "legacy">("server");
  return <div className="adm-stack">
    <Segmented label="Ansicht" value={view} onChange={setView} options={[{ value: "server", label: "Server" }, { value: "legacy", label: "Frühere Anträge" }]} />
    {view === "server" ? <ServerBetaAdmin /> : <LegacyBetaAdmin />}
  </div>;
}

function LegacyBetaAdmin() {
  useWebsiteLocale();
  const confirm = useDashboardConfirmation();
  const load = useCallback(() => api.betaList() as Promise<Daten>, []);
  const resource = useResource(load);
  const { busy, run } = useAction();
  const [filter, setFilter] = useState<"offen" | "angenommen" | "abgelehnt" | "alle">("offen");
  const [selected, setSelected] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const current = resource.data?.applications?.find((entry) => entry.id === selected);
  const decide = (entry: Antrag, accept: boolean) => run(accept ? "accept" : "deny", async () => {
    const answer = await api.betaDecide(entry.id, accept, reason.trim());
    resource.setData({ applications: answer.applications, counts: answer.counts });
    setReason("");
    return answer;
  }, (answer) => `${accept ? "Angenommen" : "Abgelehnt"}. ${DM_TEXT[answer.dm] || answer.dm}.`);
  const revoke = async (entry: Antrag) => {
    if (!await confirm({ title: "Premium entziehen?", message: `${entry.user_name || entry.user_id} verliert den Zugang sofort.`, confirmLabel: "Premium entziehen", destructive: true })) return;
    await run("revoke", async () => {
      const answer = await api.betaRevoke(entry.user_id);
      resource.setData({ applications: answer.applications, counts: answer.counts });
      return answer;
    }, (answer) => `Premium entzogen. Betroffene Lizenzen: ${answer.revoked}`);
  };
  return (
    <Loaded resource={resource} rows={5}>{(data) => {
      const counts = data.counts || {}, visible = (data.applications || []).filter((entry) => filter === "alle" || entry.status === filter);
      return <Section surface={false} actions={<Segmented label="Status" value={filter} onChange={setFilter} options={[{ value: "offen", label: "Offen", count: counts.offen ?? 0 }, { value: "angenommen", label: "Angenommen", count: counts.angenommen ?? 0 }, { value: "abgelehnt", label: "Abgelehnt", count: counts.abgelehnt ?? 0 }, { value: "alle", label: "Alle" }]} />}>
        <div className="adm-surface" data-flush>{!visible.length ? <Empty title="Keine Anträge in dieser Ansicht" /> : <Rows label="Beta-Anträge">{visible.map((entry) => <Row key={entry.id} onOpen={() => { setReason(""); setSelected(entry.id); }} lead={<Avatar src={entry.avatar} name={entry.user_name} size={34} />}
          title={<span data-no-translate>{entry.user_name || entry.user_id}</span>} meta={dateTime(entry.created_at)} trailing={<Status tone={STATES[entry.status]?.[1]}>{STATES[entry.status]?.[0] || entry.status}</Status>} />)}</Rows>}</div>
        {current && <Dialog size="sheet" title={<span data-no-translate>{current.user_name || "Unbekannter Nutzer"}</span>} busy={Boolean(busy)} onClose={() => setSelected(null)} footer={current.status === "offen" ? <>
          <Button busy={busy === "deny"} disabled={!reason.trim() || Boolean(busy)} onClick={() => void decide(current, false)}>Ablehnen</Button>
          <Button tone="primary" busy={busy === "accept"} disabled={Boolean(busy)} onClick={() => void decide(current, true)}>Annehmen und Premium geben</Button></>
          : current.status === "angenommen" && <Button tone="danger" busy={busy === "revoke"} onClick={() => void revoke(current)}>Premium entziehen</Button>}>
          <Facts items={[["Discord-ID", <CopyId key="id" value={current.user_id} />], ["Eingereicht", dateTime(current.created_at)], ...(current.decided_at ? [["Entschieden", <span key="d">{dateTime(current.decided_at)}{current.decided_by && <> · <span data-no-translate>{current.decided_by}</span></>}</span>] as [string, React.ReactNode]] : []), ...(current.grund ? [["Begründung", <span key="g" data-no-translate>{current.grund}</span>] as [string, React.ReactNode]] : [])]} />
          {current.dm_state && current.dm_state !== "sent" && <Notice tone="warn" title="Die Person weiß nichts von der Entscheidung.">{DM_TEXT[current.dm_state] || current.dm_state}</Notice>}
          {([["Warum in die Beta?", current.warum], ["Was gefällt?", current.gut], ["Was kann besser werden?", current.besser], ["Schlusswort", current.schluss]] as const).filter(([, text]) => text).map(([title, text]) => <div key={title} className="adm-block"><h3>{title}</h3><p className="adm-prose" data-no-translate>{text}</p></div>)}
          {current.status === "offen" && <div className="adm-block"><Field label="Begründung" hint="Pflicht bei einer Ablehnung. Die Person erhält diesen Text."><TextArea value={reason} maxLength={1000} onChange={(event) => setReason(event.target.value)} /></Field></div>}
        </Dialog>}
      </Section>;
    }}</Loaded>
  );
}
