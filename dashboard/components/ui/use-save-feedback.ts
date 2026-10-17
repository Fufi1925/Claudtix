"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface SaveFeedback {
  saved: boolean;
  pending: boolean;
  submit: () => void;
  reset: () => void;
}

/** A cleared draft confirms success; a click or a finished request alone does not. */
export function useSaveFeedback(count: number, busy: boolean | undefined, onSave: () => unknown): SaveFeedback {
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);
  const attempt = useRef(false);
  const wasBusy = useRef(false);
  const mounted = useRef(true);
  const latest = useRef({ count, busy });
  latest.current = { count, busy };
  const timers = useRef<{ clear?: ReturnType<typeof setTimeout>; settle?: ReturnType<typeof setTimeout> }>({});
  const reset = useCallback(() => {
    attempt.current = false;
    wasBusy.current = false;
    clearTimeout(timers.current.clear);
    clearTimeout(timers.current.settle);
    setPending(false);
    setSaved(false);
  }, []);

  useEffect(() => {
    if (count > 0 && saved) {
      clearTimeout(timers.current.clear);
      setSaved(false);
    }
    if (!attempt.current) return;
    if (busy) { wasBusy.current = true; return; }
    if (count === 0) {
      attempt.current = false;
      setPending(false);
      setSaved(true);
      timers.current.clear = setTimeout(() => setSaved(false), 1800);
    } else if (wasBusy.current) {
      attempt.current = false;
      setPending(false);
    }
  }, [count, busy, pending, saved]);

  useEffect(() => {
    mounted.current = true;
    const activeTimers = timers.current;
    return () => { mounted.current = false; clearTimeout(activeTimers.clear); clearTimeout(activeTimers.settle); };
  }, []);

  const submit = useCallback(() => {
    if (attempt.current || busy || count <= 0) return;
    reset();
    attempt.current = true;
    setPending(true);
    // Allow parent state updates to commit before handling a cancelled/no-op save.
    const settle = () => {
      if (!mounted.current) return;
      timers.current.settle = setTimeout(() => {
        if (latest.current.count > 0 && !latest.current.busy) {
          attempt.current = false;
          setPending(false);
        }
      }, 0);
    };
    try { Promise.resolve(onSave()).then(settle, settle); }
    catch (error) { reset(); throw error; }
  }, [busy, count, onSave, reset]);

  return { saved: saved && count === 0, pending, submit, reset };
}
