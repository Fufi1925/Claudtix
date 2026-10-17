"use client";

import { useEffect } from "react";
import { animateHeight } from "./motion";

type Disclosure = {
  target: boolean;
  cancel: () => void;
  overflow: string;
  priority: string;
  expanded: string | null;
  summary: HTMLElement;
  children: Map<HTMLElement, boolean>;
};

/** Explicit closing phase for native details, including Safari and Chromium. */
export function DashboardDetailsMotion() {
  useEffect(() => {
    const active = new Map<HTMLDetailsElement, Disclosure>();
    const restore = (node: HTMLDetailsElement, record: Disclosure) => {
      if (record.overflow) node.style.setProperty("overflow", record.overflow, record.priority);
      else node.style.removeProperty("overflow");
      node.removeAttribute("data-details-motion-open");
      if (record.expanded === null) record.summary.removeAttribute("aria-expanded");
      else record.summary.setAttribute("aria-expanded", record.expanded);
      record.children.forEach((inert, child) => { child.inert = inert; });
    };
    const click = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const target = event.target instanceof Element ? event.target : null;
      const summary = target?.closest<HTMLElement>("summary");
      const node = summary?.parentElement;
      if (!(node instanceof HTMLDetailsElement) || !node.closest(".user-dashboard-theme, .admin-dashboard-theme")) return;
      if (target?.closest("a, button, input, textarea, select")) return;
      event.preventDefault();
      const previous = active.get(node);
      const start = node.getBoundingClientRect().height;
      const opening = previous ? !previous.target : !node.open;
      previous?.cancel();
      const record: Disclosure = previous || {
        target: opening, cancel: () => {}, summary: summary!,
        overflow: node.style.getPropertyValue("overflow"),
        priority: node.style.getPropertyPriority("overflow"),
        expanded: summary!.getAttribute("aria-expanded"),
        children: new Map(Array.from(node.children).filter((child): child is HTMLElement =>
          child instanceof HTMLElement && child !== summary).map(child => [child, child.inert])),
      };
      record.target = opening;
      // Native sizing includes card padding/borders and arbitrary child layouts.
      node.open = false;
      const closed = node.getBoundingClientRect().height;
      node.open = true;
      const end = opening ? node.getBoundingClientRect().height : closed;
      record.children.forEach((inert, child) => { child.inert = opening ? inert : true; });
      if (!opening && node.contains(document.activeElement)) summary!.focus();
      summary!.setAttribute("aria-expanded", String(opening));
      node.setAttribute("data-details-motion-open", String(opening));
      node.style.overflow = "hidden";
      active.set(node, record);
      record.cancel = animateHeight(node, start, end, () => {
        if (active.get(node) !== record) return;
        node.open = opening;
        restore(node, record);
        active.delete(node);
      });
    };
    document.addEventListener("click", click);
    return () => {
      document.removeEventListener("click", click);
      active.forEach((record, node) => { record.cancel(); node.open = record.target; restore(node, record); });
    };
  }, []);
  return null;
}
