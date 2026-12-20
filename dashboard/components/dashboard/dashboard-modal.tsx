"use client";

import { createContext, useContext, useLayoutEffect, useRef, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { useWebsiteText } from "@/lib/i18n/use-website-text";

// React context crosses portal boundaries, even when the overlay is shared
// with the administration area. Keep the original markup outside user tabs.
export const UserDashboardScope = createContext(false);

export function DashboardOverlay({ className, ...props }: ComponentPropsWithoutRef<"div">) {
  const user = useContext(UserDashboardScope);
  if (!user) return <div className={className} {...props} />;
  return <div data-user-dashboard="true" data-user-overlay="true"
    className={"ct-user-dashboard " + (className ?? "")} {...props} />;
}

/**
 * A top-layer surface for user editors. Keep the dialog inside the form's
 * React tree so disabled fieldsets, custom picker portals and theming survive.
 * Editors close on an explicit action or Escape. Only passive menus and
 * viewers opt into backdrop dismissal.
 */
export function DashboardModal({
  label, onClose, busy, dismissOutside, size = "medium", children,
}: {
  label: string;
  onClose: () => void;
  busy?: boolean;
  dismissOutside?: boolean;
  size?: "small" | "medium" | "large" | "wide";
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const pressedOutside = useRef(false);
  const tr = useWebsiteText();

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    node.showModal();
    document.body.style.overflow = "hidden";
    node.querySelector<HTMLElement>("[data-initial-focus]")?.focus({ preventScroll: true });
    return () => {
      node.close();
      document.body.style.overflow = overflow;
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);

  function outside(x: number, y: number) {
    const rect = ref.current?.getBoundingClientRect();
    return !!rect && (x < rect.left || y < rect.top || x > rect.right || y > rect.bottom);
  }

  return <dialog ref={ref} className="ct-user-dialog" data-size={size}
    aria-label={tr(label)} aria-modal="true" aria-busy={busy}
    onCancel={event => {
      if (event.target !== event.currentTarget) return;
      event.preventDefault();
      if (!busy) onClose();
    }}
    onPointerDown={event => {
      pressedOutside.current = event.target === event.currentTarget && outside(event.clientX, event.clientY);
    }}
    onClick={event => {
      if (dismissOutside && !busy && pressedOutside.current && event.target === event.currentTarget
        && outside(event.clientX, event.clientY)) onClose();
      pressedOutside.current = false;
    }}>
    {children}
  </dialog>;
}
