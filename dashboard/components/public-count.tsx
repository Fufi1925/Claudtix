"use client";
import { useEffect, useRef, useState } from "react";
import { WEBSITE_REDUCED_MOTION_QUERY } from "@/lib/website-motion";

/** Animate recorded values only. Unknown measurements always remain a dash. */
export function PublicCount({ value, locale }: { value: number | null | undefined; locale: string }) {
  const root = useRef<HTMLSpanElement>(null);
  const [animated, setAnimated] = useState<{ target: number; current: number } | null>(null);
  useEffect(() => {
    if (typeof value !== "number" || !Number.isFinite(value) || !root.current || document.hidden || !("IntersectionObserver" in window)) return;
    const reduced = matchMedia(WEBSITE_REDUCED_MOTION_QUERY);
    if (reduced.matches) return;
    let frame = 0;
    const settle = () => { cancelAnimationFrame(frame); setAnimated({ target: value, current: value }); observer.disconnect(); };
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      const began = performance.now();
      const tick = (time: number) => {
        const progress = Math.min(1, (time - began) / 750);
        setAnimated({ target: value, current: Math.round(value * (1 - Math.pow(1 - progress, 3))) });
        if (progress < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }, { threshold: .35 });
    observer.observe(root.current);
    const hidden = () => { if (document.hidden) settle(); };
    const preference = () => { if (reduced.matches) settle(); };
    document.addEventListener("visibilitychange", hidden); reduced.addEventListener("change", preference);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); document.removeEventListener("visibilitychange", hidden); reduced.removeEventListener("change", preference); };
  }, [value]);
  const current = animated && animated.target === value ? animated.current : value;
  const valid = typeof value === "number" && Number.isFinite(value);
  return <span ref={root} aria-label={valid ? value.toLocaleString(locale) : "—"}><span aria-hidden="true">{valid && typeof current === "number" ? current.toLocaleString(locale) : "—"}</span></span>;
}
