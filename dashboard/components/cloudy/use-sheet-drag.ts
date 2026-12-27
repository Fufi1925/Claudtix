"use client";
import { useRef } from "react";

/** A visible grabber must do something: drag it, tap it or press Enter. */
export function useSheetDrag({
  panel,
  onDown,
  onUp,
  onTap,
}: {
  panel: React.RefObject<HTMLElement | null>;
  onDown: () => void;
  onUp?: () => void;
  onTap: () => void;
}) {
  const start = useRef<{ id: number; y: number } | null>(null);
  const dragged = useRef(false);
  const release = () => {
    start.current = null;
    if (panel.current) panel.current.style.removeProperty("translate");
  };
  return {
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
      start.current = { id: event.pointerId, y: event.clientY };
      dragged.current = false;
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove: (event: React.PointerEvent<HTMLElement>) => {
      if (start.current?.id !== event.pointerId || !panel.current) return;
      const distance = event.clientY - start.current.y;
      if (Math.abs(distance) > 6) dragged.current = true;
      // Upwards the sheet resists, because it is already at its edge.
      panel.current.style.translate = `0 ${distance > 0 ? distance : distance * 0.18}px`;
    },
    onPointerUp: (event: React.PointerEvent<HTMLElement>) => {
      if (start.current?.id !== event.pointerId) return;
      const distance = event.clientY - start.current.y;
      release();
      if (distance > 64) onDown();
      else if (distance < -40) onUp?.();
    },
    onPointerCancel: release,
    onClick: () => {
      if (!dragged.current) onTap();
      dragged.current = false;
    },
  };
}
