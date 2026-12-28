"use client";

import { X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import styles from "./status.module.css";

/**
 * Phone detail view as a native modal dialog: Escape, focus trap and focus
 * return come from the browser. The grabber can be dragged down; the close
 * button always does the same without a gesture.
 */
export function ServiceSheet({
  title,
  closeLabel,
  onClosed,
  children,
}: {
  title: string;
  closeLabel: string;
  onClosed: () => void;
  children: React.ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const drag = useRef<{ y: number; at: number } | null>(null);
  const [offset, setOffset] = useState(0);
  const [closing, setClosing] = useState(false);

  const close = useCallback(() => setClosing(true), []);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const opener = document.activeElement as HTMLElement | null;
    if (!element.open) element.showModal();
    const root = document.documentElement;
    const overflow = root.style.overflow;
    root.style.overflow = "hidden";
    // The sheet belongs to the phone layout only.
    const wide = window.matchMedia("(min-width: 760px)");
    const leave = () => wide.matches && onClosed();
    wide.addEventListener("change", leave);
    return () => {
      wide.removeEventListener("change", leave);
      root.style.overflow = overflow;
      if (element.open) element.close();
      opener?.focus({ preventScroll: true });
    };
  }, [onClosed]);

  useEffect(() => {
    if (!closing) return;
    // Matches the exit transition; a timer also covers disabled transitions.
    const timer = window.setTimeout(onClosed, 260);
    return () => window.clearTimeout(timer);
  }, [closing, onClosed]);

  const release = (event: React.PointerEvent) => {
    if (!drag.current) return;
    const distance = Math.max(0, event.clientY - drag.current.y);
    const speed = distance / Math.max(1, event.timeStamp - drag.current.at);
    drag.current = null;
    if (event.type !== "pointercancel" && (distance > 120 || (distance > 30 && speed > 0.6))) close();
    else setOffset(0);
  };

  return (
    <dialog
      ref={dialog}
      className={styles.sheet}
      aria-labelledby="status-sheet-title"
      data-closing={closing || undefined}
      data-dragging={(offset > 0 && !closing) || undefined}
      style={{ "--drag": `${offset}px` } as React.CSSProperties}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div className={styles.sheetBody}>
        <div
          className={styles.sheetHead}
          onPointerDown={(event) => {
            if ((event.target as Element).closest("button")) return;
            drag.current = { y: event.clientY, at: event.timeStamp };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            if (drag.current) setOffset(Math.max(0, event.clientY - drag.current.y));
          }}
          onPointerUp={release}
          onPointerCancel={release}
        >
          <i aria-hidden="true" />
          <h2 id="status-sheet-title">{title}</h2>
          <button type="button" onClick={close} aria-label={closeLabel}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <div className={styles.sheetScroll}>{children}</div>
      </div>
    </dialog>
  );
}
