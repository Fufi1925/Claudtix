"use client";

/** Löschanträge nach Art. 17 DSGVO. Eine Genehmigung löscht sofort und endgültig. */

import React, { useCallback, useState } from "react";
import { api } from "@/lib/api";
import { ago, dateTime } from "@/lib/admin-format";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { useDashboardConfirmation } from "./dashboard-confirmation";
import { DashboardReloadAction } from "./dashboard-page-header";
import { Button, CopyId, Dialog, Empty, Field, Loaded, Row, Rows, Section, Segmented, Stack, Status, TextArea, useAction, useResource, type Tone } from "./admin-ui";

const LABELS: Record<string, [string, Tone]> = {
  undo: ["Rücknahmefrist", "info"], pending: ["Offen", "warn"], approved: ["Genehmigt", "ok"], rejected: ["Abgelehnt", "idle"], completed: ["Gelöscht", "ok"], cancelled: ["Zurückgenommen", "idle"],
};

export function PrivacyErasureAdmin() {
  useWebsiteLocale();
  const confirm = useDashboardConfirmation();
  const load = useCallback(async () => ((await api.listErasureRequests())?.requests ?? []) as any[], []);
  const resource = useResource(load);
  const { busy, run } = useAction();
  const [view, setView] = useState<"open" | "done">("open");
  const [rejecting, setRejecting] = useState<any>(null);
  const [reason, setReason] = useState("");
  const decide = async (item: any, action: "approve" | "reject", text = "") => {
    if (await run(item.id, () => api.decideErasure(item.id, action, text), action === "approve" ? "Daten wurden gelöscht und anonymisiert." : "Antrag wurde abgelehnt.")) {
      setRejecting(null); setReason("");
      await resource.reload();
    }
  };
  return (
    <Stack>
      <DashboardReloadAction onReload={() => void resource.reload()} busy={resource.busy} label="Aktualisieren" />
      <Loaded resource={resource} rows={4}>{(items) => {
        const isOpen = (item: any) => item.status === "pending" || item.status === "undo";
        const shown = items.filter((item) => (view === "open") === isOpen(item));
        return <Section surface={false} actions={<Segmented label="Anträge" value={view} onChange={setView} options={[{ value: "open", label: "Offen", count: items.filter(isOpen).length }, { value: "done", label: "Erledigt" }]} />}>
          <div className="adm-surface" data-flush>{!shown.length ? <Empty title={view === "open" ? "Kein offener Löschantrag" : "Noch kein Antrag bearbeitet"} /> : <Rows label="Löschanträge">{shown.map((item) => {
            const [label, tone] = LABELS[item.status] || [item.status, "idle" as Tone];
            return <Row key={item.id} title={<span data-no-translate>{item.username || "Unbekannter Nutzer"}</span>} meta={<><CopyId value={String(item.user_id)} /> · beantragt {ago(item.requested_at)} ({dateTime(item.requested_at)}){item.reason && <><br />Grund: <span data-no-translate>{item.reason}</span></>}</>}
              trailing={<><Status tone={tone}>{label}</Status>{item.status === "pending" && <>
                <Button disabled={Boolean(busy)} onClick={() => { setReason(""); setRejecting(item); }}>Ablehnen</Button>
                <Button tone="danger" busy={busy === item.id} disabled={Boolean(busy)} onClick={async () => {
                  if (await confirm({ title: "Daten endgültig löschen?", message: `Konto- und Profildaten von ${item.username || item.user_id} werden gelöscht oder anonymisiert, Premium wird entzogen. Das lässt sich nicht rückgängig machen.`, confirmLabel: "Genehmigen und löschen", destructive: true })) await decide(item, "approve");
                }}>Genehmigen und löschen</Button></>}</>} />;
          })}</Rows>}</div>
        </Section>;
      }}</Loaded>
      <Section title="Was eine Genehmigung bewirkt">
        <ul className="adm-bullets"><li>Gelöscht oder anonymisiert: Konto- und Profildaten. Premium wird entzogen.</li><li>Erhalten bleiben: XP, Voice-Zeit, Serverkonfiguration, vergebene Dashboard-Zugriffe sowie Moderations-, Sicherheits- und erforderliche Nachweisdaten.</li></ul>
      </Section>
      {rejecting && <Dialog size="small" title="Antrag ablehnen" description={rejecting.username || String(rejecting.user_id)} busy={Boolean(busy)} onClose={() => setRejecting(null)} footer={<><Button disabled={Boolean(busy)} onClick={() => setRejecting(null)}>Abbrechen</Button><Button tone="primary" busy={Boolean(busy)} disabled={!reason.trim()} onClick={() => void decide(rejecting, "reject", reason.trim())}>Ablehnen</Button></>}>
        <Field label="Grund" hint="Der Antragsteller sieht diesen Text."><TextArea data-initial-focus value={reason} maxLength={1000} onChange={(event) => setReason(event.target.value)} /></Field>
      </Dialog>}
    </Stack>
  );
}
