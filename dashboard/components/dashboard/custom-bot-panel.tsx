"use client";

/** Eigene Bots: Server freigeben und den echten Zustand sehen. Eingerichtet wird im Server-Dashboard. */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { useCalmMotion } from "@/lib/calm-motion";
import { movedPanels, phaseLabel, problemOf, problemText, type Copy, type CustomBotPhase, type CustomBotServer, type CustomBotStatus } from "@/lib/custom-bot";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { startVisiblePolling } from "@/lib/visible-polling";
import { useDashboardConfirmation } from "./dashboard-confirmation";
import { Avatar, Button, CopyId, Empty, Figures, IconButton, Loaded, Notice, Row, Rows, SearchField, Section, Segmented, Split, Stack, Status, Toolbar, errorText, useAction, useResource, type Tone } from "./admin-ui";

type Filter = "all" | "waiting" | "active" | "error";
const TONES: Record<CustomBotPhase, Tone> = { none: "idle", granted: "idle", ready: "info", starting: "info", active: "ok", error: "bad", returning: "info" };
const WAITING: CustomBotPhase[] = ["granted", "ready", "starting", "returning"];

export function CustomBotAdmin() {
  const en = useLanguage().language === "en";
  const t: Copy = useCallback((de, enText) => en ? enText : de, [en]);
  const confirm = useDashboardConfirmation();
  const calm = useCalmMotion();
  const load = useCallback(() => api.getCustomBotGrants(), []);
  const resource = useResource(load);
  const { reload } = resource;
  const { busy, run } = useAction();
  const [filter, setFilter] = useState<Filter>("all");
  const entries = useMemo(() => resource.data?.entries || [], [resource.data]);
  const moving = entries.some((entry) => entry.phase === "starting" || entry.phase === "returning");
  useEffect(() => {
    let first = true;
    return startVisiblePolling(async () => { if (first) { first = false; return; } if (!await reload()) throw new Error("unavailable"); }, moving ? 3000 : 15000);
  }, [moving, reload]);

  const count = (...phases: CustomBotPhase[]) => entries.filter((entry) => phases.includes(entry.phase || "none")).length;
  const shown = entries.filter((entry) => filter === "all" || (filter === "waiting" ? WAITING.includes(entry.phase!) : entry.phase === filter));
  const name = (entry: CustomBotStatus) => entry.server?.name || t("Server nicht erreichbar", "Server not reachable");
  const detail = (entry: CustomBotStatus) => {
    const { moved, failed } = movedPanels(entry.panel_report);
    switch (entry.phase) {
      case "granted": return t("Freigegeben. Der Server-Admin hat noch keinen Bot verbunden.", "Enabled. The server admin has not connected a bot yet.");
      case "ready": return t(`${entry.bot_name} ist verbunden, aber nicht eingeschaltet. CloudTIX betreut den Server.`, `${entry.bot_name} is connected but not turned on. CloudTIX looks after the server.`);
      case "starting": return t(`${entry.bot_name} startet. CloudTIX arbeitet bis dahin weiter.`, `${entry.bot_name} is starting. CloudTIX keeps working until then.`);
      case "active": return t(`${entry.bot_name} betreut den Server.`, `${entry.bot_name} looks after the server.`) + (moved + failed ? ` ${failed ? t(`${moved} Nachrichten umgezogen, ${failed} nicht.`, `${moved} messages moved, ${failed} did not.`) : t(`${moved} Nachrichten umgezogen.`, `${moved} messages moved.`)}` : "");
      case "returning": return entry.allowed ? t("CloudTIX übernimmt den Server wieder.", "CloudTIX is taking the server back.") : t("Freigabe entzogen. CloudTIX übernimmt den Server wieder.", "Access revoked. CloudTIX is taking the server back.");
      default: return `${problemText(entry.error_code, t)} ${t("CloudTIX betreut den Server.", "CloudTIX looks after the server.")}`;
    }
  };
  const revoke = async (entry: CustomBotStatus) => {
    const running = entry.phase === "active" || entry.phase === "starting";
    if (!await confirm({ title: { de: `${name(entry)}: Freigabe entziehen?`, en: `${name(entry)}: revoke access?` },
      message: running ? { de: `CloudTIX übernimmt den Server von ${entry.bot_name}. Panels ziehen zurück und der gespeicherte Token wird gelöscht.`, en: `CloudTIX takes the server over from ${entry.bot_name}. Panels move back and the saved token is deleted.` }
        : { de: "Der Server kann keinen eigenen Bot mehr einrichten. Ein gespeicherter Token wird gelöscht.", en: "The server can no longer set up a custom bot. A saved token is deleted." },
      confirmLabel: { de: "Entziehen", en: "Revoke" }, destructive: true })) return;
    if (await run(entry.guild_id!, () => api.revokeCustomBot(entry.guild_id!), running ? t("Entzogen. CloudTIX übernimmt jetzt wieder.", "Revoked. CloudTIX is taking over again.") : t("Freigabe entzogen.", "Access revoked."))) await reload();
  };

  return (
    <div data-no-translate className="adm-custom-bots" data-calm={calm || undefined}>
      <Stack>
        {resource.data && resource.data.api !== 2 && <Notice tone="warn" title={t("Der Hauptbot braucht ein Update", "The main bot needs an update")}>{t("Er kennt die neue Freigabe noch nicht. Die Liste zeigt bis dahin nur den alten Stand.", "It does not know the new access yet. Until then the list only shows the old state.")}</Notice>}
        {resource.data?.hosting_configured === false && <Notice tone="bad" title={t("Tokens lassen sich nicht speichern", "Tokens cannot be stored")}>{t("Auf Infynix fehlt ein gültiger CUSTOM_BOT_ENCRYPTION_KEY. Server-Admins können so keinen Bot verbinden.", "A valid CUSTOM_BOT_ENCRYPTION_KEY is missing on Infynix. Server admins cannot connect a bot like this.")}</Notice>}
        <Figures items={[
          { label: t("Nur freigegeben", "Only enabled"), value: count("granted") },
          { label: t("Eingerichtet, aus", "Set up, off"), value: count("ready") },
          { label: t("Aktiv", "Active"), value: count("active"), tone: count("active") ? "ok" : undefined },
          { label: t("Gestört", "Disrupted"), value: count("error"), tone: count("error") ? "bad" : undefined, onClick: count("error") ? () => setFilter("error") : undefined },
        ]} />
        <Split ratio="main">
          <Section title={t("Server mit Freigabe", "Servers with access")} flush actions={<Button icon={RefreshCw} busy={resource.busy} onClick={() => void reload()}>{t("Aktualisieren", "Refresh")}</Button>}>
            <Loaded resource={resource} rows={4}>{() => <>
              {entries.length > 0 && <Toolbar><Segmented value={filter} onChange={setFilter} label={t("Nach Zustand filtern", "Filter by state")} options={[
                { value: "all", label: t("Alle", "All") }, { value: "waiting", label: t("Offen", "Open") }, { value: "active", label: t("Aktiv", "Active") }, { value: "error", label: t("Gestört", "Disrupted") }]} /></Toolbar>}
              {!shown.length ? <Empty title={entries.length ? t("Kein Server in diesem Zustand", "No server in this state") : t("Noch kein Server freigegeben", "No server enabled yet")} />
                : <Rows label={t("Server mit Freigabe", "Servers with access")}>{shown.map((entry) => <Row key={entry.guild_id}
                  lead={<Avatar src={entry.server?.icon} name={name(entry)} size={40} square />} title={name(entry)} meta={<CopyId value={String(entry.guild_id)} />}
                  trailing={<><Status tone={TONES[entry.phase || "none"]} key={entry.phase}>{phaseLabel(entry.phase, t)}</Status>
                    {entry.allowed && <IconButton icon={Trash2} tone="danger" label={t(`Freigabe für ${name(entry)} entziehen`, `Revoke access for ${name(entry)}`)} busy={busy === entry.guild_id} disabled={Boolean(busy)} onClick={() => void revoke(entry)} />}</>}>
                  <p className="adm-small adm-muted">{detail(entry)}</p></Row>)}</Rows>}
            </>}</Loaded>
          </Section>
          <GrantForm busy={busy} onGrant={async (server) => { if (await run(`grant-${server.id}`, () => api.grantCustomBot(server.id).catch((error) => { const code = problemOf(error).code; throw code ? new Error(problemText(code, t)) : error; }), t(`${server.name} ist freigegeben.`, `${server.name} is enabled.`))) { setFilter("all"); await reload(); return true; } return false; }} t={t} />
        </Split>
      </Stack>
    </div>
  );
}

/** Find a server by name or ID. Granting it changes nothing about the running bot. */
function GrantForm({ busy, onGrant, t }: { busy: string | null; onGrant: (server: CustomBotServer) => Promise<boolean>; t: Copy }) {
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ query: string; servers: CustomBotServer[]; total: number } | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const wanted = query.trim();
  useEffect(() => {
    setError("");
    if (wanted.length < 2) { setFound(null); setSearching(false); return; }
    const controller = new AbortController();
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try { setFound({ query: wanted, ...await api.findCustomBotServers(wanted, controller.signal) }); }
      catch (problem) { if (!controller.signal.aborted) { setFound(null); setError(errorText(problem)); } }
      finally { if (!controller.signal.aborted) setSearching(false); }
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [wanted]);
  return <Section title={t("Server freigeben", "Enable a server")} hint={t("Danach kann ein Server-Admin dort einen eigenen Bot einrichten. Am laufenden Betrieb ändert die Freigabe nichts.", "A server admin can then set up a custom bot there. Enabling it does not change the running bot.")}>
    <SearchField value={query} onChange={setQuery} busy={searching} placeholder={t("Servername oder Server-ID", "Server name or server ID")} />
    <div role="status" className="adm-small adm-muted">{error || (found && !searching ? found.total === 0 ? t("Kein Server gefunden. CloudTIX muss auf dem Server sein.", "No server found. CloudTIX has to be on the server.")
      : found.total > found.servers.length ? t(`${found.total} Treffer, die ersten ${found.servers.length} stehen hier.`, `${found.total} matches, the first ${found.servers.length} are listed.`) : found.total === 1 ? t("1 Treffer", "1 match") : t(`${found.total} Treffer`, `${found.total} matches`) : "")}</div>
    {found && found.servers.length > 0 && <Rows label={t("Gefundene Server", "Servers found")}>{found.servers.map((server) => <Row key={server.id} lead={<Avatar src={server.icon} name={server.name} size={36} square />}
      title={server.name} meta={server.id} trailing={server.granted ? <Status tone="ok">{t("Freigegeben", "Enabled")}</Status>
        : <Button busy={busy === `grant-${server.id}`} disabled={Boolean(busy)} aria-label={t(`${server.name} freigeben`, `Enable ${server.name}`)} onClick={async () => { if (await onGrant(server)) setFound((old) => old && { ...old, servers: old.servers.map((item) => item.id === server.id ? { ...item, granted: true } : item) }); }}>{t("Freigeben", "Enable")}</Button>} />)}</Rows>}
  </Section>;
}
