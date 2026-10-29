"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { animateHeight, MOTION_RETENTION } from "./motion";

/** Retain closing content briefly; closed controls cannot receive focus or clicks. */
export function useMotionPresence(open: boolean, duration = MOTION_RETENTION) {
  const [retained, setRetained] = useState(open);
  useEffect(() => {
    if (open) { setRetained(true); return; }
    const timer = setTimeout(() => setRetained(false), duration);
    return () => clearTimeout(timer);
  }, [open, duration]);
  return open || retained;
}

const useClientLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

export function AnimatedCollapse({ open, id, children }: {
  open: boolean; id: string; children: React.ReactNode;
}) {
  const present = useMotionPresence(open);
  const root = useRef<HTMLDivElement | null>(null);
  const content = useRef<HTMLDivElement | null>(null);
  const cancel = useRef<(() => void) | undefined>(undefined);
  useClientLayoutEffect(() => {
    const node = root.current;
    if (!node) return;
    const start = node.getBoundingClientRect().height;
    cancel.current?.();
    node.style.height = `${start}px`;
    const end = open ? content.current?.getBoundingClientRect().height || 0 : 0;
    cancel.current = animateHeight(node, start, end, () => {
      node.style.height = open ? "auto" : "0px";
    });
  }, [open, present]);
  useEffect(() => () => cancel.current?.(), []);
  return <div ref={node => {
    root.current = node;
    if (!node) return;
    if (!node.hasAttribute("data-motion-ready")) {
      node.style.height = "0px";
      node.setAttribute("data-motion-ready", "");
    }
    if (!open && node.contains(document.activeElement)) {
      document.querySelector<HTMLElement>(`[aria-controls="${CSS.escape(id)}"]`)?.focus();
    }
    // React 18 does not forward the inert boolean attribute consistently.
    node.inert = !open;
  }} id={id} className="ct-collapse" data-open={open} aria-hidden={!open}>
    <div ref={content} className="ct-collapse-content">{present ? children : null}</div>
  </div>;
}
