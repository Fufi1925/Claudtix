"use client";

/** Eingriffe, die warten, bis eine zweite Person zustimmt. */

import React, { useCallback, useState } from "react";
import { Check, X } from "lucide-react";
import { api } from "@/lib/api";
import { ago } from "@/lib/admin-format";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { useDashboardConfirmation } from "./dashboard-confirmation";
import { DashboardReloadAction } from "./dashboard-page-header";
import { Button, CopyId, Empty, Facts, Loaded, Section, Segmented, Status, useAction, useResource } from "./admin-ui";

export interface QueueEntry { id: number; created_at: number; requested_by: string; guild_id: string; action: string; payload: string; status: string }
type State = "pending" | "approved" | "rejected";
export const ACTIONS: Record<string, string> = { ban: "Mitglied bannen", kick: "Mitglied kicken", delete_channel: "Kanal löschen", delete_role: "Rolle löschen", purge: "Nachrichten löschen", mass_ban: "Mehrere Nutzer bannen" };
const FIELDS: Record<string, string> = { user_id: "Nutzer", channel_id: "Kanal", role_id: "Rolle", reason: "Grund", amount: "Anzahl", name: "Name", duration_minutes: "Dauer in Minuten", seconds: "Sekunden" };

export function ApprovalsPanel({ currentUserId, canResolve = false, guilds = [] }: {
  currentUserId?: string; canResolve?: boolean; guilds?: Array<{ id: string; name: string }>;
}) {
  useWebsiteLocale();
  const [status, setStatus] = useState<State>("pending");
  const load = useCallback(async () => {
    try { return { off: false, entries: ((await api.getAdminApprovals(status)).entries || []) as QueueEntry[] }; }
    catch (error) {
      // Die Warteschlange ist eine Funktion, die man einschalten muss.
      const raw = String((error as { rawDetail?: string }).rawDetail || (error as Error).message || "");
      if (raw.includes("disabled")) return { off: true, entries: [] };
      throw error;
    }
  }, [status]);
  const resource = useResource(load);
  return (
    <Section surface={false} actions={<Segmented label="Status" value={status} onChange={setStatus} options={[{ value: "pending", label: "Offen" }, { value: "approved", label: "Freigegeben" }, { value: "rejected", label: "Abgelehnt" }]} />}>
      <DashboardReloadAction onReload={() => void resource.reload()} busy={resource.busy} label="Aktualisieren" />
      <Loaded resource={resource} rows={3}>{({ off, entries }) => off
        ? <div className="adm-surface"><Empty title="Freigaben sind ausgeschaltet">Eingriffe wie Bannen oder Kanal löschen laufen ohne zweite Person. Unter Funktionen schaltest du die Freigabe-Warteschlange ein, dazu optional das Vier-Augen-Prinzip.</Empty></div>
        : !entries.length ? <div className="adm-surface"><Empty title={status === "pending" ? "Nichts wartet auf eine Freigabe" : "Noch keine Einträge"} /></div>
          : <div className="adm-form">{entries.map((entry) => <ApprovalCase key={entry.id} entry={entry} currentUserId={currentUserId} canResolve={canResolve} onDone={() => void resource.reload()}
            guildName={guilds.find((guild) => String(guild.id) === entry.guild_id)?.name} />)}</div>}</Loaded>
    </Section>
  );
}

/** Ein wartender Eingriff. Auch „Zu erledigen“ zeigt ihn, dort ohne eigene Fläche (`plain`). */
export function ApprovalCase({ entry, guildName, currentUserId, canResolve, plain = false, onDone }: {
  entry: QueueEntry; guildName?: string; currentUserId?: string; canResolve?: boolean; plain?: boolean; onDone: () => void;
}) {
  const confirm = useDashboardConfirmation();
  const { busy, run } = useAction();
  const resolve = async (entry: QueueEntry, approve: boolean) => {
    if (!currentUserId) return;
    if (approve && !await confirm({ title: "Eingriff ausführen?", message: `${ACTIONS[entry.action] || entry.action} wird nach deiner Freigabe sofort ausgeführt.`, confirmLabel: "Freigeben und ausführen", destructive: true })) return;
    if (await run(`${entry.id}`, () => api.resolveAdminApproval(entry.id, currentUserId, approve), approve ? "Freigegeben." : "Abgelehnt.")) onDone();
  };
  const own = entry.requested_by === currentUserId;
  let payload: Record<string, unknown> = {};
  try { payload = JSON.parse(entry.payload || "{}"); } catch { /* Eintrag ohne lesbare Angaben */ }
  const facts = Object.entries(payload).filter(([key, value]) => !["actor", "action", "guild_id"].includes(key) && value !== "" && value != null);
  return <article className={plain ? "adm-form" : "adm-surface adm-decision"}>
      <div>
        <h3>{ACTIONS[entry.action] || <code className="adm-code" data-no-translate>{entry.action}</code>}</h3>
        <p className="adm-small adm-muted"><span data-no-translate>{guildName || entry.guild_id}</span> · {ago(entry.created_at)}</p>
        <Facts items={[["Angefragt von", <CopyId key="by" value={entry.requested_by} />], ...facts.map(([key, value]): [string, React.ReactNode] => [FIELDS[key] || key, <span key={key} data-no-translate>{String(value).slice(0, 300)}</span>])]} />
      </div>
      {entry.status !== "pending" ? <Status tone={entry.status === "approved" ? "ok" : "idle"}>{entry.status === "approved" ? "Freigegeben" : "Abgelehnt"}</Status> : canResolve && <div className="adm-actions">
        <Button tone="primary" icon={Check} busy={busy === `${entry.id}`} disabled={own || Boolean(busy)} onClick={() => void resolve(entry, true)}>Freigeben</Button>
        <Button icon={X} disabled={Boolean(busy)} onClick={() => void resolve(entry, false)}>Ablehnen</Button>
        {own && <p className="adm-small adm-muted">Deine eigene Anfrage muss jemand anderes freigeben.</p>}
      </div>}
  </article>;
}
