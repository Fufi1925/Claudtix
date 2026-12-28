"use client";

/**
 * Eingriffe auf einem einzelnen Server: Mitglieder, Kanäle, Server, Scans.
 *
 * Die vier Reiter teilen sich Berechtigung und Ausführung, haben aber je
 * einen eigenen Aufbau. Zerstörende Eingriffe fragen immer nach und nennen
 * dabei Server und Ziel.
 */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity, AlertTriangle, Bot, Copy, Hash, Link as LinkIcon, Lock, MessageSquareX, Pencil,
  ScrollText, Shield, Timer, Trash2, Unlock, UserCog, Webhook,
} from "lucide-react";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { useDashboardConfirmation } from "./dashboard-confirmation";
import { DashboardPrimaryAction } from "./dashboard-page-header";
import type { AdminAccess } from "./admin-shell";
import { MemberField, validDiscordId } from "./admin-member-field";
import { Button, Empty, Field, Input, LoadError, Notice, Row, Rows, Section, Segmented, Select, Setting, Split, Stack, TextArea, useAction } from "./admin-ui";

/**
 * Welches Recht eine Aktion braucht. Dieselben Werte prüft
 * `app/api/bot/[...path]/route.ts` (`permissionFor`); diese Liste
 * entscheidet nur, was angezeigt wird.
 */
const AKTION_RECHT: Record<string, string> = {
  mute: "moderation.mute",
  unmute: "moderation.mute",
  kick: "moderation.kick",
  ban: "moderation.ban",
  purge: "moderation.purge",
  nickname: "members.manage",
  clear_nickname: "members.manage",
  add_role: "members.manage",
  remove_role: "members.manage",
  member_info: "members.view",
  create_role: "roles.manage",
  delete_role: "roles.manage",
  rename_role: "roles.manage",
  color_role: "roles.manage",
  toggle_role_hoist: "roles.manage",
  toggle_role_mentionable: "roles.manage",
  create_text_channel: "channels.manage",
  create_voice_channel: "channels.manage",
  create_category: "channels.manage",
  rename_channel: "channels.manage",
  delete_channel: "channels.manage",
  clone_channel: "channels.manage",
  lock_channel: "channels.manage",
  unlock_channel: "channels.manage",
  slowmode: "channels.manage",
  server_name: "server.manage",
  verification_level_low: "server.manage",
  verification_level_medium: "server.manage",
  default_notifications_mentions: "server.manage",
  default_notifications_all: "server.manage",
};

/** Alles, was mit `scan_`/`list_` anfängt, verlangt `security.scan`. */
function rechtFuer(action: string): string | null {
  if (AKTION_RECHT[action]) return AKTION_RECHT[action];
  if (
    action.startsWith("scan_") ||
    action.startsWith("list_") ||
    action === "audit_summary" ||
    action === "server_stats"
  ) {
    return "security.scan";
  }
  return null;
}

type MemberAction = "ban" | "kick" | "mute" | "unmute";
const memberActions: Array<{ action: MemberAction; label: string; desc: string }> = [
  { action: "mute", label: "Stummschalten", desc: "Das Mitglied kann für die gewählte Dauer nicht schreiben oder sprechen." },
  { action: "unmute", label: "Entstummen", desc: "Hebt eine laufende Stummschaltung sofort auf." },
  { action: "kick", label: "Kicken", desc: "Entfernt das Mitglied. Es kann mit einer Einladung zurückkommen." },
  { action: "ban", label: "Bannen", desc: "Entfernt das Mitglied und sperrt es dauerhaft aus." },
];

type Scan = { action: string; label: string; desc: string; icon: React.ElementType };
const scans: Scan[] = [
  { action: "scan_admin_roles", label: "Admin-Rollen prüfen", desc: "Rollen mit Administrator-Recht", icon: Shield },
  { action: "scan_dangerous_roles", label: "Riskante Rollen", desc: "Rollen, die Rollen, Kanäle oder Bans verwalten", icon: AlertTriangle },
  { action: "list_staff", label: "Team auflisten", desc: "Mitglieder mit Moderationsrechten", icon: UserCog },
  { action: "list_bots", label: "Bots auflisten", desc: "Alle Bots auf dem Server", icon: Bot },
  { action: "scan_public_channels", label: "Offene Kanäle", desc: "Textkanäle, die alle sehen", icon: Hash },
  { action: "scan_webhooks", label: "Webhooks prüfen", desc: "Webhooks der ersten 50 Textkanäle", icon: Webhook },
  { action: "scan_invites", label: "Einladungen prüfen", desc: "Alle gültigen Einladungslinks", icon: LinkIcon },
  { action: "audit_summary", label: "Protokoll-Auszug", desc: "Die letzten zehn Einträge aus Discord", icon: ScrollText },
  { action: "server_stats", label: "Server-Zahlen", desc: "Mitglieder, Rollen und Kanäle", icon: Activity },
];

const SLOWMODE = [["0", "Aus"], ["5", "5 Sekunden"], ["10", "10 Sekunden"], ["30", "30 Sekunden"], ["60", "1 Minute"], ["300", "5 Minuten"], ["900", "15 Minuten"], ["3600", "1 Stunde"], ["21600", "6 Stunden"]]
  .map(([value, label]) => ({ value, label }));
const DURATION = [["10", "10 Minuten"], ["60", "1 Stunde"], ["360", "6 Stunden"], ["1440", "1 Tag"], ["10080", "7 Tage"], ["40320", "28 Tage"]].map(([value, label]) => ({ value, label }));

export type ActionTab = "members" | "channels" | "server" | "scans";
type Guild = { id: string; name: string };
type Channel = { id: string; name: string };

export function AdminActions({ tab: activeTab, access, guilds, guildsLoaded, guildsFailed, onGuildsChanged }: {
  tab: ActionTab; access: AdminAccess; guilds: Guild[]; guildsLoaded: boolean; guildsFailed: boolean; onGuildsChanged: () => void;
}) {
  const confirm = useDashboardConfirmation();
  const { busy, run } = useAction();
  const [guildId, setGuildId] = useState("");
  const [channels, setChannels] = useState<Channel[]>([]);
  const [channelError, setChannelError] = useState(false);
  const [channelId, setChannelId] = useState("");
  // Der Grund steht dauerhaft im Discord-Protokoll des Servers.
  const [reason, setReason] = useState("Über das Dashboard");
  useEffect(() => { setGuildId((old) => guilds.some((guild) => String(guild.id) === old) ? old : String(guilds[0]?.id || "")); }, [guilds]);
  const guildName = guilds.find((guild) => String(guild.id) === guildId)?.name || guildId;

  const loadChannels = useCallback(async (target: string, current: () => boolean) => {
    try {
      const list = await api.getChannels(target);
      if (current()) { setChannels((list || []) as unknown as Channel[]); setChannelError(false); }
    } catch { if (current()) { setChannels([]); setChannelError(true); } }
  }, []);
  // Ein Kanal gehört zu genau einem Server: beim Wechsel verfällt die Auswahl.
  useEffect(() => {
    setChannels([]); setChannelId(""); setChannelError(false);
    if (!guildId || activeTab !== "channels") return;
    let active = true;
    void loadChannels(guildId, () => active);
    return () => { active = false; };
  }, [activeTab, guildId, loadChannels]);

  // Owner dürfen alles. Ohne geladene Rechte wird nichts angeboten.
  const darf = useCallback((action: string) => {
    if (!access) return false;
    if (access.is_owner) return true;
    const noetig = rechtFuer(action);
    return !noetig || access.permissions.includes(noetig);
  }, [access]);

  const execute = useCallback(async (action: string, label: string, fields: Record<string, unknown> = {}, ask?: { message: string; confirmLabel: string }) => {
    if (!guildId) { toast.error("Wähle zuerst einen Server."); return null; }
    if (ask && !await confirm({ title: `${label}?`, message: ask.message, confirmLabel: ask.confirmLabel, destructive: true })) return null;
    let result: any = null;
    const ok = await run(action, async () => {
      const payload = { guild_id: guildId, reason: reason.trim() || "Über das Dashboard", ...fields, action };
      result = memberActions.some((entry) => entry.action === action) ? await api.runAdminMemberAction(payload) : await api.runAdminQuickAction(payload);
      return result;
    }, (data) => data?.status === "queued" ? `Zur Freigabe eingereicht: ${label}` : action.startsWith("scan_") || action.startsWith("list_") || ["audit_summary", "server_stats"].includes(action) ? undefined : `${label}: erledigt.`);
    return ok ? result : null;
  }, [confirm, guildId, reason, run]);

  if (guildsFailed && !guilds.length) return <LoadError message="Die Serverliste ist gerade nicht erreichbar." onRetry={onGuildsChanged} />;
  if (guildsLoaded && !guilds.length) return <Section><Empty title="Kein Server verfügbar">Der Bot meldet gerade keinen Server, auf den du zugreifen kannst.</Empty></Section>;

  const server = <Field label="Server"><Select literal value={guildId} onChange={setGuildId} placeholder="Server wählen" options={guilds.map((guild) => ({ value: String(guild.id), label: guild.name }))} /></Field>;
  const reasonField = <Field label="Grund" hint="Steht im Discord-Protokoll des Servers."><Input value={reason} maxLength={400} onChange={(event) => setReason(event.target.value)} /></Field>;
  const props = { activeTab, darf, execute, busy, guildId, guildName, server, reasonField };

  if (activeTab === "members") return <Members {...props} reason={reason} />;
  if (activeTab === "channels") return <Channels {...props} channels={channels} channelError={channelError} channelId={channelId} setChannelId={setChannelId}
    refresh={() => loadChannels(guildId, () => true)} />;
  if (activeTab === "server") return <ServerSettings {...props} onGuildsChanged={onGuildsChanged} />;
  return <Scans {...props} />;
}

type Shared = {
  activeTab: ActionTab; darf: (action: string) => boolean; busy: string | null; guildId: string; guildName: string;
  execute: (action: string, label: string, fields?: Record<string, unknown>, ask?: { message: string; confirmLabel: string }) => Promise<any>;
  server: React.ReactNode; reasonField: React.ReactNode;
};
const NoAction = () => <Section><Empty title="Deine Rolle erlaubt hier keine Aktion.">Ein Owner kann dir die Berechtigung unter Team geben.</Empty></Section>;

function Members({ darf, execute, busy, guildId, guildName, server, reasonField, reason }: Shared & { reason: string }) {
  const [userId, setUserId] = useState("");
  const [duration, setDuration] = useState("60");
  const [memberAction, setMemberAction] = useState<MemberAction>("mute");
  const sichtbareMemberActions = useMemo(() => memberActions.filter((card) => darf(card.action)), [darf]);
  // Fällt die gewählte Aktion weg, rückt eine erlaubte nach.
  useEffect(() => {
    if (sichtbareMemberActions.length && !sichtbareMemberActions.some((entry) => entry.action === memberAction)) setMemberAction(sichtbareMemberActions[0].action);
  }, [sichtbareMemberActions, memberAction]);
  useEffect(() => setUserId(""), [guildId]);
  const current = sichtbareMemberActions.find((entry) => entry.action === memberAction);
  if (!current) return <NoAction />;
  const submit = async () => {
    const ask = memberAction === "ban" || memberAction === "kick"
      ? { message: `${memberAction === "ban" ? "Der Nutzer wird dauerhaft ausgesperrt." : "Der Nutzer wird vom Server entfernt."}\n\nNutzer: ${userId}\nServer: ${guildName}`, confirmLabel: current.label } : undefined;
    if (await execute(memberAction, current.label, { user_id: userId, duration_minutes: Number(duration) }, ask)) setUserId("");
  };
  return (
    <Section title="Mitglied wählen und Aktion ausführen">
      <form className="adm-form" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <div className="adm-target">{server}<MemberField guildId={guildId} value={userId} onChange={setUserId} /></div>
        <div className="adm-field">
          <span className="adm-small">Aktion</span>
          <div role="radiogroup" aria-label="Aktion" className="adm-pick">
            {sichtbareMemberActions.map((card) => <button key={card.action} type="button" role="radio" aria-checked={memberAction === card.action} onClick={() => setMemberAction(card.action)}>{card.label}</button>)}
          </div>
          <p aria-live="polite">{current.desc}</p>
        </div>
        <div className="adm-target">
          {memberAction === "mute" && <Field label="Dauer"><Select value={duration} onChange={setDuration} options={DURATION} /></Field>}
          {reasonField}
        </div>
        <div className="adm-form-end">
          <Button type="submit" tone={memberAction === "ban" || memberAction === "kick" ? "danger" : "primary"} busy={busy === memberAction} disabled={!guildId || !validDiscordId(userId) || !reason.trim()}>{current.label}</Button>
        </div>
      </form>
    </Section>
  );
}

function Channels({ darf, execute, busy, guildId, guildName, server, reasonField, channels, channelError, channelId, setChannelId, refresh }: Shared & {
  channels: Channel[]; channelError: boolean; channelId: string; setChannelId: (id: string) => void; refresh: () => Promise<void>;
}) {
  const [kind, setKind] = useState<"create_text_channel" | "create_voice_channel" | "create_category">("create_text_channel");
  const [name, setName] = useState("");
  const [rename, setRename] = useState("");
  // Als Text senden: Der Bot liest die Zahl 0 als „nicht angegeben“ und setzte sonst fünf Sekunden.
  const [seconds, setSeconds] = useState("5");
  const [amount, setAmount] = useState("10");
  const channel = channels.find((entry) => String(entry.id) === channelId);
  useEffect(() => setRename(channel?.name || ""), [channelId, channel?.name]);
  const act = async (action: string, label: string, fields: Record<string, unknown> = {}, ask?: { message: string; confirmLabel: string }) => {
    const done = await execute(action, label, { channel_id: channelId, ...fields }, ask);
    if (!done) return;
    if (action === "delete_channel" && done.status !== "queued") setChannelId("");
    if (["delete_channel", "rename_channel", "clone_channel"].includes(action)) await refresh();
  };
  const where = `Kanal: #${channel?.name || channelId}\nServer: ${guildName}`;
  const count = Math.max(1, Math.min(100, Math.floor(Number(amount)) || 0));
  if (!darf("create_text_channel") && !darf("purge")) return <NoAction />;
  return (
    <Stack>
      <Section><div className="adm-target">{server}{reasonField}</div></Section>
      <Split ratio="main">
        <Section title="Kanal bearbeiten" flush>
          <div className="adm-setting" data-wide>
            <div><b>Kanal</b>{channelError && <p>Die Kanäle konnten nicht geladen werden.</p>}</div>
            <div>{channelError
              ? <Button onClick={() => void refresh()}>Erneut versuchen</Button>
              : <Select aria-label="Kanal" literal value={channelId} onChange={setChannelId} placeholder="Kanal wählen" options={channels.map((entry) => ({ value: String(entry.id), label: `#${entry.name}` }))} />}</div>
          </div>
          {!channel ? <Empty title="Wähle einen Kanal">Danach erscheinen hier die Aktionen dafür.</Empty> : <>
            <Setting title="Name" htmlFor="adm-channel-name"><Input id="adm-channel-name" value={rename} maxLength={100} onChange={(event) => setRename(event.target.value)} /><Button icon={Pencil} busy={busy === "rename_channel"} disabled={!rename.trim() || rename.trim() === channel.name} onClick={() => void act("rename_channel", "Kanal umbenennen", { name: rename.trim() })}>Umbenennen</Button></Setting>
            <Setting title="Langsam-Modus" hint="Wartezeit zwischen zwei Nachrichten derselben Person."><Select aria-label="Wartezeit" value={seconds} onChange={setSeconds} options={SLOWMODE} /><Button icon={Timer} busy={busy === "slowmode"} onClick={() => void act("slowmode", "Langsam-Modus", { seconds })}>Setzen</Button></Setting>
            <Setting title="Schreibrecht" hint="Sperren nimmt allen außer dem Team das Schreibrecht."><Button icon={Lock} busy={busy === "lock_channel"} onClick={() => void act("lock_channel", "Kanal sperren")}>Sperren</Button><Button icon={Unlock} busy={busy === "unlock_channel"} onClick={() => void act("unlock_channel", "Kanal entsperren")}>Entsperren</Button></Setting>
            <Setting title="Kopie" hint="Legt denselben Kanal samt Rechten noch einmal an."><Button icon={Copy} busy={busy === "clone_channel"} onClick={() => void act("clone_channel", "Kanal klonen")}>Klonen</Button></Setting>
            {darf("purge") && <Setting title="Nachrichten löschen" hint="Entfernt die neuesten Nachrichten, höchstens 100."><Input aria-label="Anzahl Nachrichten" type="number" min={1} max={100} value={amount} onChange={(event) => setAmount(event.target.value)} style={{ width: 84 }} />
              <Button tone="danger" icon={MessageSquareX} busy={busy === "purge"} onClick={() => void act("purge", "Nachrichten löschen", { amount: count }, { message: `Die letzten ${count} Nachrichten werden endgültig gelöscht.\n\n${where}`, confirmLabel: "Nachrichten löschen" })}>Löschen</Button></Setting>}
            <Setting title="Kanal löschen" hint="Der Kanal und sein Verlauf gehen endgültig verloren."><Button tone="danger" icon={Trash2} busy={busy === "delete_channel"} onClick={() => void act("delete_channel", "Kanal löschen", {}, { message: `Der Kanal und alle Nachrichten darin gehen endgültig verloren.\n\n${where}`, confirmLabel: "Kanal löschen" })}>Löschen</Button></Setting>
          </>}
        </Section>
        <Section title="Neu anlegen">
          <form className="adm-form" onSubmit={(event) => { event.preventDefault(); void execute(kind, "Anlegen", { name: name.trim() }).then((done) => { if (done) { setName(""); void refresh(); } }); }}>
            <Segmented label="Art" value={kind} onChange={setKind} options={[{ value: "create_text_channel", label: "Text" }, { value: "create_voice_channel", label: "Sprache" }, { value: "create_category", label: "Kategorie" }]} />
            <Field label="Name"><Input value={name} maxLength={100} onChange={(event) => setName(event.target.value)} /></Field>
            <div className="adm-form-end"><Button type="submit" tone="primary" busy={busy === kind} disabled={!guildId || !name.trim()}>Anlegen</Button></div>
          </form>
        </Section>
      </Split>
    </Stack>
  );
}

function ServerSettings({ darf, execute, busy, guildId, guildName, server, reasonField, onGuildsChanged }: Shared & { onGuildsChanged: () => void }) {
  const [name, setName] = useState("");
  useEffect(() => setName(guildName), [guildId, guildName]);
  if (!darf("server_name")) return <NoAction />;
  const renamed = Boolean(name.trim()) && name.trim() !== guildName;
  return (
    <Stack>
      <Section><div className="adm-target">{server}{reasonField}</div></Section>
      <Section title="Einstellungen" hint="Änderungen gelten sofort auf Discord." flush>
        <Setting title="Servername" htmlFor="adm-server-name"><Input id="adm-server-name" value={name} maxLength={100} onChange={(event) => setName(event.target.value)} />
          <Button busy={busy === "server_name"} disabled={!renamed} onClick={() => void execute("server_name", "Server umbenennen", { name: name.trim() }, { message: `„${guildName}“ heißt danach „${name.trim()}“. Alle Mitglieder sehen den neuen Namen.`, confirmLabel: "Umbenennen" }).then((done) => { if (done) onGuildsChanged(); })}>Umbenennen</Button></Setting>
        <Setting title="Verifizierungsstufe" hint="Niedrig verlangt eine bestätigte E-Mail. Mittel zusätzlich ein Konto, das älter als fünf Minuten ist.">
          <Button busy={busy === "verification_level_low"} onClick={() => void execute("verification_level_low", "Sicherheit niedrig")}>Niedrig setzen</Button><Button busy={busy === "verification_level_medium"} onClick={() => void execute("verification_level_medium", "Sicherheit mittel")}>Mittel setzen</Button></Setting>
        <Setting title="Standard-Benachrichtigungen" hint="Gilt für Mitglieder, die nichts eigenes eingestellt haben.">
          <Button busy={busy === "default_notifications_mentions"} onClick={() => void execute("default_notifications_mentions", "Nur bei Erwähnung")}>Nur Erwähnungen</Button><Button busy={busy === "default_notifications_all"} onClick={() => void execute("default_notifications_all", "Bei allem")}>Alle Nachrichten</Button></Setting>
      </Section>
    </Stack>
  );
}

type ScanResult = { key: string; scan: Scan; guild: string; count: number | null; items: string[]; text: string };
function readScan(scan: Scan, guild: string, raw: string): ScanResult {
  const parts = /^[^:(]*\((\d+)\):\s*([\s\S]*)$/.exec(raw);
  const items = parts && parts[2] !== "none" ? parts[2].split(", ").filter(Boolean) : [];
  const numbers = scan.action === "server_stats" ? raw.match(/(\d+) members, (\d+) roles, (\d+) channels/) : null;
  return { key: `${scan.action}-${Date.now()}`, scan, guild, count: parts ? Number(parts[1]) : null, items,
    text: parts ? "" : numbers ? `${numbers[1]} Mitglieder, ${numbers[2]} Rollen, ${numbers[3]} Kanäle` : raw };
}

function Scans({ activeTab, darf, execute, busy, guildId, guildName, server }: Shared) {
  const [results, setResults] = useState<ScanResult[]>([]);
  const currentActions = useMemo(() => scans.filter((action) => activeTab === "scans" && darf(action.action)), [activeTab, darf]);
  if (!currentActions.length) return <NoAction />;
  const start = async (scan: Scan) => {
    const data = await execute(scan.action, scan.label);
    if (data) setResults((old) => [readScan(scan, guildName, String(data.result || "")), ...old.filter((entry) => entry.scan.action !== scan.action || entry.guild !== guildName)].slice(0, 12));
  };
  return (
    <Split ratio="list">
      <Stack>
        <Section>{server}</Section>
        <Section title="Prüfungen" flush><Rows label="Prüfungen" className="adm-actionlist">
          {currentActions.map((scan) => <Row key={scan.action} lead={<scan.icon size={17} aria-hidden="true" />} title={<span id={`scan-${scan.action}`}>{scan.label}</span>} meta={scan.desc}
            trailing={<Button busy={busy === scan.action} disabled={!guildId || Boolean(busy)} id={`scan-${scan.action}-start`} aria-labelledby={`scan-${scan.action}-start scan-${scan.action}`} onClick={() => void start(scan)}>Prüfen</Button>} />)}
        </Rows></Section>
      </Stack>
      <Section title="Ergebnisse" surface={false} actions={results.length > 0 && <Button tone="plain" onClick={() => setResults([])}>Leeren</Button>}>
        <div aria-live="polite" className="adm-form">
          {!results.length && <div className="adm-surface"><Empty title="Noch nichts geprüft">Starte links eine Prüfung. Die Ergebnisse bleiben hier stehen, bis du den Reiter verlässt.</Empty></div>}
          {results.map((result) => <article key={result.key} className="adm-surface">
            <p className="adm-small adm-muted" data-no-translate>{result.guild}</p>
            <h3 style={{ fontWeight: 600, marginBottom: 10 }}><span>{result.scan.label}</span>{result.count != null && <span className="adm-muted"> · {result.count}</span>}</h3>
            {result.text ? <p className="adm-prose">{result.text}</p> : result.items.length ? <div className="adm-tags" data-no-translate>{result.items.map((item, index) => <span key={index}>{item}</span>)}</div> : <p className="adm-muted">Nichts gefunden.</p>}
            {result.count != null && result.count > result.items.length && result.items.length > 0 && <p className="adm-small adm-muted" style={{ marginTop: 10 }}>Der Bot nennt höchstens {result.items.length} Einträge.</p>}
          </article>)}
        </div>
      </Section>
    </Split>
  );
}
