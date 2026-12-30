"use client";

/**
 * Team-Bewerbungen. Jede Entscheidung braucht eine Begründung, weil sie dem
 * Bewerber zugeht. Annehmen vergibt die hinterlegte Discord-Rolle gleich mit;
 * scheitert das, bleibt die Entscheidung bestehen und der Grund wird genannt.
 */

import React, { useCallback, useEffect, useState } from "react";
import { Check, RotateCcw, Settings2, X } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { dateTime } from "@/lib/admin-format";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { useDashboardConfirmation } from "./dashboard-confirmation";
import { DashboardPrimaryAction } from "./dashboard-page-header";
import { Button, CopyId, Dialog, Empty, errorText, Facts, Field, LoadError, Loaded, MasterDetail, Notice, Row, Rows, SearchField, Segmented, Select, Setting, Skeleton, Status, TextArea, Toggle, Toolbar, useAction, useResource, type Tone } from "./admin-ui";

type Filter = "open" | "accepted" | "denied" | "all";
const STATUS: Record<string, [string, Tone]> = { open: ["Offen", "warn"], accepted: ["Angenommen", "ok"], denied: ["Abgelehnt", "bad"], withdrawn: ["Zurückgezogen", "idle"] };

export function ApplicationsAdmin() {
  useWebsiteLocale();
  const [filter, setFilter] = useState<Filter>("open");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [settings, setSettings] = useState(false);
  const load = useCallback(() => api.listApplications(filter === "all" ? "" : filter) as Promise<any>, [filter]);
  const resource = useResource(load);
  const list: any[] = resource.data?.applications || [], counts = resource.data?.counts || {};
  const needle = query.trim().toLowerCase();
  const visible = list.filter((entry) => !needle || `${entry.user_name} ${entry.user_id} ${entry.role_label} ${entry.ticket}`.toLowerCase().includes(needle));
  const current = list.find((entry) => entry.user_id === selected);
  return (
    <div>
      <DashboardPrimaryAction><button type="button" onClick={() => setSettings(true)}><Settings2 size={16} />Rollen und Meldungen</button></DashboardPrimaryAction>
      <Toolbar>
        <Segmented label="Status" value={filter} onChange={(value) => { setFilter(value); setSelected(null); }} options={[{ value: "open", label: "Offen", count: counts.open || undefined }, { value: "accepted", label: "Angenommen" }, { value: "denied", label: "Abgelehnt" }, { value: "all", label: "Alle" }]} />
        <SearchField value={query} onChange={setQuery} placeholder="Name, Rolle oder Ticket" />
      </Toolbar>
      <div>
        <Loaded resource={resource} rows={6}>{() => <MasterDetail title={current ? <span data-no-translate>{current.user_name || "Unbekannter Nutzer"}</span> : "Bewerbung"} hint="Wähle eine Bewerbung, um sie zu lesen." onClose={() => setSelected(null)}
          detail={current && <ApplicationCase key={current.user_id} entry={current} onDone={() => { setSelected(null); void resource.reload(); }} />}
          list={<div className="adm-surface" data-flush>{!visible.length ? <Empty title={needle ? "Niemand gefunden" : "Keine Bewerbungen in dieser Ansicht"} /> : <Rows label="Bewerbungen">{visible.map((entry) => <Row key={entry.user_id} selected={selected === entry.user_id} onOpen={() => setSelected(entry.user_id)}
            title={<span data-no-translate>{entry.user_name || entry.user_id}</span>} meta={<>{entry.role_label} · <span data-no-translate>{entry.ticket}</span></>} trailing={<Status tone={STATUS[entry.status]?.[1]}>{STATUS[entry.status]?.[0] || entry.status}</Status>} />)}</Rows>}</div>} />}</Loaded>
      </div>
      {settings && <ApplySettings onClose={() => setSettings(false)} />}
    </div>
  );
}

/** Eine Bewerbung samt Entscheidung. Auch „Zu erledigen“ zeigt sie. */
export function ApplicationCase({ entry, onDone }: { entry: any; onDone: () => void }) {
  const confirm = useDashboardConfirmation();
  const { busy, run } = useAction();
  const decide = (entry: any, status: "accepted" | "denied", reason: string) => run(status, async () => {
    const answer = await api.decideApplication2(entry.user_id, status, reason);
    if (answer?.role_problem) toast.warning(`Rolle nicht vergeben: ${answer.role_problem}`);
    if (answer?.dm_delivered === false) toast.warning("Die Direktnachricht kam nicht an. Die Person hat Nachrichten geschlossen.");
  }, status === "accepted" ? "Angenommen." : "Abgelehnt.").then((ok) => { if (ok) onDone(); });
  const reopen = async (entry: any) => {
    if (await confirm({ title: "Neue Bewerbung erlauben?", message: `Die Bewerbung von ${entry.user_name || entry.user_id} wird gelöscht. Danach ist eine neue möglich.`, confirmLabel: "Löschen und erlauben", destructive: true })
      && await run("reopen", () => api.reopenApplication(entry.user_id), "Die Person kann sich erneut bewerben.")) onDone();
  };
  return <Application entry={entry} busy={busy} onDecide={(status, reason) => void decide(entry, status, reason)} onReopen={() => void reopen(entry)} />;
}

function Application({ entry, busy, onDecide, onReopen }: { entry: any; busy: string | null; onDecide: (status: "accepted" | "denied", reason: string) => void; onReopen: () => void }) {
  const [reason, setReason] = useState("");
  return <>
    <Facts items={[["Bewirbt sich als", entry.role_label], ["Status", <Status key="s" tone={STATUS[entry.status]?.[1]}>{STATUS[entry.status]?.[0] || entry.status}</Status>], ["Discord-ID", <CopyId key="i" value={String(entry.user_id)} />], ["Ticket", <span key="t" data-no-translate>{entry.ticket}</span>], ["Eingereicht", dateTime(entry.created_at)]]} />
    {entry.reason && <Notice title={<>Begründung von <span data-no-translate>{entry.decided_by_name || entry.decided_by || "—"}</span></>}><p data-no-translate>{entry.reason}</p></Notice>}
    {(entry.questions || []).map((question: string, index: number) => <div key={index} className="adm-block"><h3>{question}</h3><p className="adm-prose" data-no-translate>{entry.answers?.[index] || "—"}</p></div>)}
    {entry.status === "open" ? <div className="adm-block adm-form">
      <Field label="Begründung" hint="Pflicht. Der Bewerber erhält diesen Text."><TextArea value={reason} maxLength={1000} onChange={(event) => setReason(event.target.value)} /></Field>
      <div className="adm-form-end">
        <Button icon={X} busy={busy === "denied"} disabled={!reason.trim() || Boolean(busy)} onClick={() => onDecide("denied", reason.trim())}>Ablehnen</Button>
        <Button tone="primary" icon={Check} busy={busy === "accepted"} disabled={!reason.trim() || Boolean(busy)} onClick={() => onDecide("accepted", reason.trim())}>Annehmen und Rolle geben</Button>
      </div>
    </div> : <div className="adm-block"><Button icon={RotateCcw} busy={busy === "reopen"} disabled={Boolean(busy)} onClick={onReopen}>Neue Bewerbung erlauben</Button></div>}
  </>;
}

/** Jede Änderung wird sofort gespeichert; schlägt das fehl, gilt wieder der alte Wert. */
function ApplySettings({ onClose }: { onClose: () => void }) {
  const [config, setConfig] = useState<any>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const load = useCallback(async () => {
    setError("");
    try { setConfig(await api.getApplyConfig()); } catch (failure) { setError(errorText(failure)); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const save = async (change: any) => {
    const before = config;
    setConfig({ ...config, ...change }); setSaving(true);
    try {
      await api.saveApplyConfig(change);
      // Welche Rollen wählbar sind, hängt vom Server ab und kommt vom Bot.
      if ("guild_id" in change || change.roles) setConfig(await api.getApplyConfig());
    } catch (failure) { toast.error(errorText(failure, "Nicht gespeichert.")); setConfig(before); }
    finally { setSaving(false); }
  };
  const role = (key: string, change: any) => save({ roles: { ...config.roles, [key]: { ...config.roles?.[key], ...change } } });
  return (
    <Dialog size="large" title="Rollen und Meldungen" description="Änderungen werden sofort gespeichert." onClose={onClose} busy={saving}>
      {error ? <LoadError message={error} onRetry={() => void load()} /> : !config ? <Skeleton rows={4} /> : <div className="adm-form">
        <div className="adm-target">
          <Field label="Allgemeiner Server" hint="Gilt für jede Rolle ohne eigenen Server."><Select literal value={config.guild_id || "none"} disabled={saving} onChange={(value) => void save({ guild_id: value === "none" ? "" : value })} options={[{ value: "none", label: "Keiner" }, ...(config.guilds || []).map((guild: any) => ({ value: guild.id, label: guild.name }))]} /></Field>
          <Field label="Kanal für neue Bewerbungen"><Select literal value={config.channel_id || "none"} disabled={saving} onChange={(value) => void save({ channel_id: value === "none" ? "" : value })} options={[{ value: "none", label: "Keine Meldung" }, ...(config.available_channels || []).map((channel: any) => ({ value: channel.id, label: `#${channel.name}` }))]} /></Field>
        </div>
        <div className="adm-surface" data-flush><Setting title="Entscheidung als Direktnachricht" hint="Geschlossene Nachrichten verhindern die Entscheidung nicht."><Toggle label="Entscheidung als Direktnachricht" checked={Boolean(config.dm_applicant)} disabled={saving} onChange={(value) => void save({ dm_applicant: value })} /></Setting></div>
        <h3 style={{ fontWeight: 600 }}>Rollen bei Annahme</h3>
        <div className="adm-surface" data-flush>{(config.role_catalog || []).map((entry: any) => {
          // Der wirksame Server kommt vom Bot (`guild_for`) und wird hier nur angezeigt.
          const own = config.roles?.[entry.key]?.guild_id || "", target = config.effective_guild?.[entry.key] || "";
          const roles = target ? config.roles_by_guild?.[target] || [] : [], targetName = (config.guilds || []).find((guild: any) => guild.id === target)?.name;
          return <div key={entry.key} className="adm-role-setting">
            <Setting title={entry.label} hint={target ? undefined : "Ohne Server wird keine Rolle vergeben."}><span className="adm-small adm-muted">{config.roles?.[entry.key]?.open ?? true ? "Bewerbung offen" : "Geschlossen"}</span><Toggle label={`${entry.label}: Bewerbung offen`} checked={config.roles?.[entry.key]?.open ?? true} disabled={saving} onChange={(value) => void role(entry.key, { open: value })} /></Setting>
            <div className="adm-target">
              {/* Eine Rolle gehört zu genau einem Server und verfällt beim Wechsel. */}
              <Select aria-label={`${entry.label}: Server`} literal value={own || "general"} disabled={saving} onChange={(value) => void role(entry.key, { guild_id: value === "general" ? "" : value, discord_role_id: "" })} options={[{ value: "general", label: `Allgemeiner Server${targetName && !own ? ` (${targetName})` : ""}` }, ...(config.guilds || []).map((guild: any) => ({ value: guild.id, label: guild.name }))]} />
              <Select aria-label={`${entry.label}: Rolle`} literal value={config.roles?.[entry.key]?.discord_role_id || "none"} disabled={saving || !target} onChange={(value) => void role(entry.key, { discord_role_id: value === "none" ? "" : value })} options={[{ value: "none", label: "Keine Rolle vergeben" }, ...roles.map((item: any) => ({ value: item.id, label: item.assignable ? item.name : `${item.name} (steht über dem Bot)`, disabled: !item.assignable }))]} />
            </div>
          </div>;
        })}</div>
      </div>}
    </Dialog>
  );
}
