"use client";

import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, Lock, Volume2 } from "lucide-react";
import type { Copy } from "@/lib/community-events";

/** A name that rolls over when the number changes. Screen readers get plain text. */
export function Rolling({ children }: { children: string }) {
  return <span className="ct-stats-rolling"><span key={children}>{children}</span></span>;
}

/** The channels as Discord lists them. Dark in both themes, like Discord itself. */
export function ChannelList({ title, rows, empty, t }: { title: string | null; rows: ReadonlyArray<{ key: string; label: string; active?: boolean }>; empty?: string; t: Copy }) {
  return <figure className="ct-stats-discord" data-discord-preview data-theme-fixed="dark" aria-label={t("Vorschau in Discord", "Preview in Discord")}>
    <figcaption>{title ? <><ChevronDown size={13} aria-hidden="true" />{title}</> : t("Ohne Kategorie", "No category")}</figcaption>
    {rows.length ? <ul>{rows.map((row) => <li key={row.key} data-active={row.active || undefined}><Volume2 size={18} aria-hidden="true" /><Rolling>{row.label}</Rolling><Lock size={12} aria-hidden="true" /></li>)}</ul> : <p>{empty}</p>}
  </figure>;
}

/** Opens in place, so nobody loses the page they were on. */
export function Fold({ title, text, open: start = false, children }: { title: string; text: string; open?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(start);
  const id = useId();
  return <section className="ct-stats-fold" data-open={open || undefined}>
    <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}><span><b>{title}</b><small>{text}</small></span><ChevronDown size={20} aria-hidden="true" /></button>
    <div id={id} inert={!open}><div>{children}</div></div>
  </section>;
}

/** Rows glide to their new place instead of jumping. */
export function useGlide(order: string, calm: boolean) {
  const list = useRef<HTMLUListElement>(null);
  const places = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const next = new Map<string, number>();
    for (const row of list.current?.querySelectorAll<HTMLElement>(":scope > [data-key]") ?? []) {
      const key = row.dataset.key!, top = row.offsetTop, before = places.current.get(key);
      next.set(key, top);
      if (!calm && before !== undefined && before !== top) row.animate([{ transform: `translateY(${before - top}px)` }, { transform: "none" }], { duration: 280, easing: "cubic-bezier(.22,.75,.25,1)" });
    }
    places.current = next;
  }, [order, calm]);
  return list;
}
