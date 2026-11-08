"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ExternalLink, Loader2, Music2, Plus, RefreshCw, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import type { MusicBotEntry, MusicBotList } from "@/lib/music-bots";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { Switch } from "@/components/ui/switch";

const button = "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm text-zinc-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40";
const card = "rounded-2xl border border-white/10 bg-[#151515] p-5 sm:p-6";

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

  return <div className="space-y-5" data-no-translate>
    <header className={`${card} flex flex-wrap items-start justify-between gap-4`}>
      <div><p className="mb-3 text-xs font-semibold uppercase tracking-[.16em] text-zinc-500">CLOUDTIX / MUSIC</p><h2 className="flex items-center gap-3 text-2xl font-semibold text-zinc-100"><Music2 size={24} />{copy("Zusätzliche Musikbots", "Additional music bots")}</h2><p className="mt-3 max-w-2xl text-sm leading-7 text-zinc-400">{copy("Bis zu zehn zusätzliche Bots für mehrere Sprachkanäle. Alle verwenden deinen bestehenden Musikserver und den Präfix ?.", "Up to ten additional bots for multiple voice channels. They use your existing music server and the ? prefix.")}</p></div>
      <span className="rounded-full border border-white/10 px-4 py-2 text-sm tabular-nums text-zinc-300">{entries.length} / {limit}</span>
    </header>

    <section className={card} aria-labelledby="add-music-bot">
      <h3 id="add-music-bot" className="text-base font-semibold">{copy("Musikbot hinzufügen", "Add a music bot")}</h3>
      <ol className="my-4 list-decimal space-y-2 pl-5 text-sm leading-6 text-zinc-400"><li><a href="https://discord.com/developers/applications" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">Discord Developer Portal</a>{copy(" öffnen und eine eigene Bot-Anwendung erstellen.", ": create a separate bot application.")}</li><li>{copy("Unter Bot den Message Content Intent aktivieren und den Bot-Token kopieren.", "Under Bot, enable Message Content Intent and copy the bot token.")}</li><li>{copy("Token hier eintragen. Danach den erstellten Einladungslink öffnen und den Bot auf deinen Server einladen.", "Enter the token here. Then open the generated invite link and add the bot to your server.")}</li></ol>
      {data && !data.manager_ready && <p role="status" className="mb-4 text-sm text-amber-200">{explain("restart_required")}</p>}
      {data && !data.hosting.hosting_configured && <p role="alert" className="mb-4 text-sm text-amber-200">{explain("encryption_unavailable")}</p>}
      {entries.length >= limit && <p role="status" className="mb-4 text-sm text-zinc-400">{explain("limit_reached")}</p>}
      <form className="flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={event => {
        event.preventDefault();
        if (!canAdd || !token.trim()) return;
        const submitted = token.trim(); setToken("");
        void perform("add", () => api.addMusicBot(submitted));
      }}>
        <label htmlFor="music-bot-token" className="min-w-0 flex-1 text-sm text-zinc-300">{copy("Neuer Bot-Token", "New bot token")}<input id="music-bot-token" type="password" value={token} onChange={event => setToken(event.target.value)} autoComplete="new-password" autoCapitalize="none" spellCheck={false} disabled={Boolean(busy) || !canAdd} className="mt-2 min-h-11 w-full rounded-xl border border-white/10 bg-[#0d0d0d] px-4 text-sm outline-none focus:border-zinc-500 disabled:opacity-40" /></label>
        <button type="submit" disabled={Boolean(busy) || !canAdd || !token.trim()} className={button}>{busy === "add" ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}{copy("Hinzufügen", "Add bot")}</button>
      </form>
      <p className="mt-3 text-xs leading-6 text-zinc-500">{copy("Tokens werden verschlüsselt gespeichert und nie erneut angezeigt. Die Musikbots laden ausschließlich Musikbefehle.", "Tokens are stored encrypted and are never shown again. These bots load music commands only.")}</p>
    </section>

    {actionError && <p role="alert" className="rounded-xl border border-amber-500/20 p-4 text-sm text-amber-100">{explain(actionError)}</p>}
    {notice && <p role="status" className="rounded-xl border border-white/10 p-4 text-sm text-zinc-300">{copy("Musikbot gespeichert. Öffne jetzt seinen Einladungslink. Der Verbindungsstatus aktualisiert sich automatisch.", "Music bot saved. Open its invite link now. Connection status updates automatically.")}</p>}

    <section className={card} aria-labelledby="saved-music-bots">
      <div className="mb-5 flex items-center justify-between gap-4"><h3 id="saved-music-bots" className="text-base font-semibold">{copy("Deine Musikbots", "Your music bots")}</h3><button type="button" className={button} disabled={Boolean(busy)} onClick={() => void refresh()} aria-label={copy("Musikbots aktualisieren", "Refresh music bots")}><RefreshCw size={16} /></button></div>
      {loadError && <p role="alert" className="mb-4 text-sm text-amber-200">{explain(loadError)}</p>}
      {!data && !loadError ? <p role="status" className="flex items-center gap-2 text-sm text-zinc-400"><Loader2 size={16} className="animate-spin" />{copy("Musikbots werden geladen …", "Loading music bots …")}</p> : !entries.length ? <p className="text-sm text-zinc-500">{copy("Noch kein zusätzlicher Musikbot hinterlegt.", "No additional music bots added yet.")}</p> : <div className="grid gap-4 lg:grid-cols-2">{entries.map(entry => <article key={entry.application_id} className="min-w-0 rounded-xl border border-white/10 bg-[#111] p-5">
        <div className="flex items-start justify-between gap-4"><div className="min-w-0"><h4 className="break-words font-semibold text-zinc-200">{entry.bot_name}</h4><p className="mt-1 break-all text-xs text-zinc-500">{entry.application_id}</p></div><Switch checked={entry.enabled} disabled={Boolean(busy)} onCheckedChange={enabled => void perform(entry.application_id, () => api.setMusicBotEnabled(entry.application_id, enabled))} aria-label={copy(`${entry.bot_name} aktivieren`, `Enable ${entry.bot_name}`)} /></div>
        <p className="mt-4 text-sm text-zinc-300">{status(entry)}</p>
        <p className="mt-2 text-xs leading-6 text-zinc-500">{entry.guild_count || 0} {copy("Server", "servers")} · {entry.players || 0} {copy("Sprachverbindungen", "voice connections")} · <code>?play</code></p>
        {entry.status === "online" && !entry.guild_count && <p className="mt-2 text-xs leading-6 text-zinc-400">{copy("Verbunden, aber noch auf keinem Server. Nutze den Einladungslink.", "Connected, but not in a server yet. Use the invite link.")}</p>}
        {entry.status === "online" && !entry.lavalink_ready && <p className="mt-2 text-xs leading-6 text-amber-200">{copy("Discord verbunden. Die Lavalink-Verbindung wird noch aufgebaut; prüfe bei längerer Wartezeit den Musikserver.", "Discord is connected. Lavalink is still connecting; check the music server if this persists.")}</p>}
        {entry.error_code && <p role="alert" className="mt-3 text-sm leading-6 text-amber-200">{explain(entry.error_code)}</p>}
        {entry.status === "error" && Boolean(entry.retry_at) && <p className="mt-2 text-xs text-zinc-500">{copy("Nächster Versuch: ", "Next attempt: ")}{new Date(entry.retry_at! * 1000).toLocaleString(de ? "de-DE" : "en-GB")}</p>}
        <div className="mt-4 flex flex-wrap gap-2"><a href={entry.invite_url} target="_blank" rel="noopener noreferrer" className={button}><ExternalLink size={15} />{copy("Bot einladen", "Invite bot")}</a><button className={button} disabled={Boolean(busy)} onClick={() => setRemoveId(entry.application_id)} aria-label={copy(`${entry.bot_name} entfernen`, `Remove ${entry.bot_name}`)}><Trash2 size={15} /></button></div>
        {removeId === entry.application_id && <div className="mt-4 rounded-xl border border-white/10 p-4"><p className="text-sm leading-6 text-zinc-300">{copy("Diesen Musikbot entfernen? Seine Wiedergabe wird beendet und der gespeicherte Token gelöscht.", "Remove this music bot? Its playback will stop and the stored token will be deleted.")}</p><div className="mt-3 flex flex-wrap gap-2"><button className={button} disabled={Boolean(busy)} onClick={() => void perform(entry.application_id, () => api.removeMusicBot(entry.application_id))}>{copy("Musikbot entfernen", "Remove music bot")}</button><button className={button} disabled={Boolean(busy)} onClick={() => setRemoveId(null)}>{copy("Abbrechen", "Cancel")}</button></div></div>}
      </article>)}</div>}
    </section>
    <aside className="px-1 text-sm leading-7 text-zinc-400"><p>{copy("In Discord: einem Sprachkanal beitreten und ?play Titel oder Link schreiben. Ein Bot in deinem Kanal übernimmt; sonst wird ein freier eingeladener Musikbot verwendet. Warteschlangen bleiben getrennt.", "In Discord: join a voice channel and type ?play followed by a track or link. A bot already in your channel handles it; otherwise a free invited music bot is selected. Queues stay separate.")}</p><p className="mt-2">{copy("Der Hauptbot bleibt unverändert über seinen bisherigen Präfix erreichbar. Einladungsrechte, Kanalberechtigungen und die verfügbare Lavalink-Kapazität gelten weiterhin.", "The main bot remains available through its existing prefix. Invite permissions, channel permissions and available Lavalink capacity still apply.")}</p></aside>
  </div>;
}
