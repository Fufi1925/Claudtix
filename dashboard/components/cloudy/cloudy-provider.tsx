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
import { isSkyPreview } from "@/lib/home-sky";
import { isLegalPath } from "@/lib/legal-content/paths";
import { isTeamPath } from "@/lib/team-paths";
import { isHoneypotStatsPath } from "@/lib/honeypot-path";
import { isClosetPath } from "@/lib/cloudy-closet";
import { useSession } from "next-auth/react";
import { api } from "@/lib/api";
import {
  CLOUDY_DEFAULT_LOOK,
  CLOUDY_PLAIN_LOOK,
  legacyCloudyLook,
  normalizeCloudyAccessories,
  randomCloudyLook,
  sameCloudyLook,
} from "@/lib/cloudy-accessories";
import {
  CLOUDY_SUPPORTED_QUERY,
  CLOUDY_COMPACT_QUERY,
  CLOUDY_INTRO_VERSION,
  CLOUDY_DEFAULTS,
  normalizeCloudyMovement,
  type CloudySettings,
  type CloudyAccessories,
  type CloudyPreferencesPatch,
} from "@/lib/cloudy";
import {
  CLOUDY_AUTOMATION_DEFAULT,
  cloudyAutomationKey,
  normalizeCloudyAutomation,
  recordCloudyVisit,
  resetCloudyTrail,
  type CloudyAutomation,
} from "@/lib/cloudy-session";
const Scene = dynamic(() => import("./cloudy-scene"), { ssr: false });
type Cache = CloudySettings & {
  /** A look the connected bot does not know yet. Kept here until it does. */
  local_look?: CloudyAccessories;
  /** Set once somebody picked a look, so plain white stays a valid choice. */
  look_chosen?: boolean;
  pending_preferences?: CloudyPreferencesPatch;
  pending_intro?: boolean;
};
type ContextValue = {
  available: boolean;
  compact: boolean;
  enabled: boolean;
  movementMs: number;
  ready: boolean;
  saving: boolean;
  userId: string | null;
  accessories: CloudyAccessories;
  introVersion: number;
  introStep: string | null;
  introPage: string | null;
  resumeStep: string | null;
  tourActive: boolean;
  tourPending: boolean;
  holdPopups: boolean;
  beginTour: () => void;
  finishTour: () => void;
  pauseTour: () => void;
  replayTour: (restart?: boolean) => Promise<void>;
  setEnabled: (enabled: boolean) => Promise<void>;
  setMovementMs: (milliseconds: number) => Promise<void>;
  saveAccessories: (accessories: CloudyAccessories) => Promise<void>;
  saveTourProgress: (step: string, page: string) => void;
  /** Dress Cloudy by chance on every visit. */
  shuffle: boolean;
  setShuffle: (enabled: boolean) => void;
  randomLook: () => Promise<void>;
  /** How much Cloudy may do alone, and how he moves. Kept in this browser. */
  automation: CloudyAutomation;
  setAutomation: (patch: Partial<CloudyAutomation>) => void;
};
const Context = createContext<ContextValue | null>(null);
export function useCloudy() {
  const value = useContext(Context);
  if (!value) throw new Error("CloudyProvider is missing.");
  return value;
}
const key = (id: string) => `cloudtix.cloudy.${id}`;
/** Nobody chose the plain cloud yet: show the default look instead. */
function shownLook(value: Partial<Cache>): CloudyAccessories {
  const look = normalizeCloudyAccessories(value.accessories);
  return !value.look_chosen && sameCloudyLook(look, CLOUDY_PLAIN_LOOK)
    ? CLOUDY_DEFAULT_LOOK
    : look;
}
function normalize(value: Partial<Cache>): Cache {
  return {
    ...CLOUDY_DEFAULTS,
    ...value,
    movement_ms: normalizeCloudyMovement(value.movement_ms),
    accessories: shownLook(value),
    ...(value.pending_preferences?.accessories ? { pending_preferences: { ...value.pending_preferences, accessories: normalizeCloudyAccessories(value.pending_preferences.accessories) } } : {}),
  };
}
const sameLook = (a: unknown, b: unknown) => {
  const first = legacyCloudyLook(normalizeCloudyAccessories(a)),
    second = legacyCloudyLook(normalizeCloudyAccessories(b));
  return (Object.keys(first) as (keyof typeof first)[]).every(
    (part) => first[part] === second[part],
  );
};
/**
 * Website and bot are released separately, and an older bot rejects a whole
 * update containing a look it does not know. Its answer tells which one it is;
 * until then it only gets the part every version accepts.
 */
const knowsNewLooks = (raw: CloudySettings) =>
  Boolean(raw.accessories && "balloon" in raw.accessories);
async function saveLook(id: string, pending: CloudyPreferencesPatch, modern: boolean, look_chosen?: boolean): Promise<Cache> {
  const look = pending.accessories;
  if (!look || modern) {
    const saved = await api.saveCloudy(id, pending);
    return normalize({ ...saved, look_chosen: saved.look_chosen ?? look_chosen });
  }
  const legacy = legacyCloudyLook(look) as CloudyAccessories;
  const saved = normalize({ ...(await api.saveCloudy(id, { ...pending, accessories: legacy })), look_chosen });
  const complete = normalizeCloudyAccessories(legacy);
  return (Object.keys(complete) as (keyof CloudyAccessories)[]).every((part) => complete[part] === look[part])
    ? saved
    : { ...saved, accessories: look, local_look: look };
}
/** Show the local look again, unless another device has changed it since. */
function keepLocalLook(server: Cache, cached?: Cache | null): Cache {
  return cached?.local_look &&
    server.accessories.skin === "classic" &&
    sameLook(server.accessories, cached.local_look)
    ? { ...server, accessories: cached.local_look, local_look: cached.local_look }
    : server;
}
function readCache(id: string): Cache | null {
  try {
    const value = JSON.parse(localStorage.getItem(key(id)) || "null");
    if (
      !value ||
      typeof value.enabled !== "boolean" ||
      !Number.isInteger(value.intro_version)
    )
      return null;
    return normalize({
      ...value,
      pending_preferences:
        value.pending_preferences ||
        (value.pending_intro ? { complete_intro: true } : undefined),
    });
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
  const owner = userId || "guest";
  const currentOwner = useRef(owner);
  currentOwner.current = owner;
  const preferences = useRef(new Map<string, Cache>());
  const queue = useRef(Promise.resolve());
  const revision = useRef(0);
  const modernBot = useRef(false);
  const progressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [available, setAvailable] = useState(false);
  const [compact, setCompact] = useState(false);
  const [settings, setSettings] = useState<(Cache & { owner: string }) | null>(
    null,
  );
  const [saving, setSaving] = useState(false);
  /** The account has answered (or failed), so nothing newer is overwritten. */
  const [loadedOwner, setLoadedOwner] = useState<string | null>(null);
  const loaded = loadedOwner === owner;
  const [tourActive, setTourActive] = useState(false);
  const [replay, setReplay] = useState(false);
  const [replayPage, setReplayPage] = useState<string | null>(null);
  const [resumeStep, setResumeStep] = useState<string | null>(null);
  const inDashboard =
    (pathname === "/dashboard" || pathname.startsWith("/dashboard/")) &&
    !isClosetPath(pathname);
  const ready = status !== "loading" && settings?.owner === owner;
  const value = settings?.owner === owner ? settings : CLOUDY_DEFAULTS;
  const enabled = ready && value.enabled;
  const tourPending =
    available &&
    Boolean(userId) &&
    ready &&
    enabled &&
    inDashboard &&
    ((replay && (!replayPage || pathname === replayPage)) ||
      (value.intro_version < CLOUDY_INTRO_VERSION && !value.intro_step));
  const publish = useCallback((id: string, next: Cache) => {
    preferences.current.set(id, next);
    writeCache(id, next);
    if (currentOwner.current === id) setSettings({ ...next, owner: id });
  }, []);
  const sync = useCallback(
    (id: string) => {
      const operation = queue.current
        .catch(() => {})
        .then(async () => {
          if (id === "guest") return;
          const cached = preferences.current.get(id) || readCache(id);
          const pending = cached?.pending_preferences;
          if (!pending) return;
          const response = await saveLook(id, pending, modernBot.current, cached?.look_chosen);
          const latest = preferences.current.get(id) || cached;
          if (
            JSON.stringify(latest?.pending_preferences) ===
            JSON.stringify(pending)
          )
            publish(id, response);
          else if (latest)
            publish(id, {
              ...latest,
              intro_version: Math.max(
                latest.intro_version,
                response.intro_version,
              ),
            });
        });
      queue.current = operation.catch(() => {});
      return operation;
    },
    [publish],
  );
  const update = useCallback(
    (patch: CloudyPreferencesPatch) => {
      const current =
        preferences.current.get(owner) || readCache(owner) || normalize({});
      revision.current++;
      const next: Cache = normalize({
        ...current,
        ...patch,
        ...(patch.accessories ? { look_chosen: true, local_look: undefined } : {}),
        ...(patch.complete_intro
          ? {
              intro_version: CLOUDY_INTRO_VERSION,
              intro_step: null,
              intro_page: null,
            }
          : {}),
        pending_preferences:
          owner === "guest"
            ? undefined
            : { ...current.pending_preferences, ...patch },
      });
      publish(owner, next);
    },
    [owner, publish],
  );
  useEffect(() => {
    const supported = matchMedia(CLOUDY_SUPPORTED_QUERY),
      small = matchMedia(CLOUDY_COMPACT_QUERY);
    const resize = () => {
      setAvailable(supported.matches);
      setCompact(small.matches);
    };
    resize();
    supported.addEventListener("change", resize);
    small.addEventListener("change", resize);
    return () => {
      supported.removeEventListener("change", resize);
      small.removeEventListener("change", resize);
    };
  }, []);
  useEffect(() => {
    setTourActive(false);
    setReplay(false);
    setSaving(false);
    setResumeStep(null);
    if (status === "loading") return;
    let active = true,
      loading = false;
    const cached = preferences.current.get(owner) || readCache(owner);
    if (cached || owner === "guest") publish(owner, cached || normalize({}));
    const load = async () => {
      if (owner === "guest") setLoadedOwner(owner);
      if (owner === "guest" || loading) return;
      loading = true;
      const started = revision.current;
      try {
        const raw = await api.getCloudy(owner);
        modernBot.current = knowsNewLooks(raw);
        const known = preferences.current.get(owner) || readCache(owner);
        // The bot tells whether a look was ever saved; older ones leave it to this device.
        const server = normalize({ ...raw, look_chosen: raw.look_chosen ?? known?.look_chosen ?? Boolean(known?.local_look) });
        if (!active) return;
        const latest = preferences.current.get(owner) || readCache(owner);
        if (latest?.pending_preferences) {
          publish(
            owner,
            normalize({
              ...server,
              ...latest,
              pending_preferences: latest.pending_preferences,
            }),
          );
          await sync(owner);
        } else if (revision.current === started) {
          const shown = keepLocalLook(server, latest);
          publish(owner, shown);
          // The bot has learned the look since it was chosen.
          if (shown.local_look && modernBot.current) {
            publish(owner, { ...shown, local_look: undefined, pending_preferences: { accessories: shown.local_look } });
            await sync(owner);
          }
        }
      } catch {
        if (active && !preferences.current.has(owner))
          publish(owner, cached || normalize({}));
      } finally {
        loading = false;
        if (active) setLoadedOwner(owner);
      }
    };
    void load();
    const refresh = () => {
      if (!document.hidden) void load();
    };
    const storage = (event: StorageEvent) => {
      if (event.key !== key(owner) && event.key !== null) return;
      const next = readCache(owner);
      if (active && next) {
        revision.current++;
        publish(owner, next);
      }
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
  }, [owner, status, publish, sync]);
  useEffect(() => {
    if (!available || !enabled || !inDashboard) setTourActive(false);
    if (!available || !enabled) setReplay(false);
  }, [available, enabled, inDashboard]);
  useEffect(
    () => () => {
      if (progressTimer.current) clearTimeout(progressTimer.current);
    },
    [],
  );
  const save = useCallback(
    async (patch: CloudyPreferencesPatch) => {
      if (saving) return;
      update(patch);
      setSaving(true);
      try {
        await sync(owner);
      } finally {
        if (currentOwner.current === owner) setSaving(false);
      }
    },
    [saving, update, sync, owner],
  );
  const setEnabled = useCallback(
    (next: boolean) => save({ enabled: next }),
    [save],
  );
  const saveAccessories = useCallback(
    (accessories: CloudyAccessories) => save({ accessories: accessories }),
    [save],
  );
  const randomLook = useCallback(
    () => save({ accessories: randomCloudyLook(value.accessories) }),
    [save, value.accessories],
  );
  const [shuffle, setShuffleState] = useState(false);
  const shuffleKey = `cloudtix.cloudy.shuffle.${owner}`;
  useEffect(() => {
    try {
      setShuffleState(localStorage.getItem(shuffleKey) === "true");
    } catch {}
  }, [shuffleKey]);
  const setShuffle = useCallback(
    (next: boolean) => {
      setShuffleState(next);
      try {
        localStorage.setItem(shuffleKey, String(next));
        // The look just chosen stays for this visit; the next one is a surprise.
        sessionStorage.setItem(shuffleKey, "done");
      } catch {}
    },
    [shuffleKey],
  );
  useEffect(() => {
    if (!shuffle || !ready || !loaded || saving) return;
    try {
      if (sessionStorage.getItem(shuffleKey)) return;
      sessionStorage.setItem(shuffleKey, "done");
    } catch {
      return;
    }
    void randomLook().catch(() => {});
  }, [shuffle, ready, loaded, saving, shuffleKey, randomLook]);
  const [automation, setAutomationState] = useState<CloudyAutomation>(CLOUDY_AUTOMATION_DEFAULT);
  const automationKey = cloudyAutomationKey(owner);
  useEffect(() => {
    const read = () => {
      try {
        setAutomationState(normalizeCloudyAutomation(JSON.parse(localStorage.getItem(automationKey) || "null")));
      } catch {
        setAutomationState(CLOUDY_AUTOMATION_DEFAULT);
      }
    };
    read();
    const storage = (event: StorageEvent) => {
      if (event.key === automationKey || event.key === null) read();
    };
    window.addEventListener("storage", storage);
    return () => window.removeEventListener("storage", storage);
  }, [automationKey]);
  const setAutomation = useCallback(
    (patch: Partial<CloudyAutomation>) => {
      setAutomationState((current) => {
        const next = normalizeCloudyAutomation({ ...current, ...patch });
        try {
          localStorage.setItem(automationKey, JSON.stringify(next));
        } catch {}
        return next;
      });
    },
    [automationKey],
  );
  // The way back belongs to one signed-in person and is never stored.
  useEffect(() => resetCloudyTrail(), [owner]);
  useEffect(() => {
    if (!pathname.startsWith("/auth/")) recordCloudyVisit(pathname);
  }, [pathname, owner]);
  const setMovementMs = useCallback(
    (movement_ms: number) => save({ movement_ms }),
    [save],
  );
  const saveTourProgress = useCallback(
    (step: string, page: string) => {
      if (!userId) return;
      const current = preferences.current.get(owner);
      if (current?.intro_step === step && current?.intro_page === page) return;
      update({ intro_step: step, intro_page: page });
      if (progressTimer.current) clearTimeout(progressTimer.current);
      progressTimer.current = setTimeout(() => {
        void sync(owner).catch(() => {});
      }, 500);
    },
    [userId, owner, update, sync],
  );
  const finishTour = useCallback(() => {
    setTourActive(false);
    setReplay(false);
    setResumeStep(null);
    update({ complete_intro: true, intro_step: null, intro_page: null });
    void sync(owner).catch(() => {});
  }, [update, sync, owner]);
  const pauseTour = useCallback(() => {
    setTourActive(false);
    setReplay(false);
    void sync(owner).catch(() => {});
  }, [owner, sync]);
  const replayTour = useCallback(
    async (restart = false) => {
      if (!available || !userId) return;
      if (!enabled) await setEnabled(true);
      const progress = preferences.current.get(owner);
      let target = inDashboard ? pathname : "/dashboard";
      const previousPage = progress?.intro_page;
      if (
        !restart &&
        previousPage &&
        /^\/dashboard(?:\/[A-Za-z0-9_-]+)*$/.test(previousPage)
      ) {
        try {
          const guild = previousPage.match(
            /^\/dashboard\/guild\/(\d{17,20})(?:\/|$)/,
          );
          if (guild) await api.getGuildDetails(guild[1]);
          else if (previousPage.startsWith("/dashboard/admin")) {
            const access = await api.getOwnAccess(userId);
            if (!access?.is_owner && !access?.roles?.length)
              throw new Error("Unavailable tour page");
          }
          target = previousPage;
        } catch {
          /* Resume on the current available page when access has changed. */
        }
      }
      if (currentOwner.current !== owner) return;
      setResumeStep(restart ? null : progress?.intro_step || null);
      setReplayPage(target);
      setReplay(true);
      if (pathname !== target) router.push(target);
    },
    [
      available,
      userId,
      enabled,
      setEnabled,
      owner,
      inDashboard,
      pathname,
      router,
    ],
  );
  const beginTour = useCallback(() => {
    setTourActive(true);
    setReplay(false);
  }, []);
  useEffect(() => {
    if (!replay || !replayPage || pathname === replayPage) return;
    const timer = setTimeout(() => {
      setReplayPage(inDashboard ? pathname : "/dashboard");
      if (!inDashboard) router.push("/dashboard");
    }, 8000);
    return () => clearTimeout(timer);
  }, [replay, replayPage, pathname, inDashboard, router]);
  return (
    <Context.Provider
      value={{
        available,
        compact,
        ready,
        enabled,
        movementMs: value.movement_ms,
        saving,
        userId,
        accessories: value.accessories,
        introVersion: value.intro_version,
        introStep: value.intro_step,
        introPage: value.intro_page,
        resumeStep,
        tourActive,
        tourPending,
        holdPopups:
          available &&
          Boolean(userId) &&
          inDashboard &&
          (!ready || tourPending || tourActive),
        setEnabled,
        setMovementMs,
        saveAccessories,
        saveTourProgress,
        shuffle,
        setShuffle,
        randomLook,
        automation,
        setAutomation,
        beginTour,
        pauseTour,
        finishTour,
        replayTour,
      }}
    >
      {children}
      {/* Legal pages, the team pages, the honeypot statistics and the wardrobe show their own Cloudy. */}
      {available && ready && enabled && !pathname.startsWith("/auth/") && !isLegalPath(pathname) && !isClosetPath(pathname) && !isTeamPath(pathname) && !isHoneypotStatsPath(pathname) && !isSkyPreview(pathname) && <Scene key={owner} />}
    </Context.Provider>
  );
}
