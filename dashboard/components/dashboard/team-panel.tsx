"use client";

/** Dashboard-Team: Mitglieder mit ihren Rollen und der Rollenkatalog. */

import React, { useCallback, useMemo, useState } from "react";
import { UserPlus, X } from "lucide-react";
import { api } from "@/lib/api";
import { date, number } from "@/lib/admin-format";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { useDashboardConfirmation } from "./dashboard-confirmation";
import { DashboardPrimaryAction, DashboardReloadAction } from "./dashboard-page-header";
import { Avatar, Button, CopyId, Dialog, Empty, Field, IconButton, Input, Loaded, Notice, Row, Rows, SearchField, Section, Segmented, Select, Status, Toolbar, useAction, useResource } from "./admin-ui";

interface RoleInfo { key: string; label: string; category: string; description: string; rank: number; color: string; permissions: string[]; permission_count: number; dangerous_count: number; holders: number }
interface MemberInfo {
  user_id: string; username: string | null; avatar: string | null; highest_rank: number; permission_count: number;
  roles: Array<{ key: string; label: string; color: string; guild_ids: string[]; granted_by: string; granted_at: number; note: string }>;
}
type Data = { roles: RoleInfo[]; categories: string[]; members: MemberInfo[] };

export function TeamPanel({ canAssign = false }: { canAssign?: boolean }) {
  useWebsiteLocale();
  const confirm = useDashboardConfirmation();
  const load = useCallback(async (): Promise<Data> => {
    const [roles, members] = await Promise.all([api.getTeamRoles(), api.getTeamMembers()]);
    return { roles: roles.roles || [], categories: roles.categories || [], members: members.members || [] };
  }, []);
  const resource = useResource(load);
  const { busy, run } = useAction();
  const [view, setView] = useState<"team" | "roles">("team");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [granting, setGranting] = useState<string | null>(null);
  const needle = query.trim().toLowerCase();
  const revoke = async (member: MemberInfo, role: MemberInfo["roles"][number]) => {
    if (await confirm({ title: "Rolle entziehen?", message: `${member.username || member.user_id} verliert die Rolle „${role.label}“ und die zugehörigen Rechte sofort.`, confirmLabel: "Rolle entziehen", destructive: true })
      && await run(`${member.user_id}-${role.key}`, () => api.revokeTeamRole(member.user_id, role.key), "Rolle entzogen.")) await resource.reload();
  };
  return (
    <div>
      {canAssign ? <DashboardPrimaryAction><button type="button" disabled={!resource.data} onClick={() => setGranting("")}><UserPlus size={16} />Rolle vergeben</button></DashboardPrimaryAction>
        : <DashboardReloadAction onReload={() => void resource.reload()} busy={resource.busy} label="Aktualisieren" />}
      <Toolbar>
        <Segmented label="Ansicht" value={view} onChange={(value) => { setView(value); setQuery(""); }} options={[{ value: "team", label: "Mitglieder", count: resource.data?.members.length }, { value: "roles", label: "Rollenkatalog", count: resource.data?.roles.length }]} />
        <SearchField value={query} onChange={setQuery} placeholder={view === "team" ? "Name, ID oder Rolle" : "Rolle oder Recht"} />
        {view === "roles" && <Select aria-label="Bereich" value={category} onChange={setCategory} options={[{ value: "all", label: "Alle Bereiche" }, ...(resource.data?.categories || []).map((value) => ({ value, label: value }))]} />}
      </Toolbar>
      <div>
        <Loaded resource={resource} rows={7}>{(data) => {
          if (view === "team") {
            const members = data.members.filter((member) => !needle || `${member.username} ${member.user_id} ${member.roles.map((role) => role.label).join(" ")}`.toLowerCase().includes(needle)).sort((a, b) => b.highest_rank - a.highest_rank);
            return <Section flush>{!members.length ? <Empty title={needle ? "Niemand gefunden" : "Noch niemand im Team"} /> : <Rows label="Team">{members.map((member) => (
              <Row key={member.user_id} lead={<Avatar src={member.avatar} name={member.username} size={38} />} title={<span data-no-translate>{member.username || "Unbekannter Nutzer"}</span>} meta={<CopyId value={member.user_id} />}
                trailing={<><span>{number(member.permission_count)} Rechte</span>{canAssign && <Button tone="plain" onClick={() => setGranting(member.user_id)}>Rolle hinzufügen</Button>}</>}>
                <ul className="adm-role-list">{member.roles.map((role) => <li key={role.key}>
                  <i className="adm-swatch" style={{ background: role.color }} aria-hidden="true" />
                  <span><b>{role.label}</b><small>{role.guild_ids.length ? <>nur auf {role.guild_ids.length} {role.guild_ids.length === 1 ? "Server" : "Servern"}</> : "auf allen Servern"} · seit {date(role.granted_at)}{role.note && <> · <span data-no-translate>{role.note}</span></>}</small></span>
                  {canAssign && <IconButton icon={X} label={`${role.label} entziehen`} busy={busy === `${member.user_id}-${role.key}`} disabled={Boolean(busy)} onClick={() => void revoke(member, role)} />}
                </li>)}</ul>
              </Row>
            ))}</Rows>}</Section>;
          }
          const roles = data.roles.filter((role) => (category === "all" || role.category === category) && (!needle || `${role.label} ${role.description} ${role.key} ${role.permissions.join(" ")}`.toLowerCase().includes(needle))).sort((a, b) => b.rank - a.rank);
          return <Section flush hint="Sortiert nach Rang. Vergeben kann man nur Rollen unterhalb des eigenen Rangs.">{!roles.length ? <Empty title="Keine Rolle gefunden" /> : <Rows label="Rollen">{roles.map((role) => (
            <Row key={role.key} lead={<i className="adm-swatch" style={{ background: role.color }} aria-hidden="true" />} title={role.label} meta={role.description} trailing={<>{role.dangerous_count > 0 && <Status tone="warn">{role.dangerous_count} kritisch</Status>}<span className="adm-num">Rang {role.rank}</span></>}>
              <details><summary>{role.permission_count} Rechte, {role.holders} {role.holders === 1 ? "Person" : "Personen"}</summary><div className="adm-tags" data-no-translate>{role.permissions.map((permission) => <code key={permission} className="adm-code">{permission}</code>)}</div></details>
            </Row>
          ))}</Rows>}</Section>;
        }}</Loaded>
      </div>
      {granting !== null && resource.data && <Grant data={resource.data} user={granting} onClose={() => setGranting(null)} onDone={() => { setGranting(null); void resource.reload(); }} />}
    </div>
  );
}

function Grant({ data, user, onClose, onDone }: { data: Data; user: string; onClose: () => void; onDone: () => void }) {
  const { busy, run } = useAction();
  const [userId, setUserId] = useState(user);
  const [roleKey, setRoleKey] = useState("");
  const [scope, setScope] = useState<"all" | "some">("all");
  const [guildScope, setGuildScope] = useState("");
  const [note, setNote] = useState("");
  const role = data.roles.find((entry) => entry.key === roleKey);
  const ids = useMemo(() => guildScope.split(/[\s,;]+/).filter(Boolean), [guildScope]);
  // Eine falsche ID darf nie still zu einer Rolle auf allen Servern werden.
  const wrong = ids.filter((id) => !/^\d{17,20}$/.test(id));
  const validUser = /^\d{15,20}$/.test(userId), validScope = scope === "all" || ids.length > 0 && !wrong.length;
  return (
    <Dialog title="Rolle vergeben" busy={Boolean(busy)} onClose={onClose} footer={<>
      <Button disabled={Boolean(busy)} onClick={onClose}>Abbrechen</Button>
      <Button tone="primary" busy={Boolean(busy)} disabled={!validUser || !role || !validScope} onClick={async () => { if (await run("grant", () => api.assignTeamRole(userId, roleKey, scope === "all" ? [] : ids, note.trim()), "Rolle vergeben.")) onDone(); }}>Vergeben</Button></>}>
      <div className="adm-form">
        <Field label="Discord-ID" error={userId && !validUser && "Eine Nutzer-ID hat 15 bis 20 Ziffern."}><Input data-initial-focus={!user || undefined} inputMode="numeric" maxLength={20} value={userId} onChange={(event) => setUserId(event.target.value.replace(/\D/g, ""))} /></Field>
        <Field label="Rolle"><Select value={roleKey} onChange={setRoleKey} placeholder="Rolle wählen" options={data.roles.map((entry) => ({ value: entry.key, label: entry.label, group: entry.category }))} /></Field>
        {role && <Notice tone={role.dangerous_count ? "warn" : "info"} title={<>{role.permission_count} Rechte{role.dangerous_count > 0 && <>, davon {role.dangerous_count} kritisch</>}</>}>{role.description}</Notice>}
        <div className="adm-field"><span className="adm-small">Gilt auf</span><Segmented label="Gilt auf" value={scope} onChange={setScope} options={[{ value: "all", label: "Allen Servern" }, { value: "some", label: "Bestimmten Servern" }]} /></div>
        {scope === "some" && <Field label="Server-IDs" hint="Mehrere mit Komma oder Leerzeichen trennen." error={wrong.length > 0 && `Keine gültige Server-ID: ${wrong.join(", ")}`}><Input value={guildScope} onChange={(event) => setGuildScope(event.target.value)} /></Field>}
        <Field label="Notiz" optional><Input value={note} maxLength={300} placeholder="Zum Beispiel: Probezeit bis Monatsende" onChange={(event) => setNote(event.target.value)} /></Field>
      </div>
    </Dialog>
  );
}
