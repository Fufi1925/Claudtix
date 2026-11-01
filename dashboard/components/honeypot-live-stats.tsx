"use client";

import { BRAND_LOGO } from "@/lib/brand";
import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { RefreshCw, Server, Shield, ShieldCheck } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { INVITE_URL } from "@/components/site-nav";
import { AdminLineChart } from "@/components/dashboard/admin-line-chart";

interface LiveStats {
  total_moderations: number; total_servers: number;
  moderations_7d: number; triggered_servers_7d: number;
  history: { day: string; moderations: number | null; servers: number | null }[];
  tracking_since: string; updated_at: string;
}
const invite = INVITE_URL;

export function HoneypotLiveStats() {
  const {language}=useLanguage();
  const t=(de:string,en:string)=>language === "de" ? de : en;
  const locale=language === "de" ? "de-DE" : "en-GB";
  const [data, setData] = useState<LiveStats | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let running = false;
    const load = async () => {
      if (running) return;
      running = true;
      try {
        const response = await fetch("/api/honeypot-stats", { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error("Unavailable");
        const result = await response.json();
        if (!result || !Array.isArray(result.history)) throw new Error("Invalid statistics response");
        if (!controller.signal.aborted) { setData(result); setError(false); }
      } catch {
        if (!controller.signal.aborted) setError(true);
      } finally {
        running = false;
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    load();
    const interval = window.setInterval(load, 30000);
    return () => { controller.abort(); window.clearInterval(interval); };
  }, [revision]);
  const metrics = [
    { label: t("Moderationen (7 Tage)","Moderations (7d)"), value: data?.moderations_7d, icon: ShieldCheck, color: "text-slate-300" },
    { label: t("Moderationen gesamt","Total Moderations"), value: data?.total_moderations, icon: Shield, color: "text-blue-400" },
    { label: t("Ausgelöste Server (7 Tage)","Triggered Servers (7d)"), value: data?.triggered_servers_7d, icon: Server, color: "text-slate-300" },
    { label: t("Server gesamt","Total Servers"), value: data?.total_servers, icon: Server, color: "text-slate-300" },
  ];
  return <main data-page-layout="honeypot" data-no-translate className="min-h-screen bg-transparent text-white">
    <header className="border-b border-white/[.07]"><div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-5 py-5">
      <Link href="/" className="flex items-center gap-3"><Image src={BRAND_LOGO} alt="CloudTIX" width={40} height={40} unoptimized className="rounded-xl object-cover" /><span className="text-lg font-semibold sm:text-xl">CloudTIX <span className="text-slate-500">/ Honeypot</span></span></Link>
      <a href={invite} target="_blank" rel="noopener noreferrer" className="shrink-0 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-black transition hover:bg-slate-200">{t("Bot einladen","Invite Bot")}</a>
    </div></header>
    <div className="mx-auto max-w-4xl space-y-6 px-5 pb-16 pt-10 sm:pt-14">
      <div className="honeypot-hero" data-public-reveal><div className="honeypot-radar" aria-hidden="true"><i/><i/><i/></div><p className="public-eyebrow">CloudTIX / HONEYPOT</p><h1 className="public-title">{t("Live-Statistiken","Live Statistics")}</h1><p className="mt-3 text-sm text-slate-500">{t("Aufgezeichnete Honeypot-Moderationen und Verlauf","Recorded Honeypot moderations and history")}</p></div>
      {error && <div role="status" className="flex items-center justify-between gap-3 rounded-xl border border-amber-400/20 bg-amber-400/5 p-4 text-sm text-amber-200"><p>{data ? t("Aktualisierung nicht verfügbar. Die letzte erfolgreiche Messung bleibt sichtbar.","Updates are unavailable. Showing the last successful reading.") : t("Live-Statistiken sind gerade nicht verfügbar.","Live statistics are currently unavailable.")}</p><button type="button" onClick={() => setRevision(value => value + 1)} className="rounded-lg border border-amber-400/20 p-2" aria-label={t("Erneut versuchen","Retry")}><RefreshCw className="h-4 w-4" /></button></div>}
      <div className="grid grid-cols-2 gap-4 sm:gap-5">{metrics.map(({ label, value, icon: Icon, color }) => <section key={label} data-public-reveal className="flex items-center gap-3 rounded-2xl border border-white/[.045] bg-[var(--cloudtix-card)] px-4 py-6 sm:gap-5 sm:p-7"><Icon className={`h-6 w-6 shrink-0 sm:h-7 sm:w-7 ${color}`} /><div className="min-w-0"><h2 className="text-xs text-slate-500 sm:text-base">{label}</h2><p className="mt-1 text-xl font-bold tabular-nums sm:text-3xl">{value === undefined ? loading ? "…" : "—" : value.toLocaleString(locale)}</p></div></section>)}</div>
      <section className="rounded-2xl border border-white/[.045] bg-[var(--cloudtix-card)] p-4 sm:p-6">
        {data ? <AdminLineChart labels={data.history.map(point => new Date(`${point.day}T12:00:00Z`).toLocaleDateString(locale, { month: "short", day: "numeric", timeZone: "UTC" }))}
          reihen={[{ key: "moderations", name: t("Moderationen","Moderations Issued"), farbe: "#f5f5f5", werte: data.history.map(point => point.moderations) }, { key: "servers", name: t("Ausgelöste Server","Triggered Servers"), farbe: "#737373", werte: data.history.map(point => point.servers) }]} hoehe={330} responsive />
          : <div className="grid h-[330px] place-items-center text-sm text-slate-500">{loading ? t("Verlauf wird geladen …","Loading live history…") : t("Verlauf nicht verfügbar","History unavailable")}</div>}
      </section>
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs leading-relaxed text-slate-500"><p>{data ? `${t("Aktualisiert","Updated")} ${new Date(data.updated_at).toLocaleTimeString(locale)} · ${t("Aktualisierung alle 30 Sekunden","refreshes every 30 seconds")}` : t("Es werden keine geschätzten oder Beispieldaten angezeigt.","No estimated or sample statistics are shown.")}</p><Link href="/docs" className="text-slate-400 hover:text-white">{t("Dokumentation","Documentation")} ↗</Link></div>
      {data && <p className="text-xs leading-relaxed text-slate-600">{t("Tägliche Messwerte seit ","Daily history recorded since ")}{new Date(data.tracking_since).toLocaleDateString(locale)}. {t("Frühere Tage bleiben unbekannt. Die Gesamtzahl kann ältere erfolgreiche Moderationen enthalten. Tagesgrenzen folgen UTC; jeder Server zählt pro Zeitraum einmal.","Earlier days remain unknown. The total can include older successful moderations. Day boundaries use UTC; each server counts once per reporting period.")}</p>}
    </div>
  </main>;
}
