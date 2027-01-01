import { useSyncExternalStore } from "react";
import { SYSTEM_REDUCED_MOTION_QUERY as QUERY } from "@/lib/website-motion";

/**
 * Booster and invite log follow the system's reduced motion setting. The owner
 * asked for this on exactly these two pages; every other page keeps the shared
 * rule in website-motion.ts.
 */
const subscribe = (notify: () => void) => {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
};

export function useCalmMotion(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);
}
