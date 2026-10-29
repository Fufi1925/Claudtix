"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Check, Loader2, Power } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { GUILD_MODULE_LABELS_DE, GUILD_MODULE_LABELS_EN, guildModuleFromPath } from "@/lib/guild-modules";

export function GuildModuleStatus({ guildId, initialStates, children }: { guildId: string; initialStates?: Record<string, boolean>; children: React.ReactNode }) {
  const pathname = usePathname();
  const { language } = useLanguage();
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
    if (!moduleKey || moduleKey === "todo") {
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
    if (!moduleKey) return;
    if (loadError) {
      setRevision(value => value + 1);
      return;
    }
    const next = !currentEnabled;
    setSaving(true);
    try {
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
      setSaving(false);
    }
  };

  if (!moduleKey || moduleKey === "todo") return <>{children}</>;

  if (currentEnabled === undefined && (loading || loadedPath !== pathname) && !loadError) {
    return (
      <div className="flex min-h-[92px] items-center justify-center rounded-2xl border border-white/[.07] cloudtix-workspace-card bg-[#131313]">
        <Loader2 className="h-5 w-5 animate-spin text-slate-500" />
      </div>
    );
  }

  if (loadError) {
    return <section className="flex items-center justify-between gap-4 rounded-2xl border border-white/10 cloudtix-workspace-card bg-[#202124] px-5 py-5">
      <p className="text-sm text-slate-400">{english ? "Module status unavailable." : "Modulstatus nicht verfügbar."}</p>
      <button type="button" onClick={toggle} className="rounded-xl border border-white/10 px-4 py-2 text-sm text-white">{english ? "Retry" : "Erneut laden"}</button>
    </section>;
  }

  return (
    <><div className="module-banner-position" style={{ paddingTop: currentEnabled ? 0 : "clamp(3rem, 18vh, 10rem)" }}><section
      className={cn(
        "cloudtix-workspace-module-state mx-auto flex w-full flex-col gap-4 rounded-2xl border px-5 py-5 transition-all duration-500 sm:flex-row sm:items-center",
        currentEnabled
          ? "border-emerald-400/25 bg-emerald-500/[.075]"
          : "max-w-3xl border-rose-400/25 bg-rose-500/[.075]"
      )}
      data-enabled={String(currentEnabled)}
      aria-live="polite"
    >
      <div className="flex min-w-0 flex-1 items-center gap-4">
        <span className={cn(
          "grid h-12 w-12 shrink-0 place-items-center rounded-xl",
          currentEnabled ? "bg-emerald-500/15 text-emerald-300" : "bg-rose-500/15 text-rose-300"
        )}>
          {currentEnabled ? <Check className="h-5 w-5" /> : <Power className="h-5 w-5" />}
        </span>
        <div className="min-w-0">
          <p className={cn("text-base font-bold", currentEnabled ? "text-emerald-300" : "text-rose-300")}>
            {label} {currentEnabled ? (english ? "enabled" : "aktiviert") : (english ? "disabled" : "deaktiviert")}
          </p>
          <p className={cn("mt-0.5 text-sm", currentEnabled ? "text-emerald-400/65" : "text-rose-400/65")}>
            {currentEnabled
              ? english ? "The module is available. Its settings below determine how it runs." : "Das Modul ist freigegeben. Die Einstellungen darunter bestimmen, wie es ausgeführt wird."
              : english ? "The function will not run on this server." : "Die Funktion wird auf diesem Server nicht ausgeführt."}
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={toggle}
        disabled={saving}
        className={cn(
          "h-12 shrink-0 rounded-xl px-6 text-sm font-bold transition disabled:cursor-wait disabled:opacity-60",
          currentEnabled
            ? "border border-emerald-400/30 bg-emerald-500/[.08] text-emerald-300 hover:bg-emerald-500/15"
            : "bg-rose-500 text-white hover:bg-rose-400"
        )}
      >
        {saving
          ? english ? "Saving …" : "Speichern …"
          : currentEnabled
            ? english ? "Disable" : "Deaktivieren"
            : english ? "Enable" : "Aktivieren"}
      </button>
    </section></div>
    {currentEnabled && <div className="module-content-enter min-h-[400px]">{children}</div>}
    </>
  );
}
