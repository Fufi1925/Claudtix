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
const COLORS = ["#98b5df", "#c5abcd", "#d8b27f", "#9b97d9"] as const;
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
              farbe="var(--user-chart-accent, #9cace1)"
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
          <div className="ct-activity-total"><strong>{total.toLocaleString(websiteLocale())}</strong><span>Erfasste Aktionen</span></div>
          <div className="ct-activity-stacked" role="img" aria-label={`${total} erfasste Aktionen`}>
            {types.map((type, i) => <span key={type.label} style={{ flexBasis: `${total ? type.count / total * 100 : 0}%`, background: COLORS[i % COLORS.length] }} />)}
          </div>
          <div className="ct-activity-type-list">
            {types.map((type, i) => <div key={type.label}>
              <span className="ct-activity-type-name"><i style={{ background: COLORS[i % COLORS.length] }} />{type.label}</span>
              <strong>{type.count.toLocaleString(websiteLocale())}</strong>
              <small>{total ? Math.round(type.count / total * 100) : 0}%</small>
            </div>)}
          </div>
          {!total && <p className="ct-muted">{unavailable}</p>}
        </section>
      </div>
      <div className="ct-overview-grid">
        {children}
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
      </div>
    </>
  );
}
