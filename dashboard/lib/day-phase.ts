"use client";
import { useSyncExternalStore } from "react";

/** The banner of the server list follows the clock of the visitor's device. */
export type DayPhase = "morning" | "day" | "evening" | "night";
export function dayPhase(hour: number): DayPhase {
  if (hour >= 5 && hour < 11) return "morning";
  if (hour >= 11 && hour < 17) return "day";
  if (hour >= 17 && hour < 22) return "evening";
  return "night";
}
function subscribe(change: () => void) {
  const timer = setInterval(change, 60000);
  document.addEventListener("visibilitychange", change);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", change);
  };
}
/** null until the device time is known, so server and browser agree at first. */
export function useDayPhase(): DayPhase | null {
  return useSyncExternalStore<DayPhase | null>(subscribe, () => dayPhase(new Date().getHours()), () => null);
}
