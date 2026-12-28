"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ExternalLink, Plus, RefreshCw, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import type { MusicBotEntry, MusicBotList } from "@/lib/music-bots";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { Button, ConfirmDialog, CopyId, Empty, Field, IconButton, Input, Notice, Row, Rows, Section, Skeleton, Split, Status, Toggle, type Tone } from "./admin-ui";


function errorCode(error: unknown): string {
  const value = error as { status?: number; rawDetail?: string };
  if (value.status === 403) return "forbidden";
  if (value.status === 404 && value.rawDetail !== "not_found") return "restart_required";
  return value.rawDetail || "unavailable";
}

export function MusicBotsPanel() {
  const { language } = useLanguage();
  const de = language === "de";
  const copy = (german: string, english: string) => de ? german : english;
  const [data, setData] = useState<MusicBotList | null>(null);
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState(false);
  const [removeId, setRemoveId] = useState<string | null>(null);
  const pending = useRef(false);
  const generation = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const mounted = useRef(true);

  function explain(code: string) {
    const messages: Record<string, [string, string]> = {
      forbidden: ["Dein Konto darf Musikbot-Tokens nicht verwalten. Dieser Bereich ist für Owner reserviert.", "Your account cannot manage music bot tokens. This section is reserved for owners."],
      not_found: ["Dieser Musikbot ist nicht mehr hinterlegt. Aktualisiere die Liste.", "This music bot no longer exists. Refresh the list."],
      invalid_token: ["Der Token ist ungültig oder wurde zurückgesetzt. Kopiere den Bot-Token erneut aus dem Developer Portal.", "The token is invalid or was reset. Copy the bot token again from the Developer Portal."],
      bot_token_required: ["Bitte den Token einer Bot-Anwendung verwenden.", "Please use a bot application's token."],
      main_bot_identity: ["Der Hauptbot ist bereits aktiv. Verwende eine eigene Anwendung für den zusätzlichen Musikbot.", "The main bot is already active. Use a separate application for the additional music bot."],
      custom_bot_identity: ["Diese Anwendung wird bereits als Custom Bot genutzt.", "This application is already used as a Custom Bot."],
      already_added: ["Dieser Musikbot wurde bereits hinzugefügt.", "This music bot has already been added."],
      limit_reached: ["Alle zehn zusätzlichen Plätze sind belegt. Entferne zuerst einen Musikbot.", "All ten additional slots are occupied. Remove a music bot first."],
      message_content_missing: ["Aktiviere im Developer Portal unter Bot den Message Content Intent. Danach startet der Bot erneut; ?play braucht Zugriff auf Nachrichtentext.", "Enable Message Content Intent under Bot in the Developer Portal. The bot will retry; ?play needs access to message content."],
      encryption_unavailable: ["Die Token-Verschlüsselung ist im Hauptbot nicht bereit. Prüfe den vorhandenen CUSTOM_BOT_ENCRYPTION_KEY und DASHBOARD_API_KEY, ohne bestehende Schlüssel zu ersetzen.", "Token encryption is not ready in the main bot. Check the existing CUSTOM_BOT_ENCRYPTION_KEY and DASHBOARD_API_KEY without replacing existing keys."],
      restart_required: ["Die Musikbot-Verwaltung ist noch nicht bereit. Aktualisiere den Hauptbot auf den neuesten main-Stand und starte ihn neu.", "Music bot management is not ready. Update the main bot to the latest main revision and restart it."],
      rate_limited: ["Discord verlangt eine Wartezeit. Der nächste Start wird automatisch versucht.", "Discord requires a pause. Startup will be retried automatically."],
      validation_rate_limited: ["Discord begrenzt gerade Token-Prüfungen. Es wurde kein Token gespeichert. Bitte später erneut hinzufügen.", "Discord is limiting token checks. No token was saved. Please add the bot again later."],
      discord_unavailable: ["Discord konnte den Token gerade nicht prüfen. Bitte später erneut versuchen.", "Discord could not verify the token. Please try again later."],
      connection_failed: ["Die Discord-Verbindung ist fehlgeschlagen. Prüfe Token und Message Content Intent; ein neuer Versuch erfolgt automatisch.", "The Discord connection failed. Check the token and Message Content Intent; another attempt will follow automatically."],
    };
    return messages[code]?.[de ? 0 : 1] || copy("Die Musikbot-Verwaltung konnte nicht geladen werden. Prüfe die Verbindung zum Hauptbot und versuche es erneut.", "Music bot management could not be loaded. Check the main bot connection and try again.");
  }

  const refresh = useCallback(async () => {
    if (!mounted.current) return;
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    const version = ++generation.current;
    try {
      const result = await api.getMusicBots(request.signal);
      if (version === generation.current) { setData(result); setLoadError(""); }
    } catch (error) {
      if (!request.signal.aborted && version === generation.current) setLoadError(errorCode(error));
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void refresh();
    const interval = window.setInterval(() => { if (!document.hidden && !pending.current) void refresh(); }, 10000);
    return () => { mounted.current = false; window.clearInterval(interval); generation.current += 1; controller.current?.abort(); };
  }, [refresh]);

  async function perform(id: string, action: () => Promise<unknown>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(id); setActionError(""); setNotice(false);
    generation.current += 1;
    controller.current?.abort();
    try {
      await action();
      if (!mounted.current) return;
      setRemoveId(null);
      setNotice(id === "add");
    } catch (error) {
      if (mounted.current) setActionError(errorCode(error));
    } finally {
      await refresh();
      pending.current = false; if (mounted.current) setBusy(null);
    }
  }

  const entries = data?.entries || [];
  const limit = data?.limit || 10;
  const canAdd = Boolean(data?.manager_ready && data.hosting.hosting_configured && entries.length < limit && !loadError);
  function status(entry: MusicBotEntry) {
    return ({ online: copy("Verbunden", "Connected"), starting: copy("Startet …", "Starting …"), disabled: copy("Deaktiviert", "Disabled"), error: copy("Start fehlgeschlagen", "Startup failed"), restart_required: copy("Neustart erforderlich", "Restart required") })[entry.status];
  }

  const tone = (entry: MusicBotEntry): Tone => ({ online: "ok", starting: "info", disabled: "idle", error: "bad", restart_required: "warn" } as Record<string, Tone>)[entry.status] || "idle";
  const removing = entries.find(entry => entry.application_id === removeId);

  return <div className="adm-stack" data-no-translate>
    <Split ratio="main">
      <Section title={copy("Zusätzliche Musikbots", "Additional music bots")} flush hint={copy("Alle nutzen den vorhandenen Musikserver und den Präfix ?.", "All use the existing music server and the ? prefix.")}
        actions={<><span className="adm-num adm-muted">{entries.length} / {limit}</span><IconButton icon={RefreshCw} label={copy("Musikbots aktualisieren", "Refresh music bots")} disabled={Boolean(busy)} onClick={() => void refresh()} /></>}>
        {loadError && <div style={{ padding: 16 }}><Notice tone="bad">{explain(loadError)}</Notice></div>}
        {!data ? !loadError && <Skeleton rows={3} /> : !entries.length ? <Empty title={copy("Noch kein zusätzlicher Musikbot hinterlegt.", "No additional music bots added yet.")} /> : <Rows>{entries.map(entry => (
          <Row key={entry.application_id} title={<span role="heading" aria-level={3}>{entry.bot_name}</span>} meta={<><CopyId value={entry.application_id} /><br />{entry.guild_count || 0} {copy("Server", "servers")} · {entry.players || 0} {copy("Sprachverbindungen", "voice connections")}</>}
            trailing={<><Status tone={tone(entry)}>{status(entry)}</Status><Toggle label={copy(`${entry.bot_name} aktivieren`, `Enable ${entry.bot_name}`)} checked={entry.enabled} busy={busy === entry.application_id} disabled={Boolean(busy)} onChange={enabled => void perform(entry.application_id, () => api.setMusicBotEnabled(entry.application_id, enabled))} /></>}>
            {entry.error_code && <Notice tone="bad">{explain(entry.error_code)}{entry.status === "error" && Boolean(entry.retry_at) && <p className="adm-small">{copy("Nächster Versuch: ", "Next attempt: ")}{new Date(entry.retry_at! * 1000).toLocaleString(de ? "de-DE" : "en-GB")}</p>}</Notice>}
            {entry.status === "online" && !entry.guild_count && <Notice>{copy("Noch auf keinem Server. Nutze den Einladungslink.", "Not in a server yet. Use the invite link.")}</Notice>}
            {entry.status === "online" && !entry.lavalink_ready && <Notice tone="warn">{copy("Die Lavalink-Verbindung wird noch aufgebaut. Dauert das länger, prüfe den Musikserver.", "Lavalink is still connecting. If this persists, check the music server.")}</Notice>}
            <div className="adm-actions" style={{ marginTop: 10 }}>
              <a href={entry.invite_url} target="_blank" rel="noopener noreferrer" className="adm-btn"><ExternalLink size={16} aria-hidden="true" /><span>{copy("Bot einladen", "Invite bot")}</span></a>
              <IconButton icon={Trash2} tone="danger" label={copy(`${entry.bot_name} entfernen`, `Remove ${entry.bot_name}`)} disabled={Boolean(busy)} onClick={() => setRemoveId(entry.application_id)} />
            </div>
          </Row>
        ))}</Rows>}
      </Section>
      <Section title={copy("Musikbot hinzufügen", "Add a music bot")}>
        <ol className="adm-bullets" style={{ listStyle: "decimal", marginBottom: 18 }}>
          <li>{copy("Im ", "In the ")}<a href="https://discord.com/developers/applications" target="_blank" rel="noopener noreferrer" className="adm-link">Discord Developer Portal</a>{copy(" eine eigene Bot-Anwendung erstellen.", ", create a separate bot application.")}</li>
          <li>{copy("Unter Bot den Message Content Intent aktivieren und den Token kopieren.", "Under Bot, enable Message Content Intent and copy the token.")}</li>
          <li>{copy("Token hier eintragen und den Bot danach einladen.", "Enter the token here, then invite the bot.")}</li>
        </ol>
        <form className="adm-form" onSubmit={event => {
          event.preventDefault();
          if (!canAdd || !token.trim()) return;
          const submitted = token.trim(); setToken("");
          void perform("add", () => api.addMusicBot(submitted));
        }}>
          {data && !data.manager_ready && <div role="status"><Notice tone="warn">{explain("restart_required")}</Notice></div>}
          {data && !data.hosting.hosting_configured && <Notice tone="bad">{explain("encryption_unavailable")}</Notice>}
          {entries.length >= limit && <Notice>{explain("limit_reached")}</Notice>}
          {actionError && <Notice tone="bad">{explain(actionError)}</Notice>}
          {notice && <div role="status"><Notice tone="ok">{copy("Gespeichert. Öffne jetzt den Einladungslink. Der Status aktualisiert sich von selbst.", "Saved. Open the invite link now. The status updates automatically.")}</Notice></div>}
          <Field label={copy("Neuer Bot-Token", "New bot token")} hint={copy("Wird verschlüsselt gespeichert und nie wieder angezeigt.", "Stored encrypted and never shown again.")}><Input type="password" value={token} onChange={event => setToken(event.target.value)} autoComplete="new-password" autoCapitalize="none" spellCheck={false} disabled={Boolean(busy) || !canAdd} /></Field>
          <div className="adm-form-end"><Button type="submit" tone="primary" icon={Plus} busy={busy === "add"} disabled={!canAdd || !token.trim() || Boolean(busy)}>{copy("Hinzufügen", "Add bot")}</Button></div>
        </form>
        <details><summary>{copy("So wählt Discord den Bot", "How the bot is chosen")}</summary><p className="adm-small adm-muted">{copy("Tritt einem Sprachkanal bei und schreibe ?play mit Titel oder Link. Ein Bot in deinem Kanal übernimmt, sonst ein freier eingeladener. Warteschlangen bleiben getrennt, der Hauptbot behält seinen Präfix.", "Join a voice channel and type ?play with a track or link. A bot in your channel takes over, otherwise a free invited one. Queues stay separate, and the main bot keeps its prefix.")}</p></details>
      </Section>
    </Split>
    {removing && <ConfirmDialog destructive title={copy("Musikbot entfernen?", "Remove music bot?")} message={copy(`${removing.bot_name}: Die Wiedergabe endet und der gespeicherte Token wird gelöscht.`, `${removing.bot_name}: playback ends and the stored token is deleted.`)}
      confirmLabel={copy("Musikbot entfernen", "Remove music bot")} cancelLabel={copy("Abbrechen", "Cancel")} onFinish={confirmed => { setRemoveId(null); if (confirmed) void perform(removing.application_id, () => api.removeMusicBot(removing.application_id)); }} />}
  </div>;
}
