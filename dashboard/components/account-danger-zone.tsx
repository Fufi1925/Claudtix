"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { AccountDialog, Group, LoadError, Loading, useAccountCopy, useAccountData } from "@/components/account-ui";

export function AccountDangerZone({ userId, username }: { userId: string; username: string }) {
  const { t, api: text } = useAccountCopy();
  // The current state must be known before a second request can be offered.
  const current = useAccountData(() => api.getMyErasureRequest(userId), userId);
  const [request, setRequest] = useState<any>(null);
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const undoButton = useRef<HTMLButtonElement>(null);
  const requested = useRef(false);

  useEffect(() => {
    const item = current.data?.request;
    if (item && item.status !== "cancelled") setRequest(item);
  }, [current.data]);

  useEffect(() => {
    if (request?.status !== "undo") return;
    const update = () => {
      const left = Math.max(0, Number(request.undo_until) - Math.floor(Date.now() / 1000));
      setSeconds(left);
      if (!left) setRequest((old: any) => (old?.id === request.id && old.status === "undo" ? { ...old, status: "pending" } : old));
    };
    update();
    const timer = window.setInterval(update, 250);
    return () => window.clearInterval(timer);
  }, [request]);

  // The ten-second undo is the next useful action, so hand it the focus.
  useEffect(() => {
    if (request?.status !== "undo" || open || !requested.current) return;
    requested.current = false;
    undoButton.current?.focus();
  }, [request, open]);

  const close = () => { setOpen(false); setTyped(""); setError(""); };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (typed !== username || busy) return;
    setBusy(true); setError("");
    try {
      const item = await api.requestErasure();
      requested.current = true;
      setSeconds(Math.max(0, Number(item.undo_until) - Math.floor(Date.now() / 1000)));
      setRequest(item);
      close();
    } catch (reason: any) {
      setError(text(reason?.message) || t("Der Antrag konnte nicht gestellt werden.", "The request couldn’t be submitted."));
    } finally { setBusy(false); }
  };
  const undo = async () => {
    setBusy(true); setError("");
    try {
      await api.cancelErasure(request.id);
      setRequest(null);
    } catch (reason: any) {
      setError(text(reason?.message) || t("Die Frist zum Zurücknehmen ist abgelaufen.", "The time to undo has passed."));
      setRequest((old: any) => ({ ...old, status: "pending" }));
    } finally { setBusy(false); }
  };

  const status = request?.status;
  const results: Record<string, [string, string]> = {
    pending: [t("Antrag wird geprüft", "Request in review"), t("Ein Administrator prüft deinen Antrag, meist innerhalb von 24–98 Stunden.", "An administrator is reviewing your request, usually within 24–98 hours.")],
    rejected: [t("Antrag abgelehnt", "Request declined"), request?.reason ? `${t("Grund", "Reason")}: ${request.reason}` : t("Es wurde kein Grund angegeben.", "No reason was given.")],
    completed: [t("Daten gelöscht", "Data deleted"), t("Deine freigegebenen Kontodaten wurden gelöscht oder anonymisiert. Premium wurde entfernt.", "Your approved account data was deleted or anonymized. Premium was removed.")],
  };

  return <>
    {status === "undo" ? <Group><div className="ct-plan">
      <p className="ct-plan-state">{t("Löschung beantragt", "Deletion requested")}</p>
      <p>{t("Du kannst den Antrag noch zurücknehmen. Danach geht er an einen Administrator.", "You can still undo this. After that it goes to an administrator.")}</p>
      <button ref={undoButton} type="button" className="ct-button" data-kind="primary" disabled={busy || !seconds} onClick={undo}>{t("Zurücknehmen", "Undo")} <span className="ct-countdown">{seconds} s</span></button>
    </div></Group>
      : results[status] ? <Group><div className="ct-plan" role="status"><p className="ct-plan-state">{results[status][0]}</p><p>{results[status][1]}</p></div></Group> : null}
    {error && !open && <p className="ct-error" role="alert">{error}</p>}

    <Group title={t("Das wird gelöscht oder anonymisiert", "What gets deleted or anonymized")}>
      <ul className="ct-list">
        <li>{t("Dashboard-Profil und Anmeldeverlauf", "Dashboard profile and sign-in history")}</li>
        <li>{t("Cookie-Bestätigungen und Bewerbungsdaten", "Cookie confirmations and application data")}</li>
        <li>{t("Tester-Zuordnung und Premium, ohne Rückgabe", "Tester status and Premium, which can’t be restored")}</li>
      </ul>
    </Group>
    <Group title={t("Das bleibt erhalten", "What stays")} note={t("Rechtsgrundlage: Art. 17 DSGVO, insbesondere Abs. 3, und § 35 BDSG.", "Legal basis: Art. 17 GDPR, in particular para. 3, and Section 35 of the German BDSG.")}>
      <ul className="ct-list">
        <li>{t("XP, Nachrichtenzahlen und Voice-Zeit", "XP, message counts and voice time")}</li>
        <li>{t("Servereinstellungen und vergebene Zugriffe", "Server settings and granted access")}</li>
        <li>{t("Nötige Moderations-, Sicherheits- und Rechtsnachweise", "Required moderation, security and legal records")}</li>
      </ul>
    </Group>

    {current.loading ? <Loading rows={1} /> : current.failed
      ? <LoadError onRetry={current.retry}>{t("Der Stand deines Löschantrags konnte nicht geladen werden.", "The status of your deletion request couldn’t be loaded.")}</LoadError>
      : !status && <Group note={t("Nach dem Absenden hast du 10 Sekunden, um den Antrag zurückzunehmen.", "After submitting you have 10 seconds to undo.")}>
        <button type="button" className="ct-row ct-row-action" data-destructive onClick={() => setOpen(true)}>{t("Kontolöschung beantragen…", "Request account deletion…")}</button>
      </Group>}

    <AccountDialog open={open} onClose={close} busy={busy} title={t("Konto wirklich löschen?", "Delete your account?")}>
      <form onSubmit={submit}>
        <p>{t("Nach der Prüfung durch einen Administrator lässt sich das nicht rückgängig machen.", "Once an administrator approves it, this can’t be undone.")}</p>
        <label className="ct-field">
          <span>{t("Gib zur Bestätigung ein:", "To confirm, enter:")} <strong>{username}</strong></span>
          <input autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={typed} onChange={event => setTyped(event.target.value)} />
        </label>
        {error && <p className="ct-error" role="alert">{error}</p>}
        <div className="ct-dialog-actions">
          <button type="button" className="ct-button" disabled={busy} onClick={close}>{t("Abbrechen", "Cancel")}</button>
          <button type="submit" className="ct-button" data-kind="destructive" disabled={typed !== username || busy}>{busy ? t("Wird gesendet…", "Submitting…") : t("Löschung beantragen", "Request deletion")}</button>
        </div>
      </form>
    </AccountDialog>
  </>;
}
