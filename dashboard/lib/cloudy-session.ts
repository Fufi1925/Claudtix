/**
 * What Cloudy remembers about this visit and how much he may do on his own.
 * The trail stays in memory. Only the two choices are kept in this browser.
 */
import type { CloudyMode } from "./cloudy-policy";

export type CloudyMotion = "full" | "calm" | "off";
export type CloudyAutomation = Readonly<{ mode: CloudyMode; motion: CloudyMotion }>;
export const CLOUDY_AUTOMATION_DEFAULT: CloudyAutomation = { mode: "auto", motion: "full" };
export const cloudyAutomationKey = (owner: string) => `cloudtix.cloudy.automation.${owner}`;

export function normalizeCloudyAutomation(value: unknown): CloudyAutomation {
  const raw = (value && typeof value === "object" ? value : {}) as Partial<CloudyAutomation>;
  return {
    mode: raw.mode === "ask" || raw.mode === "chat" ? raw.mode : "auto",
    motion: raw.motion === "calm" || raw.motion === "off" ? raw.motion : "full",
  };
}

// ── Pages of this visit ────────────────────────────────────────────────
let trail: string[] = [];
const MAX_TRAIL = 30;

/** Going back shortens the trail, so "back" twice leads two pages back. */
export function recordCloudyVisit(path: string): void {
  const last = trail[trail.length - 1];
  if (path === last) return;
  if (path === trail[trail.length - 2]) trail.pop();
  else trail = [...trail, path].slice(-MAX_TRAIL);
}
export const previousCloudyVisit = (): string | null => trail[trail.length - 2] ?? null;
export function resetCloudyTrail(): void {
  trail = [];
}

// ── Writes caused by a page control Cloudy has pressed ─────────────────
export type CloudyPageWrites = { started: number; succeeded: number; failed: number; message: string };
let acting: CloudyPageWrites | null = null;

/** While this is open, the page's own requests are marked for the audit log. */
export function beginCloudyPageAction(): { writes: CloudyPageWrites; end: () => void } {
  const writes: CloudyPageWrites = { started: 0, succeeded: 0, failed: 0, message: "" };
  acting = writes;
  return { writes, end: () => { if (acting === writes) acting = null; } };
}

/** Called by the API client for every write. Null when the person acts alone. */
export function trackCloudyPageWrite(): ((error?: unknown) => void) | null {
  const current = acting;
  if (!current) return null;
  current.started++;
  return (error) => {
    if (error === undefined) current.succeeded++;
    else {
      current.failed++;
      current.message = error instanceof Error ? error.message.slice(0, 300) : "";
    }
  };
}
