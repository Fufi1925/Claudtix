"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { StatusHistory, StatusSnapshot } from "@/lib/public-status";

/** The monitor stores at most 90 days. Shorter ranges are cut in the browser. */
export const HISTORY_DAYS = 90;
const STATUS_EVERY = 30_000;
const HISTORY_EVERY = 300_000;

async function read<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
  });
  if (!response.ok) throw Error("Unavailable");
  const payload = await response.json();
  if (!payload.ok || !payload.data || typeof payload.data !== "object")
    throw Error("Invalid status");
  return payload.data;
}

export function useStatus() {
  const [snapshot, setSnapshot] = useState<StatusSnapshot | null>(null);
  const [history, setHistory] = useState<StatusHistory | null>(null);
  const [metrics, setMetrics] = useState<Record<string, number | null> | null>(null);
  const [now, setNow] = useState(0);
  const [failed, setFailed] = useState(false);
  const [historyFailed, setHistoryFailed] = useState(false);
  const [checking, setChecking] = useState(true);
  const status = useRef<AbortController | null>(null);
  const record = useRef<AbortController | null>(null);
  const extra = useRef<AbortController | null>(null);
  const historyAt = useRef(0);

  const loadStatus = useCallback(async () => {
    if (status.current) return;
    const controller = new AbortController();
    status.current = controller;
    setChecking(true);
    try {
      const value = await read<StatusSnapshot>("/api/status", controller.signal);
      if (controller.signal.aborted) return;
      if (!value.components) throw Error("Invalid status");
      setSnapshot(value);
      setFailed(false);
    } catch {
      if (controller.signal.aborted) return;
      setFailed(true);
    }
    status.current = null;
    setNow(Date.now() / 1000);
    setChecking(false);
  }, []);

  const loadHistory = useCallback(async () => {
    if (record.current) return;
    const controller = new AbortController();
    record.current = controller;
    try {
      const value = await read<StatusHistory>(
        `/api/status?was=history&stunden=${HISTORY_DAYS * 24}`,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      // A short monitor outage must not erase measurements already on screen.
      setHistory((previous) =>
        value.source === "direct" && previous?.source === "monitor"
          ? previous
          : value,
      );
      setHistoryFailed(value.source === "direct");
    } catch {
      if (controller.signal.aborted) return;
      setHistoryFailed(true);
    }
    historyAt.current = Date.now();
    record.current = null;
  }, []);

  // Optional extra figures for the bot. Missing values are simply not shown.
  const loadMetrics = useCallback(async () => {
    if (extra.current) return;
    const controller = new AbortController();
    extra.current = controller;
    let value: Record<string, number | null> | null = null;
    try {
      const response = await fetch("/api/status/metrics", {
        cache: "no-store",
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]),
      });
      if (response.ok) value = (await response.json()).metrics ?? null;
    } catch {
      /* The status itself does not depend on these figures. */
    }
    if (controller.signal.aborted) return;
    setMetrics(value);
    extra.current = null;
  }, []);

  const refresh = useCallback(() => {
    void loadStatus();
    void loadMetrics();
    void loadHistory();
  }, [loadStatus, loadHistory, loadMetrics]);

  useEffect(() => {
    refresh();
    const poll = () => {
      if (document.hidden) return;
      void loadStatus();
      void loadMetrics();
      if (Date.now() - historyAt.current >= HISTORY_EVERY) void loadHistory();
    };
    const timer = window.setInterval(poll, STATUS_EVERY);
    // While a check is running or the tab is hidden the clock rests. Returning
    // to the tab therefore never flashes "unconfirmed" before the new answer.
    const clock = window.setInterval(() => {
      if (!document.hidden && !status.current) setNow(Date.now() / 1000);
    }, 5000);
    document.addEventListener("visibilitychange", poll);
    return () => {
      window.clearInterval(timer);
      window.clearInterval(clock);
      document.removeEventListener("visibilitychange", poll);
      status.current?.abort();
      record.current?.abort();
      extra.current?.abort();
      status.current = record.current = extra.current = null;
    };
  }, [refresh, loadStatus, loadHistory, loadMetrics]);

  return { snapshot, history, metrics, now, failed, historyFailed, checking, refresh };
}
