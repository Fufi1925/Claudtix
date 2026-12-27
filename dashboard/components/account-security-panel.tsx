"use client";

import { useState } from "react";
import { signOut } from "next-auth/react";
import { ChevronDown, TriangleAlert } from "lucide-react";
import { api } from "@/lib/api";
import { AccountDialog, Group, LoadError, Loading, Row, useAccountCopy, useAccountData } from "@/components/account-ui";

export function AccountSecurityPanel({ userId }: { userId: string }) {
  const { t, api: text, moment, number } = useAccountCopy();
  const { data, loading, failed, retry } = useAccountData<any>(() => api.getAccountSecurity(userId), userId);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [all, setAll] = useState(false);
  const sessions: any[] = data?.sessions || [];

  // The backend describes devices as "Browser auf System".
  const device = (value: unknown) => typeof value === "string" ? value.replace(" auf ", t(" auf ", " on ")) : "";

  const scopes: Record<string, [string, string]> = {
    identify: [t("Discord-Identität", "Discord identity"), t("Name, ID und Profilbild lesen", "Read your name, ID and avatar")],
    guilds: [t("Discord-Serverliste", "Discord server list"), t("Server und deine Verwaltungsrechte lesen", "Read your servers and management permissions")],
  };

  const revoke = async () => {
    setBusy(true); setError("");
    try {
      await api.revokeAccountSessions(userId);
      await signOut({ callbackUrl: "/" });
    } catch (reason: any) {
      setError(text(reason?.message) || t("Das Abmelden hat nicht geklappt. Versuch es noch einmal.", "Signing out didn’t work. Try again."));
      setBusy(false);
    }
  };

  return <>
    {loading ? <Loading rows={5} /> : failed
      ? <LoadError onRetry={retry}>{t("Deine Anmeldungen konnten nicht geladen werden.", "Your sign-ins couldn’t be loaded.")}</LoadError>
      : <>
        {data?.unusual && <div className="ct-card ct-warning" role="alert"><TriangleAlert size={20} aria-hidden /><div>
          <strong>{t("Anmeldung mit einem anderen Gerät", "Sign-in from a different device")}</strong>
          <p>{t("Warst du das nicht? Melde alle Geräte ab und ändere dein Discord-Passwort.", "Wasn’t you? Sign out all devices and change your Discord password.")}</p>
        </div></div>}
        <Group title={t("Dieses Gerät", "This device")}>
          <Row lead={<i className="ct-dot" data-tone="good" />} label={device(text(data?.current_device)) || t("Unbekanntes Gerät", "Unknown device")}
            detail={data?.current_login ? t(`Angemeldet seit ${moment(data.current_login)}`, `Signed in since ${moment(data.current_login)}`) : t("Jetzt aktiv", "Active now")} />
        </Group>
        <Group title={t("Letzte Anmeldungen", "Recent sign-ins")} note={t("CloudTIX zeigt hier nur Gerätetyp und Zeit, keine IP-Adressen.", "CloudTIX shows only the device type and time here, no IP addresses.")}>
          {sessions.length ? sessions.slice(0, all ? undefined : 5).map(session => <Row key={session.id} label={device(text(session.device))} detail={moment(session.created_at)}
            value={session.unusual ? t("Ungewöhnlich", "Unusual") : undefined} />)
            : <p className="ct-text">{t("Der Verlauf beginnt mit deiner nächsten Anmeldung.", "Your history starts with your next sign-in.")}</p>}
          {!all && sessions.length > 5 && <button type="button" className="ct-row ct-row-action" onClick={() => setAll(true)}>{t(`Alle ${sessions.length} anzeigen`, `Show all ${sessions.length}`)}<ChevronDown size={18} aria-hidden /></button>}
          {data?.login_count > 0 && <Row label={t("Anmeldungen insgesamt", "Total sign-ins")} value={number(data.login_count)} />}
        </Group>
        {data?.permissions?.length > 0 && <Group title={t("Was CloudTIX von Discord sieht", "What CloudTIX sees from Discord")}
          note={data?.not_granted?.length ? `${t("Kein Zugriff auf:", "No access to:")} ${data.not_granted.map(text).join(", ")}.` : undefined}>
          {data.permissions.map((permission: any) => <Row key={permission.scope} label={scopes[permission.scope]?.[0] || text(permission.label)} detail={scopes[permission.scope]?.[1] || text(permission.detail)} />)}
        </Group>}
      </>}
    <Group note={t("Beendet jede Sitzung, auch diese. Danach meldest du dich überall neu mit Discord an.", "Ends every session, including this one. You’ll sign in with Discord again everywhere.")}>
      <button type="button" className="ct-row ct-row-action" data-destructive onClick={() => setConfirm(true)}>{t("Alle Geräte abmelden…", "Sign out all devices…")}</button>
    </Group>
    <AccountDialog open={confirm} onClose={() => setConfirm(false)} busy={busy} title={t("Alle Geräte abmelden?", "Sign out all devices?")}>
      <p>{t("Alle Sitzungen enden innerhalb von 15 Sekunden, auch die in diesem Browser.", "All sessions end within 15 seconds, including the one in this browser.")}</p>
      {error && <p className="ct-error" role="alert">{error}</p>}
      <div className="ct-dialog-actions">
        <button type="button" className="ct-button" disabled={busy} onClick={() => setConfirm(false)}>{t("Abbrechen", "Cancel")}</button>
        <button type="button" className="ct-button" data-kind="destructive" disabled={busy} onClick={revoke}>{busy ? t("Wird abgemeldet…", "Signing out…") : t("Alle abmelden", "Sign out all")}</button>
      </div>
    </AccountDialog>
  </>;
}
