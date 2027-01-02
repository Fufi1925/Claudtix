"use client";

import { useRef, useState, type PointerEvent } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, ArrowUpDown, CircleAlert, Clock, GripVertical, Lock, Pencil, Plus, Trash2, Volume2 } from "lucide-react";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";
import type { Copy } from "@/lib/community-events";
import { channelName, statMeaning, type ServerStatsState, type Stat } from "@/lib/server-stats";
import { Rolling, useGlide } from "./stats-parts";

export const shownName = (stat: Stat, state: ServerStatsState) => stat.label ?? (stat.enabled && stat.channelName ? stat.channelName : channelName(stat.emoji, stat.name, stat.state === "active" || stat.state === "off" ? stat.value : null, state, state.settings.number_format));

function status(stat: Stat, state: ServerStatsState, running: boolean, t: Copy): { kind: "problem" | "wait" | "paused"; text: string } | null {
  const problem = stat.problem && state.problems[stat.problem];
  if (problem) return { kind: ["limit", "premium"].includes(stat.problem!) ? "paused" : "problem", text: t(problem[0], problem[1]) };
  if (!running || stat.state !== "active") return null;
  if (!stat.channelName) return { kind: "wait", text: t("Der Kanal wird gleich angelegt.", "The channel is being created.") };
  if (stat.waiting > 0) {
    const minutes = Math.max(1, Math.ceil(stat.waiting / 60));
    return { kind: "wait", text: minutes === 1 ? t("Neue Zahl in etwa 1 Minute", "New number in about 1 minute") : t(`Neue Zahl in etwa ${minutes} Minuten`, `New number in about ${minutes} minutes`) };
  }
  return null;
}

/** Places for custom statistics as text and as a small scale. */
export function Places({ state, guildId, t }: { state: ServerStatsState; guildId: string; t: Copy }) {
  const { limit, premium, stored, active, paused } = state.slots, over = stored > limit, used = over ? Math.min(active, limit) : stored;
  return <div className="ct-stats-places">
    <span aria-hidden="true">{Array.from({ length: limit }, (_, index) => <i key={index} data-used={index < used || undefined} />)}</span>
    <p><b>{t(`${used} von ${limit}`, `${used} of ${limit}`)}</b> {over ? t("eigenen Statistiken aktiv", "custom statistics active") : t("eigenen Statistiken", "custom statistics")}{paused > 0 && <>, {paused === 1 ? t("1 pausiert", "1 paused") : t(`${paused} pausiert`, `${paused} paused`)}</>}</p>
    {!state.premium && used >= limit && <Link href={`/dashboard/guild/${guildId}/premium`}>{t(`${premium} mit Premium`, `${premium} with Premium`)}</Link>}
  </div>;
}

export function StatList({ guildId, state, running, busy, leaving, calm, t, onToggle, onEdit, onRemove, onCreate, onOrder }: {
  guildId: string; state: ServerStatsState; running: boolean; busy: boolean; leaving: string | null; calm: boolean; t: Copy;
  onToggle: (stat: Stat) => void; onEdit: (stat: Stat) => void; onRemove: (stat: Stat) => void; onCreate: () => void; onOrder: (keys: string[]) => Promise<boolean>;
}) {
  const rows = state.stats.filter((stat) => stat.enabled || stat.id);
  const [order, setOrder] = useState<string[] | null>(null);
  const shown = order ? order.map((key) => rows.find((row) => row.key === key)).filter((row): row is Stat => Boolean(row)) : rows;
  const list = useGlide(shown.map((row) => row.key).join("|"), calm);
  const held = useRef<string | null>(null);
  const roleName = (id: string) => state.roles.get(id) ?? t("gelöschter Rolle", "a deleted role");
  const move = (key: string, to: number) => setOrder((old) => {
    const next = (old ?? rows.map((row) => row.key)).filter((entry) => entry !== key);
    next.splice(Math.max(0, Math.min(next.length, to)), 0, key);
    return next;
  });
  const drag = (event: PointerEvent<HTMLElement>) => {
    if (!held.current || !list.current) return;
    const others = [...list.current.querySelectorAll<HTMLElement>(":scope > [data-key]")].filter((row) => row.dataset.key !== held.current);
    const to = others.filter((row) => { const box = row.getBoundingClientRect(); return event.clientY > box.top + box.height / 2; }).length;
    if (shown.findIndex((row) => row.key === held.current) !== to) move(held.current, to);
  };
  const drop = () => { held.current = null; list.current?.querySelector("[data-held]")?.removeAttribute("data-held"); };
  const full = state.slots.stored >= state.slots.limit;
  return <section className="ct-overview-card ct-stats-card" data-sorting={order ? true : undefined}>
    <div className="ct-card-heading"><div><h2>{t("Deine Statistiken", "Your statistics")}</h2><p>{order ? t("Ziehe die Zeilen oder nutze die Pfeile.", "Drag the rows or use the arrows.") : state.categoryName ? t(`In der Kategorie „${state.categoryName}“`, `In the category “${state.categoryName}”`) : t("So heißen die Kanäle in Discord.", "This is what the channels are called in Discord.")}</p></div>
      <div className="ct-stats-tools">
        {order ? <><button type="button" className="ct-jail-more" disabled={busy} onClick={() => setOrder(null)}>{t("Abbrechen", "Cancel")}</button>
          <button type="button" className="ct-jail-more" data-main disabled={busy} onClick={async () => { if (await onOrder(order)) setOrder(null); }}>{t("Fertig", "Done")}</button></>
          : <>{state.current && rows.length > 1 && <button type="button" className="ct-jail-more" disabled={busy} onClick={() => setOrder(rows.map((row) => row.key))}><ArrowUpDown size={18} aria-hidden="true" />{t("Sortieren", "Sort")}</button>}
            {state.slots.limit > 0 && <button type="button" className="ct-jail-more" data-main disabled={busy || full} onClick={onCreate}><Plus size={18} aria-hidden="true" />{t("Eigene Statistik", "Custom statistic")}</button>}</>}
      </div></div>
    {shown.length ? <ul ref={list} className="ct-stats-rows">{shown.map((stat, index) => {
      const name = shownName(stat, state), note = status(stat, state, running, t), Icon = note?.kind === "problem" ? CircleAlert : note?.kind === "paused" ? Lock : Clock;
      return <li key={stat.key} data-key={stat.key} data-off={stat.state !== "active" || undefined} data-leaving={leaving === stat.key || undefined}>
        {order ? <span className="ct-stats-grip" aria-hidden="true" onPointerDown={(event) => { held.current = stat.key; event.currentTarget.setPointerCapture(event.pointerId); event.currentTarget.closest("li")?.setAttribute("data-held", ""); }} onPointerMove={drag} onPointerUp={drop} onPointerCancel={drop}><GripVertical size={20} /></span>
          : <Volume2 className="ct-stats-speaker" size={21} aria-hidden="true" />}
        <div className="ct-stats-copy"><b><Rolling>{name}</Rolling></b><small>{statMeaning(stat, roleName, t)}</small>
          {note && !order && <p data-kind={note.kind}><Icon size={16} aria-hidden="true" />{note.text}</p>}</div>
        {order ? <span className="ct-stats-actions">
          <button type="button" className="ct-jail-icon" disabled={index === 0} onClick={() => move(stat.key, index - 1)} aria-label={t(`${name} nach oben`, `Move ${name} up`)}><ArrowUp size={19} aria-hidden="true" /></button>
          <button type="button" className="ct-jail-icon" disabled={index === shown.length - 1} onClick={() => move(stat.key, index + 1)} aria-label={t(`${name} nach unten`, `Move ${name} down`)}><ArrowDown size={19} aria-hidden="true" /></button></span>
          : <span className="ct-stats-actions">
            <button type="button" className="ct-jail-icon" disabled={busy} onClick={() => onEdit(stat)} aria-label={t(`${name} bearbeiten`, `Edit ${name}`)}><Pencil size={18} aria-hidden="true" /></button>
            {stat.id && <button type="button" className="ct-jail-icon ct-stats-delete" disabled={busy} onClick={() => onRemove(stat)} aria-label={t(`${name} löschen`, `Delete ${name}`)}><Trash2 size={18} aria-hidden="true" /></button>}
            <DashboardToggle checked={stat.enabled} disabled={busy} onChange={() => onToggle(stat)} aria-label={t(`${name} anzeigen`, `Show ${name}`)} /></span>}
      </li>;
    })}</ul> : <p className="ct-event-empty">{t("Noch keine Zahl ausgewählt. Tippe unten auf eine.", "No number chosen yet. Tap one below.")}</p>}
    {!order && state.slots.limit > 0 && <Places state={state} guildId={guildId} t={t} />}
  </section>;
}

/** Built-in statistics that are not in use. One tap creates the channel. */
export function QuickAdd({ guildId, state, busy, adding, t, onAdd }: { guildId: string; state: ServerStatsState; busy: boolean; adding: string | null; t: Copy; onAdd: (stat: Stat) => void }) {
  const free = state.stats.filter((stat) => !stat.id && !stat.enabled);
  if (!free.length) return null;
  return <section className="ct-overview-card ct-stats-card">
    <div className="ct-card-heading"><div><h2>{t("Mit einem Tipp hinzufügen", "Add with one tap")}</h2></div></div>
    <ul className="ct-stats-quick">{free.map((stat) => {
      const locked = stat.premium && !state.premium, name = channelName(stat.emoji, stat.name, stat.value, state, state.settings.number_format), meaning = statMeaning(stat, String, t);
      const inside = <><span><b>{name}</b><small>{locked ? t(`${meaning}, mit Premium`, `${meaning}, with Premium`) : meaning}</small></span>{locked ? <Lock size={18} aria-hidden="true" /> : <Plus size={20} aria-hidden="true" />}</>;
      return <li key={stat.key}>{locked ? <Link href={`/dashboard/guild/${guildId}/premium`} data-locked>{inside}</Link>
        : <button type="button" disabled={busy} data-adding={adding === stat.key || undefined} onClick={() => onAdd(stat)} aria-label={t(`${name} hinzufügen`, `Add ${name}`)}>{inside}</button>}</li>;
    })}</ul>
  </section>;
}
