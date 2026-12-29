/** Shared firewall lookups for the middleware, separate for every worker.
 *
 * A visitor never waits longer for a slow bot than the page itself needs.
 * Late answers are kept, so a block applies to the visitor's next request.
 */
export type FirewallDecision = { allowed: boolean; reason: string } | null;

export const GRACE_MS = 300;
const TTL_MS = 15_000;
const MAX_ENTRIES = 2048;
const known = new Map<string, { decision: NonNullable<FirewallDecision>; expires: number }>();
const pending = new Map<string, Promise<FirewallDecision>>();

export function rememberedDecision(key: string): FirewallDecision {
  const entry = known.get(key);
  if (!entry) return null;
  if (entry.expires > Date.now()) return entry.decision;
  known.delete(key);
  return null;
}

/** One lookup per visitor and path. `load` returns null when no decision exists. */
export function lookupDecision(
  key: string,
  load: () => Promise<{ decision: FirewallDecision; reusable: boolean }>,
): Promise<FirewallDecision> {
  const running = pending.get(key);
  if (running) return running;
  const started = Date.now();
  const task = load().then(({ decision, reusable }) => {
    // The bot marks an allow as reusable. Without that mark only a denial is kept.
    if (decision && (reusable || !decision.allowed)) {
      while (known.size >= MAX_ENTRIES) known.delete(known.keys().next().value!);
      // A slow denial must still reach the next request.
      known.set(key, { decision, expires: (decision.allowed ? started : Date.now()) + TTL_MS });
    }
    return decision;
  }, () => null).finally(() => { if (pending.get(key) === task) pending.delete(key); });
  pending.set(key, task);
  return task;
}

/** The value when it settles within `ms`, otherwise "late". Rejections count as null. */
export async function within<T>(work: Promise<T>, ms = GRACE_MS): Promise<T | null | "late"> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work.catch(() => null),
      new Promise<"late">(resolve => { timer = setTimeout(() => resolve("late"), ms); }),
    ]);
  } finally { clearTimeout(timer); }
}
