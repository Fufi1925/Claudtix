/** One request at a time; hidden tabs stop timers and resume immediately. */
export function startVisiblePolling(task: () => Promise<unknown>, intervalMs: number) {
  let stopped = false;
  let running = false;
  let timer: number | undefined;
  let failures = 0;
  const clear = () => { if (timer !== undefined) window.clearTimeout(timer); timer = undefined; };
  const poll = async () => {
    clear();
    if (stopped || document.hidden || running) return;
    running = true;
    try { await task(); failures = 0; }
    catch { failures = Math.min(failures + 1, 4); }
    finally {
      running = false;
      if (!stopped && !document.hidden) timer = window.setTimeout(() => { void poll(); }, Math.min(60000, intervalMs * 2 ** failures));
    }
  };
  const visibility = () => { if (document.hidden) clear(); else void poll(); };
  document.addEventListener("visibilitychange", visibility);
  void poll();
  return () => { stopped = true; clear(); document.removeEventListener("visibilitychange", visibility); };
}
