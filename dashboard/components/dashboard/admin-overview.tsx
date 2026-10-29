"use client";

import { websiteLocale, useWebsiteLocale } from "@/lib/i18n/locale";
import React from "react";
import type { AdminStats } from "@/types/api";
import {
  AdminActivityCharts,
  type AdminActivity,
} from "./admin-activity-charts";
import {
  Activity,
  ArrowRight,
  Bot,
  CreditCard,
  FileText,
  Lightbulb,
  Server,
  ShieldCheck,
  Users,
} from "lucide-react";

export type AdminOverviewData = {
  activity?: AdminActivity;
  period_hours: number;
  captured_at: number;
  baseline_at: number;
  totals: { servers: number; users: number; premium_active: number };
  new: {
    servers: number;
    users: number;
    firewall_blocks: number;
    premium_purchases: number;
    ideas: number;
    applications: number;
  };
  pending: { premium_purchases: number; ideas: number; applications: number };
  system: {
    api_latency_ms: number | null;
    ready: boolean;
    guilds_available: boolean;
  };
};

type OpenTab = (tab: string) => void;
const format = (value: number | undefined) =>
  value == null ? "—" : value.toLocaleString(websiteLocale());

export function AdminOverview({
  data,
  stats,
  loading,
  onOpen,
}: {
  data: AdminOverviewData | null;
  stats?: AdminStats | null;
  loading: boolean;
  onOpen: OpenTab;
}) {
  useWebsiteLocale();
  const count = (value?: string) => value && /^\d+$/.test(value) ? Number(value) : undefined;
  const totals = [
    {
      label: "Verbundene Server",
      value: data?.totals.servers ?? count(stats?.active_servers),
      icon: Server,
      tab: "servers",
      delta: data?.new.servers,
      note: "Server-Verwaltung öffnen",
    },
    {
      label: "Erreichte Nutzer",
      value: data?.totals.users ?? count(stats?.total_users),
      icon: Users,
      tab: "dashusers",
      delta: data?.new.users,
      note: "Dashboard-Konten ansehen",
    },
    {
      label: "Premium-Konten",
      value: data?.totals.premium_active,
      icon: CreditCard,
      tab: "premium",
      delta: data?.new.premium_purchases,
      note: "Premium verwalten",
    },
  ];
  const activity = [
    {
      label: "Neue Server",
      value: data?.new.servers,
      note: "Netto-Wachstum",
      icon: Server,
      tab: "servers",
    },
    {
      label: "Neue Nutzer",
      value: data?.new.users,
      note: "Netto-Wachstum",
      icon: Users,
      tab: "dashusers",
    },
    {
      label: "Abgewehrte Anfragen",
      value: data?.new.firewall_blocks,
      note: "Durch die Firewall blockiert",
      icon: ShieldCheck,
      tab: "firewall",
    },
    {
      label: "Premium-Anfragen",
      value: data?.new.premium_purchases,
      note: `${format(data?.pending.premium_purchases)} noch offen`,
      icon: CreditCard,
      tab: "premium",
    },
    {
      label: "Neue Ideen",
      value: data?.new.ideas,
      note: `${format(data?.pending.ideas)} zu prüfen`,
      icon: Lightbulb,
      tab: "ideas",
    },
    {
      label: "Bewerbungen",
      value: data?.new.applications,
      note: `${format(data?.pending.applications)} noch offen`,
      icon: FileText,
      tab: "webapply",
    },
  ];
  const inbox = [
    {
      label: "Premium-Anfragen",
      value: data?.pending.premium_purchases,
      tab: "premium",
      icon: CreditCard,
    },
    {
      label: "Community-Ideen",
      value: data?.pending.ideas,
      tab: "ideas",
      icon: Lightbulb,
    },
    {
      label: "Bewerbungen",
      value: data?.pending.applications,
      tab: "webapply",
      icon: FileText,
    },
  ];
  const value = (number: number | undefined) =>
    loading ? "…" : format(number);

  return (
    <div className="cloudtix-admin-overview">
      <div className="cloudtix-admin-total-grid">
        {totals.map((metric) => {
          const change =
            metric.delta == null
              ? "—"
              : `${metric.delta > 0 ? "+" : ""}${format(metric.delta)}`;
          const hours = data
            ? Math.max(
                1,
                Math.round((data.captured_at - data.baseline_at) / 3600),
              )
            : 24;
          const period =
            hours >= 48 && hours % 24 === 0
              ? `${hours / 24} Tagen`
              : `${hours} Std.`;
          const hasComparison = Boolean(
            data && data.baseline_at > 0 && data.baseline_at < data.captured_at,
          );
          return (
            <button
              key={metric.label}
              type="button"
              className="cloudtix-admin-total ct-admin-metric"
              onClick={() => onOpen(metric.tab)}
              aria-label={`${metric.label}: ${value(metric.value)}. ${metric.note}`}
              title={metric.note}
            >
              <span className="ct-admin-metric-head">
                <span className="ct-admin-metric-icon">
                  <metric.icon size={19} />
                </span>
                <span
                  className="ct-admin-metric-change"
                  data-negative={(metric.delta ?? 0) < 0}
                >
                  {loading
                    ? "…"
                    : !data
                      ? "Noch keine Daten"
                      : metric.tab === "premium"
                        ? `${change} neue Anfragen`
                        : hasComparison
                          ? `${change} in ${period}`
                          : "Noch kein Vergleich"}
                </span>
              </span>
              <strong>{value(metric.value)}</strong>
              <span className="ct-admin-metric-bottom">
                <span>{metric.label}</span>
                <span className="ct-admin-mini-bars" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
              </span>
            </button>
          );
        })}
        <article className="ct-admin-reference-status">
          <span className="ct-admin-metric-icon">
            <ShieldCheck size={19} />
          </span>
          <strong>
            {loading
              ? "System wird geladen …"
              : !data
                ? "Systemdaten nicht verfügbar"
                : data.system.ready
                  ? "CloudTIX ist online"
                  : "CloudTIX startet"}
          </strong>
          <p>
            {data?.captured_at
              ? `Aktualisiert um ${new Date(data.captured_at * 1000).toLocaleTimeString(websiteLocale(), { hour: "2-digit", minute: "2-digit" })}`
              : "Warte auf die erste Aktualisierung"}
          </p>
        </article>
      </div>
      <AdminActivityCharts
        activity={data?.activity}
        capturedAt={data?.captured_at}
      />
      <div className="cloudtix-admin-overview-columns">
        <section>
          <div className="cloudtix-admin-overview-section-heading">
            <div>
              <h2>Was passiert bei CloudTIX?</h2>
              <p>Aktivität der letzten {data?.period_hours ?? 24} Stunden</p>
            </div>
            <Activity size={16} className="text-slate-500" />
          </div>
          <div className="cloudtix-admin-activity-grid">
            {activity.map((card) => (
              <button
                type="button"
                key={card.label}
                className="cloudtix-admin-activity-card"
                onClick={() => onOpen(card.tab)}
              >
                <card.icon size={17} />
                <span>
                  <strong>{value(card.value)}</strong>
                  <span>{card.label}</span>
                  <small>
                    {data ? card.note : "Noch keine Daten verfügbar"}
                  </small>
                </span>
              </button>
            ))}
          </div>
        </section>
        <section className="cloudtix-admin-inbox">
          <p>DEIN POSTEINGANG</p>
          <h2>Bereit für eine Entscheidung.</h2>
          <small>
            Öffne die ausstehenden Anfragen und begleite die nächsten Schritte.
          </small>
          <div className="cloudtix-admin-inbox-items">
            {inbox.map((item) => (
              <button
                type="button"
                key={item.label}
                onClick={() => onOpen(item.tab)}
              >
                <item.icon size={16} />
                <span>{item.label}</span>
                <strong>{value(item.value)}</strong>
                <ArrowRight size={13} />
              </button>
            ))}
          </div>
        </section>
      </div>
      <section
        className="cloudtix-admin-system-strip"
        aria-label="Systemzustand"
      >
        <div>
          <span>
            <Activity size={14} />
            API-Antwortzeit
          </span>
          <strong>
            {data?.system.api_latency_ms == null
              ? "Nicht verfügbar"
              : `${format(data.system.api_latency_ms)} ms`}
          </strong>
        </div>
        <div>
          <span>
            <Server size={14} />
            Server-Verbindung
          </span>
          <strong>
            {!data
              ? "Nicht verfügbar"
              : data.system.guilds_available
                ? "Verbindung hergestellt"
                : "Noch nicht bereit"}
          </strong>
        </div>
        <div>
          <span>
            <ShieldCheck size={14} />
            Systemkontrolle
          </span>
          <strong>
            <button
              type="button"
              onClick={() => onOpen("health")}
              className="inline-flex items-center gap-2 hover:text-white"
            >
              Zustand ansehen
              <ArrowRight size={12} />
            </button>
          </strong>
        </div>
      </section>
      <p className="cloudtix-admin-overview-note">
        <Bot size={12} />
        Server und Nutzer zeigen das Netto-Wachstum seit dem gespeicherten
        Vergleichspunkt.
      </p>
    </div>
  );
}
