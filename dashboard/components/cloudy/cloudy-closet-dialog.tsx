"use client";
import { useId, useLayoutEffect, type ReactNode, type RefObject } from "react";
import { ArrowLeft, X } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageContext";

type Props = {
  dialog: RefObject<HTMLDialogElement | null>;
  title: string;
  busy?: boolean;
  onClose: () => void;
  onBack?: () => void;
  children: ReactNode;
};

/** Both the outfit gallery and photo credits return focus to their opener. */
export function ClosetDialog({ dialog, title, busy = false, onClose, onBack, children }: Props) {
  const de = useLanguage().language === "de";
  const heading = useId();
  useLayoutEffect(() => {
    const node = dialog.current!;
    const opener = document.activeElement;
    const previous = document.body.style.overflow;
    node.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      node.close();
      document.body.style.overflow = previous;
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [dialog]);

  return (
    <dialog ref={dialog} className="cw-gallery" aria-labelledby={heading} data-cloudy-control="off"
      onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}
      onClick={event => { if (!busy && event.target === dialog.current) onClose(); }}>
      <div className="cw-sheet" aria-busy={busy}>
        <header className="cw-sheet-head">
          {onBack && <button type="button" className="cw-icon" disabled={busy}
            aria-label={de ? "Zurück" : "Back"} onClick={onBack}><ArrowLeft size={20} aria-hidden /></button>}
          <h2 id={heading} tabIndex={-1}>{title}</h2>
          <button type="button" className="cw-icon" disabled={busy} onClick={onClose} aria-label={de ? "Schließen" : "Close"}>
            <X size={20} aria-hidden />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
