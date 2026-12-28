"use client";

/** Premium direkt für einen Server. Es verbraucht keinen Platz im Konto des Inhabers. */

import React, { useCallback, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { date, number } from "@/lib/admin-format";
import { DashboardReloadAction } from "@/components/dashboard/dashboard-page-header";
import { Avatar, Button, Dialog, Empty, Field, Input, Loaded, Pager, Row, Rows, SearchField, Section, Segmented, Setting, Status, Toggle, Toolbar, useAction, useResource } from "./admin-ui";

type Guild = {
  guild_id: string; name: string; icon: string | null; members: number; owner_user_id: string;
  state?: { active?: boolean; direct_admin_grant?: boolean; duration_days?: number; expires_at?: number };
};
const PAGE = 30;

export function PremiumServerAdmin() {
  const load = useCallback(async () => ((await api.getAdminPremiumServers()).guilds || []) as Guild[], []);
  const resource = useResource(load);
  const { busy, run } = useAction();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "active" | "free">("all");
  const [page, setPage] = useState(1);
  const [grant, setGrant] = useState<Guild | null>(null);
  const [revoke, setRevoke] = useState<Guild | null>(null);
  const [days, setDays] = useState("30");
  const [lifetime, setLifetime] = useState(false);
  const [deleteSettings, setDeleteSettings] = useState(false);
  const guilds = useMemo(() => resource.data || [], [resource.data]);
  const shown = useMemo(() => guilds.filter((g) => (filter === "all" || Boolean(g.state?.active) === (filter === "active")) && `${g.name} ${g.guild_id}`.toLowerCase().includes(search.toLowerCase().trim())), [guilds, search, filter]);
  const active = guilds.filter((g) => g.state?.active).length;
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const current = Math.min(page, pages);
  const valid = lifetime || (/^\d+$/.test(days) && Number(days) >= 1);
  const submitGrant = async () => {
    if (grant && await run("grant", () => api.grantAdminPremiumServer(grant.guild_id, Number(days), lifetime), "Server-Premium vergeben. Der Inhaber sieht einen Hinweis im Dashboard.")) { setGrant(null); await resource.reload(); }
  };
  const submitRevoke = async () => {
    if (revoke && await run("revoke", () => api.revokeAdminPremiumServer(revoke.guild_id, deleteSettings), deleteSettings ? "Premium entzogen und Premium-Einstellungen gelöscht." : "Premium entzogen. Die Einstellungen bleiben erhalten.")) { setRevoke(null); await resource.reload(); }
  };
  return <>
    <DashboardReloadAction onReload={() => void resource.reload()} busy={resource.busy} label="Premium-Server aktualisieren" />
    <Loaded resource={resource} rows={8}>{() => <>
      <Toolbar>
        <SearchField value={search} onChange={(value) => { setSearch(value); setPage(1); }} placeholder="Server oder Server-ID" />
        <Segmented label="Premium-Status" value={filter} onChange={(value) => { setFilter(value); setPage(1); }} options={[
          { value: "all", label: "Alle", count: guilds.length }, { value: "active", label: "Mit Premium", count: active }, { value: "free", label: "Ohne", count: guilds.length - active }]} />
      </Toolbar>
      <Section flush>{!shown.length ? <Empty title="Kein Server gefunden" /> : <Rows label="Server">{shown.slice((current - 1) * PAGE, current * PAGE).map((g) => {
        const state = g.state || {};
        return <Row key={g.guild_id} lead={<Avatar src={g.icon} name={g.name} size={36} square />} title={<span data-no-translate>{g.name}</span>} meta={`${number(g.members)} Mitglieder`}
          trailing={<>
            {state.active && <Status tone="ok">{state.duration_days === 0 ? "Unbegrenzt" : `Bis ${date(state.expires_at)}`}<small className="adm-muted">{state.direct_admin_grant ? "vom Team" : "über ein Konto"}</small></Status>}
            {state.active ? <Button disabled={Boolean(busy)} onClick={() => { setRevoke(g); setDeleteSettings(false); }}>Entziehen</Button>
              : <Button disabled={Boolean(busy)} onClick={() => { setGrant(g); setDays("30"); setLifetime(false); }}>Premium geben</Button>}
          </>} />;
      })}</Rows>}</Section>
      <Pager page={current} pages={pages} onPage={setPage} />
    </>}</Loaded>
    {grant && <Dialog title={<>Premium für <span data-no-translate>{grant.name}</span></>} description="Der Serverinhaber bekommt einen Hinweis im Dashboard." busy={Boolean(busy)} onClose={() => setGrant(null)}
      footer={<><Button disabled={Boolean(busy)} onClick={() => setGrant(null)}>Abbrechen</Button><Button tone="primary" busy={Boolean(busy)} disabled={!valid} onClick={() => void submitGrant()}>Vergeben</Button></>}>
      <div className="adm-form">
        <Setting title="Unbegrenzt" hint="Läuft nicht ab, bis das Team es entzieht."><Toggle label="Unbegrenzt" checked={lifetime} onChange={setLifetime} /></Setting>
        {!lifetime && <Field label="Laufzeit in Tagen" error={!valid && "Mindestens ein ganzer Tag."}><Input data-initial-focus inputMode="numeric" value={days} onChange={(event) => setDays(event.target.value.replace(/\D/g, ""))} /></Field>}
        <p className="adm-muted">Inhaber: <span data-no-translate>{grant.owner_user_id}</span></p>
      </div>
    </Dialog>}
    {revoke && <Dialog title={<>Premium entziehen: <span data-no-translate>{revoke.name}</span></>} busy={Boolean(busy)} onClose={() => setRevoke(null)}
      footer={<><Button data-initial-focus disabled={Boolean(busy)} onClick={() => setRevoke(null)}>Abbrechen</Button><Button tone="danger" busy={Boolean(busy)} onClick={() => void submitRevoke()}>{deleteSettings ? "Entziehen und löschen" : "Entziehen"}</Button></>}>
      <div className="adm-choices" role="radiogroup" aria-label="Premium-Einstellungen">
        {([[false, "Einstellungen behalten", "Premium endet. Konfiguration und Inhalte bleiben gespeichert und gelten wieder, sobald der Server erneut Premium hat."],
          [true, "Premium-Einstellungen löschen", "Löscht Design, Backups, Server-Stats, eigene Premium-Befehle, Ticket-KI-, Pull- und Speedrun-Daten dieses Servers endgültig."]] as const).map(([value, title, text]) => (
          <label key={title} data-checked={deleteSettings === value || undefined}><input type="radio" name="premium-settings" checked={deleteSettings === value} disabled={Boolean(busy)} onChange={() => setDeleteSettings(value)} /><span><b>{title}</b><small>{text}</small></span></label>
        ))}
      </div>
    </Dialog>}
  </>;
}
