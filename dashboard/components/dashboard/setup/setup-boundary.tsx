"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { applyProgress, languageSet, NO_PROGRESS, type GuildSetup, type ProgressPatch, type SetupLanguage, type SetupProgress } from "@/lib/guild-setup";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { LanguageDialog } from "./language-dialog";

type SetupContextValue = {
  /** null while the bot could not be asked. */
  setup: GuildSetup | null;
  guildName: string;
  progress: SetupProgress;
  canEdit: boolean;
  saveLanguage: (language: SetupLanguage, prefix: string) => Promise<void>;
  /** Shown at once, stored in order. Rejects when the bot did not take it. */
  saveProgress: (patch: ProgressPatch) => Promise<void>;
};
const SetupContext = createContext<SetupContextValue | null>(null);
export const useGuildSetup = () => useContext(SetupContext);

/** Holds the server language for every page of a server and asks for it once. */
export function GuildSetupBoundary({ guildId, initial, guildName, canEdit, children }: {
  guildId: string; initial: GuildSetup | null; guildName?: string; canEdit: boolean; children: ReactNode;
}) {
  const [setup, setSetup] = useState(initial);
  const [asking, setAsking] = useState(() => Boolean(initial && canEdit && !initial.seen && !languageSet(initial)));
  const { language, setLanguage } = useLanguage();
  const pathname = usePathname(), router = useRouter();
  const target = `/dashboard/guild/${guildId}/setup`;
  const alive = useRef(true), queue = useRef<Promise<unknown>>(Promise.resolve());
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  // A refresh brings newer values of the bot; a failed read keeps what is known.
  useEffect(() => { if (initial) setSetup(initial); }, [initial]);
  const wanted = setup?.language;
  useEffect(() => { if (wanted && wanted !== language) setLanguage(wanted); }, [wanted, language, setLanguage]);

  const saveLanguage = useCallback(async (next: SetupLanguage, prefix: string) => {
    const saved = await api.updateGuildSetup(guildId, { language: next, prefix });
    if (saved?.language !== next) throw new Error("");
    if (!alive.current) return;
    setSetup((current) => ({ ...saved, language_set: true, progress: saved.progress ?? current?.progress }));
  }, [guildId]);

  const saveProgress = useCallback((patch: ProgressPatch) => {
    setSetup((current) => current && { ...current, progress: applyProgress(current.progress ?? NO_PROGRESS, patch) });
    if (!canEdit) return Promise.resolve();
    const write = queue.current.catch(() => undefined).then(() => api.saveGuildSetupProgress(guildId, patch)).then(() => undefined, (error) => {
      // The bot before this update has no place for it. The steps themselves still work.
      if (error?.status !== 404 && error?.status !== 405) throw error;
    });
    queue.current = write;
    return write;
  }, [canEdit, guildId]);

  const value = useMemo<SetupContextValue>(() => ({ setup, guildName: guildName || "", progress: setup?.progress ?? NO_PROGRESS, canEdit, saveLanguage, saveProgress }), [setup, guildName, canEdit, saveLanguage, saveProgress]);
  return <SetupContext.Provider value={value}>
    {children}
    {asking && setup && <LanguageDialog guildName={guildName} standard={setup.language}
      onPrepare={() => router.prefetch(target)}
      onApply={async (next) => {
        await saveLanguage(next, setup.prefix);
        if (pathname !== target) router.push(target);
        // Pages rendered on the server and kept by the router must not ask again.
        router.refresh();
      }}
      onLater={async () => {
        await api.markGuildSetupSeen(guildId);
        if (alive.current) setSetup((current) => current && { ...current, seen: true });
      }}
      onClosed={() => { if (alive.current) setAsking(false); }} />}
  </SetupContext.Provider>;
}
