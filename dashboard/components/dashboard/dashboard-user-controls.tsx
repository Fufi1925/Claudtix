"use client";

/** Eingriffe in ein Dashboard-Konto. Jeder erklärt vorher, was er auslöst und was nicht. */

import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { Button, Dialog, Field, Notice, Select, Setting, TextArea, Toggle, errorText, useAction } from "./admin-ui";

export type UserAction = "ban" | "unban" | "revoke" | "forget";

export function UserManagementDialog({ action, userId, name, onClose, onDone }: {
  action: UserAction; userId: string; name: string; onClose: () => void; onDone: () => void;
}) {
  const locale = useWebsiteLocale();
  const t = (de: string, en: string) => (locale === "en-GB" ? en : de);
  const { busy, run } = useAction();
  const [reason, setReason] = useState("");
  const [duration, setDuration] = useState("86400");
  const [revokeRoles, setRevokeRoles] = useState(false);
  const [error, setError] = useState("");
  const text = {
    ban: [t("Dashboard-Zugang sperren", "Block dashboard access"), t("Verhindert neue Anmeldungen und sperrt bestehende Zugriffe. Rollen auf Discord-Servern bleiben unverändert.", "Prevents new sign-ins and blocks existing access. Roles on Discord servers stay unchanged."), t("Zugang sperren", "Block access")],
    unban: [t("Sperre aufheben", "Lift ban"), t("Das Konto kann sich wieder anmelden. Entfernte Dashboard-Rollen kommen nicht automatisch zurück.", "The account can sign in again. Removed dashboard roles are not restored automatically."), t("Sperre aufheben", "Lift ban")],
    revoke: [t("Alle Geräte abmelden", "Sign out all devices"), t("Beendet alle bisherigen Sitzungen dieses Kontos, spätestens nach 15 Sekunden. Eine neue Anmeldung bleibt möglich.", "Ends all existing sessions of this account, within 15 seconds at the latest. Signing in again remains possible."), t("Alle abmelden", "Sign out all")],
    forget: [t("Anmeldeverlauf löschen", "Delete sign-in history"), t("Löscht Anmeldezähler und Geräteverlauf endgültig. Rollen, Sperren und Sitzungswiderrufe bleiben bestehen.", "Permanently deletes sign-in counters and device history. Roles, bans and session revocations stay in place."), t("Endgültig löschen", "Delete permanently")],
  }[action];
  const submit = () => run(action, async () => {
    setError("");
    try {
      if (action === "ban") await api.banDashboardUser({ user_id: userId, reason: reason.trim(), duration_seconds: Number(duration), revoke_roles: revokeRoles });
      if (action === "unban") await api.unbanDashboardUser(userId);
      if (action === "revoke") await api.revokeDashboardUserSessions(userId);
      if (action === "forget") await api.forgetDashboardLogin(userId);
    } catch (caught) { setError(errorText(caught)); throw caught; }
  }, t("Änderung gespeichert.", "Change saved.")).then((done) => { if (done) onDone(); });
  return (
    <div data-no-translate>
      <Dialog title={text[0]} description={text[1]} busy={Boolean(busy)} onClose={onClose} size={action === "ban" ? "medium" : "small"}
        role={action === "ban" ? undefined : "alertdialog"} footer={<>
          <Button data-initial-focus={action === "ban" ? undefined : true} disabled={Boolean(busy)} onClick={onClose}>{t("Abbrechen", "Cancel")}</Button>
          <Button tone={action === "ban" || action === "forget" ? "danger" : "primary"} busy={Boolean(busy)} onClick={() => void submit()}>{text[2]}</Button>
        </>}>
        <div className="adm-form">
          <p><b>{name}</b> <span className="adm-muted">{userId}</span></p>
          {action === "ban" && <>
            <Field label={t("Grund", "Reason")} hint={t("Freiwillig. Sichtbar im Nutzerprofil.", "Optional. Shown in the user profile.")}><TextArea rows={3} maxLength={500} value={reason} disabled={Boolean(busy)} onChange={(event) => setReason(event.target.value)} /></Field>
            <Field label={t("Dauer", "Duration")}><Select literal value={duration} onChange={setDuration} disabled={Boolean(busy)} options={[
              { value: "3600", label: t("1 Stunde", "1 hour") }, { value: "86400", label: t("1 Tag", "1 day") }, { value: "604800", label: t("7 Tage", "7 days") },
              { value: "2592000", label: t("30 Tage", "30 days") }, { value: "0", label: t("Dauerhaft", "Permanent") },
            ]} /></Field>
            <Setting title={t("Alle Dashboard-Rollen entfernen", "Remove all dashboard roles")} hint={t("Bleiben auch nach Ablauf der Sperre entfernt.", "They stay removed after the ban ends.")}><Toggle label={t("Alle Dashboard-Rollen entfernen", "Remove all dashboard roles")} checked={revokeRoles} disabled={Boolean(busy)} onChange={setRevokeRoles} /></Setting>
          </>}
          {error && <Notice tone="bad">{error}</Notice>}
        </div>
      </Dialog>
    </div>
  );
}

/** Zeitzone des angemeldeten Kontos; ohne Angabe Berlin. */
export function useUserTimeZone() {
  const [zone, setZone] = useState("Europe/Berlin");
  useEffect(() => {
    try {
      const value = localStorage.getItem("account-timezone");
      if (value) { new Intl.DateTimeFormat("de-DE", { timeZone: value }); setZone(value); }
    } catch { /* Die Vorgabe bleibt nutzbar. */ }
  }, []);
  return zone;
}
