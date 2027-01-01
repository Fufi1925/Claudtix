"use client";

/** Anmeldung und Sitzungen des Dashboards. Nur feste Owner-IDs erreichen diese Seite. */

import { useEffect, useState } from "react";
import { signOut } from "next-auth/react";
import { toast } from "sonner";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { notifyCloudySettingsSaved } from "@/lib/cloudy-events";
import { StickySaveBar, useSaveGuard } from "./save-bar";
import { Button, Dialog, Input, LoadError, Notice, Section, Setting, Skeleton, Toggle } from "./admin-ui";

type Settings = { scopes: string[]; required_scopes: string[]; optional_scopes: string[]; updated_at: number; updated_by: string; revoked_before_ms: number; last_logout_by: string };
const all = ["identify", "connections", "guilds", "guilds.members.read"];

export function DashboardSettingsPanel({ currentUserId }: { currentUserId: string }) {
  const locale = useWebsiteLocale();
  const t = (de: string, en: string) => locale === "en-GB" ? en : de;
  const [settings, setSettings] = useState<Settings | null>(null), [scopes, setScopes] = useState<string[]>([]);
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [userId, setUserId] = useState(""), [confirm, setConfirm] = useState<"all" | "user" | null>(null);
  const [attempt, setAttempt] = useState(0);
  const dirty = !!settings && JSON.stringify(scopes) !== JSON.stringify(settings.scopes);
  const guard = useSaveGuard(Number(dirty), "dashboard-settings-save-bar");
  const errorText = (reason: string) => ({
    owner_required: t("Nur feste Owner-IDs dürfen diese Einstellungen verwalten.", "Only configured owner IDs may manage these settings."),
    not_signed_in: t("Deine Sitzung ist abgelaufen. Bitte melde dich erneut an.", "Your session has expired. Please sign in again."),
    invalid_user_id: t("Bitte gib eine gültige Discord-Nutzer-ID ein.", "Please enter a valid Discord user ID."),
    required_scopes: t("identify und guilds werden für die Anmeldung und Serverzugriffe benötigt.", "identify and guilds are required for sign-in and server access."),
    invalid_scopes: t("Diese OAuth-Berechtigung wird nicht unterstützt.", "This OAuth permission is not supported."),
    invalid_origin: t("Bitte öffne das Dashboard über seine konfigurierte Website-Adresse.", "Please open the dashboard at its configured website address."),
  }[reason] || t("Die Einstellungen konnten nicht verarbeitet werden. Bitte versuche es erneut.", "The settings could not be processed. Please try again."));
  async function call(action: string, method = "GET", body?: unknown) {
    const response = await fetch(`/api/dashboard-settings/${action}`, {
      method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store",
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.detail || "request_failed");
    if (action === "settings" && method === "PATCH") {
      notifyCloudySettingsSaved("/admin/settings", "PATCH");
    }
    return data;
  }
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/dashboard-settings/settings", { cache: "no-store", signal: controller.signal })
      .then(async response => { const data = await response.json(); if (!response.ok) throw new Error(data.detail || "request_failed"); setSettings(data); setScopes(data.scopes); })
      .catch(error => { if (error.name !== "AbortError") setError(error.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [attempt]);
  async function save() {
    setBusy(true); setError("");
    try { const data = await call("settings", "PATCH", { scopes }); setSettings(data); setScopes(data.scopes); toast.success(t("Dashboard-Einstellungen gespeichert.", "Dashboard settings saved.")); }
    catch (error) { setError(error instanceof Error ? error.message : "request_failed"); }
    finally { setBusy(false); }
  }
  async function revoke() {
    if (!confirm) return;
    const action = confirm; setBusy(true); setError("");
    try {
      await call(action === "all" ? "revoke-all" : "revoke-user", "POST", action === "all" ? {} : { user_id: userId });
      setConfirm(null);
      if (action === "all" || BigInt(userId) === BigInt(currentUserId)) await signOut({ callbackUrl: "/?error=SessionRevoked" });
      else { setUserId(""); toast.success(t("Alle Sitzungen dieses Nutzers wurden widerrufen.", "All sessions for this user have been revoked.")); }
    } catch (error) { setConfirm(null); setError(error instanceof Error ? error.message : "request_failed"); }
    finally { setBusy(false); }
  }
  const date = (milliseconds: number) => new Date(milliseconds).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" });
  const labels: Record<string, [string, string]> = {
    identify: [t("Discord-Profil", "Discord profile"), t("Nutzer-ID, Name und Profilbild für die Anmeldung.", "User ID, name and avatar for sign-in.")],
    connections: [t("Verknüpfte Konten", "Connected accounts"), t("Freigegebene Kontoverknüpfungen für Louckup, zum Beispiel Steam oder Twitch.", "Authorized account connections for Louckup, such as Steam or Twitch.")],
    guilds: [t("Serverliste", "Server list"), t("Server und Berechtigungen für Dashboard-Zugriffe und Verifizierung.", "Servers and permissions for dashboard access and verification.")],
    "guilds.members.read": [t("Mitgliedschaftsdaten", "Membership details"), t("Eigene Rollen, Nickname und Beitrittsdatum auf freigegebenen Servern für Louckup.", "Own roles, nickname and join date in authorised servers for Louckup.")],
  };
  const validUser = /^[0-9]{17,20}$/.test(userId);
  if (loading) return <Skeleton rows={4} />;
  if (!settings) return <LoadError message={errorText(error)} busy={busy} onRetry={() => { setLoading(true); setError(""); setAttempt((value) => value + 1); }} />;
  return (
    <div className="adm-stack" data-no-translate>
      {error && <Notice tone="bad" title={t("Nicht übernommen", "Not applied")}>{errorText(error)}</Notice>}
      <Section title={t("Anmeldung mit Discord", "Sign-in with Discord")} flush
        hint={t("Diese Berechtigungen fragt das Dashboard bei neuen Anmeldungen und Verifizierungen an. Bereits erteilte Freigaben bleiben bestehen, bis sich jemand neu anmeldet.", "The dashboard requests these permissions at new sign-ins and verifications. Existing grants remain until someone signs in again.")}>
        {all.map((scope) => {
          const required = settings.required_scopes.includes(scope);
          return <Setting key={scope} title={labels[scope][0]} hint={<>{labels[scope][1]} <span className="adm-code">{scope}</span></>}>
            {required && <span className="adm-small adm-muted">{t("Erforderlich", "Required")}</span>}
            <Toggle label={labels[scope][0]} checked={scopes.includes(scope)} disabled={required || busy} onChange={(checked) => setScopes((current) => all.filter((value) => value === scope ? checked : current.includes(value)))} />
          </Setting>;
        })}
      </Section>
      <p className="adm-small adm-muted" style={{ marginTop: -14 }}>{settings.updated_at ? `${t("Zuletzt gespeichert", "Last saved")}: ${date(settings.updated_at * 1000)}` : t("Es gilt die Standardauswahl.", "The default selection applies.")}</p>
      <Section title={t("Sitzungen beenden", "End sessions")} flush hint={t("Ein Widerruf greift innerhalb von 15 Sekunden auf allen Geräten. Danach kann sich jeder neu anmelden.", "Revocation takes effect within 15 seconds on every device. Everyone can sign in again afterwards.")}>
        <Setting title={t("Einzelnen Nutzer abmelden", "Sign out one user")} hint={t("Beendet alle Sitzungen einer Discord-ID.", "Ends all sessions of one Discord ID.")}>
          <Input aria-label={t("Discord-Nutzer-ID", "Discord user ID")} value={userId} inputMode="numeric" maxLength={20} placeholder={t("Discord-ID", "Discord ID")} disabled={busy} onChange={(event) => setUserId(event.target.value.replace(/[^0-9]/g, ""))} />
          <Button disabled={busy || !validUser} onClick={() => setConfirm("user")}>{t("Abmelden", "Sign out")}</Button>
        </Setting>
        <Setting title={t("Alle Nutzer abmelden", "Sign out all users")} hint={<>{t("Auch deine eigene Sitzung endet.", "Your own session ends as well.")}{settings.revoked_before_ms > 0 && <> {t("Zuletzt", "Last")}: {date(settings.revoked_before_ms)}</>}</>}>
          <Button tone="danger" disabled={busy} onClick={() => setConfirm("all")}>{t("Alle abmelden", "Sign everyone out")}</Button>
        </Setting>
      </Section>
      <StickySaveBar id="dashboard-settings-save-bar" count={Number(dirty)} busy={busy} shake={guard.shake} onSave={() => void save()} onDiscard={() => setScopes(settings.scopes)} />
      {confirm && <Dialog size="small" role="alertdialog" busy={busy} onClose={() => setConfirm(null)} title={confirm === "all" ? t("Alle Sitzungen beenden?", "End all sessions?") : t("Nutzer abmelden?", "Sign this user out?")}
        description={confirm === "all" ? t("Alle Nutzer einschließlich dir müssen sich neu anmelden. Servereinstellungen bleiben erhalten.", "Every user, including you, must sign in again. Server settings are retained.") : `${t("Alle Sitzungen dieser Discord-ID enden", "All sessions of this Discord ID will end")}: ${userId}`}
        footer={<><Button data-initial-focus disabled={busy} onClick={() => setConfirm(null)}>{t("Abbrechen", "Cancel")}</Button><Button tone="danger" busy={busy} onClick={() => void revoke()}>{t("Abmelden", "Sign out")}</Button></>} />}
    </div>
  );
}
