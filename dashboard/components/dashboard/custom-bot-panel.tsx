"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw, ShieldCheck, Trash2 } from "lucide-react";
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

export { CustomBotPanel } from "./custom-bot-setup";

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
