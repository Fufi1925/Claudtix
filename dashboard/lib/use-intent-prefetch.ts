"use client";
import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { createIntentPrefetch } from "./intent-prefetch";

export function useIntentPrefetch(scope: string) {
  const router = useRouter();
  const control = useRef<ReturnType<typeof createIntentPrefetch> | null>(null);
  useEffect(() => {
    const instance = createIntentPrefetch((href) => router.prefetch(href));
    control.current = instance;
    return () => { instance.dispose(); if (control.current === instance) control.current = null; };
  }, [router, scope]);
  return {
    schedule: (href: string) => control.current?.schedule(href),
    cancel: () => control.current?.cancel(),
  };
}
