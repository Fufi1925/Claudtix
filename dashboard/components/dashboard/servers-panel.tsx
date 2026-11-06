"use client";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";

import { DashboardReloadAction } from "@/components/dashboard/dashboard-page-header";

/**
 * Every server the bot is in, from above.
 *
 * The per-guild pages configure one server; this is the fleet view: copy an
 * invite, see who owns it, spot the servers where the bot is missing
 * permissions, hand yourself a role, or make the bot leave.
 */

import { localizedConfirm } from "@/lib/i18n/browser-language";
import React, {
  useEffect,
  useMemo,
  useState,
  useCallback,
  useRef,
} from "react";
import {
  AlertTriangle,
  DoorOpen,
  Loader2,
  ShieldAlert,
  UserPlus,
  X,
} from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useRouter } from "next/navigation";
import { ServerDirectory } from "./server-directory";
import { ServerDetail } from "./server-detail";
import { FleetDialog } from "./fleet-dialog";
import { type AdminServer as ServerRow } from "@/lib/admin-servers";
import { Select } from "@/components/ui/select";

export function ServersPanel({
  currentUserId,
  serverId,
}: {
  currentUserId?: string;
  serverId?: string;
}) {
  const router = useRouter();
  const loadRevision = useRef(0);
  const roleRevision = useRef(0);
  const [servers, setServers] = useState<ServerRow[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [invites, setInvites] = useState<Record<string, string>>({});

  // Leave dialog
  const [leaveTarget, setLeaveTarget] = useState<ServerRow | null>(null);
  const [leaveConfirm, setLeaveConfirm] = useState("");
  const [leaveReason, setLeaveReason] = useState("");
  const [leaveMessage, setLeaveMessage] = useState("");
  const [leaveBlacklist, setLeaveBlacklist] = useState(false);

  // Role dialog
  const [roleTarget, setRoleTarget] = useState<ServerRow | null>(null);
  const [roleList, setRoleList] = useState<any[]>([]);
  const [roleLoading, setRoleLoading] = useState(false);
  const [roleUserId, setRoleUserId] = useState("");
  const [roleId, setRoleId] = useState("");
  const [roleMode, setRoleMode] = useState<"existing" | "new">("existing");
  const [newRoleName, setNewRoleName] = useState("");
  const [newRoleAdmin, setNewRoleAdmin] = useState(false);

  /**
   * Close the "leave server" dialog, but not over a typed-out reason.
   *
   * Cancel and the X threw away the reason and the goodbye message
   * without a word -- and left them filled in, so opening the dialog
   * for a different server showed the previous server's text as though
   * it belonged there. Both are fixed here: ask, then clear.
   *
   * A modal has nowhere to put a sticky bar and no page left to scroll
   * one into view, so a confirm() is the right tool in this one spot.
   */
  const closeLeaveDialog = () => {
    if (busy === "leave") return;
    const typed =
      leaveReason.trim() || leaveMessage.trim() || leaveConfirm.trim();
    if (typed && !localizedConfirm("Die Eingaben für diesen Server verwerfen?"))
      return;
    setLeaveTarget(null);
    setLeaveConfirm("");
    setLeaveReason("");
    setLeaveMessage("");
    setLeaveBlacklist(false);
  };

  /** Same for the role dialog. */
  const closeRoleDialog = () => {
    if (busy === "role") return;
    if (
      newRoleName.trim() &&
      !localizedConfirm("Den eingetippten Rollennamen verwerfen?")
    ) {
      return;
    }
    ++roleRevision.current;
    setRoleLoading(false);
    setRoleTarget(null);
    setNewRoleName("");
    setNewRoleAdmin(false);
  };
  const [memberRoles, setMemberRoles] = useState<any[] | null>(null);
  const [memberRevision, setMemberRevision] = useState(0);
  const [memberState, setMemberState] = useState<
    "idle" | "loading" | "present" | "unconfirmed" | "error"
  >("idle");
  // Why roles cannot be handed out here, straight from the bot.
  const [roleAdvice, setRoleAdvice] = useState("");

  const selectedRole = useMemo(
    () => roleList.find((r: any) => String(r.id) === String(roleId)) || null,
    [roleList, roleId],
  );

  const load = useCallback(
    async (silent = false) => {
      const revision = ++loadRevision.current;
      if (!silent) setLoading(true);
      setError("");
      try {
        const data = serverId
          ? await api.getServer(serverId)
          : await api.getServers();
        if (loadRevision.current !== revision) return;
        setServers(serverId ? [data] : data.servers || []);
      } catch (err: any) {
        if (loadRevision.current === revision)
          setError(err?.message || "Server konnten nicht geladen werden.");
      } finally {
        if (loadRevision.current === revision) setLoading(false);
      }
    },
    [serverId],
  );
  useEffect(() => {
    setServers([]);
    setRoleTarget(null);
    setLeaveTarget(null);
    ++roleRevision.current;
    void load();
    return () => {
      ++loadRevision.current;
      ++roleRevision.current;
    };
  }, [load]);
  useEffect(() => {
    if (!roleTarget) return;
    setMemberRoles(null);
    setMemberState("idle");
    const uid = roleUserId.trim();
    if (!/^\d{15,20}$/.test(uid)) return;
    setMemberState("loading");
    let active = true;
    const timer = setTimeout(() => {
      api
        .getServerMember(roleTarget.id, uid)
        .then((member) => {
          if (!active) return;
          setMemberRoles(member.in_guild ? member.roles : null);
          setMemberState(member.in_guild ? "present" : "unconfirmed");
        })
        .catch(() => {
          if (active) setMemberState("error");
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [roleTarget, roleUserId, memberRevision]);

  const copyInvite = async (server: ServerRow, forceNew = false) => {
    if (busy) return;
    setBusy(`invite-${server.id}`);
    try {
      const data = await api.createServerInvite(server.id, forceNew);
      setInvites((prev) => ({ ...prev, [server.id]: data.invite }));

      // navigator.clipboard needs a secure context; fall back to a text area.
      let copied = false;
      try {
        await navigator.clipboard.writeText(data.invite);
        copied = true;
      } catch {
        const field = document.createElement("textarea");
        field.value = data.invite;
        field.style.position = "fixed";
        field.style.opacity = "0";
        document.body.appendChild(field);
        field.select();
        try {
          copied = document.execCommand("copy");
        } catch {
          copied = false;
        }
        document.body.removeChild(field);
      }

      toast.success(
        copied ? "Einladung wurde kopiert." : `Invite: ${data.invite}`,
      );
    } catch (err: any) {
      toast.error(err?.message || "Einladung konnte nicht erstellt werden.");
    } finally {
      setBusy("");
    }
  };

  const openRoleDialog = async (server: ServerRow) => {
    if (busy) return;
    const revision = ++roleRevision.current;
    setRoleTarget(server);
    setRoleLoading(true);
    setRoleAdvice("");
    setRoleUserId(currentUserId || "");
    setRoleId("");
    setRoleMode("existing");
    setNewRoleName("");
    setNewRoleAdmin(false);
    setMemberRoles(null);
    setRoleList([]);
    try {
      const data = await api.getServerRoles(server.id);
      if (roleRevision.current !== revision) return;
      setRoleList(data.roles || []);
      setRoleAdvice(data.advice || "");
    } catch (err: any) {
      if (roleRevision.current === revision)
        setRoleAdvice(err?.message || "Rollen konnten nicht geladen werden.");
    } finally {
      if (roleRevision.current === revision) setRoleLoading(false);
    }
  };

  const grantRole = async () => {
    if (!roleTarget || busy || roleLoading) return;
    const uid = roleUserId.trim();
    if (!/^\d{15,20}$/.test(uid))
      return toast.error("Bitte gib eine gültige Discord-Nutzer-ID ein.");
    if (roleMode === "existing" && !roleId)
      return toast.error("Bitte wähle eine Rolle aus.");
    if (roleMode === "existing" && selectedRole && !selectedRole.assignable) {
      return toast.error(
        selectedRole.hint || "Der Bot kann diese Rolle nicht vergeben.",
      );
    }
    if (roleMode === "new" && !newRoleName.trim())
      return toast.error("Bitte gib einen Rollennamen ein.");

    setBusy("role");
    try {
      const data = await api.grantServerRole(
        roleTarget.id,
        uid,
        roleMode === "existing"
          ? { role_id: roleId }
          : { role_name: newRoleName.trim(), administrator: newRoleAdmin },
      );
      toast.success(data.result || "Rolle wurde vergeben.");
      const member = await api.getServerMember(roleTarget.id, uid);
      setMemberRoles(member.in_guild ? member.roles : null);
      setMemberState(member.in_guild ? "present" : "unconfirmed");
      const roles = await api.getServerRoles(roleTarget.id);
      setRoleList(roles.roles || []);
      setRoleAdvice(roles.advice || "");
      void load(true);
    } catch (err: any) {
      toast.error(err?.message || "Rolle konnte nicht vergeben werden.");
    } finally {
      setBusy("");
    }
  };

  const takeRole = async (rid: string) => {
    if (!roleTarget || busy || roleLoading) return;
    setBusy("role");
    try {
      const data = await api.revokeServerRole(
        roleTarget.id,
        roleUserId.trim(),
        rid,
      );
      toast.success(data.result || "Rolle wurde entfernt.");
      const member = await api.getServerMember(
        roleTarget.id,
        roleUserId.trim(),
      );
      setMemberRoles(member.in_guild ? member.roles : null);
      setMemberState(member.in_guild ? "present" : "unconfirmed");
      void load(true);
    } catch (err: any) {
      toast.error(err?.message || "Rolle konnte nicht entfernt werden.");
    } finally {
      setBusy("");
    }
  };

  const submitLeave = async () => {
    if (!leaveTarget || busy) return;
    if (leaveConfirm.trim().toLowerCase() !== leaveTarget.name.toLowerCase()) {
      return toast.error("Der Servername stimmt nicht überein.");
    }
    setBusy("leave");
    try {
      const data = await api.leaveServer(leaveTarget.id, {
        confirm_name: leaveConfirm.trim(),
        reason: leaveReason.trim(),
        message: leaveMessage.trim(),
        blacklist: leaveBlacklist,
      });
      toast.success(`Der Bot hat ${data.name} verlassen.`);
      setLeaveTarget(null);
      setLeaveConfirm("");
      setLeaveReason("");
      setLeaveMessage("");
      setLeaveBlacklist(false);
      if (serverId) router.replace("/dashboard/admin#servers");
      else await load(true);
    } catch (err: any) {
      toast.error(err?.message || "Der Server konnte nicht verlassen werden.");
    } finally {
      setBusy("");
    }
  };

  const copyInstallLink = async () => {
    if (busy) return;
    setBusy("install");
    try {
      const data = await api.getInstallLink(8);
      await navigator.clipboard.writeText(data.url);
      toast.success("Bot-Einladungslink wurde kopiert.");
    } catch (err: any) {
      toast.error(
        err?.message || "Einladungslink konnte nicht erstellt werden.",
      );
    } finally {
      setBusy("");
    }
  };

  const server = servers[0];
  return (
    <div className="ct-fleet-workspace">
      <DashboardReloadAction onReload={() => void load()} busy={false} label="Serverliste aktualisieren" />

      {serverId ? (
        loading || error || !server ? (
          <div className="ct-fleet-detail">
            <Link className="ct-fleet-back" href="/dashboard/admin#servers">
              Zurück zu allen Servern
            </Link>
            <div className="cloudtix-admin-tab-title">
              <h1 id="admin-tab-title">Serverinformationen</h1>
            </div>
            <div className="ct-fleet-empty" role={error ? "alert" : "status"}>
              {error ? (
                <>
                  <p>{error}</p>
                  <button type="button" onClick={() => load()}>
                    Erneut versuchen
                  </button>
                </>
              ) : (
                <>
                  <Loader2 size={24} className="animate-spin" />
                  <p>Server wird geladen …</p>
                </>
              )}
            </div>
          </div>
        ) : (
          <ServerDetail
            server={server}
            busy={busy}
            invite={invites[server.id]}
            onInvite={() => copyInvite(server)}
            onRole={() => openRoleDialog(server)}
            onReload={() => load()}
            onLeave={() => {
              setLeaveTarget(server);
              setLeaveConfirm("");
              setLeaveReason("");
              setLeaveMessage("");
              setLeaveBlacklist(false);
            }}
          />
        )
      ) : (
        <ServerDirectory
          servers={servers}
          loading={loading}
          error={error}
          busy={busy}
          userId={currentUserId}
          invites={invites}
          onInvite={copyInvite}
          onRole={openRoleDialog}
          onReload={() => load()}
          onInstall={copyInstallLink}
        />
      )}

      {/* Leave dialog */}
      {leaveTarget && (
        <FleetDialog onClose={closeLeaveDialog} labelledBy="server-leave-title">
          <div className="w-full max-w-lg mx-auto my-8 cloudtix-admin-card bg-[#151515] border border-slate-800 rounded-3xl overflow-hidden">
            <div className="p-6 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-2xl bg-rose-500/15 border border-rose-500/25 flex items-center justify-center">
                  <DoorOpen className="h-5 w-5 text-rose-400" />
                </div>
                <div>
                  <h3 id="server-leave-title" className="font-black text-white">
                    Server verlassen
                  </h3>
                  <p className="text-xs text-slate-500 truncate max-w-[240px]">
                    {leaveTarget.name}
                  </p>
                </div>
              </div>
              <button
                onClick={closeLeaveDialog}
                disabled={busy === "leave"}
                aria-label="Dialog schließen"
                className="text-slate-500 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="flex gap-3 p-4 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-sm text-rose-200/90">
                <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                Der Bot verlässt einen Server mit{" "}
                {leaveTarget.member_count.toLocaleString()} Mitgliedern. Die
                Einstellungen bleiben gespeichert und sind bei einer erneuten
                Einladung wieder verfügbar.
              </div>

              <label className="block space-y-2">
                <span className="text-xs font-black uppercase tracking-widest text-slate-500">
                  Servernamen zur Bestätigung eingeben
                </span>
                <input
                  value={leaveConfirm}
                  onChange={(e) => setLeaveConfirm(e.target.value)}
                  placeholder={leaveTarget.name}
                  className="w-full cloudtix-admin-field bg-[#0f0f0f] border border-slate-800 rounded-2xl px-4 py-3 text-sm text-white focus:outline-none focus:ring-1 focus:ring-rose-500/40"
                />
              </label>

              <label className="block space-y-2">
                <span className="text-xs font-black uppercase tracking-widest text-slate-500">
                  Abschiedsnachricht (optional)
                </span>
                <textarea
                  value={leaveMessage}
                  onChange={(e) => setLeaveMessage(e.target.value)}
                  placeholder="Wird vor dem Verlassen in den Systemkanal gesendet"
                  className="w-full h-20 cloudtix-admin-field bg-[#0f0f0f] border border-slate-800 rounded-2xl px-4 py-3 text-sm text-white focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </label>

              <label className="block space-y-2">
                <span className="text-xs font-black uppercase tracking-widest text-slate-500">
                  Grund für das Protokoll
                </span>
                <input
                  value={leaveReason}
                  onChange={(e) => setLeaveReason(e.target.value)}
                  className="w-full cloudtix-admin-field bg-[#0f0f0f] border border-slate-800 rounded-2xl px-4 py-3 text-sm text-white focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </label>

              <label className="flex items-center gap-3 text-sm text-slate-300 cursor-pointer">
                <DashboardToggle
                  checked={leaveBlacklist}
                  onChange={(e) => setLeaveBlacklist(e.target.checked)}
                  className="h-4 w-4 rounded accent-primary"
                />
                Server sperren, damit der Bot nicht erneut eingeladen werden
                kann
              </label>
            </div>

            <div className="p-6 border-t border-slate-800 flex gap-3">
              <button
                onClick={closeLeaveDialog}
                disabled={busy === "leave"}
                className="flex-1 py-3 rounded-2xl cloudtix-admin-field bg-[#0f0f0f] border border-slate-800 text-sm font-bold text-slate-300 hover:bg-white/[0.06]"
              >
                Abbrechen
              </button>
              <button
                onClick={submitLeave}
                disabled={
                  busy === "leave" ||
                  leaveConfirm.trim().toLowerCase() !==
                    leaveTarget.name.toLowerCase()
                }
                className="flex-1 py-3 rounded-2xl bg-rose-500/90 hover:bg-rose-500 text-sm font-black uppercase tracking-widest disabled:opacity-30"
              >
                {busy === "leave" ? (
                  <Loader2 className="h-4 w-4 inline animate-spin" />
                ) : (
                  "Jetzt verlassen"
                )}
              </button>
            </div>
          </div>
        </FleetDialog>
      )}

      {/* Role dialog */}
      {roleTarget && (
        <FleetDialog onClose={closeRoleDialog} labelledBy="server-role-title">
          <div className="w-full max-w-xl mx-auto my-8 cloudtix-admin-card bg-[#151515] border border-slate-800 rounded-3xl overflow-hidden">
            <div className="p-6 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-2xl bg-primary/15 border border-primary/25 flex items-center justify-center">
                  <UserPlus className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <h3 id="server-role-title" className="font-black text-white">
                    Rolle vergeben
                  </h3>
                  <p className="text-xs text-slate-500 truncate max-w-[240px]">
                    {roleTarget.name}
                  </p>
                </div>
              </div>
              <button
                onClick={closeRoleDialog}
                disabled={busy === "role"}
                aria-label="Dialog schließen"
                className="text-slate-500 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <label className="block space-y-2">
                <span className="text-xs font-black uppercase tracking-widest text-slate-500">
                  Nutzer-ID
                </span>
                <div className="flex gap-2">
                  <input
                    disabled={Boolean(busy)}
                    value={roleUserId}
                    onChange={(e) => {
                      setRoleUserId(e.target.value);
                      setMemberRoles(null);
                    }}
                    placeholder="Discord-Nutzer-ID"
                    className="flex-1 cloudtix-admin-field bg-[#0f0f0f] border border-slate-800 rounded-2xl px-4 py-3 text-sm text-white focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                  {currentUserId && (
                    <button
                      disabled={Boolean(busy)}
                      onClick={() => {
                        setRoleUserId(currentUserId);
                        setMemberRoles(null);
                        setMemberRevision((value) => value + 1);
                      }}
                      className="px-4 rounded-2xl cloudtix-admin-field bg-[#0f0f0f] border border-slate-800 text-xs font-bold text-slate-300 hover:bg-white/[0.06] whitespace-nowrap"
                    >
                      Ich
                    </button>
                  )}
                </div>
              </label>

              {roleLoading && (
                <p role="status" className="text-sm text-slate-400">
                  Rollen werden geladen …
                </p>
              )}
              {memberState === "loading" && (
                <p role="status" className="text-sm text-slate-400">
                  Servermitglied wird geprüft …
                </p>
              )}
              {(memberState === "unconfirmed" || memberState === "error") && (
                <div className="space-y-2 text-sm text-slate-400" role="status">
                  <p>
                    {memberState === "error"
                      ? "Die Mitgliedschaft konnte nicht geprüft werden."
                      : "Diese Person wird aktuell nicht als Servermitglied gemeldet. Zum Vergeben einer Rolle muss sie dem Server beigetreten sein."}
                  </p>
                  <button
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={() => setMemberRevision((value) => value + 1)}
                    className="underline underline-offset-4"
                  >
                    Erneut prüfen
                  </button>
                </div>
              )}
              {memberRoles !== null && (
                <div className="space-y-2">
                  <span className="text-xs font-black uppercase tracking-widest text-slate-500">
                    Vorhandene Rollen dieser Person
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {memberRoles.length === 0 && (
                      <span className="text-sm text-slate-500">Keine</span>
                    )}
                    {memberRoles.map((role: any) => (
                      <button
                        key={role.id}
                        onClick={() => takeRole(role.id)}
                        disabled={Boolean(busy) || roleLoading || role.managed}
                        title={
                          role.managed
                            ? "Verwaltete Rollen können nicht entfernt werden"
                            : "Zum Entfernen anklicken"
                        }
                        className="group px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 disabled:opacity-40"
                        style={{
                          color: role.color,
                          borderColor: `${role.color}40`,
                          backgroundColor: `${role.color}14`,
                        }}
                      >
                        {role.name}
                        {!role.managed && (
                          <X className="h-3 w-3 opacity-50 group-hover:opacity-100" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex gap-2 p-1.5 cloudtix-admin-field bg-[#0f0f0f] border border-slate-800 rounded-2xl">
                {(["existing", "new"] as const).map((mode) => (
                  <button
                    key={mode}
                    disabled={Boolean(busy)}
                    onClick={() => setRoleMode(mode)}
                    className={cn(
                      "flex-1 py-2.5 rounded-xl text-sm font-semibold transition-all",
                      roleMode === mode
                        ? "bg-primary text-white"
                        : "text-slate-400 hover:text-white",
                    )}
                  >
                    {mode === "existing"
                      ? "Vorhandene Rolle"
                      : "Neue erstellen"}
                  </button>
                ))}
              </div>

              {roleMode === "existing" ? (
                <label className="block space-y-2">
                  <span className="text-xs font-black uppercase tracking-widest text-slate-500">
                    Rolle
                  </span>
                  <Select
                    disabled={Boolean(busy) || roleLoading}
                    value={roleId}
                    onValueChange={setRoleId}
                    placeholder={
                      roleList.some((r: any) => r.assignable)
                        ? "Rolle auswählen"
                        : "Aktuell kann keine Rolle vergeben werden"
                    }
                    options={roleList.map((r: any) => ({
                      value: r.id,
                      label: r.assignable
                        ? `${r.name}${r.administrator ? " (Admin)" : ""}`
                        : `${r.name} — ${
                            r.blocked_reason === "own_role"
                              ? "eigene Bot-Rolle"
                              : r.blocked_reason === "managed"
                                ? "Bot-/Integrationsrolle"
                                : r.blocked_reason === "no_permission"
                                  ? "dem Bot fehlt Rollen verwalten"
                                  : "über der Bot-Rolle"
                          }`,
                    }))}
                  />

                  {/* The old build hid unusable roles and just said "99 hidden",
                      which gave no clue what to actually do about it. */}
                  {selectedRole && !selectedRole.assignable && (
                    <div className="flex gap-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200/90">
                      <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                      <span>{selectedRole.hint}</span>
                    </div>
                  )}

                  {roleAdvice && !selectedRole && (
                    <div className="flex gap-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200/90">
                      <ShieldAlert className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                      <span>{roleAdvice}</span>
                    </div>
                  )}
                </label>
              ) : (
                <div className="space-y-4">
                  <label className="block space-y-2">
                    <span className="text-xs font-black uppercase tracking-widest text-slate-500">
                      Neuer Rollenname
                    </span>
                    <input
                      disabled={Boolean(busy)}
                      value={newRoleName}
                      onChange={(e) => setNewRoleName(e.target.value)}
                      placeholder="z. B. Bot-Team"
                      className="w-full cloudtix-admin-field bg-[#0f0f0f] border border-slate-800 rounded-2xl px-4 py-3 text-sm text-white focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </label>
                  <label className="flex items-center gap-3 text-sm text-slate-300 cursor-pointer">
                    <DashboardToggle
                      disabled={Boolean(busy)}
                      checked={newRoleAdmin}
                      onChange={(e) => setNewRoleAdmin(e.target.checked)}
                      className="h-4 w-4 rounded accent-primary"
                    />
                    Administrator-Berechtigung vergeben
                  </label>
                  {newRoleAdmin && (
                    <div className="flex gap-3 p-3 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200/90">
                      <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                      Administrator bedeutet vollständige Kontrolle über den
                      Server. Der Bot benötigt selbst Administrator, um diese
                      Rolle anzulegen.
                    </div>
                  )}
                </div>
              )}

              {!roleTarget.permissions.administrator && (
                <p className="text-[11px] text-slate-500">
                  Der Bot kann nur Rollen unter seiner höchsten Rolle vergeben.
                  Fehlt eine Rolle, verschiebe die Bot-Rolle in Discord weiter
                  nach oben.
                </p>
              )}
            </div>

            <div className="p-6 border-t border-slate-800 flex gap-3">
              <button
                onClick={closeRoleDialog}
                disabled={busy === "role"}
                className="flex-1 py-3 rounded-2xl cloudtix-admin-field bg-[#0f0f0f] border border-slate-800 text-sm font-bold text-slate-300 hover:bg-white/[0.06]"
              >
                Schließen
              </button>
              <button
                onClick={grantRole}
                disabled={Boolean(busy) || roleLoading}
                className="flex-1 py-3 rounded-2xl bg-primary text-sm font-semibold hover:brightness-110 disabled:opacity-40"
              >
                {busy === "role" ? (
                  <Loader2 className="h-4 w-4 inline animate-spin" />
                ) : (
                  "Rolle vergeben"
                )}
              </button>
            </div>
          </div>
        </FleetDialog>
      )}
    </div>
  );
}
