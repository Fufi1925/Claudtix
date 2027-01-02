import { useSyncExternalStore } from "react";
import { SYSTEM_REDUCED_MOTION_QUERY as QUERY } from "@/lib/website-motion";

/**
 * Booster, invite log, custom bot, vanity roles, notifications, auto roles,
 * reaction roles, server statistics, settings and bot design, Anti-Nuke and AutoMod follow the system's reduced motion
 * setting, as the owner asked for these pages. Every other page keeps the
 * shared rule in website-motion.ts.
 */
const subscribe = (notify: () => void) => {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
};

export function useCalmMotion(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);
}
