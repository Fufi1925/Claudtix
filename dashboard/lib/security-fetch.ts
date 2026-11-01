/** Retry only read requests explicitly refused because verification is offline.
 * Writes, denials and ordinary backend failures are never replayed.
 */
export async function fetchSecurityRead(input: string, init: RequestInit): Promise<Response> {
  const method = (init.method || "GET").toUpperCase();
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(input, init);
    if (method !== "GET" || attempt >= 2 || response.status !== 503) return response;
    let retry = false;
    try { retry = (await response.clone().json())?.code === "security_unavailable"; } catch { /* Not a verification failure. */ }
    if (!retry) return response;
    await response.body?.cancel();
    await new Promise<void>((resolve, reject) => {
      const abort = () => { clearTimeout(timer); reject(init.signal?.reason || new DOMException("Aborted", "AbortError")); };
      const timer = setTimeout(() => { init.signal?.removeEventListener("abort", abort); resolve(); }, attempt ? 1000 : 400);
      if (init.signal?.aborted) abort();
      else init.signal?.addEventListener("abort", abort, { once: true });
    });
  }
}
