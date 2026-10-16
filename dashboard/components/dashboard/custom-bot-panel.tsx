"use client";

import { useCallback, useEffect, useState } from "react";
import { Bot, Check, ExternalLink, KeyRound, Loader2, RefreshCw, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import type { CustomBotStatus } from "@/lib/custom-bot";

const card = "rounded-2xl border border-white/10 bg-[#131313] p-5 sm:p-6 space-y-4";
const input = "w-full min-w-0 rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-base sm:text-sm outline-none focus:border-white/40 disabled:opacity-50";
const button = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/15 px-4 py-2 text-sm font-medium hover:bg-white/5 disabled:opacity-50 disabled:cursor-not-allowed";

function useCopy() {
  const { language } = useLanguage();
  return (de: string, en: string) => language === "en" ? en : de;
}

function Status({ value }: { value: CustomBotStatus }) {
  const t = useCopy();
  const labels: Record<string, string> = {
    main: t("Hauptbot aktiv", "Main bot active"),
    starting: t("Custom Bot wird gestartet", "Custom bot starting"),
    switching: t("Bot-Wechsel läuft", "Bot handover in progress"),
    active: t("Custom Bot aktiv", "Custom bot active"),
    error: t("Custom Bot nicht erreichbar · Hauptbot übernimmt", "Custom bot unavailable · main bot takes over"),
  };
  let report: { moved?: number; failed?: number } = {};
  try { report = JSON.parse(value.panel_report || "{}"); } catch {}
  return <div className="space-y-2" role="status">
    <p className="flex items-center gap-2 font-medium"><span className={`h-2 w-2 shrink-0 rounded-full ${value.status === "active" || value.status === "main" ? "bg-emerald-300" : "bg-amber-300"}`} />{labels[value.status || "main"] || value.status}</p>
    {value.bot_name && <p className="text-sm text-slate-400" data-no-translate>{value.bot_name} · {value.application_id}</p>}
    {value.status === "error" && <p className="text-sm text-amber-200">{t("Prüfe Token, alle drei Privileged Gateway Intents und die Bot-Rolle im Discord Developer Portal. Ein neuer Token kann nach dem Entfernen verbunden werden.", "Check the token, all three Privileged Gateway Intents and the bot role in the Discord Developer Portal. Remove the token to connect a new one.")}</p>}
    {report.moved !== undefined && <p className="text-xs text-slate-400">{t("Bedienpanels übertragen", "Interactive panels moved")}: {report.moved} · {t("Erneut zu prüfen", "Needs attention")}: {report.failed || 0}</p>}
  </div>;
}

export function CustomBotPanel({ guildId }: { guildId: string }) {
  const t = useCopy();
  const [data, setData] = useState<CustomBotStatus | null>(null);
  const [error, setError] = useState("");
  const [token, setToken] = useState("");
  const [applicationId, setApplicationId] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const load = useCallback(async () => {
    try { setData(await api.getCustomBot(guildId)); setError(""); }
    catch (error) { setError(error instanceof Error ? error.message : "Custom Bot could not be loaded."); }
  }, [guildId]);
  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try { const value = await api.getCustomBot(guildId); if (active) { setData(value); setError(""); } }
      catch (error) { if (active) setError(error instanceof Error ? error.message : "Custom Bot could not be loaded."); }
    };
    void refresh();
    const timer = window.setInterval(refresh, 10000);
    return () => { active = false; window.clearInterval(timer); };
  }, [guildId]);
  const connect = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true);
    try {
      const credential = token.trim();
      setToken(""); // Never retain a submitted credential in the form.
      setData(await api.connectCustomBot(guildId, credential));
      toast.success(t("Custom Bot wird verbunden.", "Connecting your custom bot."));
    } catch (error) { toast.error(error instanceof Error ? error.message : t("Verbindung fehlgeschlagen.", "Connection failed.")); }
    finally { setBusy(false); }
  };
  const remove = async () => {
    setBusy(true);
    try { setData(await api.removeCustomBot(guildId)); setConfirmRemove(false); toast.success(t("Token entfernt. Der Hauptbot übernimmt.", "Token removed. The main bot takes over.")); }
    catch (error) { toast.error(error instanceof Error ? error.message : t("Entfernen fehlgeschlagen.", "Removal failed.")); }
    finally { setBusy(false); }
  };
  if (!data) return <div className={card} data-no-translate>{error ? <><p role="alert">{error}</p><button className={button} onClick={load}>{t("Erneut versuchen", "Retry")}</button></> : <p className="flex gap-2"><Loader2 className="animate-spin" size={18} />{t("Freigabe wird geprüft …", "Checking your access …")}</p>}</div>;
  if (!data.allowed) return <div className={card} data-no-translate><ShieldCheck size={24} /><h2 className="text-lg font-bold">Custom Bot</h2><p className="text-sm text-slate-400">{t("Für diesen Bereich muss ein Administrator dein Discord-Konto und diesen Server gemeinsam freischalten.", "An administrator must whitelist your Discord account together with this server to use Custom Bot.")}</p></div>;
  const invite = /^[1-9][0-9]{16,19}$/.test(applicationId) ? `https://discord.com/oauth2/authorize?client_id=${applicationId}&permissions=8&scope=bot%20applications.commands&guild_id=${guildId}&disable_guild_select=true` : null;
  return <div className="space-y-5" data-no-translate>
    <section className={card}><div className="flex flex-wrap items-start justify-between gap-3"><div className="flex items-center gap-3"><Bot size={23} /><h2 className="text-lg font-bold">Custom Bot</h2></div><button type="button" onClick={load} className={button} aria-label={t("Status aktualisieren", "Refresh status")}><RefreshCw size={16} /></button></div><Status value={data} />{error && <p role="alert" className="text-sm text-amber-200">{error}</p>}<p className="text-sm leading-relaxed text-slate-400">{t("Dein eigener Discord-Bot, von CloudTIX gehostet. Alle Server-Einstellungen bleiben erhalten. Die Funktionen stellst du weiterhin in den bisherigen Dashboard-Tabs ein. Der Hauptbot bleibt auf dem Server und übernimmt nach dem Entfernen des Tokens oder bei einem Ausfall.", "Your own Discord bot, hosted by CloudTIX. All server settings are retained. Configure features in the existing dashboard tabs. The main bot stays in the server and takes over when you remove the token or the hosted bot becomes unavailable.")}</p></section>
    <p className="text-xs leading-relaxed text-slate-400">{t("Discord-Anmeldung und User Pull bleiben wegen der Discord-OAuth-Bindung bei der zentralen CloudTIX-Anwendung.", "Discord sign-in and User Pull remain with the central CloudTIX application because Discord binds OAuth grants to that application.")}</p>
    {!data.has_token ? <form className={card} onSubmit={connect}>
      <h3 className="font-semibold">{t("Eigenen Bot verbinden", "Connect your bot")}</h3>
      <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed text-slate-400"><li>{t("Erstelle eine eigene Anwendung im Discord Developer Portal. Aktiviere unter Bot alle drei Privileged Gateway Intents.", "Create your application in the Discord Developer Portal. Enable all three Privileged Gateway Intents under Bot.")}</li><li>{t("Lade den Bot mit Administratorrechten auf diesen Server ein. Setze seine Rolle über alle Rollen, die er verwalten soll.", "Invite the bot to this server with Administrator permission. Place its role above every role it should manage.")}</li><li>{t("Trage unten den Bot-Token ein. CloudTIX startet den Bot und lädt die eigenen Custom Emojis automatisch hoch.", "Enter the bot token below. CloudTIX starts the bot and automatically uploads its custom emojis.")}</li></ol>
      <a href="https://discord.com/developers/applications" target="_blank" rel="noopener noreferrer" className={button}><ExternalLink size={16} />Discord Developer Portal</a>
      <div className="space-y-2"><label className="text-sm" htmlFor="custom-bot-app">{t("Application ID für den Einladungslink (optional)", "Application ID for the invite link (optional)")}</label><input id="custom-bot-app" className={input} value={applicationId} onChange={e => setApplicationId(e.target.value)} inputMode="numeric" maxLength={20} />{invite && <a className={button} href={invite} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} />{t("Bot auf diesen Server einladen", "Invite bot to this server")}</a>}</div>
      <div className="space-y-2"><label className="text-sm" htmlFor="custom-bot-token">Bot-Token</label><input id="custom-bot-token" type="password" autoComplete="new-password" spellCheck={false} className={input} value={token} onChange={e => setToken(e.target.value)} minLength={30} maxLength={256} required disabled={busy || !data.hosting_configured} /><p className="text-xs text-slate-400">{t("Der Token wird verschlüsselt gespeichert und danach nicht mehr angezeigt. Zum Wechseln entfernst du zuerst den gespeicherten Token.", "The token is stored encrypted and cannot be displayed again. Remove the saved token before connecting another one.")}</p></div>
      {!data.hosting_configured && <p role="alert" className="text-sm text-amber-200">{t("Der Betreiber muss zuerst den Verschlüsselungsschlüssel für Custom Bot konfigurieren.", "The hosting administrator must configure the Custom Bot encryption key first.")}</p>}
      <button className={button} type="submit" disabled={busy || !data.hosting_configured || token.trim().length < 30}>{busy ? <Loader2 size={16} className="animate-spin" /> : <KeyRound size={16} />}{t("Token speichern & Bot starten", "Save token & start bot")}</button>
    </form> : <section className={card}><h3 className="flex items-center gap-2 font-semibold"><Check size={18} />{t("Token ist hinterlegt", "Token saved")}</h3><p className="text-sm text-slate-400">{t("Der Bot startet nach jedem Deploy automatisch erneut. Beim Bot-Wechsel werden gespeicherte Bedienpanels unter dem neuen Absender veröffentlicht. Private oder nicht mehr erreichbare Nachrichten können nicht übertragen werden.", "The bot restarts automatically after each deploy. Saved interactive panels are republished under the new bot identity during handover. Private or inaccessible messages cannot be transferred.")}</p>{confirmRemove ? <div className="space-y-3"><p className="text-sm">{t("Token dauerhaft entfernen und zum Hauptbot wechseln? Deine Server-Einstellungen bleiben erhalten.", "Permanently remove this token and switch to the main bot? Your server settings are retained.")}</p><div className="flex flex-wrap gap-2"><button className={button} onClick={remove} disabled={busy}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}{t("Token entfernen", "Remove token")}</button><button className={button} onClick={() => setConfirmRemove(false)} disabled={busy}>{t("Abbrechen", "Cancel")}</button></div></div> : <button className={button} onClick={() => setConfirmRemove(true)}><Trash2 size={16} />{t("Token entfernen & Hauptbot nutzen", "Remove token & use main bot")}</button>}</section>}
  </div>;
}

export function CustomBotAdmin() {
  const t = useCopy();
  const [entries, setEntries] = useState<CustomBotStatus[]>([]);
  const [userId, setUserId] = useState("");
  const [guildId, setGuildId] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [removeId, setRemoveId] = useState<string | null>(null);
  const load = useCallback(async () => {
    try { setEntries((await api.getCustomBotGrants()).entries); setError(""); }
    catch (error) { setError(error instanceof Error ? error.message : "Could not load grants."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); const timer = window.setInterval(load, 15000); return () => window.clearInterval(timer); }, [load]);
  const grant = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true);
    try { await api.grantCustomBot(userId.trim(), guildId.trim()); setUserId(""); setGuildId(""); await load(); toast.success(t("Nutzer und Server freigeschaltet.", "User and server whitelisted.")); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Could not save grant."); }
    finally { setBusy(false); }
  };
  const revoke = async (id: string) => {
    setBusy(true);
    try { await api.revokeCustomBot(id); setRemoveId(null); await load(); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Could not revoke grant."); }
    finally { setBusy(false); }
  };
  return <div className="space-y-5" data-no-translate>
    <form onSubmit={grant} className={card}><h2 className="text-lg font-bold">{t("Custom Bot freischalten", "Whitelist Custom Bot")}</h2><p className="text-sm text-slate-400">{t("Jede Freigabe verbindet genau einen Discord-Nutzer mit einem Server. Der Hauptbot muss auf dem Server bleiben. Der Nutzer benötigt weiterhin Server verwalten, um seinen Bot zu verbinden.", "Each grant links one Discord user to one server. The main bot must remain in that server. The user still needs Manage Server permission to connect their bot.")}</p><div className="grid gap-4 sm:grid-cols-2"><label className="space-y-2 text-sm"><span>{t("Discord-Nutzer-ID", "Discord user ID")}</span><input className={input} value={userId} onChange={e => setUserId(e.target.value)} inputMode="numeric" pattern="[1-9][0-9]{16,19}" required /></label><label className="space-y-2 text-sm"><span>{t("Discord-Server-ID", "Discord server ID")}</span><input className={input} value={guildId} onChange={e => setGuildId(e.target.value)} inputMode="numeric" pattern="[1-9][0-9]{16,19}" required /></label></div><button type="submit" className={button} disabled={busy}>{busy ? <Loader2 size={16} className="animate-spin" /> : <ShieldCheck size={16} />}{t("Nutzer & Server whitelisten", "Whitelist user & server")}</button></form>
    <section className={card}><div className="flex items-center justify-between gap-3"><h2 className="font-semibold">{t("Freigaben", "Grants")} · {entries.length}</h2><button onClick={load} className={button} aria-label={t("Aktualisieren", "Refresh")}><RefreshCw size={16} /></button></div>{error && <p role="alert" className="text-sm text-amber-200">{error}</p>}{loading ? <Loader2 className="animate-spin" size={20} /> : !entries.length ? <p className="text-sm text-slate-400">{t("Noch keine Freigaben.", "No grants yet.")}</p> : <div className="space-y-3">{entries.map(entry => <article key={entry.guild_id} className="rounded-xl border border-white/10 p-4 space-y-3"><div className="grid gap-2 text-xs sm:grid-cols-2"><p className="break-all">{t("Nutzer", "User")}: {entry.user_id}</p><p className="break-all">Server: {entry.guild_id}</p></div><Status value={entry} />{removeId === entry.guild_id ? <div className="space-y-2"><p className="text-sm">{t("Freigabe und Token entfernen? Der Hauptbot übernimmt.", "Remove the grant and token? The main bot takes over.")}</p><div className="flex flex-wrap gap-2"><button className={button} disabled={busy} onClick={() => revoke(entry.guild_id!)}>{t("Freigabe entfernen", "Revoke grant")}</button><button className={button} disabled={busy} onClick={() => setRemoveId(null)}>{t("Abbrechen", "Cancel")}</button></div></div> : <button className={button} disabled={busy} onClick={() => setRemoveId(entry.guild_id!)}><Trash2 size={15} />{t("Freigabe entfernen", "Revoke grant")}</button>}</article>)}</div>}</section>
  </div>;
}
