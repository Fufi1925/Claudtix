"use client";

import { useEffect, useState } from "react";

/** Retain closing content briefly; closed controls cannot receive focus or clicks. */
export function useMotionPresence(open: boolean, duration = 220) {
  const [retained, setRetained] = useState(open);
  useEffect(() => {
    if (open) { setRetained(true); return; }
    const timer = setTimeout(() => setRetained(false), duration);
    return () => clearTimeout(timer);
  }, [open, duration]);
  return open || retained;
}

export function AnimatedCollapse({ open, id, children }: {
  open: boolean; id: string; children: React.ReactNode;
}) {
  const present = useMotionPresence(open);
  return <div ref={node => {
    if (!node) return;
    if (!open && node.contains(document.activeElement)) {
      document.querySelector<HTMLElement>(`[aria-controls="${CSS.escape(id)}"]`)?.focus();
    }
    // React 18 does not forward the inert boolean attribute consistently.
    node.inert = !open;
  }} id={id} className="ct-collapse" data-open={open} aria-hidden={!open}>
    <div className="ct-collapse-content">{present ? children : null}</div>
  </div>;
}
