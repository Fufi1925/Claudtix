"use client";

import { useState, type CSSProperties } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { websiteLocale } from "@/lib/i18n/locale";
import { useAccountAccent } from "@/components/account-accent-provider";

export type AdminActivity = {
  available: boolean;
  days: Array<{ date: string; count: number }>;
  types: Array<{ name: string; count: number }>;
  period_days: number;
};
const PALETTES = {
  white: ["var(--theme-chart-0, #f2f2f2)", "var(--theme-chart-1, #bfc0c0)", "var(--theme-chart-2, #737373)", "var(--theme-chart-3, #969696)", "var(--theme-chart-4, #d8d9d9)"],
  orange: ["#FF9F43", "#dd7c2d", "#a55a24", "#bbbbbb", "#666666"],
};
const tooltip = {
  background: "var(--theme-panel, #0d0e0e)",
  border: "1px solid var(--theme-line, #484848)",
  borderRadius: 12,
  color: "var(--theme-ink, #f2f2f2)",
};

export function AdminActivityCharts({
  activity,
  capturedAt,
}: {
  activity?: AdminActivity;
  capturedAt?: number;
}) {
  const { accent } = useAccountAccent();
  const colors = PALETTES[accent];
  const [range, setRange] = useState(30);
  const counts = new Map(
    activity?.days.map((day) => [day.date, day.count]) || [],
  );
  const end = Math.floor((capturedAt || 0) / 86400);
  const series =
    activity?.available && capturedAt
      ? Array.from({ length: range }, (_, index) => {
          const date = new Date((end - range + 1 + index) * 86400000)
            .toISOString()
            .slice(0, 10);
          return { date, count: counts.get(date) || 0 };
        })
      : [];
  const total = series.reduce((sum, day) => sum + day.count, 0);
  const typeTotal =
    activity?.types.reduce((sum, type) => sum + type.count, 0) || 0;
  const number = (value: number) => value.toLocaleString(websiteLocale());
  const empty = activity?.available
    ? "In diesem Zeitraum wurde noch keine Admin-Aktivität protokolliert."
    : "Für diesen Bereich sind noch keine Protokolldaten verfügbar.";

  return (
    <div className="ct-admin-reference-grid">
      <section className="ct-admin-reference-card">
        <header className="ct-admin-chart-heading">
          <div>
            <h2>Aktivität im Verlauf</h2>
            <p>
              {activity?.available
                ? `${number(total)} Aktionen · Ø ${number(Math.round((total / range) * 10) / 10)} pro Tag`
                : "Erfasste Admin-Aktionen"}
            </p>
          </div>
          <div className="ct-admin-range" aria-label="Zeitraum">
            {[7, 30, 90].map((days) => (
              <button
                key={days}
                type="button"
                aria-pressed={range === days}
                onClick={() => setRange(days)}
              >
                {days} Tage
              </button>
            ))}
          </div>
        </header>
        {total > 0 ? (
          <div className="ct-admin-chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={series}
                margin={{ left: -20, right: 8, top: 12, bottom: 0 }}
              >
                <defs>
                  <linearGradient
                    id="adminActivityAccent"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop
                      offset="0%"
                      stopColor={colors[0]}
                      stopOpacity={0.35}
                    />
                    <stop offset="100%" stopColor={colors[0]} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  stroke="#737373"
                  strokeOpacity={0.45}
                  vertical={false}
                />
                <XAxis
                  dataKey="date"
                  minTickGap={30}
                  stroke="#bfc0c0"
                  tick={{ fontSize: 10 }}
                  tickFormatter={(date) =>
                    new Date(`${date}T12:00:00Z`).toLocaleDateString(
                      websiteLocale(),
                      { day: "2-digit", month: "2-digit", timeZone: "UTC" },
                    )
                  }
                />
                <YAxis
                  allowDecimals={false}
                  stroke="#bfc0c0"
                  tick={{ fontSize: 10 }}
                />
                <Tooltip
                  contentStyle={tooltip}
                  itemStyle={{ color: colors[0] }}
                  labelStyle={{ color: "var(--theme-ink, #f2f2f2)" }}
                  formatter={(value) => [
                    number(Number(value ?? 0)),
                    "Aktionen",
                  ]}
                />
                <Area
                  dataKey="count"
                  type="monotone"
                  stroke={colors[0]}
                  strokeWidth={2}
                  fill="url(#adminActivityAccent)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="ct-admin-chart-empty">{empty}</p>
        )}
        <p className="ct-admin-chart-note">
          Protokollierte Aktionen · Kalendertage in UTC
        </p>
      </section>
      <section className="ct-admin-reference-card">
        <h2>
          Aktivität nach Typ <span>(letzte 90 Tage)</span>
        </h2>
        {typeTotal > 0 ? (
          <div className="ct-admin-donut-layout">
            <div className="ct-admin-donut">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={activity?.types}
                    dataKey="count"
                    nameKey="name"
                    innerRadius={62}
                    outerRadius={88}
                    stroke="#0d0e0e"
                    paddingAngle={2}
                    isAnimationActive={false}
                  >
                    {activity?.types.map((type, index) => (
                      <Cell
                        key={type.name}
                        fill={colors[index % colors.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={tooltip}
                    itemStyle={{ color: "var(--theme-ink, #f2f2f2)" }}
                    formatter={(value) => number(Number(value ?? 0))}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="ct-admin-type-list">
              <strong>{number(typeTotal)}</strong>
              <p>Erfasste Admin-Aktionen</p>
              {activity?.types.map((type, index) => {
                const share = Math.round((type.count / typeTotal) * 100);
                return (
                  <div key={type.name}>
                    <span>
                      <i
                        style={{ background: colors[index % colors.length] }}
                      />
                      {type.name}
                    </span>
                    <b>
                      {number(type.count)} ({share}%)
                    </b>
                    <progress
                      max={typeTotal}
                      value={type.count}
                      style={
                        {
                          "--activity-type-color":
                            colors[index % colors.length],
                        } as CSSProperties
                      }
                    />
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <p className="ct-admin-chart-empty">{empty}</p>
        )}
      </section>
    </div>
  );
}
