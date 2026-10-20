"use client";
import React, { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  Command,
  FileJson,
  Hash,
  LayoutGrid,
  Loader2,
  MessageSquare,
  Settings,
  ShieldCheck,
  Ticket,
  Users,
  Zap,
} from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { useWebsiteText } from "@/lib/i18n/use-website-text";
import { api } from "@/lib/api";
import { ConfigTransferPanel } from "./config-transfer-panel";
import { CloudySetupCurtain } from "@/components/cloudy/cloudy-dashboard-motion";
import { WEBSITE_REDUCED_MOTION_QUERY } from "@/lib/website-motion";

type Module = {
  key: string;
  label: string;
  configured: boolean;
  enabled: boolean;
  entries: number;
  path: string;
};
type Overview = {
  prefix: string;
  modules: Module[];
  active_count: number;
  total_count: number;
  completion: number;
  guild: {
    member_count: number;
    channel_count: number;
    role_count: number;
    bot_count: number;
    boost_level: number;
    boost_count: number;
    verification_level: string;
  };
};
function Count({ value }: { value: number }) {
  const [shown, setShown] = useState(value),
    previous = useRef(0);
  const { language } = useLanguage();
  useEffect(() => {
    if (
      document.hidden ||
      window.matchMedia(WEBSITE_REDUCED_MOTION_QUERY).matches
    ) {
      setShown(value);
      previous.current = value;
      return;
    }
    const from = previous.current;
    previous.current = value;
    let frame = 0;
    const start = performance.now();
    const draw = (now: number) => {
      if (document.hidden) {
        setShown(value);
        return;
      }
      const progress = Math.min(1, (now - start) / 850);
      setShown(
        Math.round(from + (value - from) * (1 - Math.pow(1 - progress, 3))),
      );
      if (progress < 1) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{shown.toLocaleString(language === "de" ? "de-DE" : "en-GB")}</>;
}
export function MonochromeOverview({
  guildId,
  data,
  premium,
  userName,
  userId,
  onOpenModules,
}: {
  guildId: string;
  data: Overview;
  premium: any;
  userName?: string | null;
  userId?: string | null;
  onOpenModules: () => void;
}) {
  const { language } = useLanguage(),
    tr = useWebsiteText();
  const s = (de: string, en: string) => (language === "de" ? de : en);
  const [tab, setTab] = useState<"overview" | "backup">("overview");
  const root = `/dashboard/guild/${guildId}`;
  const verificationLevels: Record<string, [string, string]> = {
    none: ["Keine", "None"],
    low: ["Niedrig", "Low"],
    medium: ["Mittel", "Medium"],
    high: ["Hoch", "High"],
    highest: ["Sehr hoch", "Highest"],
  };
  const verification =
    verificationLevels[data.guild.verification_level.toLowerCase()];
  const completion = Math.max(0, Math.min(100, data.completion));
  const metrics = [
    {
      label: s("Mitglieder", "Members"),
      value: data.guild.member_count,
      icon: Users,
      detail: s("Deine Community", "Your community"),
    },
    {
      label: s("Kanäle", "Channels"),
      value: data.guild.channel_count,
      icon: Hash,
      detail: s("Raum für Austausch", "Room for conversation"),
    },
    {
      label: s("Aktive Module", "Active modules"),
      value: data.active_count,
      icon: LayoutGrid,
      detail: s(
        `von ${data.total_count} Modulen`,
        `of ${data.total_count} modules`,
      ),
    },
    {
      label: s("Rollen", "Roles"),
      value: data.guild.role_count,
      icon: ShieldCheck,
      detail: s("Struktur & Berechtigungen", "Structure & permissions"),
    },
  ];
  return (
    <div
      className="mono-overview"
      data-no-translate={tab === "overview" || undefined}
    >
      <CloudySetupCurtain guildId={guildId} onStart={onOpenModules} />
      <div className="mono-overview-tabs" data-no-translate>
        <button
          aria-pressed={tab === "overview"}
          onClick={() => setTab("overview")}
        >
          <LayoutGrid size={14} />
          {s("Übersicht", "Overview")}
        </button>
        <button
          aria-pressed={tab === "backup"}
          onClick={() => setTab("backup")}
        >
          <FileJson size={14} />
          {s("Konfiguration", "Configuration")}
        </button>
      </div>
      {tab === "backup" ? (
        <ConfigTransferPanel guildId={guildId} />
      ) : (
        <>
          <section className="mono-hero">
            <div>
              <p className="mono-eyebrow">
                <span />
                {s(
                  "DEINE COMMUNITY, AUF EINEN BLICK",
                  "YOUR COMMUNITY, AT A GLANCE",
                )}
              </p>
              <h1>
                {s("Alles unter", "Everything under")}
                <br />
                <span>{s("Kontrolle.", "control.")}</span>
              </h1>
              <p className="mono-hero-copy">
                {s("Willkommen zurück", "Welcome back")}
                {userName ? `, ${userName}` : ""}.<br />
                {s(
                  "Ein Ort für deinen Server. Bereit für das, was kommt.",
                  "One place for your server. Ready for what’s next.",
                )}
              </p>
              <button
                className="mono-button mono-button-white"
                onClick={onOpenModules}
              >
                {s("Module entdecken", "Explore modules")}
                <ArrowUpRight size={16} />
              </button>
            </div>
            <div className="mono-orbit" aria-hidden="true">
              <div className="mono-orbit-ring mono-ring-one" />
              <div className="mono-orbit-ring mono-ring-two" />
              <div className="mono-orbit-ring mono-ring-three" />
              <span className="mono-orbit-core">
                <Command size={34} />
              </span>
              <span className="mono-orbit-satellite mono-satellite-one">
                <ShieldCheck size={16} />
              </span>
              <span className="mono-orbit-satellite mono-satellite-two">
                <MessageSquare size={15} />
              </span>
              <span className="mono-orbit-satellite mono-satellite-three">
                <Zap size={15} />
              </span>
              <span className="mono-orbit-caption">
                {s("DEIN RAUM. VERBUNDEN.", "YOUR SPACE. CONNECTED.")}
              </span>
            </div>
            <span className="mono-hero-index">01 / WORKSPACE</span>
          </section>
          <section
            className="mono-metrics"
            aria-label={s("Serverzahlen", "Server metrics")}
          >
            {metrics.map((metric, index) => (
              <div
                className="mono-metric"
                key={metric.label}
                style={{ "--mono-order": index } as React.CSSProperties}
              >
                <div>
                  <span>{metric.label}</span>
                  <metric.icon size={16} />
                </div>
                <strong>
                  <Count value={metric.value} />
                </strong>
                <small>{metric.detail}</small>
              </div>
            ))}
          </section>
          <div className="mono-overview-grid">
            <MonochromeActivity guildId={guildId} />
            <section className="mono-card mono-setup-status">
              <div className="mono-section-heading">
                <span className="mono-eyebrow">
                  {s("KONFIGURATION", "CONFIGURATION")}
                </span>
                <Settings size={15} />
              </div>
              <h2>{s("Dein Setup.", "Your setup.")}</h2>
              <p>
                {s(
                  "Kleine Schritte. Ein starker Server.",
                  "Small steps. A stronger server.",
                )}
              </p>
              <div className="mono-progress-number">
                {completion}
                <span>%</span>
              </div>
              <div
                className="mono-progress-track"
                role="progressbar"
                aria-label={s("Einrichtung abgeschlossen", "Setup completion")}
                aria-valuenow={completion}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <span style={{ width: `${completion}%` }} />
              </div>
              <div className="mono-setup-facts">
                <span>
                  <Check size={13} />
                  {data.active_count} {s("Module aktiv", "active modules")}
                </span>
                <span>
                  <Command size={13} />
                  {s("Präfix", "Prefix")}
                  <code>{data.prefix}</code>
                </span>
                <span>
                  <ShieldCheck size={13} />
                  {s("Sicherheitsstufe", "Verification level")}
                  <b>
                    {verification
                      ? s(...verification)
                      : tr(data.guild.verification_level)}
                  </b>
                </span>
              </div>
              <Link
                href={`${root}/setup`}
                className="mono-button mono-button-outline"
              >
                {s("Setup öffnen", "Open setup")}
                <ArrowUpRight size={15} />
              </Link>
            </section>
          </div>
          <section className="mono-quick-section">
            <div className="mono-section-heading">
              <div>
                <p className="mono-eyebrow">
                  {s("DIREKT DORTHIN", "PICK UP FROM HERE")}
                </p>
                <h2>{s("Was steht an?", "What’s next?")}</h2>
              </div>
              <span>
                {s("Deine Werkzeuge", "Your toolkit")}
                <ArrowDownRight size={14} />
              </span>
            </div>
            <div className="mono-quick-grid">
              {[
                {
                  path: "tickets",
                  icon: Ticket,
                  title: s("Tickets", "Tickets"),
                  text: s("Support, der ankommt.", "Support that connects."),
                },
                {
                  path: "welcome",
                  icon: Users,
                  title: s("Begrüßung", "Welcome"),
                  text: s(
                    "Der erste Eindruck zählt.",
                    "Make a great first impression.",
                  ),
                },
                {
                  path: "teamupdate",
                  icon: ShieldCheck,
                  title: s("Team-Updates", "Team updates"),
                  text: s(
                    "Dein Team. Auf einem Stand.",
                    "Your team, on the same page.",
                  ),
                },
                {
                  path: "logging",
                  icon: Activity,
                  title: s("Protokolle", "Logs"),
                  text: s("Wissen, was passiert.", "Know what’s happening."),
                },
              ].map((item) => (
                <Link
                  className="mono-quick-link"
                  href={`${root}/${item.path}`}
                  key={item.path}
                >
                  <span className="mono-quick-icon">
                    <item.icon size={19} />
                  </span>
                  <ArrowUpRight size={15} />
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </Link>
              ))}
            </div>
          </section>
          <section className="mono-card mono-modules">
            <div className="mono-section-heading">
              <div>
                <p className="mono-eyebrow">
                  {s("DEIN SYSTEM", "YOUR SYSTEM")}
                </p>
                <h2>{s("Module im Überblick", "Modules at a glance")}</h2>
              </div>
              <button onClick={onOpenModules} className="mono-text-button">
                {s("Alle Module", "All modules")}
                <ArrowRight size={14} />
              </button>
            </div>
            <div className="mono-module-grid">
              {data.modules.slice(0, 12).map((module) => (
                <Link
                  key={module.key}
                  href={`${root}/${module.path.replace(/^\//, "")}`}
                  className="mono-module-item"
                >
                  <span
                    className={`mono-module-icon ${module.enabled && module.configured ? "mono-module-configured" : ""}`}
                  >
                    {module.enabled && module.configured ? (
                      <Check size={14} />
                    ) : (
                      <LayoutGrid size={14} />
                    )}
                  </span>
                  <div>
                    <b>{tr(module.label)}</b>
                    <small>
                      {module.enabled
                        ? module.configured
                          ? s("Eingerichtet", "Configured")
                          : s("Noch nicht eingerichtet", "Not configured")
                        : s("Deaktiviert", "Disabled")}
                    </small>
                  </div>
                  <ChevronRight size={14} />
                </Link>
              ))}
            </div>
          </section>
          <div className="mono-plan-strip">
            <span>
              <span className="mono-plan-mark">C</span>
              <b>
                {premium?.tester_access
                  ? "Tester Premium"
                  : premium?.frozen
                    ? s("Premium pausiert", "Premium paused")
                    : premium?.active
                      ? "CloudTIX Premium"
                      : "CloudTIX Free"}
              </b>
            </span>
            <Link href={`${root}/premium`}>
              {s("Tarif verwalten", "Manage plan")}
              <ArrowUpRight size={14} />
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
function MonochromeActivity({ guildId }: { guildId: string }) {
  const { language } = useLanguage(),
    s = (de: string, en: string) => (language === "de" ? de : en);
  const id = useId().replace(/:/g, "");
  const [days, setDays] = useState(30),
    [data, setData] = useState<{
      days: string[];
      daily: number[];
      total: number;
      complete: boolean;
    } | null>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(false),
    [retry, setRetry] = useState(0),
    [hover, setHover] = useState<number | null>(null);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    setData(null);
    setHover(null);
    api
      .getGuildActivity(guildId, days)
      .then((value) => {
        if (active) setData(value);
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [guildId, days, retry]);
  const values = (data?.daily || []).map((value) =>
      Math.max(0, Number(value) || 0),
    ),
    max = Math.max(1, ...values),
    w = 640,
    h = 170;
  const points = values.map((value, i) => ({
    x: values.length > 1 ? (i / (values.length - 1)) * w : w / 2,
    y: h - (value / max) * (h - 15),
  }));
  const path = points
      .map(
        (point, i) =>
          `${i ? "L" : "M"}${point.x.toFixed(2)},${point.y.toFixed(2)}`,
      )
      .join(" "),
    fill = points.length
      ? `${path} L${points[points.length - 1].x},${h} L${points[0].x},${h} Z`
      : "";
  const format = (date: string) =>
    new Date(`${date}T00:00:00Z`).toLocaleDateString(
      language === "de" ? "de-DE" : "en-GB",
      { day: "2-digit", month: "short", timeZone: "UTC" },
    );
  return (
    <section className="mono-card mono-activity">
      <div className="mono-section-heading">
        <div>
          <p className="mono-eyebrow">
            {s("DEIN SERVER IN BEWEGUNG", "YOUR SERVER IN MOTION")}
          </p>
          <h2>{s("Aktivität", "Activity")}</h2>
        </div>
        <div className="mono-chart-ranges">
          {[7, 30, 90].map((value) => (
            <button
              key={value}
              aria-pressed={days === value}
              onClick={() => setDays(value)}
            >
              {value}
              {s("T", "D")}
            </button>
          ))}
        </div>
      </div>
      <div className="mono-chart-total">
        {loading ? (
          <span className="mono-skeleton-number" />
        ) : error || !data ? (
          "—"
        ) : (
          <Count value={data.total} />
        )}
        <span>{s("erfasste Aktionen", "recorded actions")}</span>
      </div>
      <div className="mono-chart">
        <div className="mono-chart-y">
          <span>{data ? max.toLocaleString() : "—"}</span>
          <span>{data ? Math.round(max / 2).toLocaleString() : "—"}</span>
          <span>{data ? "0" : "—"}</span>
        </div>
        <svg
          viewBox={`-8 -8 ${w + 16} ${h + 20}`}
          role="img"
          aria-label={s("Erfasste Serveraktivität", "Recorded server activity")}
          onPointerMove={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            setHover(
              Math.min(
                points.length - 1,
                Math.max(
                  0,
                  Math.round(
                    ((event.clientX - rect.left) / rect.width) *
                      (points.length - 1),
                  ),
                ),
              ),
            );
          }}
          onPointerLeave={() => setHover(null)}
        >
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="white" stopOpacity=".14" />
              <stop offset="100%" stopColor="white" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0, 0.5, 1].map((ratio) => (
            <line
              key={ratio}
              x1={0}
              x2={w}
              y1={h * ratio}
              y2={h * ratio}
              stroke="#29292d"
              strokeDasharray="3 7"
            />
          ))}
          {!loading && !error && points.length > 0 && data?.total !== 0 && (
            <>
              <path d={fill} fill={`url(#${id})`} className="mono-chart-fill" />
              <path
                d={path}
                fill="none"
                stroke="#eee"
                strokeWidth="2"
                strokeLinejoin="round"
                strokeLinecap="round"
                pathLength={1}
                className="mono-chart-line"
              />
              {hover !== null && points[hover] && (
                <g>
                  <line
                    x1={points[hover].x}
                    x2={points[hover].x}
                    y1={0}
                    y2={h}
                    stroke="#777"
                    strokeDasharray="3 5"
                  />
                  <circle
                    cx={points[hover].x}
                    cy={points[hover].y}
                    r={5}
                    fill="#fff"
                    stroke="#111"
                    strokeWidth={3}
                  />
                </g>
              )}
            </>
          )}
        </svg>
        {loading ? (
          <span className="mono-chart-empty">
            <Loader2 size={19} className="animate-spin" />
          </span>
        ) : error ? (
          <span className="mono-chart-empty">
            {s(
              "Aktivität konnte nicht geladen werden.",
              "Activity could not be loaded.",
            )}
            <button
              className="mono-text-button"
              onClick={() => setRetry((v) => v + 1)}
            >
              {s("Erneut versuchen", "Try again")}
            </button>
          </span>
        ) : !data?.total ? (
          <span className="mono-chart-empty">
            {s(
              "Noch keine Aktivität in diesem Zeitraum.",
              "No activity recorded in this period.",
            )}
          </span>
        ) : null}
      </div>
      <div className="mono-chart-axis">
        {[
          data?.days?.[0],
          data?.days?.[Math.floor((data?.days?.length || 1) / 2)],
          data?.days?.[data?.days?.length - 1],
        ].map((day, index) => (
          <span key={index}>{day ? format(day) : "—"}</span>
        ))}
      </div>
      <div className="mono-chart-legend">
        <span>
          <i />
          {s("Aktionen auf deinem Server", "Actions on your server")}
        </span>
        <span>
          {hover !== null && values[hover] !== undefined && data?.days[hover]
            ? `${format(data.days[hover])} · ${values[hover]}`
            : s(`Letzte ${days} Tage`, `Last ${days} days`)}
        </span>
      </div>
      {data && !data.complete && (
        <p className="mono-muted">
          {s(
            "Ein Teil der Daten ist gerade nicht verfügbar.",
            "Some data is currently unavailable.",
          )}
        </p>
      )}
    </section>
  );
}
