"use client";
import { DashboardPrimaryAction } from "@/components/dashboard/dashboard-page-header";

import { useCallback, useEffect, useState } from "react";
import { Ban, Bot, Loader2, RefreshCw, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { websiteLocale, useWebsiteLocale } from "@/lib/i18n/locale";

type Entry = {
  bot_id: string; name: string; reason: string; added_at: number;
  cleanup?: { status: string; channels: number; deleted: number; errors: number };
};
type Event = { id: number; bot_id: string; guild_id: string; kind: string; detail: string; created_at: number };
const STATUS: Record<string, string> = {
  running: "Bereinigung läuft", completed: "Bereinigung abgeschlossen", partial: "Teilweise bereinigt",
  cancelled: "Bereinigung gestoppt", failed: "Bereinigung fehlgeschlagen",
  banned: "Bot gebannt", ban_failed: "Bann fehlgeschlagen", message_deleted: "Nachricht gelöscht", delete_failed: "Löschen fehlgeschlagen",
};
const CARD = "cloudtix-settings-card";

export function BotBanPanel() {
  useWebsiteLocale();
  const [bots, setBots] = useState<Entry[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [botId, setBotId] = useState("");
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [active, setActive] = useState(false);
  const accept = useCallback((data: any) => {
    setBots(data.bots || []);
    setEvents(data.events || []);
    if (typeof data.active === "boolean") setActive(data.active);
  }, []);
  const load = useCallback(async () => {
    try {
      accept(await api.botBans());
      setError("");
    } catch (err: any) {
      setError(err?.message || "Die Bot-Ban-Liste konnte nicht geladen werden.");
    } finally {
      setLoading(false);
    }
  }, [accept]);
  useEffect(() => {
    void load();
    const timer = setInterval(() => { if (!document.hidden) void load(); }, 10000);
    return () => clearInterval(timer);
  }, [load]);
  const act = async (key: string, action: () => Promise<any>, success: string) => {
    setBusy(key);
    try {
      accept(await action());
      toast.success(success);
      if (key === "add") { setBotId(""); setReason(""); }
      await load();
    } catch (err: any) {
      toast.error(err?.message || "Die Aktion konnte nicht ausgeführt werden.");
    } finally {
      setBusy("");
    }
  };
  if (loading) return <div className={CARD} role="status"><Loader2 className="animate-spin" size={18} /> Bot-Ban-Liste wird geladen …</div>;
  return <div className="space-y-5">
    <section className={CARD}>
      <div className="cloudtix-settings-card-title">
        <span><ShieldCheck size={18} /></span>
        <div><h2>Globale Bot-Sperre</h2><p>Gilt auf allen Discord-Servern, auf denen CloudTIX installiert ist.</p></div>
      </div>
      <p className="text-sm leading-6 text-slate-400">
        Bots auf der Liste werden beim Erkennen gebannt. Erreichbare Nachrichten dieser Bots und ihrer Apps
        werden gelöscht, auch wenn die App ohne Bot-Mitgliedschaft antwortet. Eine Hintergrundbereinigung
        sucht zusätzlich in lesbaren Kanälen und Threads nach älteren Nachrichten.
      </p>
      <p className="mt-3 text-xs leading-6 text-slate-500">
        CloudTIX benötigt „Mitglieder bannen“, „Nachrichten verwalten“ und „Nachrichtenverlauf anzeigen“;
        seine Rolle muss über dem gesperrten Bot stehen. Private und ephemere App-Antworten kann CloudTIX
        nicht sehen oder verhindern. Discord kann eine Nachricht kurz anzeigen, bevor sie gelöscht wird.
      </p>
      {!active && <p role="alert" className="mt-3 text-sm text-amber-300">Der Bot-Ban-Schutz ist aktuell nicht geladen.</p>}
      {error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}
      <form id="ct-primary-form-bot-ban-panel" className="mt-6 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]" onSubmit={(event) => {
        event.preventDefault();
        if (!/^\d{17,20}$/.test(botId)) return toast.error("Bitte eine gültige Discord-Bot-ID eingeben.");
        void act("add", () => api.addBlockedBot(botId, reason), "Bot gesperrt. Bann und Nachrichtenbereinigung wurden gestartet.");
      }}>
        <label><span className="cloudtix-settings-field-label">Discord-Bot-ID</span>
          <input className="mt-2 w-full rounded-xl border border-white/10 bg-black px-3 py-3 text-sm" inputMode="numeric" pattern="[0-9]{17,20}" required value={botId} onChange={(event) => setBotId(event.target.value.trim())} placeholder="Bot-ID einfügen" disabled={Boolean(busy)} />
        </label>
        <label><span className="cloudtix-settings-field-label">Grund · optional</span>
          <input className="mt-2 w-full rounded-xl border border-white/10 bg-black px-3 py-3 text-sm" value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} placeholder="Warum wird dieser Bot gesperrt?" disabled={Boolean(busy)} />
        </label>
        <DashboardPrimaryAction><button type="submit" form="ct-primary-form-bot-ban-panel" className="cloudtix-workspace-action self-end" disabled={Boolean(busy) || !active}>{busy === "add" ? <Loader2 size={15} className="animate-spin" /> : <Ban size={15} />} Sperren & bereinigen</button></DashboardPrimaryAction>
      </form>
    </section>
    <section className={CARD}>
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-bold">Gesperrte Bots · {bots.length}</h2><button type="button" className="cloudtix-workspace-action is-secondary" onClick={() => void load()} disabled={Boolean(busy)}><RefreshCw size={14} /> Aktualisieren</button></div>
      {!bots.length && <p className="mt-5 text-sm text-slate-500">Noch keine Bots gesperrt.</p>}
      <div className="mt-5 space-y-3">{bots.map((entry) => <article key={entry.bot_id} className="rounded-2xl border border-white/10 bg-black p-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 gap-3"><Bot size={20} className="shrink-0 text-slate-400" /><div className="min-w-0"><h3 className="break-words font-bold">{entry.name}</h3><p className="mt-1 break-all font-mono text-xs text-slate-500">{entry.bot_id}</p>{entry.reason && <p className="mt-2 break-words text-sm text-slate-400">{entry.reason}</p>}</div></div>
          <div className="flex flex-wrap gap-2"><button type="button" disabled={Boolean(busy) || entry.cleanup?.status === "running"} className="cloudtix-workspace-action is-secondary" onClick={() => void act(entry.bot_id, () => api.cleanupBotBan(entry.bot_id), "Bereinigung gestartet.")}><RefreshCw size={14} /> Erneut bereinigen</button><button type="button" disabled={Boolean(busy)} className="cloudtix-workspace-action is-secondary" onClick={() => void act(entry.bot_id, () => api.removeBlockedBot(entry.bot_id), "Von der Sperrliste entfernt. Bestehende Discord-Bans bleiben erhalten.")}><Trash2 size={14} /> Entfernen</button></div>
        </div>
        <p className="mt-4 text-xs leading-6 text-slate-500">{entry.cleanup ? `${STATUS[entry.cleanup.status] || entry.cleanup.status} · ${entry.cleanup.deleted} Nachrichten gelöscht · ${entry.cleanup.channels} Kanäle geprüft · ${entry.cleanup.errors} nicht erreichbare oder fehlgeschlagene Schritte` : "Bann und Bereinigung werden vorbereitet …"}</p>
      </article>)}</div>
      <p className="mt-5 text-xs leading-6 text-slate-500">Entfernen beendet die automatische Sperre und laufende Bereinigung. Bestehende Server-Bans werden dadurch nicht aufgehoben; gelöschte Nachrichten werden nicht wiederhergestellt.</p>
    </section>
    <section className={CARD}><h2 className="text-lg font-bold">Letzte Aktionen</h2>
      {!events.length && <p className="mt-4 text-sm text-slate-500">Noch keine Aktionen erfasst.</p>}
      <ul className="mt-4 divide-y divide-white/10">{events.map((entry) => <li key={entry.id} className="py-3 text-xs leading-6 text-slate-400"><strong className="text-slate-200">{STATUS[entry.kind] || entry.kind}</strong><p className="break-all">Bot {entry.bot_id} · Server {entry.guild_id || "—"}</p><p>{entry.detail} · {new Date(entry.created_at * 1000).toLocaleString(websiteLocale())}</p></li>)}</ul>
    </section>
  </div>;
}
