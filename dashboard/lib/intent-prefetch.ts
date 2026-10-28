/** Warm only a route the user is deliberately pointing at, never every menu. */
export function createIntentPrefetch(prefetch: (href: string) => void) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const warmed = new Map<string, number>();
  let disposed = false;
  const cancel = () => { if (timer !== null) clearTimeout(timer); timer = null; };
  const allowed = () => {
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    return !document.hidden && !connection?.saveData && !["slow-2g", "2g"].includes(connection?.effectiveType || "");
  };
  return {
    schedule(href: string) {
      cancel();
      if (disposed || !href.startsWith("/dashboard/") || !allowed() || (warmed.get(href) || 0) > Date.now()) return;
      timer = setTimeout(() => {
        timer = null;
        if (disposed || !allowed()) return;
        warmed.set(href, Date.now() + 15_000);
        while (warmed.size > 8) warmed.delete(warmed.keys().next().value!);
        try { prefetch(href); } catch { warmed.delete(href); }
      }, 90);
    },
    cancel,
    dispose() { disposed = true; cancel(); warmed.clear(); },
  };
}
