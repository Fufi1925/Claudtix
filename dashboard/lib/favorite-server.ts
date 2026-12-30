import { useCallback, useSyncExternalStore } from "react";

/** One favourite server per account, remembered in this browser only. */
const PREFIX = "cloudtix.workspace.favorite-server.";
const CHANGED = "cloudtix:favorite-server";
let memory: Record<string, string> = {};
function subscribe(change: () => void) {
  window.addEventListener("storage", change);
  window.addEventListener(CHANGED, change);
  return () => {
    window.removeEventListener("storage", change);
    window.removeEventListener(CHANGED, change);
  };
}
export function useFavoriteServer(userId: string | undefined) {
  const key = PREFIX + (userId || "guest");
  const read = useCallback(() => {
    if (key in memory) return memory[key];
    try { return localStorage.getItem(key) || ""; } catch { return ""; }
  }, [key]);
  const favorite = useSyncExternalStore(subscribe, read, () => "");
  const setFavorite = useCallback((guildId: string) => {
    try {
      if (guildId) localStorage.setItem(key, guildId);
      else localStorage.removeItem(key);
      delete memory[key];
    } catch { memory = { ...memory, [key]: guildId }; }
    window.dispatchEvent(new Event(CHANGED));
  }, [key]);
  return [favorite, setFavorite] as const;
}
