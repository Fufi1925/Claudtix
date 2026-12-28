"use client";

import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { ShieldAlert, X } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { translateWebsiteText } from "@/lib/i18n/dom-translations";
import { localizedConfirm } from "@/lib/i18n/browser-language";
import { ConfirmDialog } from "./admin-ui";
import styles from "./dashboard-confirmation.module.css";

type Copy = string | { de: string; en: string };

export type DashboardConfirmation = {
  title?: Copy;
  message: Copy;
  confirmLabel?: Copy;
  destructive?: boolean;
};
type Confirm = (options: DashboardConfirmation) => Promise<boolean>;
const Context = createContext<Confirm | null>(null);
const fallback: Confirm = async ({ message }) => localizedConfirm(typeof message === "string" ? message : message.de);

export function useDashboardConfirmation(): Confirm {
  return useContext(Context) ?? fallback;
}

/** Navigating away cancels an unanswered request. The admin area uses its own dialog design. */
export function DashboardConfirmationProvider({ children, surface }: { children: React.ReactNode; surface: "user" | "admin" }) {
  const pathname = usePathname();
  const [request, setRequest] = useState<DashboardConfirmation | null>(null);
  const resolve = useRef<((confirmed: boolean) => void) | null>(null);
  const finish = useCallback((confirmed: boolean) => {
    const pending = resolve.current;
    resolve.current = null;
    setRequest(null);
    pending?.(confirmed);
  }, []);
  const ask = useCallback<Confirm>((options) => new Promise((done) => {
    if (resolve.current) {
      done(false);
      return;
    }
    resolve.current = done;
    setRequest(options);
  }), []);
  useEffect(() => { finish(false); }, [pathname, finish]);
  useEffect(() => () => { resolve.current?.(false); resolve.current = null; }, []);
  return <Context.Provider value={ask}>
    {children}
    {request && (surface === "admin" ? <AdminConfirmation request={request} onFinish={finish} /> : <ConfirmationDialog request={request} onFinish={finish} />)}
  </Context.Provider>;
}

function AdminConfirmation({ request, onFinish }: { request: DashboardConfirmation; onFinish: (confirmed: boolean) => void }) {
  const { language } = useLanguage();
  const copy = (value: Copy) => typeof value === "string" ? translateWebsiteText(value, language) : language === "en" ? value.en : value.de;
  return <ConfirmDialog destructive={request.destructive} onFinish={onFinish}
    title={request.title ? copy(request.title) : language === "en" ? "Confirm change" : "Änderung bestätigen"}
    message={copy(request.message)} cancelLabel={language === "en" ? "Cancel" : "Abbrechen"}
    confirmLabel={request.confirmLabel ? copy(request.confirmLabel) : language === "en" ? "Confirm" : "Bestätigen"} />;
}

function ConfirmationDialog({ request, onFinish }: { request: DashboardConfirmation; onFinish: (confirmed: boolean) => void }) {
  const { language } = useLanguage();
  const en = language === "en";
  const copy = (value: Copy) => typeof value === "string"
    ? translateWebsiteText(value, language)
    : en ? value.en : value.de;
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    node.showModal();
    cancel.current?.focus();
    return () => {
      node.close();
      document.body.style.overflow = overflow;
      if (previous?.isConnected) previous.focus();
    };
  }, []);
  return createPortal(<dialog ref={dialog} role="alertdialog" aria-modal="true"
    aria-labelledby={`${id}-title`} aria-describedby={`${id}-message`}
    data-user-dashboard="true" data-dashboard-surface="true" data-no-translate
    className={`user-dashboard-theme ct-user-dashboard ${styles.dialog}`}
    onCancel={event => { event.preventDefault(); onFinish(false); }}
    onClick={event => {
      if (event.target !== event.currentTarget) return;
      const bounds = event.currentTarget.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) onFinish(false);
    }}>
    <div className={styles.top}><span className={styles.icon}><ShieldAlert size={22} aria-hidden="true" /></span>
      <button type="button" className={styles.close} aria-label={en ? "Close" : "Schließen"} onClick={() => onFinish(false)}><X size={19} /></button>
    </div>
    <h2 id={`${id}-title`}>{request.title ? copy(request.title) : en ? "Confirm change" : "Änderung bestätigen"}</h2>
    <p id={`${id}-message`}>{copy(request.message)}</p>
    <div className={styles.actions}>
      <button ref={cancel} type="button" onClick={() => onFinish(false)}>{en ? "Cancel" : "Abbrechen"}</button>
      <button type="button" className={styles.confirm} data-destructive={request.destructive} onClick={() => onFinish(true)}>{request.confirmLabel ? copy(request.confirmLabel) : en ? "Confirm" : "Bestätigen"}</button>
    </div>
  </dialog>, document.body);
}
