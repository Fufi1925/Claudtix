"use client";

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import dynamic from "next/dynamic";
import { NORMAL_SEASON, normalizeSeason, readSeason, seasonStorageKey, type SeasonPreference, type WebsiteSeason } from "@/lib/website-season";

const Snowfall = dynamic(() => import("./snowfall"), { ssr: false });
type Value = SeasonPreference & {
  available: boolean;
  storageError: boolean;
  choose: (mode: WebsiteSeason) => void;
  pause: (paused: boolean) => void;
  setSnowSpeed: (speed: number) => void;
};
const Context = createContext<Value | null>(null);

export function WebsiteSeasonProvider({ children }: { children: React.ReactNode }) {
  const { data: session, status } = useSession();
  const owner = status === "loading" ? null : status === "authenticated" && !session?.revoked ? session?.user?.id || "guest" : "guest";
  const [record, setRecord] = useState<{ owner: string; value: SeasonPreference } | null>(null);
  const [storageError, setStorageError] = useState(false);
  const preference = owner && record?.owner === owner ? record.value : NORMAL_SEASON;

  useEffect(() => {
    setStorageError(false);
    if (!owner) { setRecord(null); return; }
    const read = () => {
      try { return readSeason(window.localStorage, owner); }
      catch { setStorageError(true); return { ...NORMAL_SEASON }; }
    };
    setRecord({ owner, value: read() });
    const sync = (event: StorageEvent) => {
      if (event.key === seasonStorageKey(owner) || event.key === null)
        setRecord({ owner, value: read() });
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [owner]);

  useLayoutEffect(() => {
    document.documentElement.dataset.websiteSeason = preference.mode;
    return () => { delete document.documentElement.dataset.websiteSeason; };
  }, [preference.mode]);

  const update = useCallback((patch: Partial<SeasonPreference>) => {
    if (!owner) return;
    const next = normalizeSeason({ ...preference, ...patch });
    setRecord({ owner, value: next });
    try { localStorage.setItem(seasonStorageKey(owner), JSON.stringify(next)); setStorageError(false); }
    catch { setStorageError(true); }
  }, [owner, preference]);
  const choose = useCallback((mode: WebsiteSeason) => update({ mode }), [update]);
  const pause = useCallback((paused: boolean) => update({ paused }), [update]);
  const setSnowSpeed = useCallback((snowSpeed: number) => update({ snowSpeed }), [update]);
  const available = Boolean(owner && record?.owner === owner);
  const value = useMemo(() => ({ ...preference, available, storageError, choose, pause, setSnowSpeed }), [preference, available, storageError, choose, pause, setSnowSpeed]);
  return <Context.Provider value={value}>{children}{preference.mode === "christmas" && <Snowfall paused={preference.paused} speed={preference.snowSpeed} />}</Context.Provider>;
}

export function useWebsiteSeason() {
  const value = useContext(Context);
  if (!value) throw new Error("WebsiteSeasonProvider is missing.");
  return value;
}
