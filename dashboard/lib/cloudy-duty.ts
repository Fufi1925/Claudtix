"use client";
import { useEffect, useSyncExternalStore } from "react";

/**
 * Work clothes for one page. They cover hat and outfit for as long as the page
 * is open; the look somebody saved never changes and they are not in the closet.
 */
export type CloudyDutyOutfit = "beekeeper";
export type CloudyMood = "calm" | "happy" | "curious" | "worried" | "resting";
export type CloudyDuty = Readonly<{
  /** Without an outfit Cloudy keeps his own look and only shows the mood. */
  outfit?: CloudyDutyOutfit;
  mood: CloudyMood;
}>;

let current: CloudyDuty | null = null;
const listeners = new Set<() => void>();
const publish = (next: CloudyDuty | null) => {
  if (current?.outfit === next?.outfit && current?.mood === next?.mood) return;
  current = next;
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

/** For the flying Cloudy: null on every page without work clothes. */
export function useCloudyDuty(): CloudyDuty | null {
  return useSyncExternalStore(subscribe, () => current, () => null);
}

/** For a page: tell the one Cloudy what is going on here. */
export function useCloudyOnDuty(duty: CloudyDuty | null) {
  useEffect(() => { publish(duty); }, [duty]);
  useEffect(() => () => publish(null), []);
}

export const CLOUDY_MOOD_ACTION = {
  calm: "idle", happy: "idle", curious: "curious", worried: "sad", resting: "sleepy",
} as const satisfies Record<CloudyMood, string>;
