"use client";

import { useEffect } from "react";

/** Keep an already open page from remaining on screen past the server grant. */
export function MaintenanceAccessLease({ remainingMs }: { remainingMs: number }) {
  useEffect(() => {
    const duration = Math.max(0, remainingMs);
    const deadline = performance.now() + duration;
    const expire = () => window.location.reload();
    const timer = window.setTimeout(expire, duration);
    const visible = () => { if (!document.hidden && performance.now() >= deadline) expire(); };
    document.addEventListener("visibilitychange", visible);
    return () => { window.clearTimeout(timer); document.removeEventListener("visibilitychange", visible); };
  }, [remainingMs]);
  return null;
}
