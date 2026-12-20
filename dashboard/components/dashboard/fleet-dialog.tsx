"use client";
import { useEffect, useRef, useState } from "react";
import { DashboardOverlay } from "./dashboard-modal";
import { createPortal } from "react-dom";

export function FleetDialog({
  children,
  onClose,
  labelledBy,
}: {
  children: React.ReactNode;
  onClose: () => void;
  labelledBy: string;
}) {
  const [mounted, setMounted] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!mounted) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const frame = requestAnimationFrame(() =>
      panel.current?.querySelector<HTMLElement>("button, input")?.focus(),
    );
    const keys = (event: KeyboardEvent) => {
      // Role selectors open a separate portal above this dialog. Let that
      // popup handle Escape and keyboard navigation before closing the form.
      const childPopups = Array.from(
        document.querySelectorAll<HTMLElement>(
          'body > [data-dashboard-surface="true"]',
        ),
      ).filter((node) => {
        const style = getComputedStyle(node);
        return (
          style.position === "fixed" &&
          Number(style.zIndex) > 8000 &&
          node.getClientRects().length > 0
        );
      });
      if (event.key === "Escape") {
        if (childPopups.length) return;
        close.current();
        return;
      }
      if (event.key !== "Tab") return;
      const nodes = [panel.current, ...childPopups]
        .flatMap((root) =>
          Array.from(
            root?.querySelectorAll<HTMLElement>(
              "button:not(:disabled), a[href], input:not(:disabled), textarea:not(:disabled), select:not(:disabled)",
            ) || [],
          ),
        )
        .filter((node) => node.getClientRects().length > 0);
      if (!nodes.length) {
        event.preventDefault();
        panel.current?.focus();
        return;
      }
      const first = nodes[0],
        last = nodes[nodes.length - 1];
      if (
        ![panel.current, ...childPopups].some((root) =>
          root?.contains(document.activeElement),
        )
      ) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", keys);
    return () => {
      cancelAnimationFrame(frame);
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", keys);
      previous?.focus();
    };
  }, [mounted]);
  if (!mounted) return null;
  return createPortal(
    <DashboardOverlay className="ct-fleet-overlay">
      <div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        data-dashboard-surface="true"
        className="ct-fleet-dialog admin-dashboard-theme"
      >
        {children}
      </div>
    </DashboardOverlay>,
    document.body,
  );
}
