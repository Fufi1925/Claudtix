"use client";

/** Ein Server aus Sicht des Betriebs: Zustand, Rechte des Bots, Rollen, Team. */

import React, { useCallback, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, DoorOpen, Link2, RefreshCw, UserPlus } from "lucide-react";
import { api } from "@/lib/api";
import { serverDate, type AdminServer, type AdminServerRole } from "@/lib/admin-servers";
import { number } from "@/lib/admin-format";
import { ServerState } from "./server-directory";
import { Avatar, Button, CopyId, DataTable, Empty, Facts, Figures, IconButton, Loaded, Meter, Row, Rows, SearchField, Section, Segmented, Split, Status, useResource } from "./admin-ui";

type View = "overview" | "roles" | "staff";

export function ServerDetail({ server, busy, reloading, invite, onInvite, onRole, onLeave, onReload }: {
  server: AdminServer; busy: string | null; reloading: boolean; invite?: string;
  onInvite: () => void; onRole: () => void; onLeave: () => void; onReload: () => void;
}) {
  const [view, setView] = useState<View>("overview");
  const link = invite || server.cached_invite;
  const permissions = server.permissions;
  return (
    <div className="adm-stack">
      <Link className="adm-back" href="/dashboard/admin#servers"><ArrowLeft size={16} aria-hidden="true" />Alle Server</Link>
      <header className="adm-identity">
        <Avatar src={server.icon_url} name={server.name} size={64} square />
        <div>
          <h1 id="admin-tab-title" data-no-translate>{server.name}</h1>
          <p><ServerState server={server} />{server.premium && <Status tone="info">Premium</Status>}<CopyId value={server.id} /></p>
          {server.description && <p data-no-translate>{server.description}</p>}
        </div>
        <div className="adm-actions">
          <Button tone="primary" icon={Link2} busy={busy === `invite-${server.id}`} disabled={Boolean(busy)} onClick={onInvite}>Einladung kopieren</Button>
          <Button icon={UserPlus} disabled={Boolean(busy)} onClick={onRole}>Rolle vergeben</Button>
          <Link className="adm-btn" href={`/dashboard/guild/${server.id}`}><ArrowUpRight size={16} aria-hidden="true" /><span>Server verwalten</span></Link>
          <IconButton icon={RefreshCw} label="Aktualisieren" busy={reloading} disabled={Boolean(busy)} onClick={onReload} />
        </div>
      </header>
      {link && <p className="adm-muted">Einladung: <a className="adm-link" href={link} target="_blank" rel="noopener noreferrer">{link}</a></p>}
      <Figures items={[
        { label: "Mitglieder", value: number(server.member_count), note: `davon ${number(server.bot_count)} Bots` },
        { label: "Kanäle", value: number(server.channel_count), note: `${number(server.text_channels)} Text, ${number(server.voice_channels)} Sprache` },
        { label: "Rollen", value: number(server.role_count) },
        { label: "Boosts", value: number(server.boost_count), note: `Stufe ${number(server.boost_level)}` },
      ]} />
      <Segmented label="Ansicht" value={view} onChange={setView} options={[
        { value: "overview", label: "Überblick" }, { value: "roles", label: "Rollen" }, { value: "staff", label: "Serverteam", count: server.staff_count ?? server.staff?.length ?? 0 },
      ]} />
      {view === "overview" && <>
        <Split ratio="main">
          <Section title="Rechte des Bots">
            {!permissions.known ? <p>Der Bot hat die Rechte für diesen Server noch nicht gemeldet.</p>
              : permissions.missing.length ? <><p>Dem Bot fehlen {permissions.missing.length} Rechte. Betroffene Funktionen laufen dort nicht vollständig.</p>
                <div className="adm-tags" style={{ marginTop: 12 }}>{permissions.missing.map((permission) => <span key={permission} data-tone="warn">{permission}</span>)}</div></>
              : <Status tone="ok">Alle benötigten Rechte vorhanden</Status>}
            <div className="adm-block"><Facts items={[
              ["Administrator", permissions.known ? permissions.administrator ? "Ja" : "Nein" : "Unbekannt"],
              ["Höchste Bot-Rolle", <span key="r" data-no-translate>{permissions.highest_role_name || "—"}</span>],
              ["Rollenposition", number(permissions.top_role_position)],
            ]} /></div>
          </Section>
          <Section title="Besitzer" flush>
            <Rows><Row lead={<Avatar src={server.owner_avatar} name={server.owner_name} size={40} />} title={<span data-no-translate>{server.owner_name || "Name nicht verfügbar"}</span>} meta={<CopyId value={server.owner_id} />} /></Rows>
          </Section>
        </Split>
        <Split>
          <Section title="Angaben"><Facts items={[
            ["Erstellt", serverDate(server.created_at)],
            ["Bot beigetreten", serverDate(server.joined_at)],
            ["Verifizierung", server.verification_level || "Unbekannt"],
            ["Eigene Einladung", server.vanity_url ? <span key="v" data-no-translate>discord.gg/{server.vanity_url}</span> : "Keine"],
            ["Shard", number(server.shard_id)],
            ["Emojis", number(server.emoji_count)],
          ]} /></Section>
          <Section title="Zusammensetzung">
            <p>{number(server.human_count)} Menschen und {number(server.bot_count)} Bots, soweit der Bot sie sieht.</p>
            <div className="adm-meter-row"><Meter value={server.bot_ratio * 100} label="Bot-Anteil" tone={server.member_count > 20 && server.bot_ratio > 0.5 ? "warn" : undefined} /><span>{Math.round(server.bot_ratio * 100)} % Bots</span></div>
            {Boolean(server.features?.length) && <div className="adm-block"><h3>Merkmale bei Discord</h3>
              <div className="adm-tags" data-no-translate>{server.features!.map((feature) => <span key={feature}>{feature.toLowerCase().replaceAll("_", " ")}</span>)}</div></div>}
          </Section>
        </Split>
        <Section title="Bot entfernen">
          <div className="adm-decision"><p>Der Bot verlässt den Server. Seine Einstellungen bleiben gespeichert und gelten nach einer neuen Einladung wieder.</p>
            <Button tone="danger" icon={DoorOpen} disabled={Boolean(busy)} onClick={onLeave}>Server verlassen</Button></div>
        </Section>
      </>}
      {view === "roles" && <ServerRoles serverId={server.id} />}
      {view === "staff" && <Section flush title="Serverteam" hint="Personen mit Besitzer-, Administrator- oder Verwaltungsrechten.">
        {server.staff?.length ? <Rows label="Serverteam">{server.staff.map((member) => (
          <Row key={member.user_id} lead={<Avatar src={member.avatar} name={member.display_name} size={36} />} title={<span data-no-translate>{member.display_name}</span>}
            meta={<>{member.is_owner ? "Besitzer" : member.administrator ? "Administrator" : "Serververwaltung"} · <span data-no-translate>{member.top_role}</span></>} trailing={<CopyId value={member.user_id} />} />
        ))}</Rows> : <Empty title="Noch niemand erfasst" />}
        {(server.staff_count || 0) > (server.staff?.length || 0) && <p className="adm-muted" style={{ padding: "12px 18px" }}>Angezeigt werden die ersten {server.staff?.length || 0} von {server.staff_count} Personen.</p>}
      </Section>}
    </div>
  );
}

function ServerRoles({ serverId }: { serverId: string }) {
  const load = useCallback(async () => ((await api.getServerRoles(serverId)).roles || []) as AdminServerRole[], [serverId]);
  const resource = useResource(load);
  const [query, setQuery] = useState("");
  return <Loaded resource={resource} rows={7}>{(roles) => {
    const shown = roles.filter((role) => `${role.name} ${role.id}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
    return <>
      <div className="adm-toolbar"><SearchField value={query} onChange={setQuery} placeholder="Rolle oder ID" label="Rollen durchsuchen" />
        <Button icon={RefreshCw} busy={resource.busy} onClick={() => void resource.reload()}>Aktualisieren</Button></div>
      <Section flush>{!shown.length ? <Empty title="Keine Rolle gefunden" /> : <DataTable label="Rollen" rows={shown} rowKey={(role) => role.id} initialSort={{ id: "position", down: true }} columns={[
        { id: "name", label: "Rolle", sort: (role) => role.name.toLowerCase(), cell: (role) => <span className="adm-role-name"><i className="adm-swatch" style={{ background: role.color }} /><b data-no-translate>{role.name}</b></span> },
        { id: "position", label: "Position", align: "end", sort: (role) => role.position, cell: (role) => number(role.position) },
        { id: "members", label: "Mitglieder", align: "end", sort: (role) => role.members, cell: (role) => number(role.members) },
        { id: "state", label: "Vergabe", cell: (role) => <><Status tone={role.assignable ? "ok" : "idle"}>{role.managed ? "Von Discord verwaltet" : role.assignable ? "Vergebbar" : "Nicht vergebbar"}</Status>{role.administrator && <small className="adm-muted"> · Administrator</small>}{role.hint && <p className="adm-muted">{role.hint}</p>}</> },
        { id: "id", label: "ID", cell: (role) => <CopyId value={role.id} /> },
      ]} />}</Section>
    </>;
  }}</Loaded>;
}
