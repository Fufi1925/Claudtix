"use client";

import React, { createContext, useCallback, useContext, useEffect, useId, useMemo, useState } from "react";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { translateNavigationLabel } from "@/lib/i18n/navigation";
import { useWebsiteText } from "@/lib/i18n/use-website-text";
import { Check, Loader2, RefreshCw, Save } from "lucide-react";
import { useSaveFeedback, type SaveFeedback } from "@/components/ui/use-save-feedback";

type Action = { node: React.ReactElement<{ className?: string }>; priority: number };
const HeaderContext = createContext<((id: string, action: Action | null) => void) | null>(null);
const SelectedActionContext = createContext<string | null>(null);

/** Each feature supplies its own real handler and validation state. */
export function DashboardPrimaryAction({ children, priority = 30, keepInline = false, fallbackOnly = false }: {
  children: React.ReactElement<{ className?: string }>; priority?: number; keepInline?: boolean; fallbackOnly?: boolean;
}) {
  const register = useContext(HeaderContext);
  const selected = useContext(SelectedActionContext);
  const id = useId();
  useEffect(() => {
    if (register) register(id, { node: children, priority });
  }, [register, id, children, priority]);
  useEffect(() => () => register?.(id, null), [register, id]);
  // Unselected feature controls stay where they were, e.g. "scan again" while
  // publishing a template is the primary action. Synthetic fallbacks stay hidden.
  return register && (fallbackOnly || (selected === id && !keepInline)) ? null : children;
}

/** Retain standalone panel headings, but avoid repeating the tab heading. */
export function DashboardHeadingContent({ children }: { children: React.ReactNode }) {
  return useContext(HeaderContext) ? null : <>{children}</>;
}

export function DashboardTabFrame({ title, description, eyebrow = "DEIN WORKSPACE", children, enabled = true, decoration }: {
  title: React.ReactNode; description: React.ReactNode; eyebrow?: React.ReactNode; children: React.ReactNode; enabled?: boolean; decoration?: React.ReactNode;
}) {
  const tr = useWebsiteText();
  const { language } = useLanguage();
  const [actions, setActions] = useState<Map<string, Action>>(() => new Map());
  const register = useCallback((id: string, action: Action | null) => {
    setActions(current => {
      if (!action && !current.has(id)) return current;
      const next = new Map(current);
      if (action) next.set(id, action); else next.delete(id);
      return next;
    });
  }, []);
  const selected = useMemo(() => [...actions.entries()].sort((a, b) => b[1].priority - a[1].priority)[0], [actions]);
  const action = selected?.[1].node;
  if (!enabled) return <>{children}</>;
  return <HeaderContext.Provider value={register}>
    <SelectedActionContext.Provider value={selected?.[0] || null}>
    <div className="ct-tab-frame">
      <header className="ct-tab-heading">
        {decoration}
        <div className="ct-tab-heading-copy">
          {eyebrow && <p data-no-translate={typeof eyebrow === "string" ? true : undefined} className="ct-tab-eyebrow">{typeof eyebrow === "string" ? tr(eyebrow) : eyebrow}</p>}
          <h1 data-no-translate={typeof title === "string" ? true : undefined} id="dashboard-tab-title">{typeof title === "string" ? translateNavigationLabel(title, language) : title}</h1>
          <p data-no-translate={typeof description === "string" ? true : undefined} className="ct-tab-description">{typeof description === "string" ? tr(description) : description}</p>
        </div>
        {action && <div className="ct-tab-primary">{React.cloneElement(action, {
          className: `${action.props.className || ""} ct-tab-primary-button`,
        })}</div>}
      </header>
      <div className="ct-tab-content">{children}</div>
    </div>
    </SelectedActionContext.Provider>
  </HeaderContext.Provider>;
}

export function DashboardReloadAction({ onReload, busy, label = "Liste aktualisieren" }: {
  onReload: () => void; busy?: boolean; label?: string;
}) {
  return <DashboardPrimaryAction priority={5} fallbackOnly><button type="button" onClick={onReload} disabled={busy} aria-busy={!!busy}>
    <RefreshCw size={16} className={busy ? "animate-spin" : ""} />{busy ? "Lädt …" : label}
  </button></DashboardPrimaryAction>;
}

export function DashboardSaveAction({ onSave, busy, count, blocked, feedback, className, fallbackOnly = true, keepInline = false }: {
  onSave: () => void; busy?: boolean; count: number; blocked?: string | null; feedback?: SaveFeedback;
  className?: string; fallbackOnly?: boolean; keepInline?: boolean;
}) {
  const localFeedback = useSaveFeedback(count, busy, onSave);
  const status = feedback || localFeedback;
  const { language } = useLanguage();
  const en = language === "en";
  const t = (de: string, enText: string) => en ? enText : de;
  const saving = busy || status.pending;
  return <DashboardPrimaryAction priority={count || status.saved ? 50 : 20} fallbackOnly={fallbackOnly} keepInline={keepInline}>
    <button type="button" onClick={status.submit} disabled={!count || saving || !!blocked}
      className={className} data-save-confirmed={status.saved} title={blocked || (!count ? (en ? "No unsaved changes" : "Keine ungespeicherten Änderungen") : undefined)} aria-busy={!!saving}>
      {status.saved ? <Check size={16} className="ct-save-check" /> : !count && !saving ? <Check size={16} /> : saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
      <span aria-live="polite">{status.saved ? (en ? "Saved" : "Gespeichert") : saving ? (en ? "Saving …" : "Speichert …") : !count ? t("Alles gespeichert", "All saved") : (en ? "Save changes" : "Änderungen speichern")}</span>
    </button>
  </DashboardPrimaryAction>;
}
