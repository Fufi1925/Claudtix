"use client";

import { type ReactNode, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { api } from "@/lib/api";
import { LineChart } from "@/components/ui/line-chart";
import { websiteLocale, useWebsiteLocale } from "@/lib/i18n/locale";

interface ActivityData {
  days: string[];
  daily: number[];
  total: number;
  types: { label: string; count: number }[];
  commands: { command: string; uses: number }[];
  complete: boolean;
}
// Dieselbe Farbe bedeutet in allen Diagrammen dasselbe.
const TONES: Record<string, string> = {
  Befehle: "var(--tone-blue, #98b5df)",
  "Panel-Aktionen": "var(--tone-yellow, #d8b27f)",
  Moderation: "var(--tone-pink, #c5abcd)",
};
const toneOf = (label: string) => TONES[label] || "var(--tone-rest, #8e8e96)";

/** Ring aus echten Anteilen. Sehr kleine Anteile bleiben als Strich sichtbar. */
function Donut({ types, total }: { types: { label: string; count: number }[]; total: number }) {
  const length = 2 * Math.PI * 42, gap = types.length > 1 ? 3 : 0;
  const sizes = types.map(type => Math.max(type.count / total * length - gap, 2));
  const scale = (length - gap * types.length) / sizes.reduce((sum, size) => sum + size, 0);
  let offset = 0;
  return <svg viewBox="0 0 100 100" className="ct-activity-ring" aria-hidden="true">
    {types.map((type, index) => {
      const size = sizes[index] * scale, start = offset;
      offset += size + gap;
      return <circle key={type.label} cx="50" cy="50" r="42" fill="none" stroke={toneOf(type.label)} strokeWidth="8"
        strokeDasharray={`${size} ${length - size}`} strokeDashoffset={-start} />;
    })}
  </svg>;
}

/** Durchschnitt je Wochentag aus den gemessenen Tagen, Montag zuerst. */
export function weekdayAverages(days: string[], daily: (number | null)[]) {
  const sums = Array.from({ length: 7 }, () => ({ total: 0, count: 0 }));
  days.forEach((day, index) => {
    const value = daily[index];
    if (typeof value !== "number" || !Number.isFinite(value)) return;
    const slot = sums[(new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7];
    slot.total += value; slot.count += 1;
  });
  return sums.map(slot => slot.count ? slot.total / slot.count : 0);
}
export function ServerActivity({
  guildId,
  children,
}: {
  guildId: string;
  children?: ReactNode;
}) {
  useWebsiteLocale();
  const [days, setDays] = useState(30);
  const [data, setData] = useState<ActivityData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    setData(null);
    api
      .getGuildActivity(guildId, days)
      .then((value) => {
        if (active) setData(value);
      })
      .catch(() => {
        if (active) {
          setData(null);
          setError(true);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [guildId, days]);
  const total = data?.total ?? 0;
  const types = (data?.types || []).filter(type => type.count > 0);
  const week = weekdayAverages(data?.days || [], data?.daily || []);
  const best = week.indexOf(Math.max(...week));
  // Der 1. Januar 2024 war ein Montag.
  const weekday = (index: number, style: "long" | "short") =>
    new Date(Date.UTC(2024, 0, 1 + index)).toLocaleDateString(websiteLocale(), { weekday: style, timeZone: "UTC" });
  const unavailable = error
    ? "Aktivität konnte nicht geladen werden."
    : loading
      ? "Aktivität wird geladen …"
      : "In diesem Zeitraum wurde noch keine Aktivität erfasst.";
  return (
    <>
      <div className="ct-overview-grid ct-overview-activity">
        <section className="ct-overview-card ct-activity-trend">
          <div className="ct-card-heading">
            <div>
              <h2>Aktivität im Verlauf</h2>
              <p>
                {total.toLocaleString(websiteLocale())} Aktionen · Ø{" "}
                {(total / days).toLocaleString(websiteLocale(), {
                  maximumFractionDigits: 1,
                })}{" "}
                pro Tag
              </p>
            </div>
            <div className="cloudtix-workspace-segmented">
              {[7, 30, 90].map((value) => (
                <button
                  type="button"
                  key={value}
                  aria-pressed={days === value}
                  onClick={() => setDays(value)}
                >
                  {value} Tage
                </button>
              ))}
            </div>
          </div>
          {loading ? (
            <div className="ct-chart-skeleton" role="status" aria-label="Aktivität wird geladen"><Loader2 size={18} className="animate-spin" /></div>
          ) : data && total ? (
            <LineChart
              name="Erfasste Aktionen"
              farbe="var(--tone-blue, #9cace1)"
              hoehe={320}
              appearance="workspace"
              daten={data.days.map((day, i) => ({
                label: new Date(`${day}T00:00:00Z`).toLocaleDateString(
                  websiteLocale(),
                  { day: "numeric", month: "short", timeZone: "UTC" },
                ),
                wert: typeof data.daily[i] === "number" && Number.isFinite(data.daily[i]) ? data.daily[i] : null,
              }))}
            />
          ) : (
            <p className="ct-muted">{unavailable}</p>
          )}
          {data && !data.complete && (
            <p className="ct-muted">
              Ein Teil der Daten ist gerade nicht verfügbar.
            </p>
          )}
        </section>
        <section className="ct-overview-card ct-activity-breakdown">
          <div className="ct-card-heading"><div><h2>Aktivität nach Typ</h2><p>In den letzten {days} Tagen</p></div></div>
          {total > 0 && <div className="ct-activity-split">
            <div className="ct-activity-donut" role="img" aria-label={`${total} erfasste Aktionen`}>
              <Donut types={types} total={total} />
              <div className="ct-activity-total"><strong>{total.toLocaleString(websiteLocale())}</strong><span>Aktionen</span></div>
            </div>
            <div className="ct-activity-type-list">
              {types.map((type) => <div key={type.label}>
                <span className="ct-activity-type-name"><i style={{ background: toneOf(type.label) }} />{type.label}</span>
                <strong>{type.count.toLocaleString(websiteLocale())}</strong>
              </div>)}
            </div>
          </div>}
          {!total && <p className="ct-muted">{unavailable}</p>}
        </section>
      </div>
      <div className="ct-overview-grid ct-overview-trio">
        <section className="ct-overview-card">
          <div className="ct-card-heading">
            <div>
              <h2>Meistgenutzte Befehle</h2>
              <p>In den letzten {days} Tagen</p>
            </div>
          </div>
          {data?.commands.length ? (
            <div className="ct-command-ranking">
              {data.commands.slice(0, 5).map((item) => (
                <div key={item.command}>
                  <code>{item.command}</code>
                  <span>{item.uses.toLocaleString(websiteLocale())}×</span>
                  <progress
                    max={Math.max(...data.commands.map((c) => c.uses), 1)}
                    value={item.uses}
                  />
                </div>
              ))}
            </div>
          ) : (
            <p className="ct-muted">
              {loading
                ? "Befehle werden geladen …"
                : error
                  ? "Befehlsnutzung ist gerade nicht verfügbar."
                  : "In diesem Zeitraum wurde noch kein Befehl genutzt."}
            </p>
          )}
        </section>
        {children}
        <section className="ct-overview-card">
          <div className="ct-card-heading"><div>
            <h2>Starke Tage</h2>
            <p>{total ? <>Am meisten los ist am <span>{weekday(best, "long")}</span>.</> : unavailable}</p>
          </div></div>
          {total > 0 && <div className="ct-weekdays" role="img" aria-label="Aktionen im Schnitt je Wochentag">
            {week.map((value, index) => <div key={index} data-best={index === best || undefined}>
              <i style={{ height: `${Math.max(value / week[best] * 100, 3)}%` }} /><small>{weekday(index, "short")}</small>
            </div>)}
          </div>}
        </section>
      </div>
    </>
  );
}
