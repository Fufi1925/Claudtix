"use client";

import { useEffect, useMemo, useState, type KeyboardEvent, type PointerEvent } from "react";
import { HONEYPOT_METRICS, honeypotBars, honeypotScale, type HoneypotBar, type HoneypotMetric, type PublicHoneypot } from "@/lib/honeypot";
import styles from "./honeypot-stats.module.css";

type Copy = (de: string, en: string) => string;
const RANGES = [14, 30, 84] as const;

/** One number at a time, so bars never compete with a second scale. */
export function HoneypotChart({ data, locale, t }: { data: PublicHoneypot; locale: string; t: Copy }) {
  // An older bot sends 14 days and no details. Only offer what has data behind it.
  const ranges = RANGES.filter((days) => days === 14 || data.history.length >= days);
  const metrics = HONEYPOT_METRICS.filter((key) => data.history.some((point) => point[key] !== null));
  const [range, setRange] = useState<number>(ranges.includes(30) ? 30 : 14);
  const [chosen, setMetric] = useState<HoneypotMetric>("moderations");
  const metric = metrics.includes(chosen) ? chosen : "moderations";
  const bars = useMemo(() => honeypotBars(data.history, metric, range), [data.history, metric, range]);
  const [active, setActive] = useState<number | null>(null);
  useEffect(() => setActive(null), [metric, range]);

  const top = honeypotScale(bars.map((bar) => bar.value));
  const sum = bars.reduce((total, bar) => total + (bar.value ?? 0), 0);
  const peak = bars.reduce((best, bar, index) => (bar.value ?? 0) > (bars[best]?.value ?? 0) ? index : best, 0);
  const number = (value: number) => value.toLocaleString(locale);
  const date = (day: string, long = false) => new Date(`${day}T12:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: long ? "long" : "short", ...(long ? { weekday: "long" as const } : {}), timeZone: "UTC" });
  const when = (bar: HoneypotBar) => bar.from === bar.to ? date(bar.from, true) : `${date(bar.from)} – ${date(bar.to)}`;
  const names: Record<HoneypotMetric, string> = { moderations: t("Maßnahmen", "Actions"), detections: t("Erkannte Verstöße", "Detected violations"), messages: t("Erfasste Nachrichten", "Recorded messages"), servers: t("Betroffene Server", "Affected servers") };
  const amount = (value: number | null) => {
    if (value === null) return t("Nicht erfasst", "Not recorded");
    const one: Record<HoneypotMetric, string> = { moderations: t("Maßnahme", "action"), detections: t("erkannter Verstoß", "detected violation"), messages: t("erfasste Nachricht", "recorded message"), servers: t("betroffener Server", "affected server") };
    const many: Record<HoneypotMetric, string> = { moderations: t("Maßnahmen", "actions"), detections: t("erkannte Verstöße", "detected violations"), messages: t("erfasste Nachrichten", "recorded messages"), servers: t("betroffene Server", "affected servers") };
    return `${number(value)} ${(value === 1 ? one : many)[metric]}`;
  };
  const period = range === 84 ? t("in 12 Wochen", "in 12 weeks") : t(`in ${range} Tagen`, `in ${range} days`);
  const current = active === null ? null : bars[active];
  const resting = metric === "servers" ? (bars[peak]?.value ? t(`Höchstens ${amount(bars[peak].value)} an einem Tag`, `${amount(bars[peak].value)} at most on one day`) : t("Kein Server betroffen", "No server affected")) : amount(sum);

  const move = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    setActive(Math.min(bars.length - 1, Math.max(0, Math.floor((event.clientX - box.left) / box.width * bars.length))));
  };
  const keys = (event: KeyboardEvent<HTMLDivElement>) => {
    const from = active ?? bars.length;
    const next = { ArrowLeft: from - 1, ArrowRight: active === null ? 0 : from + 1, Home: 0, End: bars.length - 1 }[event.key];
    if (next === undefined) { if (event.key === "Escape") setActive(null); return; }
    event.preventDefault(); setActive(Math.min(bars.length - 1, Math.max(0, next)));
  };

  return <section className={styles.chart} aria-labelledby="honeypot-chart-title">
    <header>
      <div>
        <h2 id="honeypot-chart-title">{t("Wann die Falle auslöst", "When the trap goes off")}</h2>
        <p className={styles.readout} aria-live="polite"><strong>{current ? amount(current.value) : resting}</strong> {current ? when(current) : metric === "servers" ? null : period}</p>
      </div>
      {ranges.length > 1 && <div className={styles.segments} role="group" aria-label={t("Zeitraum", "Period")}>
        {ranges.map((days) => <button key={days} type="button" aria-pressed={range === days} onClick={() => setRange(days)}>{days === 84 ? t("12 Wochen", "12 weeks") : t(`${days} Tage`, `${days} days`)}</button>)}
      </div>}
    </header>

    <div className={styles.plot} style={{ gridTemplateRows: "1fr" }}>
      <div className={styles.scale} aria-hidden="true">{[top, top / 2, 0].map((value) => <span key={value}>{number(value)}</span>)}</div>
      <div className={styles.bars} role="img" tabIndex={0} aria-label={`${names[metric]}: ${resting}${metric === "servers" ? "" : ` ${period}`}. ${t("Pfeiltasten lesen einzelne Werte vor.", "Arrow keys read single values.")}`}
        onPointerMove={move} onPointerDown={move} onPointerLeave={() => setActive(null)} onBlur={() => setActive(null)} onKeyDown={keys}>
        {bars.map((bar, index) => <span key={index} data-active={active === index || undefined} data-dim={active !== null && active !== index || undefined} data-zero={bar.value === 0 || undefined} data-unknown={bar.value === null || undefined}>
          <i style={{ height: `${(bar.value ?? 0) / top * 100}%`, transitionDelay: `${Math.min(index * 9, 260)}ms` }}>{index === peak && active === null && Boolean(bar.value) && <b>{number(bar.value!)}</b>}</i>
        </span>)}
      </div>
      <div className={styles.dates} aria-hidden="true"><span>{date(bars[0].from)}</span><span>{date(bars[Math.floor(bars.length / 2)].from)}</span><span>{t("Heute", "Today")}</span></div>
    </div>

    <footer>
      {metrics.length > 1 && <div className={styles.metrics} role="group" aria-label={t("Messwert", "Measure")}>
        {metrics.map((key) => <button key={key} type="button" aria-pressed={metric === key} onClick={() => setMetric(key)}>{names[key]}</button>)}
      </div>}
      <details className={styles.table}>
        <summary>{t("Werte als Tabelle", "Values as a table")}</summary>
        <table><caption className={styles.hidden}>{names[metric]}</caption>
          <thead><tr><th scope="col">{range === 84 && metric !== "servers" ? t("Woche", "Week") : t("Tag", "Day")}</th><th scope="col">{names[metric]}</th></tr></thead>
          <tbody>{[...bars].reverse().map((bar) => <tr key={bar.from}><th scope="row">{when(bar)}</th><td>{bar.value === null ? t("Nicht erfasst", "Not recorded") : number(bar.value)}</td></tr>)}</tbody></table>
      </details>
    </footer>
  </section>;
}
