"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { api } from "@/lib/api";
import {
  CLOUDY_SUPPORTED_QUERY,
  CLOUDY_COMPACT_QUERY,
  CLOUDY_INTRO_VERSION,
  type CloudySettings,
} from "@/lib/cloudy";
const Scene = dynamic(() => import("./cloudy-scene"), { ssr: false });
type Cache = CloudySettings & { pending_intro?: boolean };
type ContextValue = {
  available: boolean;
  compact: boolean;
  enabled: boolean;
  ready: boolean;
  saving: boolean;
  userId: string | null;
  introVersion: number;
  tourActive: boolean;
  tourPending: boolean;
  holdPopups: boolean;
  beginTour: () => void;
  finishTour: () => void;
  replayTour: () => Promise<void>;
  setEnabled: (enabled: boolean) => Promise<void>;
};
const Context = createContext<ContextValue | null>(null);
export function useCloudy() {
  const context = useContext(Context);
  if (!context) throw new Error("CloudyProvider is missing.");
  return context;
}
const key = (id: string) => `cloudtix.cloudy.${id}`;
function readCache(id: string): Cache | null {
  try {
    const value = JSON.parse(localStorage.getItem(key(id)) || "null");
    return value &&
      typeof value.enabled === "boolean" &&
      Number.isInteger(value.intro_version) &&
      value.intro_version >= 0
      ? value
      : null;
  } catch {
    return null;
  }
}
function writeCache(id: string, value: Cache) {
  try {
    localStorage.setItem(key(id), JSON.stringify(value));
  } catch {}
}

export function CloudyProvider({ children }: { children: React.ReactNode }) {
  const { data: session, status } = useSession();
  const pathname = usePathname();
  const router = useRouter();
  const userId = session?.user?.id || null;
  const currentUser = useRef(userId);
  currentUser.current = userId;
  const [available, setAvailable] = useState(false);
  const [compact, setCompact] = useState(false);
  const [settings, setSettings] = useState<
    (CloudySettings & { userId: string }) | null
  >(null);
  const [saving, setSaving] = useState(false);
  const [tourActive, setTourActive] = useState(false);
  const [replay, setReplay] = useState(false);
  const inDashboard =
    pathname === "/dashboard" || pathname.startsWith("/dashboard/");
  const ready =
    status === "unauthenticated" ||
    (status === "authenticated" && settings?.userId === userId);
  const enabled =
    status === "authenticated"
      ? settings?.userId === userId && settings.enabled
      : true;
  const introVersion =
    settings?.userId === userId ? settings?.intro_version || 0 : 0;
  const tourPending =
    available &&
    Boolean(userId) &&
    ready &&
    enabled &&
    inDashboard &&
    (replay || introVersion < CLOUDY_INTRO_VERSION);
  const holdPopups =
    available &&
    Boolean(userId) &&
    inDashboard &&
    (!ready || tourPending || tourActive);
  useEffect(() => {
    const supported = matchMedia(CLOUDY_SUPPORTED_QUERY);
    const compactScreen = matchMedia(CLOUDY_COMPACT_QUERY);
    const sync = () => {
      setAvailable(supported.matches);
      setCompact(compactScreen.matches);
    };
    sync();
    supported.addEventListener("change", sync);
    compactScreen.addEventListener("change", sync);
    return () => {
      supported.removeEventListener("change", sync);
      compactScreen.removeEventListener("change", sync);
    };
  }, []);
  useEffect(() => {
    setTourActive(false);
    setReplay(false);
    setSaving(false);
    if (!userId || status !== "authenticated") {
      setSettings(null);
      return;
    }
    let active = true;
    let loading = false;
    const load = async () => {
      if (loading) return;
      loading = true;
      try {
        let value = await api.getCloudy(userId);
        const cached = readCache(userId);
        if (cached?.pending_intro) {
          value = await api.saveCloudy(userId, { complete_intro: true });
        }
        if (!active) return;
        setSettings({ ...value, userId });
        writeCache(userId, value);
      } catch {
        if (active)
          setSettings({
            ...(readCache(userId) || { enabled: true, intro_version: 0 }),
            userId,
          });
      } finally {
        loading = false;
      }
    };
    void load();
    const refresh = () => {
      if (!document.hidden && readCache(userId)?.pending_intro) void load();
    };
    const storage = (event: StorageEvent) => {
      if (event.key !== key(userId) && event.key !== null) return;
      const cached = readCache(userId);
      if (active && cached) setSettings({ ...cached, userId });
    };
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("storage", storage);
    return () => {
      active = false;
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("storage", storage);
    };
  }, [userId, status]);
  useEffect(() => {
    if (!available || !enabled || !inDashboard) setTourActive(false);
    if (!available) setReplay(false);
  }, [available, enabled, inDashboard]);
  const setEnabled = useCallback(
    async (value: boolean) => {
      if (!userId || saving) return;
      setSaving(true);
      try {
        const next = await api.saveCloudy(userId, { enabled: value });
        if (currentUser.current === userId) {
          const cached = readCache(userId);
          setSettings({
            ...next,
            intro_version: Math.max(
              next.intro_version,
              cached?.pending_intro ? CLOUDY_INTRO_VERSION : 0,
            ),
            userId,
          });
          writeCache(userId, {
            ...next,
            ...(cached?.pending_intro
              ? { intro_version: CLOUDY_INTRO_VERSION, pending_intro: true }
              : {}),
          });
        }
      } finally {
        if (currentUser.current === userId) setSaving(false);
      }
    },
    [userId, saving],
  );
  const finishTour = useCallback(() => {
    setTourActive(false);
    setReplay(false);
    if (!userId) return;
    setSettings((current) =>
      current?.userId === userId
        ? {
            ...current,
            intro_version: Math.max(
              current.intro_version,
              CLOUDY_INTRO_VERSION,
            ),
          }
        : current,
    );
    writeCache(userId, {
      enabled: Boolean(enabled),
      intro_version: CLOUDY_INTRO_VERSION,
      pending_intro: true,
    });
    void api
      .saveCloudy(userId, { complete_intro: true })
      .then((value) => {
        if (currentUser.current !== userId) return;
        setSettings((current) =>
          current?.userId === userId
            ? {
                ...current,
                intro_version: Math.max(
                  current.intro_version,
                  value.intro_version,
                ),
              }
            : current,
        );
        const cached = readCache(userId);
        writeCache(userId, {
          enabled: cached?.enabled ?? value.enabled,
          intro_version: value.intro_version,
        });
      })
      .catch(() => {
        /* Keep the retry marker; closing the tour never waits for the network. */
      });
  }, [userId, enabled]);
  const replayTour = useCallback(async () => {
    if (!available) return;
    if (!userId) return;
    if (!enabled) await setEnabled(true);
    setReplay(true);
    if (!inDashboard) router.push("/dashboard");
  }, [available, userId, enabled, setEnabled, inDashboard, router]);
  const beginTour = useCallback(() => setTourActive(true), []);
  return (
    <Context.Provider
      value={{
        available,
        compact,
        enabled: Boolean(enabled),
        ready,
        saving,
        userId,
        introVersion,
        tourActive,
        tourPending,
        holdPopups,
        beginTour,
        finishTour,
        replayTour,
        setEnabled,
      }}
    >
      {children}
      {available && ready && enabled && <Scene />}
    </Context.Provider>
  );
}
