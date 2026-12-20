"use client";

import type { KeyboardEvent } from "react";
import type { LucideIcon } from "lucide-react";
import { useWebsiteText } from "@/lib/i18n/use-website-text";

// These are sections, some with remote data. Browse with arrow keys and
// activate with Enter or Space so browsing doesn't start a fetch or lose a draft.
function browse(event: KeyboardEvent<HTMLElement>) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const keys = ["ArrowLeft", "ArrowRight", "Home", "End"];
  if (!keys.includes(event.key)) return;
  const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button:enabled"));
  const current = items.indexOf(event.target as HTMLButtonElement);
  if (current < 0) return;
  event.preventDefault();
  const next = event.key === "Home" ? 0
    : event.key === "End" ? items.length - 1
    : (current + (event.key === "ArrowRight" ? 1 : -1) + items.length) % items.length;
  items[next].focus();
}

export function DashboardSectionTabs<T extends string>({
  value, onChange, items, label,
}: {
  value: T;
  onChange: (value: T) => void;
  items: ReadonlyArray<readonly [T, string, LucideIcon]>;
  label: string;
}) {
  const tr = useWebsiteText();
  return <nav className="cloudtix-settings-tabs" aria-label={tr(label)} onKeyDown={browse}>
    {items.map(([id, title, Icon]) =>
      <button key={id} type="button" aria-pressed={id === value} onClick={() => onChange(id)}>
        <Icon size={16} aria-hidden />
        {tr(title)}
      </button>)}
  </nav>;
}
