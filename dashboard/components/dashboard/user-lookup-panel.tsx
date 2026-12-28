"use client";

/**
 * Eine Person nachschlagen: Profil, gemeinsame Server, Maßnahmen.
 *
 * Die Maßnahmen sind absichtlich unterschiedlich schwer auszulösen. Sperren
 * ist umkehrbar, Warnen verschickt Nachrichten. Der Bann auf allen Servern
 * lässt sich nicht zurücknehmen: Er zeigt vorher die echte Zahl betroffener
 * Server, wartet zehn Sekunden und verlangt den abgetippten Namen.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/api";
import { date, number } from "@/lib/admin-format";
import { useDashboardConfirmation } from "./dashboard-confirmation";
import { Avatar, Button, CopyId, Dialog, Empty, Field, Figures, Input, LoadError, Loaded, Notice, Row, Rows, SearchField, Section, Skeleton, Split, Status, errorText, useAction, useResource } from "./admin-ui";

const BAN_DELAY_SECONDS = 10;
const GRUENDE = ["Nuke-Versuch", "Raid / Massenspam", "Werbung per DM", "Betrug", "Belästigung", "Umgehung einer Sperre"];

interface GuildEntry { guild_id: string; guild_name: string; guild_icon: string | null; member_count: number; is_owner: boolean; is_admin: boolean; top_role: string | null; joined_at: number; roles: string[]; bot_can_ban: boolean }
interface Lookup {
  user_id: string; found: boolean; username: string | null; display_name: string | null; avatar: string | null; is_bot: boolean; created_at: number;
  guilds: GuildEntry[]; guild_count: number; bannable_count: number; owner_of_count: number; admin_of_count: number;
  bot_ban: { reason: string; banned_at: number; banned_by: string } | null;
  history: Array<{ id: number; kind: string; reason: string; ok_count: number; fail_count: number; created_at: number }>;
}
type BotBan = { user_id: string; username?: string; reason: string; banned_at: number };

export function UserLookupPanel() {
  const confirm = useDashboardConfirmation();
  const loadBans = useCallback(async () => ((await api.getBotBans()).bans || []) as BotBan[], []);
  const bans = useResource(loadBans);
  const { busy, run } = useAction();
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [data, setData] = useState<Lookup | null>(null);
  const [reason, setReason] = useState("");
  const [guildQuery, setGuildQuery] = useState("");
  const [probe, setProbe] = useState<{ ok: number; skipped: number } | null>(null);
  const request = useRef(0);
  const last = useRef("");
  const ziel = query.trim();
  const gueltig = /^\d{15,20}$/.test(ziel);

  const suchen = async (id: string, still = false) => {
    if (!/^\d{15,20}$/.test(id)) return;
    const mine = ++request.current;
    last.current = id;
    setLoading(true); setError("");
    if (!still) { setData(null); setGuildQuery(""); setReason(""); }
    try {
      const res = await api.lookupUser(id);
      if (mine === request.current) setData(res);
    } catch (caught) { if (mine === request.current) setError(errorText(caught, "Nachschlagen fehlgeschlagen.")); }
    finally { if (mine === request.current) setLoading(false); }
  };
  useEffect(() => () => { request.current += 1; }, []);

  const sperren = async () => {
    if (!data) return;
    if (!await confirm({ title: "Vom Bot sperren?", confirmLabel: "Sperren", destructive: true, message: `${data.username || data.user_id} kann danach keine Befehle und kein Dashboard nutzen und den Bot nicht einladen. Die Sperre lässt sich aufheben.` })) return;
    if (await run("ban", () => api.addBotBan({ user_id: data.user_id, reason: reason.trim() }), "Vom Bot gesperrt.")) { void suchen(data.user_id, true); void bans.reload(); }
  };
  const entsperren = async (userId: string, name?: string | null) => {
    if (!await confirm({ title: "Sperre aufheben?", message: `${name || userId} kann den Bot danach wieder benutzen.`, confirmLabel: "Aufheben" })) return;
    if (await run(`unban${userId}`, () => api.removeBotBan(userId), "Sperre aufgehoben.")) { if (data?.user_id === userId) void suchen(userId, true); void bans.reload(); }
  };
  const warnen = async () => {
    if (!data) return;
    if (!await confirm({ title: "Serverinhaber warnen?", confirmLabel: "Warnung senden", message: `Die Inhaber von ${data.guild_count} Servern bekommen eine Direktnachricht mit dem Grund. Gebannt wird niemand.` })) return;
    if (await run("warn", () => api.userMassAction({ user_id: data.user_id, kind: "warn_owners", reason: reason.trim() }),
      (res) => res.fail_count ? `${res.ok_count} Inhaber benachrichtigt, ${res.fail_count} nicht erreichbar.` : `${res.ok_count} Inhaber benachrichtigt.`)) void suchen(data.user_id, true);
  };
  /** Erst zählen, dann fragen: Im Dialog steht die echte Zahl. */
  const pruefen = () => data && run("probe", async () => {
    const res = await api.userMassAction({ user_id: data.user_id, kind: "ban_all", reason: reason.trim(), dry_run: true });
    setProbe({ ok: res.ok_count, skipped: res.skipped_count });
  });

  const guilds = useMemo(() => (data?.guilds || []).filter((g) => `${g.guild_name} ${g.guild_id}`.toLowerCase().includes(guildQuery.trim().toLowerCase())), [data, guildQuery]);
  const grund = Boolean(reason.trim());

  return (
    <div className="adm-stack">
      <form className="adm-lookup" onSubmit={(event) => { event.preventDefault(); void suchen(ziel); }}>
        <SearchField value={query} onChange={setQuery} onSubmit={() => void suchen(ziel)} placeholder="Discord-ID einer Person" label="Discord-ID" busy={loading} />
        <Button type="submit" tone="primary" disabled={!gueltig || loading}>Nachschlagen</Button>
        {ziel && !gueltig && <p role="status">Eine Discord-ID hat 15 bis 20 Ziffern.</p>}
      </form>
      {error && <LoadError message={error} busy={loading} onRetry={() => void suchen(last.current, true)} />}
      {loading && !data && <Skeleton rows={5} figures={4} />}
      {data && <>
        <header className="adm-identity">
          <Avatar src={data.avatar} name={data.username} size={56} />
          <div><h2 className="adm-identity-name" data-no-translate>{data.display_name || data.username || data.user_id}</h2>
            <p>{data.username && data.display_name && data.display_name !== data.username && <span data-no-translate>{data.username}</span>}<CopyId value={data.user_id} /><span>{data.created_at ? `Konto seit ${date(data.created_at)}` : "Kontoalter unbekannt"}</span>{data.is_bot && <Status tone="info">Bot</Status>}{data.bot_ban && <Status tone="bad">Vom Bot gesperrt</Status>}</p></div>
        </header>
        {!data.found && <Notice tone="warn" title="Discord kennt diese ID nicht">Sperren ist trotzdem möglich.</Notice>}
        {data.bot_ban && <Notice tone="bad" title={`Gesperrt seit ${date(data.bot_ban.banned_at)}`} actions={<Button busy={busy === `unban${data.user_id}`} disabled={Boolean(busy)} onClick={() => void entsperren(data.user_id, data.username)}>Sperre aufheben</Button>}>{data.bot_ban.reason ? <span data-no-translate>{data.bot_ban.reason}</span> : "Kein Grund angegeben."}</Notice>}
        <Figures items={[
          { label: "Gemeinsame Server", value: number(data.guild_count) }, { label: "Dort Inhaber", value: number(data.owner_of_count) },
          { label: "Dort Admin", value: number(data.admin_of_count) }, { label: "Bot kann bannen", value: number(data.bannable_count) },
        ]} />
        <Split ratio="main">
          <Section title="Gemeinsame Server" flush>
            {data.guilds.length > 8 && <div style={{ padding: "12px 14px", borderBottom: "1px solid var(--adm-line)" }}><SearchField value={guildQuery} onChange={setGuildQuery} placeholder="Server oder Server-ID" /></div>}
            {!guilds.length ? <Empty title={data.guild_count ? "Kein Server gefunden" : "Der Bot teilt keinen Server mit dieser Person"} /> : <div className="adm-scroll"><Rows label="Gemeinsame Server">{guilds.map((g) => (
              <Row key={g.guild_id} lead={<Avatar src={g.guild_icon} name={g.guild_name} size={36} square />} title={<span data-no-translate>{g.guild_name}</span>}
                meta={<>{number(g.member_count)} Mitglieder{g.top_role && <> · <span data-no-translate>{g.top_role}</span></>}{g.joined_at ? ` · dabei seit ${date(g.joined_at)}` : ""}</>}
                trailing={<>{g.is_owner ? <Status tone="info">Inhaber</Status> : g.is_admin ? <Status tone="info">Admin</Status> : null}<Status tone="idle">{g.bot_can_ban ? "Bannbar" : "Nicht bannbar"}</Status></>} />
            ))}</Rows></div>}
          </Section>
          <div className="adm-stack">
            <Section title="Maßnahmen">
              <div className="adm-form">
                <Field label="Grund" hint="Steht im Protokoll und beim Bann im Auditlog jedes Servers."><Input value={reason} maxLength={450} placeholder="Was ist vorgefallen?" onChange={(event) => setReason(event.target.value)} /></Field>
                <div className="adm-pick" role="radiogroup" aria-label="Häufige Gründe">{GRUENDE.map((g) => <button key={g} type="button" role="radio" aria-checked={reason === g} onClick={() => setReason(g)}>{g}</button>)}</div>
              </div>
              <div className="adm-block adm-measures">
                <div><p><b>Vom Bot sperren</b><small>Keine Befehle, kein Dashboard, keine Einladung. Umkehrbar.</small></p><Button busy={busy === "ban"} disabled={Boolean(busy) || !grund || Boolean(data.bot_ban)} onClick={() => void sperren()}>Sperren</Button></div>
                <div><p><b>Inhaber warnen</b><small>Direktnachricht an die Inhaber der gemeinsamen Server.</small></p><Button busy={busy === "warn"} disabled={Boolean(busy) || !grund || !data.guild_count} onClick={() => void warnen()}>Warnen</Button></div>
                <div><p><b>Überall bannen</b><small>{data.bannable_count} von {data.guild_count} Servern. Nicht umkehrbar.</small></p><Button tone="danger" busy={busy === "probe"} disabled={Boolean(busy) || !grund || !data.bannable_count} onClick={() => void pruefen()}>Bannen</Button></div>
              </div>
            </Section>
            {data.history.length > 0 && <Section title="Bisherige Maßnahmen"><ul className="adm-timeline">{data.history.map((h) => (
              <li key={h.id} data-tone={h.kind === "ban_all" ? "bad" : "warn"}><b>{h.kind === "ban_all" ? "Bann auf allen Servern" : "Inhaber gewarnt"}</b><p><small>{date(h.created_at)} · {h.ok_count} erfolgreich, {h.fail_count} fehlgeschlagen</small></p>{h.reason && <p data-no-translate>{h.reason}</p>}</li>))}</ul></Section>}
          </div>
        </Split>
      </>}
      {!data && !loading && <Section title="Vom Bot gesperrt" flush><Loaded resource={bans} rows={3}>{(list) => !list.length ? <Empty title="Niemand ist gesperrt" /> : <Rows label="Gesperrte Konten">{list.map((b) => (
        <Row key={b.user_id} title={<span data-no-translate>{b.username || b.user_id}</span>} meta={<>{b.reason ? <span data-no-translate>{b.reason}</span> : "Kein Grund angegeben"} · {date(b.banned_at)}</>} onOpen={() => { setQuery(b.user_id); void suchen(b.user_id); }}
          trailing={<Button busy={busy === `unban${b.user_id}`} disabled={Boolean(busy)} onClick={() => void entsperren(b.user_id, b.username)}>Sperre aufheben</Button>} />
      ))}</Rows>}</Loaded></Section>}
      {probe && data && <BanDialog data={data} probe={probe} reason={reason.trim()} busy={busy} onClose={() => setProbe(null)}
        onBan={async () => { if (await run("banall", () => api.userMassAction({ user_id: data.user_id, kind: "ban_all", reason: reason.trim() }), (res) => res.fail_count ? `Auf ${res.ok_count} Servern gebannt, ${res.fail_count} fehlgeschlagen.` : `Auf ${res.ok_count} Servern gebannt.`)) { setProbe(null); void suchen(data.user_id, true); } }} />}
    </div>
  );
}

function BanDialog({ data, probe, reason, busy, onClose, onBan }: { data: Lookup; probe: { ok: number; skipped: number }; reason: string; busy: string | null; onClose: () => void; onBan: () => void }) {
  const [confirmText, setConfirmText] = useState("");
  const [countdown, setCountdown] = useState(BAN_DELAY_SECONDS);
  useEffect(() => {
    const timer = window.setInterval(() => setCountdown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const erwarteterText = data.username || data.user_id;
  const darfBannen = countdown === 0 && confirmText.trim() === erwarteterText && !busy && probe.ok > 0;
  return (
    <Dialog title="Auf allen Servern bannen" description="Das lässt sich nicht rückgängig machen." busy={busy === "banall"} onClose={onClose}
      footer={<><Button disabled={busy === "banall"} onClick={onClose}>Abbrechen</Button><Button tone="danger" busy={busy === "banall"} disabled={!darfBannen} onClick={onBan}>{countdown > 0 ? `Noch ${countdown} Sekunden` : "Jetzt überall bannen"}</Button></>}>
      <div className="adm-form">
        <p><b data-no-translate>{erwarteterText}</b> wird auf <b>{probe.ok}</b> Servern gebannt.{probe.skipped > 0 && ` ${probe.skipped} werden übersprungen, weil die Person dort Inhaber ist oder dem Bot Rechte fehlen.`}</p>
        <p className="adm-muted">Grund: <span data-no-translate>{reason}</span></p>
        <Field label={<>Zum Bestätigen eingeben: <span data-no-translate>{erwarteterText}</span></>}><Input data-initial-focus autoComplete="off" spellCheck={false} value={confirmText} onChange={(event) => setConfirmText(event.target.value)} /></Field>
      </div>
    </Dialog>
  );
}
