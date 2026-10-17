"use client";

import { useRef } from "react";
import { useMotionPresence } from "./animated-collapse";

/** Keep the last visible confirmation while a feature's own bar fades away. */
export function AnimatedSaveBar({ visible, className, children }: {
  visible: boolean; className?: string; children: React.ReactNode;
}) {
  const present = useMotionPresence(visible);
  const lastContent = useRef(children);
  if (visible) lastContent.current = children;
  if (!present) return null;
  return <div className={`ct-save-bar ${className || ""}`} data-dashboard-save-bar="true"
    data-state={visible ? "open" : "closing"} aria-hidden={!visible}
    ref={node => { if (node) node.inert = !visible; }}>
    {lastContent.current}
  </div>;
}
