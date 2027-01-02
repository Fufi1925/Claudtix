"use client";

import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";
import { useDashboardConfirmation } from "@/components/dashboard/dashboard-confirmation";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { GUILD_MODULE_LABELS_DE, GUILD_MODULE_LABELS_EN, guildModuleFromPath } from "@/lib/guild-modules";

type ModuleSwitch = Readonly<{ enabled: boolean; saving: boolean; toggle: () => void }>;
const SwitchContext = createContext<ModuleSwitch | null>(null);
/** These pages explain themselves while the module is off and bring their own switch. */
const HERO_SWITCH = new Set(["booster", "tracking", "vanityroles", "notify", "server-stats", "autorole", "reactionroles", "antinuke", "automod"]);
export const useModuleSwitch = () => useContext(SwitchContext);
/** These pages bring their own switch, which also knows what is missing for a start. */
const OWN_SWITCH = new Set(["todo", "honeypot"]);

export function GuildModuleStatus({ guildId, initialStates, children }: { guildId: string; initialStates?: Record<string, boolean>; children: React.ReactNode }) {
  const pathname = usePathname();
  const { language } = useLanguage();
  const confirm = useDashboardConfirmation();
  const toggling = useRef(false);
  const moduleKey = useMemo(() => guildModuleFromPath(pathname, guildId), [pathname, guildId]);
  const english = language === "en";
  const label = moduleKey ? (english ? GUILD_MODULE_LABELS_EN : GUILD_MODULE_LABELS_DE)[moduleKey] : "";
  const seeded = Boolean(moduleKey && initialStates && typeof initialStates[moduleKey] === "boolean");
  const [enabled, setEnabled] = useState(() => seeded ? initialStates![moduleKey!] : true);
  const [loading, setLoading] = useState(!seeded);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [loadedPath, setLoadedPath] = useState<string | null>(seeded ? pathname : null);
  // Component-local only: reset with the user/guild layout, never share private
  // state across sessions. API authorization and writes always remain fresh.
  const snapshots = useRef<{ guildId: string; values: Map<string, { enabled: boolean; expires: number }> } | undefined>(undefined);
  if (!snapshots.current || snapshots.current.guildId !== guildId) {
    snapshots.current = { guildId, values: new Map(Object.entries(initialStates || {}).map(([key, value]) =>
      [key, { enabled: value, expires: Date.now() + 10_000 }])) };
  }
  // A confirmed state belongs to this guild/module, not to the previous tab.
  // Render it synchronously so the page can start its own reads immediately;
  // expired states are revalidated in parallel below. Unknown states stay gated.
  const snapshot = moduleKey ? snapshots.current.values.get(moduleKey) : undefined;
  const currentEnabled = !loading && loadedPath === pathname ? enabled : snapshot?.enabled;

  useEffect(() => {
    let active = true;
    if (!moduleKey || OWN_SWITCH.has(moduleKey)) {
      setLoading(false);
      return;
    }
    const cached = snapshots.current?.values.get(moduleKey);
    if (cached && cached.expires > Date.now() && revision === 0) {
      setEnabled(cached.enabled);
      setLoadedPath(pathname);
      setLoadError(false);
      setLoading(false);
      return () => { active = false; };
    }
    if (cached) {
      setEnabled(cached.enabled);
      setLoadedPath(pathname);
      setLoading(false);
    } else setLoading(true);
    setLoadError(false);
    api.getGuildModuleState(guildId, moduleKey)
      .then((data) => {
        if (active) {
          setEnabled(data.enabled !== false);
          snapshots.current?.values.set(moduleKey, { enabled: data.enabled !== false, expires: Date.now() + 10_000 });
          setLoadedPath(pathname);
          window.dispatchEvent(new CustomEvent("guild-module-state", {
            detail: { guildId, module: moduleKey, enabled: data.enabled !== false },
          }));
        }
      })
      .catch((error: any) => {
        if (active) {
          setLoadError(true);
          toast.error(error?.message || (english ? "The module status could not be loaded." : "Modulstatus konnte nicht geladen werden."));
        }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [guildId, moduleKey, pathname, english, revision]);

  useEffect(() => {
    const onState = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (String(detail?.guildId) !== guildId || typeof detail?.module !== "string") return;
      snapshots.current?.values.set(detail.module, { enabled: Boolean(detail.enabled), expires: Date.now() + 10_000 });
      if (detail.module === moduleKey) setEnabled(Boolean(detail.enabled));
    };
    window.addEventListener("guild-module-state", onState);
    return () => window.removeEventListener("guild-module-state", onState);
  }, [guildId, moduleKey]);

  const toggle = async () => {
    if (!moduleKey || toggling.current) return;
    if (loadError) {
      setRevision(value => value + 1);
      return;
    }
    const next = !currentEnabled;
    toggling.current = true;
    try {
      if (!next && !await confirm({
        title: english ? `Disable ${label}?` : `${label} ausschalten?`,
        message: english ? "This module will stop running on this server. Your saved settings will remain, and you can enable it again at any time." : "Dieses Modul wird auf diesem Server nicht mehr ausgeführt. Deine gespeicherten Einstellungen bleiben erhalten. Du kannst es jederzeit wieder einschalten.",
        confirmLabel: english ? "Disable" : "Ausschalten",
      })) return;
      setSaving(true);
      const data = await api.setGuildModuleState(guildId, moduleKey, next);
      setEnabled(data.enabled);
      window.dispatchEvent(new CustomEvent("guild-module-state", {
        detail: { guildId, module: moduleKey, enabled: data.enabled },
      }));
      toast.success(english
        ? `${label} was ${data.enabled ? "enabled" : "disabled"}.`
        : `${label} wurde ${data.enabled ? "aktiviert" : "deaktiviert"}.`);
    } catch (error: any) {
      toast.error(error?.message || (english ? "The module status could not be saved." : "Modulstatus konnte nicht gespeichert werden."));
    } finally {
      toggling.current = false;
      setSaving(false);
    }
  };

  if (!moduleKey || OWN_SWITCH.has(moduleKey)) return <>{children}</>;

  if (currentEnabled === undefined && (loading || loadedPath !== pathname) && !loadError) {
    return (
      <div role="status" aria-label={english ? "Loading module status" : "Modulstatus wird geladen"} className="flex min-h-[92px] items-center justify-center rounded-2xl border border-white/[.07] cloudtix-workspace-card bg-[#131313]">
        <Loader2 className="h-5 w-5 animate-spin text-slate-500" />
      </div>
    );
  }

  if (loadError) {
    return <section role="alert" className="flex items-center justify-between gap-4 rounded-2xl border border-white/10 cloudtix-workspace-card bg-[#202124] px-5 py-5">
      <p className="text-sm text-slate-400">{english ? "Module status unavailable." : "Modulstatus nicht verfügbar."}</p>
      <button type="button" onClick={toggle} className="rounded-xl border border-white/10 px-4 py-2 text-sm text-white">{english ? "Retry" : "Erneut laden"}</button>
    </section>;
  }

  if (HERO_SWITCH.has(moduleKey)) return <SwitchContext.Provider value={{ enabled: Boolean(currentEnabled), saving, toggle: () => void toggle() }}>
    <div className="module-content-enter min-h-[400px]">{children}</div>
  </SwitchContext.Provider>;

  return (
    <>
      <section className="ct-module-status" data-enabled={String(currentEnabled)} aria-busy={saving}>
        <div className="ct-module-status-copy">
          <span className="ct-module-status-dot" aria-hidden="true" />
          <span id="guild-module-status-label">{label}</span>
          <span className="ct-module-status-value" aria-live="polite">
            {saving ? (english ? "Saving …" : "Speichert …") : currentEnabled ? (english ? "Enabled" : "Aktiviert") : (english ? "Disabled" : "Deaktiviert")}
          </span>
        </div>
        <DashboardToggle checked={Boolean(currentEnabled)} onChange={() => void toggle()} disabled={saving}
          aria-label={`${label} ${english ? "enable or disable" : "aktivieren oder deaktivieren"}`} />
      </section>
      {currentEnabled ? <div className="module-content-enter min-h-[400px]">{children}</div> : (
        <section className="ct-module-disabled" role="status">
          <h2>{english ? "Module disabled" : "Modul deaktiviert"}</h2>
          <p>{moduleKey === "voice-stats"
            ? (english ? "Enable Voice Stats to start collecting connection times. Statistics start from activation." : "Aktiviere Voice Stats, um Verbindungszeiten ab diesem Zeitpunkt zu erfassen.")
            : (english ? "This function is not running on this server. Enable it above to edit its settings." : "Diese Funktion wird auf diesem Server nicht ausgeführt. Aktiviere sie oben, um die Einstellungen zu bearbeiten.")}</p>
        </section>
      )}
    </>
  );
}
