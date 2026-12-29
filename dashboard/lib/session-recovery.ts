export type RecoveryState = "checking" | "login" | "denied" | "unavailable";

// The readiness route checks the firewall, account, session and Discord token.
// Only its explicit 204 is sufficient to continue.
export function recoverSession(target: string, change: (state: RecoveryState) => void, manual: boolean) {
  const key = "cloudtix:session-return";
  const path = new URL(target, location.origin).pathname;
  let returned = false;
  try {
    const previous = JSON.parse(sessionStorage.getItem(key) || "null");
    returned = previous?.path === path && previous.until > Date.now();
  } catch { /* Storage can be disabled in embedded browsers. */ }
  if (returned && !manual) {
    change("unavailable");
    return;
  }

  change("checking");
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout>;
  const deadline = setTimeout(() => finish("unavailable"), 18_000);
  function cleanup() {
    clearTimeout(deadline);
    clearTimeout(timer);
    controller.abort();
  }
  function finish(state: RecoveryState) {
    cleanup();
    change(state);
  }
  async function check(attempt: number) {
    let status = 0;
    try {
      const result = await fetch("/api/session-ready", {
        cache: "no-store", credentials: "same-origin", redirect: "manual", signal: controller.signal,
      });
      status = result.status;
    } catch { /* A temporary transport failure can recover within the deadline. */ }
    if (controller.signal.aborted) return;
    if (status === 204) {
      try {
        sessionStorage.setItem(key, JSON.stringify({ path, until: Date.now() + 30_000 }));
      } catch {
        // With no loop marker, require an explicit click before navigating.
        if (!manual) return finish("unavailable");
      }
      location.replace(target);
      return;
    }
    if (status === 403) return finish("denied");
    // Give a just-issued OAuth cookie one chance to arrive.
    if (status === 401 && attempt > 0) return finish("login");
    if (attempt >= 3) return finish("unavailable");
    timer = setTimeout(() => void check(attempt + 1), status === 401 ? 500 : 2000);
  }
  void check(0);
  return cleanup;
}
