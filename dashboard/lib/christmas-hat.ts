/** The requested 2026 Christmas lock ends after both Christmas holidays in Berlin. */
export const CHRISTMAS_HAT_END = Date.UTC(2026, 11, 26, 23); // 27 December, 00:00 CET
export function christmasHatLocked(now = Date.now()) {
  return now >= Date.UTC(2026, 10, 8) && now < CHRISTMAS_HAT_END;
}

/** Existing API accepts `none`: persist the reset, render the Santa hat separately.
 * This works with the already deployed bot API and never rewrites clothes/extras. */
export function resetSeasonalHat<T extends { hat: string }>(look: T, now = Date.now()): T {
  return christmasHatLocked(now) ? { ...look, hat: "none" } : look;
}
