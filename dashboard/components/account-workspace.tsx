"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Plug, Activity, ChevronDown, Crown, Files, LifeBuoy, LockKeyhole, Settings2, ShieldCheck, UserRound, UserRoundMinus } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageContext";

const sections = [
  ["profil", "Übersicht", "Overview", UserRound],
  ["ki-verbinden", "KI verbinden", "Connect AI", Plug],
  ["aktivitaet", "Aktivität", "Activity", Activity],
  ["premium", "Premium", "Premium", Crown],
  ["support", "Support", "Support", LifeBuoy],
  ["bewerbungen", "Bewerbungen", "Applications", Files],
  ["einstellungen", "Einstellungen", "Preferences", Settings2],
  ["sicherheit", "Sicherheit", "Security", ShieldCheck],
  ["datenschutz", "Datenschutz", "Privacy", LockKeyhole],
  ["gefahrenbereich", "Konto löschen", "Delete account", UserRoundMinus],
] as const;
type Key = typeof sections[number][0];

export function AccountWorkspace({ panels }: { panels: Record<Key, ReactNode> }) {
  const { language } = useLanguage();
  const label = language === "en" ? 2 : 1;
  const [active, setActive] = useState<Key>("profil");
  const [visited, setVisited] = useState<Set<Key>>(() => new Set(["profil"]));
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const current = sections.find(item => item[0] === active)!;
  const Icon = current[3];

  function select(key: Key) {
    setVisited(previous => previous.has(key) ? previous : new Set([...previous, key]));
    setActive(key);
    setOpen(false);
  }

  useEffect(() => {
    function sync() {
      select(sections.find(([id]) => location.hash === "#" + id)?.[0] ?? "profil");
    }
    sync();
    window.addEventListener("hashchange", sync);
    window.addEventListener("popstate", sync);
    return () => {
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("popstate", sync);
    };
  }, []);

  return <div className="ct-workspace">
    <nav aria-label={label === 2 ? "Account" : "Konto"} onKeyDown={event => {
      if (event.key === "Escape" && open) {
        setOpen(false);
        trigger.current?.focus();
      }
    }}>
      <button ref={trigger} className="ct-picker" aria-expanded={open} aria-controls="ct-sections" onClick={() => setOpen(!open)}>
        <Icon size={20} />{current[label]}<ChevronDown size={18} />
      </button>
      <div id="ct-sections" data-open={open}>
        {sections.map(([key, de, en, Glyph]) =>
          <a key={key} href={"#" + key} aria-current={key === active ? "location" : undefined}
            onClick={event => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              if (location.hash !== "#" + key) history.pushState(null, "", "#" + key);
              select(key);
              if (open) trigger.current?.focus();
            }}>
            <Glyph size={19} aria-hidden />{label === 2 ? en : de}
          </a>)}
      </div>
    </nav>
    <div className="ct-pages">
      {sections.map(([key,de,en]) => visited.has(key) &&
        <div className="ct-pane" role="region" aria-label={label === 2 ? en : de} hidden={active !== key} key={key}>{panels[key]}</div>)}
    </div>
  </div>;
}
