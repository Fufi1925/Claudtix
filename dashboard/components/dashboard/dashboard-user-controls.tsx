"use client";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";


import { WebsiteSelect } from "@/components/ui/website-select";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Ban, Loader2, LogOut, ShieldCheck, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import styles from "./dashboard-users.module.css";

export type UserAction = "ban" | "unban" | "revoke" | "forget";
export function UserManagementDialog({
  action,
  userId,
  name,
  onClose,
  onDone,
}: {
  action: UserAction;
  userId: string;
  name: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const locale = useWebsiteLocale();
  const t = (de: string, en: string) => (locale === "en-GB" ? en : de);
  const [mounted, setMounted] = useState(false);
  const [reason, setReason] = useState("");
  const [duration, setDuration] = useState("86400");
  const [revokeRoles, setRevokeRoles] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const panel = useRef<HTMLDivElement>(null);
  const busyRef = useRef(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const titles = {
    ban: t("Dashboard-Zugang sperren", "Block dashboard access"),
    unban: t("Sperre aufheben", "Lift ban"),
    revoke: t("Alle Geräte abmelden", "Sign out all devices"),
    forget: t("Anmeldeverlauf löschen", "Delete sign-in history"),
  };
  const descriptions = {
    ban: t(
      "Verhindert neue Dashboard-Anmeldungen und sperrt bestehende Zugriffe. Discord-Rollen auf Servern werden nicht geändert.",
      "Prevents new dashboard sign-ins and blocks existing access. Discord guild roles are not changed.",
    ),
    unban: t(
      "Hebt die Dashboard-Sperre auf. Entfernte Dashboard-Rollen werden nicht automatisch zurückgegeben.",
      "Lifts the dashboard ban. Removed dashboard roles are not automatically restored.",
    ),
    revoke: t(
      "Beendet alle bisherigen Dashboard-Sitzungen dieses Kontos auf allen Geräten. Eine neue Discord-Anmeldung bleibt möglich. Zugriffe prüfen den Widerruf innerhalb von bis zu 15 Sekunden.",
      "Ends all existing dashboard sessions for this account on all devices. A new Discord sign-in remains possible. Requests check revocation within up to 15 seconds.",
    ),
    forget: t(
      "Löscht die gespeicherten Anmeldezähler und die Gerätehistorie. Rollen, Sperren und bereits wirksame Sitzungswiderrufe bleiben erhalten. Diese Löschung kann nicht rückgängig gemacht werden.",
      "Deletes stored sign-in counters and device history. Roles, bans and existing session revocations remain effective. This deletion cannot be undone.",
    ),
  };
  const Icon =
    action === "ban"
      ? Ban
      : action === "unban"
        ? ShieldCheck
        : action === "revoke"
          ? LogOut
          : Trash2;
  useEffect(() => {
    setMounted(true);
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const frame = requestAnimationFrame(() =>
      panel.current?.querySelector<HTMLElement>("button")?.focus(),
    );
    const keys = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busyRef.current) closeRef.current();
      if (event.key !== "Tab") return;
      const nodes = Array.from(
        panel.current?.querySelectorAll<HTMLElement>(
          "button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)",
        ) || [],
      );
      const first = nodes[0],
        last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first) {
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
  }, []);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    try {
      if (action === "ban")
        await api.banDashboardUser({
          user_id: userId,
          reason: reason.trim(),
          duration_seconds: Number(duration),
          revoke_roles: revokeRoles,
        });
      if (action === "unban") await api.unbanDashboardUser(userId);
      if (action === "revoke") await api.revokeDashboardUserSessions(userId);
      if (action === "forget") await api.forgetDashboardLogin(userId);
      toast.success(t("Änderung gespeichert.", "Change saved."));
      onDone();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : t("Die Aktion ist fehlgeschlagen.", "The action failed."),
      );
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  if (!mounted) return null;
  return createPortal(
    <div
      className={styles.modalBackdrop}
      data-dashboard-surface="true"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busyRef.current) onClose();
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="dashboard-user-action-title"
        className={styles.modal}
      >
        <header>
          <span className={styles.modalIcon}>
            <Icon size={24} />
          </span>
          <button
            disabled={busy}
            onClick={onClose}
            aria-label={t("Schließen", "Close")}
          >
            <X size={19} />
          </button>
        </header>
        <h2 id="dashboard-user-action-title">{titles[action]}</h2>
        <p>{descriptions[action]}</p>
        <div className={styles.target}>
          <strong>{name}</strong>
          <code>{userId}</code>
        </div>
        <form onSubmit={submit}>
          {action === "ban" && (
            <>
              <label htmlFor="user-ban-reason">
                {t("Grund (optional)", "Reason (optional)")}
              </label>
              <textarea
                id="user-ban-reason"
                maxLength={500}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                disabled={busy}
                placeholder={t(
                  "Warum wird der Zugang gesperrt?",
                  "Why is access being blocked?",
                )}
              />
              <label htmlFor="user-ban-duration">
                {t("Dauer", "Duration")}
              </label>
              <WebsiteSelect
                id="user-ban-duration"
                value={duration}
                onChange={(event) => setDuration(event.target.value)}
                disabled={busy}
              >
                {[
                  ["3600", t("1 Stunde", "1 hour")],
                  ["86400", t("1 Tag", "1 day")],
                  ["604800", t("7 Tage", "7 days")],
                  ["2592000", t("30 Tage", "30 days")],
                  ["0", t("Dauerhaft", "Permanent")],
                ].map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </WebsiteSelect>
              <label className={styles.checkbox}>
                <DashboardToggle
                  checked={revokeRoles}
                  onChange={(event) => setRevokeRoles(event.target.checked)}
                  disabled={busy}
                />
                <span>
                  {t(
                    "Zusätzlich alle Dashboard-Rollen entfernen",
                    "Also remove all dashboard roles",
                  )}
                </span>
              </label>
            </>
          )}
          {error && (
            <div role="alert" className={styles.error}>
              {error}
            </div>
          )}
          <footer>
            <button
              type="button"
              className={styles.secondary}
              disabled={busy}
              onClick={onClose}
            >
              {t("Abbrechen", "Cancel")}
            </button>
            <button
              className={
                action === "forget" || action === "ban"
                  ? styles.danger
                  : styles.primary
              }
              disabled={busy}
            >
              {busy ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Icon size={16} />
              )}
              {t("Bestätigen", "Confirm")}
            </button>
          </footer>
        </form>
      </div>
    </div>,
    document.body,
  );
}

export function useUserTimeZone() {
  const [zone, setZone] = useState("Europe/Berlin");
  useEffect(() => {
    try {
      const value = localStorage.getItem("account-timezone");
      if (value) {
        new Intl.DateTimeFormat("de-DE", { timeZone: value });
        setZone(value);
      }
    } catch {
      /* Default timezone remains available. */
    }
  }, []);
  return zone;
}
