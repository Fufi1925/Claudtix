export type WebsiteSeason = "normal" | "christmas";
export type SeasonPreference = { mode: WebsiteSeason; paused: boolean; snowSpeed: number };
export const NORMAL_SEASON: SeasonPreference = { mode: "normal", paused: false, snowSpeed: 1 };
export const seasonStorageKey = (userId: string) => `cloudtix.website-season.v1.${userId}`;

export function normalizeSnowSpeed(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.round(Math.max(.5, Math.min(2, value)) * 10) / 10
    : 1;
}

export function normalizeSeason(value: unknown): SeasonPreference {
  if (!value || typeof value !== "object") return { ...NORMAL_SEASON };
  const record = value as Partial<SeasonPreference>;
  return { mode: record.mode === "christmas" ? "christmas" : "normal", paused: record.paused === true, snowSpeed: normalizeSnowSpeed(record.snowSpeed) };
}

export function readSeason(storage: Pick<Storage, "getItem">, userId: string): SeasonPreference {
  try { return normalizeSeason(JSON.parse(storage.getItem(seasonStorageKey(userId)) || "null")); }
  catch { return { ...NORMAL_SEASON }; }
}
