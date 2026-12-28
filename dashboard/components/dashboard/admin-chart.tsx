"use client";

/**
 * Zeitreihe des Admin-Dashboards.
 *
 * Eine Achse, dünne Linie, zurückhaltendes Gitter. Ein fehlender Messwert
 * unterbricht die Linie, statt als null zu erscheinen. Der Verlauf lässt sich
 * mit Zeiger und Pfeiltasten ablesen und zusätzlich als Tabelle öffnen.
 */

import React, { useEffect, useId, useRef, useState } from "react";
import { number } from "@/lib/admin-format";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { DataTable } from "./admin-ui";

export type Series = { key: string; name: string; values: Array<number | null> };
const COLORS = ["var(--adm-accent)", "var(--adm-info)"];
const PAD = { left: 44, right: 10, top: 12, bottom: 26 };

function scale(max: number) {
  if (max <= 0) return { top: 4, step: 1 };
  const raw = max / 4, unit = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(1, ([1, 2, 2.5, 5, 10].find((factor) => factor * unit >= raw) || 10) * unit);
  return { top: Math.ceil(max / step) * step, step };
}
const compact = (value: number) => value >= 10000 ? `${number(value / 1000, 1)}k` : number(value, 1);

export function AdminLineChart({ labels, series, height = 210, label }: { labels: string[]; series: Series[]; height?: number; label: string }) {
  useWebsiteLocale();
  const root = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [at, setAt] = useState<number | null>(null);
  const id = useId();
  useEffect(() => {
    if (!root.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, Math.round(entry.contentRect.width))));
    observer.observe(root.current);
    return () => observer.disconnect();
  }, []);
  const values = series.flatMap((item) => item.values.filter((value): value is number => value != null));
  const { top, step } = scale(Math.max(0, ...values));
  const inner = { width: width - PAD.left - PAD.right, height: height - PAD.top - PAD.bottom };
  const x = (index: number) => PAD.left + (labels.length > 1 ? index / (labels.length - 1) * inner.width : inner.width / 2);
  const y = (value: number) => PAD.top + inner.height - value / top * inner.height;
  const lines = Array.from({ length: Math.round(top / step) + 1 }, (_, index) => index * step);
  const every = Math.max(1, Math.ceil(labels.length / Math.max(2, Math.floor(inner.width / 78))));
  const segments = (points: Array<number | null>) => points.reduce<Array<Array<[number, number]>>>((all, value, index) => {
    if (value == null) all.push([]); else all[all.length - 1].push([x(index), y(value)]);
    return all;
  }, [[]]).filter((part) => part.length);
  const line = (part: Array<[number, number]>) => part.map(([px, py], index) => `${index ? "L" : "M"}${px.toFixed(1)} ${py.toFixed(1)}`).join("");
  const pick = (clientX: number) => {
    const rect = root.current?.getBoundingClientRect();
    if (!rect || !labels.length) return;
    setAt(Math.max(0, Math.min(labels.length - 1, Math.round((clientX - rect.left - PAD.left) / inner.width * (labels.length - 1)))));
  };
  return (
    <div>
      {series.length > 1 && <div className="adm-legend">{series.map((item, index) => <span key={item.key}><i style={{ background: COLORS[index] }} aria-hidden="true" />{item.name}</span>)}</div>}
      <div ref={root} className="adm-chart">
        <svg viewBox={`0 0 ${width} ${height}`} height={height} role="img" aria-labelledby={`${id}-label`} tabIndex={0}
          onPointerMove={(event) => pick(event.clientX)} onPointerDown={(event) => pick(event.clientX)} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}
          onKeyDown={(event) => {
            const move = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
            if (move) { event.preventDefault(); setAt((old) => Math.max(0, Math.min(labels.length - 1, (old ?? (move > 0 ? -1 : labels.length)) + move))); }
            if (event.key === "Escape") setAt(null);
          }}>
          <title id={`${id}-label`}>{label}</title>
          {lines.map((value) => <g key={value} aria-hidden="true"><line className="grid" x1={PAD.left} x2={width - PAD.right} y1={y(value)} y2={y(value)} /><text x={PAD.left - 9} y={y(value) + 4} textAnchor="end">{compact(value)}</text></g>)}
          {labels.map((text, index) => index % every === 0 && <text key={index} aria-hidden="true" x={x(index)} y={height - 5} textAnchor={index === 0 ? "start" : x(index) > width - 40 ? "end" : "middle"}>{text}</text>)}
          {series.map((item, index) => segments(item.values).map((part, position) => <g key={`${item.key}-${position}-${labels.length}`} aria-hidden="true">
            {series.length === 1 && part.length > 1 && <path className="area" fill={COLORS[index]} d={`${line(part)}L${part[part.length - 1][0]} ${y(0)}L${part[0][0]} ${y(0)}Z`} />}
            {part.length > 1 ? <path className="line" pathLength={1} stroke={COLORS[index]} d={line(part)} /> : <circle cx={part[0][0]} cy={part[0][1]} r={3} fill={COLORS[index]} />}
          </g>))}
          {at != null && <g aria-hidden="true"><line className="cursor" x1={x(at)} x2={x(at)} y1={PAD.top} y2={PAD.top + inner.height} />{series.map((item, index) => item.values[at] != null && <circle key={item.key} cx={x(at)} cy={y(item.values[at]!)} r={4.5} fill={COLORS[index]} stroke="var(--adm-surface)" strokeWidth={2} />)}</g>}
        </svg>
        {at != null && <div className="adm-chart-tip" role="status" style={x(at) > width / 2 ? { right: width - x(at) + 12 } : { left: x(at) + 12 }}>
          <p>{labels[at]}</p>
          {series.map((item, index) => <div key={item.key}><i style={{ background: COLORS[index] }} />{item.name}<b>{number(item.values[at], 1)}</b></div>)}
        </div>}
      </div>
      <details className="adm-chart-data">
        <summary>Als Tabelle</summary>
        <DataTable label={label} rowKey={(row) => String(row.index)} rows={labels.map((text, index) => ({ text, index })).reverse()} columns={[
          { id: "label", label: "Zeitpunkt", cell: (row) => row.text },
          ...series.map((item) => ({ id: item.key, label: item.name, align: "end" as const, cell: (row: { index: number }) => number(item.values[row.index], 1) })),
        ]} />
      </details>
    </div>
  );
}

/** Rangliste: Name, Wert und Anteil am größten Eintrag. */
export function Ranking({ items, label }: { items: Array<{ id: string; name: React.ReactNode; value: number; note?: React.ReactNode }>; label: string }) {
  const max = Math.max(1, ...items.map((item) => item.value));
  return (
    <ol className="adm-ranking" aria-label={label}>
      {items.map((item) => <li key={item.id}>
        <div><span>{item.name}</span><span>{item.note && <small className="adm-muted">{item.note} </small>}<b>{number(item.value)}</b></span></div>
        <span className="adm-meter" aria-hidden="true"><i style={{ transform: `scaleX(${item.value / max})` }} /></span>
      </li>)}
    </ol>
  );
}
