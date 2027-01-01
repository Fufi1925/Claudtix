"use client";

import { useEffect, useState, type ElementType } from "react";
import { Activity, Hash, Shield, Users } from "lucide-react";
import { api } from "@/lib/api";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { websiteLocale } from "@/lib/i18n/locale";

/** Discord erlaubt höchstens so viele Kanäle und Rollen je Server. */
const CHANNEL_LIMIT = 500, ROLE_LIMIT = 250;

function Bars({ values, label }: { values: number[]; label: string }) {
  const top = Math.max(...values, 1);
  return <div className="ct-metric-bars" role="img" aria-label={label}>
    {values.map((value, index) => <i key={index} style={{ height: `${Math.max(value / top * 100, 8)}%` }} />)}
  </div>;
}

function Metric({ icon: Icon, tone, label, note, rising, value, children }: {
  icon: ElementType; tone: string; label: string; note?: string; rising?: boolean; value: number | null; children?: React.ReactNode;
}) {
  return <div className="cloudtix-workspace-stat ct-metric" data-tone={tone}>
    <div className="ct-metric-head"><Icon size={17} aria-hidden="true" /><span>{label}</span>{note && <small data-rising={rising || undefined}>{note}</small>}</div>
    <strong>{value === null ? "–" : value.toLocaleString(websiteLocale())}</strong>
    <div className="ct-metric-foot">{children}</div>
  </div>;
}

export function OverviewMetrics({ guildId, members, channels, categories, roles }: {
  guildId: string; members: number; channels: number; categories: number; roles: number;
}) {
  const en = useLanguage().language === "en";
  const t = (de: string, enText: string) => en ? enText : de;
  const [history, setHistory] = useState<number[]>([]);
  const [activity, setActivity] = useState<{ total: number; daily: number[] } | null>(null);
  useEffect(() => {
    let active = true;
    setHistory([]); setActivity(null);
    api.getGuildHistory(guildId, 14)
      .then((data) => { if (active) setHistory((data?.members || []).filter((value: unknown): value is number => typeof value === "number")); })
      .catch(() => {});
    api.getGuildActivity(guildId, 7)
      .then((data) => { if (active && Array.isArray(data?.daily)) setActivity({ total: Number(data.total) || 0, daily: data.daily.map((value: unknown) => Number(value) || 0) }); })
      .catch(() => {});
    return () => { active = false; };
  }, [guildId]);
  const change = history.length > 1 ? members - history[0] : null;
  const limit = (used: number, max: number, noun: string) => <>
    <span className="ct-metric-limit" role="img" aria-label={t(`${used} von ${max} ${noun} belegt`, `${used} of ${max} ${noun} used`)}><i style={{ width: `${Math.min(used / max * 100, 100)}%` }} /></span>
    <small>{t(`von ${max} möglichen`, `of ${max} possible`)}</small>
  </>;
  return <section className="cloudtix-workspace-stat-grid" data-no-translate aria-label={t("Deine Serverzahlen", "Your server numbers")}>
    <Metric icon={Users} tone="green" label={t("Mitglieder", "Members")} value={members} rising={Boolean(change && change > 0)}
      note={change === null ? undefined : change === 0 ? t("unverändert", "unchanged") : `${change > 0 ? "+" : "−"}${Math.abs(change)} ${t("in 14 Tagen", "in 14 days")}`}>
      {history.length > 1
        ? <Bars values={history} label={t(`Mitglieder an ${history.length} gemessenen Tagen`, `Members over ${history.length} measured days`)} />
        : <small>{t("Der Verlauf erscheint nach ein paar Tagen.", "The trend appears after a few days.")}</small>}
    </Metric>
    <Metric icon={Hash} tone="blue" label={t("Kanäle", "Channels")} value={channels} note={`${categories} ${t("Kategorien", "categories")}`}>{limit(channels, CHANNEL_LIMIT, t("Kanälen", "channels"))}</Metric>
    <Metric icon={Shield} tone="violet" label={t("Rollen", "Roles")} value={roles}>{limit(roles, ROLE_LIMIT, t("Rollen", "roles"))}</Metric>
    <Metric icon={Activity} tone="yellow" label={t("Aktionen", "Actions")} value={activity?.total ?? null} note={t("in 7 Tagen", "in 7 days")}>
      {activity && <Bars values={activity.daily} label={t("Aktionen pro Tag", "Actions per day")} />}
    </Metric>
  </section>;
}
