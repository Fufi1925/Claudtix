"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useModuleSwitch } from "@/components/dashboard/guild-module-status";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { websiteLocale } from "@/lib/i18n/locale";
import { editDraft, type Copy } from "@/lib/community-events";
import { useCalmMotion } from "@/lib/calm-motion";

/** Loading, unsaved edits and actions of one event module. Reading again never touches unsaved edits. */
export function useEventModule<State extends { settings: object; current: boolean }>(options: {
  load: () => Promise<unknown>; read: (data: any) => State; save: (draft: Partial<State["settings"]>, state: State) => Promise<any>; test: (draft: Partial<State["settings"]>, state: State) => Promise<any>;
}) {
  type Settings = State["settings"];
  const en = useLanguage().language === "en";
  const t: Copy = useCallback((de, enText) => en ? enText : de, [en]);
  const calm = useCalmMotion();
  const control = useModuleSwitch();
  const latest = useRef(options);
  latest.current = options;
  const [state, setState] = useState<State | null>(null);
  const [failed, setFailed] = useState(false);
  const [draft, setDraft] = useState<Partial<Settings>>({});
  const [busy, setBusy] = useState<"save" | "test" | null>(null);
  const acting = useRef(false);
  const dirty = Object.keys(draft).length;

  const refresh = useCallback(async () => {
    try { setState(latest.current.read(await latest.current.load())); setFailed(false); } catch { setFailed(true); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  // New boosts and joins appear without a reload, but only while somebody looks.
  useEffect(() => {
    const timer = window.setInterval(() => { if (!document.hidden && !acting.current) void refresh(); }, 60_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const act = async (kind: "save" | "test", work: () => Promise<any>) => {
    if (acting.current) return;
    acting.current = true; setBusy(kind);
    try {
      const result = await work();
      toast.success(kind === "test" ? t("Testnachricht gesendet.", "Test message sent.") : t("Gespeichert.", "Saved."));
      return result;
    } catch (error: any) {
      toast.error(error?.message || t("Das hat nicht geklappt. Versuche es noch einmal.", "That did not work. Try again."));
    } finally { acting.current = false; setBusy(null); }
  };
  const store = (values: Partial<Settings>) => act("save", async () => {
    const result = await latest.current.save(values, state!);
    if (result?.config?.version) setState(latest.current.read(result.config)); else await refresh();
    setDraft({});
    return result ?? true;
  });
  const set = (patch: Partial<Settings>) => setDraft((old) => editDraft(old, state!.settings as Settings, patch));
  return {
    t, calm, state, failed, refresh, draft, dirty, busy, set,
    enabled: control?.enabled !== false,
    value: state ? { ...state.settings, ...draft } as Settings : null,
    discard: () => setDraft({}),
    /** An answer of the bot that already holds the new state. */
    take: (data: any) => setState(latest.current.read(data)),
    save: () => void store(draft),
    /** Save these values at once, for example at the end of a setup. True once they are stored. */
    commit: async (values: Partial<Settings>) => Boolean(await store(values)),
    test: () => void act("test", () => latest.current.test(draft, state!)),
  };
}

export const moment = (time: number) => new Date(time * 1000).toLocaleString(websiteLocale(), { dateStyle: "medium", timeStyle: "short" });
export const day = (time: number) => new Date(time * 1000).toLocaleDateString(websiteLocale(), { dateStyle: "medium" });
