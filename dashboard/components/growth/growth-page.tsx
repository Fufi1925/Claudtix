"use client";
import { PublicCount } from "@/components/public-count";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Layers,
  Loader2,
  MousePointerClick,
  Server,
  Sparkles,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { INVITE_URL } from "@/components/site-nav";
import { SUPPORT_INVITE } from "@/lib/legal";
import styles from "./growth.module.css";

type Point = {
  day: string;
  captured_at: number;
  servers: number;
  users: number;
};
type Growth = {
  mode: "live" | "demo";
  captured_at: number;
  metrics: {
    servers: number;
    users: number;
    shards: number;
    accounts: number | null;
    actions: number | null;
    panel_actions: number | null;
  };
  history: Point[];
  team: { id: string; actions: number | null }[];
};
function demo(): Growth {
  const today = new Date();
  const end = Date.UTC(
    today.getUTCFullYear(),
    today.getUTCMonth(),
    today.getUTCDate(),
  );
  const history = Array.from({ length: 181 }, (_, i) => {
    const at = end - (180 - i) * 86400000;
    return {
      day: new Date(at).toISOString().slice(0, 10),
      captured_at: at / 1000,
      servers: 40 + i * 2 + Math.floor(i / 10),
      users: 4000 + i * 173 + Math.floor((i * i) / 30),
    };
  });
  const last = history[history.length - 1];
  return {
    mode: "demo",
    captured_at: end / 1000,
    metrics: {
      servers: last.servers,
      users: last.users,
      shards: 2,
      accounts: 240,
      actions: 58400,
      panel_actions: 3200,
    },
    history,
    team: [
      { id: "1303627964734246944", actions: 84 },
      { id: "1033826242270609449", actions: 62 },
    ],
  };
}

export function GrowthPage() {
  const { language } = useLanguage();
  const copy = (de: string, en: string) => (language === "en" ? en : de);
  const [data, setData] = useState<Growth | null>(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [revision, setRevision] = useState(0);
  const [mode, setMode] = useState<"live" | "demo">("live");
  const [range, setRange] = useState("all"),
    [metric, setMetric] = useState<"servers" | "users">("servers");
  useEffect(() => {
    if (mode === "demo") {
      setData(demo());
      setLoading(false);
      setError("");
      return;
    }
    let active = true;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    fetch("/api/bot/bot/growth", {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok)
          throw new Error(
            copy(
              "Die Wachstumsdaten sind gerade nicht erreichbar.",
              "Growth data is currently unavailable.",
            ),
          );
        return response.json();
      })
      .then((value) => {
        if (active) setData(value);
      })
      .catch((reason) => {
        if (active) setError(reason.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [revision, language, mode]);
  const locale = language === "en" ? "en-GB" : "de-DE";
  const format = (value: number | null | undefined) =>
    typeof value === "number" ? value.toLocaleString(locale) : "—";
  const filtered = useMemo(() => {
    if (!data) return [];
    const end = Date.parse(
      data.history[data.history.length - 1]?.day + "T00:00:00Z",
    );
    const days = range === "all" ? Infinity : Number(range) * 30;
    return data.history
      .filter(
        (point) =>
          Date.parse(point.day + "T00:00:00Z") >= end - days * 86400000,
      )
      .map((point, index, rows) => {
        const previous = rows[index - 1];
        return {
          ...point,
          label: new Date(point.day + "T00:00:00Z").toLocaleDateString(locale, {
            day: "2-digit",
            month: "short",
          }),
          rate:
            previous && previous[metric] > 0
              ? Number(
                  (
                    ((point[metric] - previous[metric]) / previous[metric]) *
                    100
                  ).toFixed(2),
                )
              : null,
        };
      });
  }, [data, metric, range, locale]);
  const monthly = useMemo(() => {
    const result: { month: string; growth: number }[] = [];
    let previous: number | undefined;
    for (const row of filtered) {
      const month = row.day.slice(0, 7);
      let group = result.find((item) => item.month === month);
      if (!group) {
        group = { month, growth: 0 };
        result.push(group);
      }
      group.growth += previous === undefined ? 0 : row[metric] - previous;
      previous = row[metric];
    }
    return result;
  }, [filtered, metric]);
  const forecast = (key: "users" | "servers") => {
    if (!data || data.history.length < 2) return null;
    const rows = data.history.slice(-15);
    let total = 0,
      weights = 0;
    for (let i = 1; i < rows.length; i++) {
      const elapsed =
        (Date.parse(rows[i].day) - Date.parse(rows[i - 1].day)) / 86400000;
      if (elapsed <= 0) continue;
      total += ((rows[i][key] - rows[i - 1][key]) / elapsed) * i;
      weights += i;
    }
    return weights
      ? Math.max(0, Math.round(data.metrics[key] + (total / weights) * 30))
      : null;
  };
  const teamNames: Record<string, string> = {
    "1303627964734246944": "Fufi",
    "1033826242270609449": "Vexo",
  };
  return (
    <main className={styles.page} data-no-translate data-page-layout="growth">
      <header className={styles.heading}><div data-public-reveal>
        <p className={styles.eyebrow}>
          {copy("WACHSTUM & ENTWICKLUNG", "GROWTH & DEVELOPMENT")}
        </p>
        <h1>{copy("Wir wachsen.", "Growing together.")}<br /><span>{copy("Mit euch.", "With you.")}</span></h1>
        <p>
          {copy(
            "Verfolge die Entwicklung von CloudTIX. Server, Community und erfasste Aktionen – übersichtlich an einem Ort.",
            "Follow CloudTIX's development. Servers, community and recorded actions, all in one place.",
          )}
        </p>
      </div><div className={styles.growthArt} data-public-reveal="drift" aria-hidden="true"><span>CloudTIX / GROWTH</span><svg viewBox="0 0 400 220" fill="none"><path d="M10 200H390M10 150H390M10 100H390M10 50H390" /><path d="M15 195C75 192 85 170 120 168S165 137 198 145S265 62 300 79S345 35 385 15" /></svg><span>{copy("Jede Community zählt.", "Every community counts.")}</span></div></header>
      <div className={styles.controls}>
        <span className={styles.mode}>
          {data?.mode === "demo"
            ? copy("DEMO-DATEN", "DEMO DATA")
            : copy("BACKEND-DATEN", "BACKEND DATA")}
        </span>
        <button
          type="button"
          onClick={() => {
            setMode("live");
            setData(null);
            setRevision((value) => value + 1);
          }}
          disabled={loading}
        >
          {copy("Live aktualisieren", "Refresh live")}
        </button>
        <button
          type="button"
          onClick={() => {
            setMode("demo");
          }}
        >
          {copy("Demo ansehen", "View demo")}
        </button>
      </div>
      {error && (
        <p role="alert" className={styles.error}>
          {error}{" "}
          {copy(
            "Du kannst die ausdrücklich gekennzeichnete Demo öffnen.",
            "You can open the explicitly labeled demo.",
          )}
        </p>
      )}
      {loading && !data ? (
        <div className={styles.empty}>
          <Loader2 className="animate-spin" />
          <p>{copy("Statistiken werden geladen …", "Loading statistics …")}</p>
        </div>
      ) : (
        data && (
          <>
            <section data-public-reveal="line">
              <p className={styles.eyebrow}>
                {data.mode === "demo"
                  ? copy("BEISPIELDATEN", "SAMPLE DATA")
                  : copy("AKTUELLE ZÄHLER", "CURRENT COUNTERS")}
              </p>
              <h2>
                {data.mode === "demo"
                  ? copy("Demo im Überblick", "Demo overview")
                  : copy("Live im Einsatz", "Live in use")}
              </h2>
              <p className={styles.description}>
                {data.mode === "demo"
                  ? copy(
                      "Diese Ansicht enthält ausschließlich gekennzeichnete Beispielwerte.",
                      "This view contains labeled sample values only.",
                    )
                  : copy(
                      "Mitgliedschaften werden über alle Server gezählt. Historische Diagramme zeigen tatsächlich gespeicherte Messwerte; Aktionen sind erfasste Aufrufe.",
                      "Memberships are counted across all servers. Historical charts show recorded measurements; actions represent tracked calls.",
                    )}
              </p>
              <div className={styles.kpis}>
                {[
                  [
                    Users,
                    copy("MITGLIEDSCHAFTEN", "MEMBERSHIPS"),
                    data.metrics.users,
                  ],
                  [
                    Server,
                    copy("AKTUELLE SERVER", "CURRENT SERVERS"),
                    data.metrics.servers,
                  ],
                  [Layers, "SHARDS", data.metrics.shards],
                  [
                    Users,
                    copy("DASHBOARD-KONTEN", "DASHBOARD ACCOUNTS"),
                    data.metrics.accounts,
                  ],
                  [
                    Activity,
                    copy("BEFEHLSAUFRUFE", "COMMAND CALLS"),
                    data.metrics.actions,
                  ],
                  [
                    MousePointerClick,
                    copy("DASHBOARD-AKTIONEN", "DASHBOARD ACTIONS"),
                    data.metrics.panel_actions,
                  ],
                ].map(([Icon, label, value]) => {
                  const Symbol = Icon as typeof Users;
                  return (
                    <article data-public-reveal key={String(label)}>
                      <span>
                        <Symbol size={17} />
                        {String(label)}
                      </span>
                      <strong><PublicCount value={value as number | null} locale={locale} /></strong>
                    </article>
                  );
                })}
              </div>
            </section>
            <section data-public-reveal className={styles.chartCard}>
              <div className={styles.chartHeading}>
                <div>
                  <p className={styles.eyebrow}>
                    {copy("HISTORISCHE DATEN", "HISTORICAL DATA")}
                  </p>
                  <h2>
                    {copy("Wachstum über Zeit", "Growth over time")} ·{" "}
                    {metric === "servers"
                      ? copy("Server", "Servers")
                      : copy("Mitgliedschaften", "Memberships")}
                  </h2>
                </div>
                <div className={styles.segment}>
                  {(["servers", "users"] as const).map((value) => (
                    <button
                      type="button"
                      key={value}
                      aria-pressed={metric === value}
                      onClick={() => setMetric(value)}
                    >
                      {value === "servers"
                        ? copy("Server", "Servers")
                        : copy("Nutzer", "Users")}
                    </button>
                  ))}
                </div>
              </div>
              <div className={styles.ranges}>
                {[
                  ["1", copy("1 Monat", "1 month")],
                  ["3", copy("3 Monate", "3 months")],
                  ["6", copy("6 Monate", "6 months")],
                  ["all", copy("Alle", "All")],
                ].map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={range === key}
                    onClick={() => setRange(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {filtered.length < 2 ? (
                <p className={styles.empty}>
                  {copy(
                    "Der Verlauf beginnt mit den ersten Messwerten. Für ein Diagramm werden mindestens zwei erfasste Tage benötigt.",
                    "History starts with the first measurements. A chart requires at least two recorded days.",
                  )}
                </p>
              ) : (
                <div
                  className={styles.chart}
                  role="img"
                  aria-label={copy(
                    "Historisches Wachstum als Flächendiagramm",
                    "Historical growth area chart",
                  )}
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={filtered}>
                      <defs>
                        <linearGradient
                          id="growth-fill"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop
                            offset="0%"
                            stopColor="#bbbbbb"
                            stopOpacity={0.3}
                          />
                          <stop
                            offset="100%"
                            stopColor="#bbbbbb"
                            stopOpacity={0}
                          />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke="#343434" vertical={false} />
                      <XAxis
                        dataKey="label"
                        stroke="#979797"
                        tick={{ fontSize: 10 }}
                        minTickGap={35}
                      />
                      <YAxis
                        stroke="#979797"
                        tick={{ fontSize: 10 }}
                        width={65}
                        tickFormatter={(value) => format(Number(value))}
                      />
                      <Tooltip
                        contentStyle={{
                          background: "var(--theme-panel, #191919)",
                          border: "1px solid var(--theme-line, #484848)",
                          borderRadius: 12,
                          color: "var(--theme-ink, #fff)",
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey={metric}
                        name={
                          metric === "servers"
                            ? copy("Server", "Servers")
                            : copy("Nutzer", "Users")
                        }
                        stroke="#c9c9c9"
                        strokeWidth={2.5}
                        fill="url(#growth-fill)"
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
              <p className={styles.small}>
                {copy("Erfasste Tage", "Recorded days")}: {filtered.length} ·{" "}
                {copy("Letzter Stand", "Updated")}:{" "}
                {new Date(data.captured_at * 1000).toLocaleString(locale)}
              </p>
            </section>
            <div className={styles.chartGrid}>
              <section data-public-reveal className={styles.chartCard}>
                <h2>
                  {copy("Monatliches Netto-Wachstum", "Monthly net growth")}
                </h2>
                <div className={styles.smallChart}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={monthly}>
                      <CartesianGrid stroke="#343434" vertical={false} />
                      <XAxis
                        dataKey="month"
                        stroke="#979797"
                        tick={{ fontSize: 10 }}
                      />
                      <YAxis stroke="#979797" tick={{ fontSize: 10 }} />
                      <Tooltip
                        contentStyle={{
                          background: "var(--theme-panel, #191919)",
                          border: "1px solid var(--theme-line, #484848)",
                        }}
                      />
                      <Bar
                        dataKey="growth"
                        name={copy("Veränderung", "Change")}
                        fill="#b8b8b8"
                        radius={[5, 5, 0, 0]}
                        isAnimationActive={false}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <p className={styles.small}>
                  {copy(
                    "Nur der erfasste Zeitraum; angefangene Monate können unvollständig sein.",
                    "Recorded intervals only; partial months may be incomplete.",
                  )}
                </p>
              </section>
              <section data-public-reveal className={styles.chartCard}>
                <h2>{copy("Wachstumsrate", "Growth rate")}</h2>
                <div className={styles.smallChart}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={filtered}>
                      <CartesianGrid stroke="#343434" vertical={false} />
                      <XAxis
                        dataKey="label"
                        stroke="#979797"
                        tick={{ fontSize: 10 }}
                        minTickGap={35}
                      />
                      <YAxis
                        stroke="#979797"
                        tick={{ fontSize: 10 }}
                        unit="%"
                      />
                      <Tooltip
                        contentStyle={{
                          background: "var(--theme-panel, #191919)",
                          border: "1px solid var(--theme-line, #484848)",
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="rate"
                        name={copy(
                          "Änderung zum letzten Messwert (%)",
                          "Change from previous measurement (%)",
                        )}
                        stroke="#e3c487"
                        dot={false}
                        isAnimationActive={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </section>
            </div>
            <section data-public-reveal="line">
              <p className={styles.eyebrow}>{copy("PROGNOSE", "FORECAST")}</p>
              <h2>
                <Sparkles size={27} />
                {copy("In 30 Tagen", "In 30 days")}
              </h2>
              <p className={styles.description}>
                {copy(
                  "Schätzung aus den letzten erfassten Intervallen, jüngere Werte stärker gewichtet. Keine Garantie.",
                  "Estimate from recent recorded intervals, weighted toward newer measurements. Not a guarantee.",
                )}
              </p>
              <div className={styles.forecast}>
                {(["users", "servers"] as const).map((key) => (
                  <article key={key}>
                    <span>
                      {key === "users"
                        ? copy("Mitgliedschaften", "Memberships")
                        : copy("Server", "Servers")}
                    </span>
                    <strong>{format(forecast(key))}</strong>
                  </article>
                ))}
              </div>
            </section>
            <section data-public-reveal className={styles.chartCard}>
              <h2>
                {copy(
                  "Team-Aktivität · letzte 30 Tage",
                  "Team activity · last 30 days",
                )}
              </h2>
              <p className={styles.description}>
                {copy(
                  "Erfasste Dashboard-Aktionen unserer öffentlichen Teammitglieder.",
                  "Recorded dashboard actions by our public team members.",
                )}
              </p>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Team</th>
                    <th>{copy("Aktionen", "Actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {[...data.team]
                    .sort((a, b) => (b.actions ?? -1) - (a.actions ?? -1))
                    .map((member, index) => (
                      <tr key={member.id}>
                        <td>{index + 1}</td>
                        <td>
                          <Link href={`/team/${member.id}`}>
                            {teamNames[member.id] || "CloudTIX Team"}
                          </Link>
                        </td>
                        <td>{format(member.actions)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </section>
          </>
        )
      )}
      <section data-public-reveal="line">
        <p className={styles.eyebrow}>
          {copy("UNSERE GESCHICHTE", "OUR STORY")}
        </p>
        <h2>
          {copy(
            "CloudTIX wächst mit deiner Community",
            "CloudTIX grows with your community",
          )}
        </h2>
        <div className={styles.story}>
          {[
            [
              copy("Ein Ort für deinen Server", "One place for your server"),
              copy(
                "Tickets, Schutz und Automationen werden gemeinsam im Dashboard eingerichtet.",
                "Configure tickets, protection and automations together in the dashboard.",
              ),
            ],
            [
              copy("Gemeinsam verbessern", "Improve together"),
              copy(
                "Ideen und Rückmeldungen aus der Community helfen bei der Weiterentwicklung.",
                "Community ideas and feedback guide development.",
              ),
            ],
            [
              copy("Weiterentwickeln", "Keep evolving"),
              copy(
                "Neue Funktionen und Änderungen bleiben über die vorhandenen Dokumentations- und Testerbereiche nachvollziehbar.",
                "New features and changes can be followed through our documentation and tester areas.",
              ),
            ],
          ].map(([title, text], index) => (
            <article key={title}>
              <small>0{index + 1}</small>
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </section>
      <section className={styles.cta}>
        <div>
          <h2>{copy("Werde Teil des Wachstums", "Be part of the growth")}</h2>
          <p>
            {copy(
              "Lade CloudTIX auf deinen Server ein und gestalte mit uns deine Community.",
              "Invite CloudTIX to your server and build your community with us.",
            )}
          </p>
        </div>
        <a href={INVITE_URL} target="_blank" rel="noopener noreferrer">
          {copy("Jetzt einladen", "Invite now")}
          <ArrowRight size={18} />
        </a>
        <a href={SUPPORT_INVITE} target="_blank" rel="noopener noreferrer">
          {copy("Support-Server", "Support server")}
        </a>
      </section>
    </main>
  );
}
