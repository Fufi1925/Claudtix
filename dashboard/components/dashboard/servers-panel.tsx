"use client";

/**
 * Alle Server des Bots und die Einzelansicht eines Servers.
 *
 * Verlassen und Rollenvergabe laufen über Dialoge. Beide verwerfen
 * Eingetipptes nur nach Rückfrage und öffnen danach wieder leer, damit der
 * Text für den einen Server nie im Dialog des nächsten steht.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, X } from "lucide-react";
import { api } from "@/lib/api";
import { type AdminServer as ServerRow, type AdminServerRole } from "@/lib/admin-servers";
import { number } from "@/lib/admin-format";
import { DashboardReloadAction } from "@/components/dashboard/dashboard-page-header";
import { ServerDirectory } from "./server-directory";
import { ServerDetail } from "./server-detail";
import { useDashboardConfirmation } from "./dashboard-confirmation";
import { validDiscordId } from "./admin-member-field";
import { Button, Dialog, Field, Input, Loaded, Notice, Segmented, Select, Setting, TextArea, Toggle, copyText, useAction, useResource } from "./admin-ui";

const BLOCKED: Record<string, string> = {
  own_role: "eigene Bot-Rolle", managed: "gehört einem anderen Bot", no_permission: "dem Bot fehlt „Rollen verwalten“",
};

export function ServersPanel({ currentUserId, serverId }: { currentUserId?: string; serverId?: string }) {
  const router = useRouter();
  const load = useCallback(async (): Promise<ServerRow[]> => serverId ? [await api.getServer(serverId)] : (await api.getServers()).servers || [], [serverId]);
  const resource = useResource(load);
  const { busy, run } = useAction();
  const [invites, setInvites] = useState<Record<string, string>>({});
  const [leaveTarget, setLeaveTarget] = useState<ServerRow | null>(null);
  const [roleTarget, setRoleTarget] = useState<ServerRow | null>(null);
  useEffect(() => { setLeaveTarget(null); setRoleTarget(null); }, [serverId]);

  const copyInvite = (server: ServerRow) => run(`invite-${server.id}`, async () => {
    const { invite } = await api.createServerInvite(server.id, false);
    // Der Link bleibt sichtbar, auch wenn der Browser das Kopieren verbietet.
    setInvites((old) => ({ ...old, [server.id]: invite }));
    await copyText(invite, "Einladung kopiert.");
  });
  const install = () => run("install", async () => { await copyText((await api.getInstallLink(8)).url, "Bot-Einladung kopiert."); });

  return (
    <>
      {!serverId && <DashboardReloadAction onReload={() => void resource.reload()} busy={resource.busy} label="Serverliste aktualisieren" />}
      {serverId && !resource.data && <>
        <Link className="adm-back" href="/dashboard/admin#servers"><ArrowLeft size={16} aria-hidden="true" />Alle Server</Link>
        <h1 id="admin-tab-title" className="sr-only">Serverinformationen</h1>
      </>}
      <Loaded resource={resource} rows={8} figures={serverId ? 4 : 0}>{(servers) => serverId
        ? <ServerDetail server={servers[0]} busy={busy} reloading={resource.busy} invite={invites[servers[0].id]} onInvite={() => void copyInvite(servers[0])}
          onRole={() => setRoleTarget(servers[0])} onLeave={() => setLeaveTarget(servers[0])} onReload={() => void resource.reload()} />
        : <ServerDirectory servers={servers} busy={busy} userId={currentUserId} invites={invites} onInvite={(server) => void copyInvite(server)} onRole={setRoleTarget} onInstall={() => void install()} />}</Loaded>
      {leaveTarget && <LeaveDialog key={leaveTarget.id} leaveTarget={leaveTarget} onClose={() => setLeaveTarget(null)} onLeft={() => {
        setLeaveTarget(null);
        if (serverId) router.replace("/dashboard/admin#servers"); else void resource.reload();
      }} />}
      {roleTarget && <RoleDialog key={roleTarget.id} roleTarget={roleTarget} currentUserId={currentUserId} onClose={() => setRoleTarget(null)} onChanged={() => void resource.reload()} />}
    </>
  );
}

function LeaveDialog({ leaveTarget, onClose, onLeft }: { leaveTarget: ServerRow; onClose: () => void; onLeft: () => void }) {
  const confirm = useDashboardConfirmation();
  const { busy, run } = useAction();
  const [leaveConfirm, setLeaveConfirm] = useState("");
  const [leaveReason, setLeaveReason] = useState("");
  const [leaveMessage, setLeaveMessage] = useState("");
  const [leaveBlacklist, setLeaveBlacklist] = useState(false);
  const matches = leaveConfirm.trim().toLowerCase() === leaveTarget.name.trim().toLowerCase();
  const closeLeaveDialog = async () => {
    if (busy) return;
    if ((leaveReason.trim() || leaveMessage.trim() || leaveConfirm.trim()) && !await confirm({ title: "Eingaben verwerfen?", message: "Die Eingaben für diesen Server gehen verloren.", confirmLabel: "Verwerfen", destructive: true })) return;
    setLeaveConfirm(""); setLeaveReason(""); setLeaveMessage(""); setLeaveBlacklist(false);
    onClose();
  };
  const submitLeave = async () => {
    if (!matches) return;
    if (await run("leave", () => api.leaveServer(leaveTarget.id, {
      confirm_name: leaveConfirm.trim(), reason: leaveReason.trim(), message: leaveMessage.trim(), blacklist: leaveBlacklist,
    }), (data) => `Der Bot hat ${data.name} verlassen.`)) onLeft();
  };
  return (
    <Dialog title={<>Server verlassen: <span data-no-translate>{leaveTarget.name}</span></>} busy={Boolean(busy)} onClose={() => void closeLeaveDialog()}
      description={`Der Bot verlässt einen Server mit ${number(leaveTarget.member_count)} Mitgliedern. Die Einstellungen bleiben für eine neue Einladung gespeichert.`}
      footer={<><Button disabled={Boolean(busy)} onClick={() => void closeLeaveDialog()}>Abbrechen</Button><Button tone="danger" busy={Boolean(busy)} disabled={!matches} onClick={() => void submitLeave()}>Jetzt verlassen</Button></>}>
      <div className="adm-form">
        <Field label="Servernamen zur Bestätigung eingeben"><Input data-initial-focus value={leaveConfirm} placeholder={leaveTarget.name} autoComplete="off" onChange={(event) => setLeaveConfirm(event.target.value)} /></Field>
        <Field label="Abschiedsnachricht" optional hint="Geht vor dem Verlassen in den Systemkanal des Servers."><TextArea rows={3} value={leaveMessage} onChange={(event) => setLeaveMessage(event.target.value)} /></Field>
        <Field label="Grund für das Protokoll" optional><Input value={leaveReason} onChange={(event) => setLeaveReason(event.target.value)} /></Field>
        <Setting title="Server zusätzlich sperren" hint="Der Bot lässt sich dort nicht erneut einladen."><Toggle label="Server zusätzlich sperren" checked={leaveBlacklist} onChange={setLeaveBlacklist} /></Setting>
      </div>
    </Dialog>
  );
}

type MemberRole = { id: string; name: string; color: string; managed?: boolean };

function RoleDialog({ roleTarget, currentUserId, onClose, onChanged }: { roleTarget: ServerRow; currentUserId?: string; onClose: () => void; onChanged: () => void }) {
  const confirm = useDashboardConfirmation();
  const { busy, run } = useAction();
  const load = useCallback(async () => {
    const data = await api.getServerRoles(roleTarget.id);
    return { roles: (data.roles || []) as Array<AdminServerRole & { blocked_reason?: string }>, advice: String(data.advice || "") };
  }, [roleTarget.id]);
  const resource = useResource(load);
  const [roleUserId, setRoleUserId] = useState(currentUserId || "");
  const [roleId, setRoleId] = useState("");
  const [roleMode, setRoleMode] = useState<"existing" | "new">("existing");
  const [newRoleName, setNewRoleName] = useState("");
  const [newRoleAdmin, setNewRoleAdmin] = useState(false);
  const [member, setMember] = useState<{ state: "idle" | "loading" | "present" | "missing" | "error"; roles: MemberRole[] }>({ state: "idle", roles: [] });
  const [check, setCheck] = useState(0);
  const uid = roleUserId.trim();
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    setMember({ state: "idle", roles: [] });
    if (!validDiscordId(uid)) return;
    let active = true;
    setMember({ state: "loading", roles: [] });
    const timer = window.setTimeout(() => {
      api.getServerMember(roleTarget.id, uid)
        .then((answer) => { if (active) setMember({ state: answer.in_guild ? "present" : "missing", roles: answer.in_guild ? answer.roles || [] : [] }); })
        .catch(() => { if (active) setMember({ state: "error", roles: [] }); });
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [roleTarget.id, uid, check]);

  const roles = useMemo(() => resource.data?.roles || [], [resource.data]);
  const selectedRole = roles.find((role) => String(role.id) === roleId);
  const ready = validDiscordId(uid) && (roleMode === "existing" ? Boolean(selectedRole?.assignable) : Boolean(newRoleName.trim()));
  const closeRoleDialog = async () => {
    if (busy) return;
    if (newRoleName.trim() && !await confirm({ title: "Eingaben verwerfen?", message: "Der eingetippte Rollenname geht verloren.", confirmLabel: "Verwerfen", destructive: true })) return;
    setNewRoleName(""); setNewRoleAdmin(false);
    onClose();
  };
  const refresh = () => { if (!alive.current) return; setCheck((value) => value + 1); void resource.reload(); onChanged(); };
  const grantRole = async () => {
    if (await run("role", () => api.grantServerRole(roleTarget.id, uid, roleMode === "existing" ? { role_id: roleId } : { role_name: newRoleName.trim(), administrator: newRoleAdmin }),
      (data) => data.result || "Rolle vergeben.")) { setNewRoleName(""); setNewRoleAdmin(false); setRoleId(""); refresh(); }
  };
  const takeRole = async (role: MemberRole) => {
    if (!await confirm({ title: "Rolle entfernen?", message: `${role.name} wird der Person ${uid} auf ${roleTarget.name} entzogen.`, confirmLabel: "Entfernen", destructive: true })) return;
    if (await run(`take-${role.id}`, () => api.revokeServerRole(roleTarget.id, uid, role.id), (data) => data.result || "Rolle entfernt.")) refresh();
  };

  return (
    <Dialog title={<>Rolle vergeben: <span data-no-translate>{roleTarget.name}</span></>} busy={Boolean(busy)} onClose={() => void closeRoleDialog()}
      footer={<><Button disabled={Boolean(busy)} onClick={() => void closeRoleDialog()}>Schließen</Button><Button tone="primary" busy={busy === "role"} disabled={!ready || Boolean(busy)} onClick={() => void grantRole()}>Rolle vergeben</Button></>}>
      <div className="adm-form">
        <div className="adm-input-row" style={{ alignItems: "flex-end" }}>
          <Field className="adm-grow" label="Nutzer-ID" error={uid && !validDiscordId(uid) && "Eine Nutzer-ID hat 15 bis 22 Ziffern."}><Input inputMode="numeric" autoComplete="off" value={roleUserId} disabled={Boolean(busy)} onChange={(event) => setRoleUserId(event.target.value.replace(/\D/g, ""))} /></Field>
          {currentUserId && uid !== currentUserId && <Button disabled={Boolean(busy)} onClick={() => setRoleUserId(currentUserId)}>Ich</Button>}
        </div>
        {member.state === "loading" && <p role="status" className="adm-muted">Mitglied wird geprüft …</p>}
        {(member.state === "missing" || member.state === "error") && <Notice tone="warn" actions={<Button onClick={() => setCheck((value) => value + 1)}>Erneut prüfen</Button>}>
          {member.state === "error" ? "Die Mitgliedschaft ließ sich nicht prüfen." : "Diese Person ist laut Bot nicht auf dem Server. Eine Rolle kann nur ein Mitglied bekommen."}</Notice>}
        {member.state === "present" && <div className="adm-field"><b>Vorhandene Rollen</b>
          {member.roles.length ? <div className="adm-pick">{member.roles.map((role) => (
            <button key={role.id} type="button" disabled={Boolean(busy) || role.managed} onClick={() => void takeRole(role)} aria-label={role.managed ? `${role.name}, von Discord verwaltet` : `${role.name} entfernen`} data-tip={role.managed ? "Verwaltete Rollen lassen sich nicht entfernen" : "Rolle entfernen"}>
              <i className="adm-swatch" style={{ background: role.color }} /><span data-no-translate>{role.name}</span>{!role.managed && <X size={14} aria-hidden="true" />}
            </button>))}</div> : <p>Keine</p>}
        </div>}
        <Segmented label="Art der Rolle" value={roleMode} onChange={setRoleMode} options={[{ value: "existing", label: "Vorhandene Rolle" }, { value: "new", label: "Neue Rolle" }]} />
        {roleMode === "existing" ? <Loaded resource={resource} rows={1}>{({ advice }) => <>
          <Field label="Rolle" hint={selectedRole && !selectedRole.assignable ? selectedRole.hint : advice || (!roleTarget.permissions.administrator ? "Der Bot vergibt nur Rollen unterhalb seiner eigenen höchsten Rolle." : undefined)}>
            <Select literal value={roleId} onChange={setRoleId} disabled={Boolean(busy)} placeholder={roles.some((role) => role.assignable) ? "Rolle auswählen" : "Zurzeit keine Rolle vergebbar"}
              options={roles.map((role) => ({ value: String(role.id), disabled: !role.assignable, label: role.assignable ? `${role.name}${role.administrator ? " (Administrator)" : ""}` : `${role.name} — ${BLOCKED[role.blocked_reason || ""] || "über der Bot-Rolle"}` }))} />
          </Field></>}</Loaded> : <>
          <Field label="Name der neuen Rolle"><Input value={newRoleName} maxLength={100} placeholder="Zum Beispiel: Bot-Team" disabled={Boolean(busy)} onChange={(event) => setNewRoleName(event.target.value)} /></Field>
          <Setting title="Administratorrechte" hint="Volle Kontrolle über den Server. Der Bot braucht dafür selbst Administratorrechte."><Toggle label="Administratorrechte" checked={newRoleAdmin} disabled={Boolean(busy)} onChange={setNewRoleAdmin} /></Setting>
        </>}
      </div>
    </Dialog>
  );
}
