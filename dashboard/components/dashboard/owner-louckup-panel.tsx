"use client";
import { DashboardHeadingContent, DashboardPrimaryAction, DashboardTabFrame } from "@/components/dashboard/dashboard-page-header";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock3,
  Database,
  Fingerprint,
  KeyRound,
  LayoutDashboard,
  Loader2,
  LockKeyhole,
  Search,
  Settings,
  ShieldCheck,
} from "lucide-react";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { AdminNavigation } from "./admin-navigation";
import { OwnerLookupResults, type LookupResult } from "./owner-lookup-results";
import styles from "./owner-louckup.module.css";

const ROOT = "/dashboard/admin/louckup";
const NAV_TABS = [
  { id: "overview", label: "Admin-Dashboard", icon: LayoutDashboard },
  { id: "louckup", label: "Lookup", icon: Fingerprint },
  {
    id: "dashboard-settings",
    label: "Dashboard-Einstellungen",
    icon: Settings,
  },
];
const NAV_GROUPS = [
  {
    name: "Owner-Werkzeuge",
    icon: ShieldCheck,
    ids: NAV_TABS.map((tab) => tab.id),
  },
];

function validId(value: string) {
  return (
    /^[0-9]{17,20}$/.test(value) &&
    BigInt(value) > BigInt(0) &&
    BigInt(value) < BigInt(1) << BigInt(64)
  );
}

export function OwnerLouckupPanel({ mode }: { mode: "login" | "workspace" }) {
  const locale = useWebsiteLocale();
  const router = useRouter();
  const t = (de: string, en: string) => (locale === "en-GB" ? en : de);
  const [access, setAccess] = useState<{
    configured: boolean;
    expires: number;
  } | null>(null);
  const [now, setNow] = useState(Date.now());
  const [code, setCode] = useState("");
  const [id, setId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [retryAt, setRetryAt] = useState(0);
  const [result, setResult] = useState<LookupResult | null>(null);
  const codeInput = useRef<HTMLInputElement>(null);
  const controller = useRef<AbortController | null>(null);
  const accessRequest = useRef<AbortController | null>(null);
  const mounted = useRef(false);
  const operation = useRef<"unlock" | "search" | "lock" | null>(null);
  const seconds = Math.max(0, Math.floor((access?.expires || 0) - now / 1000));
  const unlocked = seconds > 0;
  const coolingDown = retryAt > now;

  const message = (reason: string) =>
    (
      ({
        invalid_code: t(
          "Der Code ist falsch, abgelaufen oder bereits verwendet. Warte auf den nächsten Code deiner App.",
          "The code is incorrect, expired or already used. Wait for your app's next code.",
        ),
        rate_limited: t(
          "Zu viele Fehlversuche. Bitte warte, bevor du es erneut versuchst.",
          "Too many failed attempts. Please wait before trying again.",
        ),
        not_configured: t(
          "Der Authenticator-Zugang wurde noch nicht eingerichtet. Bitte wende dich an die Administration.",
          "Authenticator access has not been configured yet. Please contact the administrator.",
        ),
        sign_in_again: t(
          "Bitte melde dich erneut mit Discord an.",
          "Please sign in with Discord again.",
        ),
        not_signed_in: t(
          "Deine Discord-Anmeldung ist abgelaufen. Bitte melde dich erneut an.",
          "Your Discord session has expired. Please sign in again.",
        ),
        owner_required: t(
          "Dieser Bereich ist nur für konfigurierte Owner-Konten verfügbar.",
          "This area is only available to configured owner accounts.",
        ),
        invalid_origin: t(
          "Öffne den Lookup über die reguläre Dashboard-Adresse.",
          "Open Lookup through the regular dashboard address.",
        ),
        lookup_timeout: t(
          "Discord hat nicht rechtzeitig geantwortet. Bitte versuche die Suche erneut.",
          "Discord did not respond in time. Please try searching again.",
        ),
        service_unavailable: t(
          "Der Lookup-Dienst ist gerade nicht erreichbar. Bitte versuche es erneut.",
          "The lookup service is currently unavailable. Please try again.",
        ),
        "Invalid Discord ID": t(
          "Bitte gib eine gültige Discord-ID ein.",
          "Please enter a valid Discord ID.",
        ),
      }) as Record<string, string>
    )[reason] ||
    t(
      "Die Anfrage konnte nicht abgeschlossen werden. Bitte versuche es erneut.",
      "The request could not be completed. Please try again.",
    );

  const checkAccess = useCallback(async () => {
    if (operation.current === "unlock" || operation.current === "lock") return;
    accessRequest.current?.abort();
    const request = new AbortController();
    accessRequest.current = request;
    try {
      const response = await fetch("/api/owner-louckup/status", {
        cache: "no-store",
        signal: request.signal,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "request_failed");
      if (!mounted.current || request.signal.aborted) return;
      if (
        typeof data.configured !== "boolean" ||
        typeof data.expires_at !== "number"
      )
        throw new Error("request_failed");
      setAccess({
        configured: data.configured,
        expires: data.unlocked ? data.expires_at : 0,
      });
      setNow(Date.now());
      setError("");
    } catch (caught) {
      if (!request.signal.aborted && mounted.current) {
        controller.current?.abort();
        setResult(null);
        setAccess(null);
        setBusy(false);
        operation.current = null;
        setError(caught instanceof Error ? caught.message : "request_failed");
      }
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void checkAccess();
    const timer = setInterval(() => setNow(Date.now()), 1000);
    const refresh = setInterval(() => void checkAccess(), 30_000);
    const focus = () => {
      setNow(Date.now());
      void checkAccess();
    };
    window.addEventListener("focus", focus);
    return () => {
      mounted.current = false;
      clearInterval(timer);
      clearInterval(refresh);
      window.removeEventListener("focus", focus);
      controller.current?.abort();
      accessRequest.current?.abort();
    };
  }, [checkAccess]);

  useEffect(() => {
    if (!access) return;
    if (mode === "login" && unlocked) router.replace(ROOT);
    if (mode === "workspace" && !unlocked) {
      controller.current?.abort();
      operation.current = null;
      setResult(null);
      setBusy(false);
      router.replace(`${ROOT}/login`);
    }
  }, [mode, access, unlocked, router]);

  useEffect(() => {
    if (mode === "login" && error && !busy) codeInput.current?.focus();
  }, [mode, error, busy]);

  async function unlock(event: React.FormEvent) {
    event.preventDefault();
    if (busy || coolingDown || code.length !== 6 || !access?.configured) return;
    setBusy(true);
    operation.current = "unlock";
    setError("");
    accessRequest.current?.abort();
    const request = new AbortController();
    controller.current = request;
    try {
      const response = await fetch("/api/owner-louckup/unlock", {
        method: "POST",
        signal: request.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = await response.json();
      if (!response.ok) {
        const retry = Number(response.headers.get("retry-after"));
        if (response.status === 429)
          setRetryAt(
            Date.now() +
              (Number.isFinite(retry) && retry > 0 ? retry : 300) * 1000,
          );
        throw new Error(data.detail || "request_failed");
      }
      if (
        typeof data.expires_at !== "number" ||
        data.expires_at <= Date.now() / 1000
      )
        throw new Error("request_failed");
      if (!mounted.current || request.signal.aborted) return;
      setCode("");
      setNow(Date.now());
      setAccess({ configured: true, expires: data.expires_at });
      router.replace(ROOT);
    } catch (caught) {
      if (!request.signal.aborted && mounted.current) {
        setCode("");
        setError(caught instanceof Error ? caught.message : "request_failed");
        codeInput.current?.focus();
      }
    } finally {
      if (!request.signal.aborted && mounted.current) {
        operation.current = null;
        setBusy(false);
      }
    }
  }

  async function lock() {
    if (operation.current === "lock") return;
    controller.current?.abort();
    accessRequest.current?.abort();
    setResult(null);
    setBusy(true);
    operation.current = "lock";
    setError("");
    const request = new AbortController();
    controller.current = request;
    try {
      const response = await fetch("/api/owner-louckup/lock", {
        method: "POST",
        signal: request.signal,
      });
      if (!response.ok)
        throw new Error((await response.json()).detail || "request_failed");
      if (!mounted.current || request.signal.aborted) return;
      setAccess({ configured: true, expires: 0 });
      router.replace(`${ROOT}/login`);
    } catch (caught) {
      if (!request.signal.aborted && mounted.current)
        setError(caught instanceof Error ? caught.message : "request_failed");
    } finally {
      if (!request.signal.aborted && mounted.current) {
        operation.current = null;
        setBusy(false);
      }
    }
  }

  async function search(event?: React.FormEvent) {
    event?.preventDefault();
    const target = id.trim();
    if (!validId(target) || !unlocked || busy) return;
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    setResult(null);
    setError("");
    setBusy(true);
    operation.current = "search";
    try {
      const response = await fetch(`/api/owner-louckup/users/${target}`, {
        cache: "no-store",
        signal: request.signal,
      });
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          setAccess({ configured: true, expires: 0 });
          router.replace(`${ROOT}/login`);
        }
        throw new Error(data.detail || "request_failed");
      }
      if (!request.signal.aborted && mounted.current) {
        if (access && access.expires > Date.now() / 1000) setResult(data);
        else setAccess({ configured: true, expires: 0 });
      }
    } catch (caught) {
      if (!request.signal.aborted && mounted.current)
        setError(caught instanceof Error ? caught.message : "request_failed");
    } finally {
      if (!request.signal.aborted && mounted.current) {
        operation.current = null;
        setBusy(false);
      }
    }
  }

  const loading = !access || (mode === "login" ? unlocked : !unlocked);
  const errorBox = error && (
    <div className={styles.error} role="alert">
      {message(error)}
    </div>
  );
  return (
    <div className={styles.workspace}>
      <AdminNavigation
        tabs={NAV_TABS}
        groups={NAV_GROUPS}
        active="louckup"
        role="Owner"
        onOpen={(tab) =>
          router.push(tab === "louckup" ? ROOT : `/dashboard/admin#${tab}`)
        }
      />
      <div className={styles.topline}>
        <Link href="/dashboard/admin">
          <ArrowLeft size={15} />
          {t("Zur Administration", "Back to administration")}
        </Link>
        <span>
          <ShieldCheck size={14} />
          {t("Owner-Werkzeuge", "Owner tools")}
        </span>
      </div>
      {loading ? (
        <div className={styles.loading}>
          {errorBox || (
            <>
              <Loader2 size={22} className="animate-spin" />
              <p role="status">
                {t("Zugriff wird geprüft …", "Checking access …")}
              </p>
            </>
          )}
          {error && (
            <button
              className={styles.secondary}
              onClick={() => void checkAccess()}
            >
              {t("Erneut versuchen", "Try again")}
            </button>
          )}
        </div>
      ) : mode === "login" ? (
        <div className={styles.loginLayout}>
          <div className={styles.loginIntro}>
            <span className={styles.eyebrow}>
              {t("CLOUDTIX · LOOKUP", "CLOUDTIX · LOOKUP")}
            </span>
            <h1>
              {t("Ein Zugang.", "One access point.")}
              <br />
              <span>{t("Klare Einblicke.", "Clear insights.")}</span>
            </h1>
            <p>
              {t(
                "Discord-Profile, Bot-Server und freigegebene Kontoverknüpfungen. Ein Recherche-Arbeitsplatz mit nachvollziehbaren Quellen.",
                "Discord profiles, bot servers and authorized account connections. A research workspace with traceable sources.",
              )}
            </p>
            <div className={styles.loginSteps}>
              <div>
                <span>
                  <Check size={16} />
                </span>
                <p>
                  <strong>{t("Discord-Anmeldung", "Discord sign-in")}</strong>
                  <small>
                    {t(
                      "Dein Owner-Konto wurde bestätigt.",
                      "Your owner account has been confirmed.",
                    )}
                  </small>
                </p>
              </div>
              <div>
                <span>
                  <KeyRound size={16} />
                </span>
                <p>
                  <strong>
                    {t("Authenticator bestätigen", "Confirm authenticator")}
                  </strong>
                  <small>
                    {t(
                      "Sechsstelliger Code aus deiner App.",
                      "Six-digit code from your app.",
                    )}
                  </small>
                </p>
              </div>
              <div>
                <span>
                  <Search size={16} />
                </span>
                <p>
                  <strong>{t("Lookup öffnen", "Open Lookup")}</strong>
                  <small>
                    {t("Zugang für zehn Minuten.", "Access for ten minutes.")}
                  </small>
                </p>
              </div>
            </div>
          </div>
          <section
            className={styles.loginCard}
            aria-labelledby="lookup-login-title"
          >
            <div className={styles.loginIcon}>
              <Fingerprint size={28} />
            </div>
            <span className={styles.eyebrow}>
              {t("ZWEITER SCHRITT", "SECOND STEP")}
            </span>
            <h2 id="lookup-login-title">
              {t("Bestätige deinen Zugang", "Confirm your access")}
            </h2>
            <p>
              {t(
                "Öffne deine Authenticator-App und gib den aktuellen Code ein.",
                "Open your authenticator app and enter the current code.",
              )}
            </p>
            {errorBox}
            {!access.configured && (
              <div className={styles.notice}>{message("not_configured")}</div>
            )}
            <form onSubmit={unlock}>
              <label htmlFor="lookup-auth-code">
                {t("Authenticator-Code", "Authenticator code")}
              </label>
              <input
                ref={codeInput}
                id="lookup-auth-code"
                className={styles.code}
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                value={code}
                onChange={(event) =>
                  setCode(event.target.value.replace(/\D/g, "").slice(0, 6))
                }
                disabled={!access.configured || busy || coolingDown}
                placeholder="000000"
                aria-describedby="lookup-code-hint"
                autoFocus
              />
              <p id="lookup-code-hint" className={styles.hint}>
                {t(
                  "Der Code erneuert sich alle 30 Sekunden. Du kannst ihn auch einfügen.",
                  "The code refreshes every 30 seconds. You can also paste it.",
                )}
              </p>
              <button
                className={styles.primary}
                disabled={
                  !access.configured || code.length !== 6 || busy || coolingDown
                }
              >
                {busy ? (
                  <Loader2 size={17} className="animate-spin" />
                ) : (
                  <ArrowRight size={17} />
                )}
                {coolingDown
                  ? `${t("Warten", "Wait")} · ${Math.ceil((retryAt - now) / 1000)}s`
                  : t("Lookup öffnen", "Open Lookup")}
              </button>
            </form>
            <div className={styles.loginFooter}>
              <LockKeyhole size={15} />
              {t(
                "Persönlicher Zugang · Automatische Sperre",
                "Personal access · Automatic lock",
              )}
            </div>
          </section>
        </div>
      ) : (
        <DashboardTabFrame title="Lookup" description="Gib eine Discord-ID ein und sieh die verfügbaren Profil-, Bot- und OAuth-Informationen." eyebrow="RECHERCHE-WORKSPACE">
          <header className={styles.heading}>
            <DashboardHeadingContent><div>
              <span className={styles.eyebrow}>
                {t("RECHERCHE-WORKSPACE", "RESEARCH WORKSPACE")}
              </span>
              <h1>
                Lookup<span>.</span>
              </h1>
              <p>
                {t(
                  "Eine Discord-ID. Alle verfügbaren Quellen im Blick.",
                  "One Discord ID. All available sources at a glance.",
                )}
              </p>
            </div></DashboardHeadingContent>
            <div className={styles.access}>
              <span>
                <span className={styles.liveDot} />
                {t("Zugang bestätigt", "Access confirmed")}
              </span>
              <p>
                <Clock3 size={14} />
                <strong>
                  {Math.floor(seconds / 60)}:
                  {String(seconds % 60).padStart(2, "0")}
                </strong>
                <button onClick={lock} disabled={operation.current === "lock"}>
                  <LockKeyhole size={14} />
                  {t("Sperren", "Lock")}
                </button>
              </p>
            </div>
          </header>
          <form id="ct-lookup-search" className={styles.searchBox} onSubmit={search}>
            <label htmlFor="lookup-discord-id">
              {t("Discord-Nutzer suchen", "Find a Discord user")}
            </label>
            <div>
              <Search size={21} />
              <input
                id="lookup-discord-id"
                value={id}
                onChange={(event) =>
                  setId(event.target.value.replace(/\D/g, "").slice(0, 20))
                }
                inputMode="numeric"
                autoComplete="off"
                maxLength={20}
                placeholder={t("Discord-ID eingeben …", "Enter a Discord ID …")}
                disabled={busy}
              />
              <DashboardPrimaryAction><button type="submit" form="ct-lookup-search"
                className={styles.primary}
                disabled={!validId(id.trim()) || busy}
              >
                {busy ? (
                  <Loader2 size={17} className="animate-spin" />
                ) : (
                  <ArrowRight size={17} />
                )}
                {busy
                  ? t("Suche läuft …", "Searching …")
                  : t("Nachschlagen", "Look up")}
              </button></DashboardPrimaryAction>
            </div>
            <p>
              {t(
                "17–20 Ziffern · Profil, Bot-Metadaten und vorhandene OAuth-Freigaben",
                "17–20 digits · Profile, bot metadata and existing OAuth authorizations",
              )}
            </p>
          </form>
          {errorBox}
          {result ? (
            <OwnerLookupResults
              key={`${result.profile.user_id}-${result.retrieved_at}`}
              result={result}
              onRefresh={() => void search()}
              busy={busy}
            />
          ) : (
            <section className={styles.empty} aria-live="polite">
              <div className={styles.emptyIcon}>
                {busy ? (
                  <Loader2 size={30} className="animate-spin" />
                ) : (
                  <Database size={30} />
                )}
              </div>
              <h2>
                {busy
                  ? t("Quellen werden abgerufen", "Retrieving sources")
                  : t("Starte mit einer Discord-ID", "Start with a Discord ID")}
              </h2>
              <p>
                {busy
                  ? t(
                      "Discord, Bot-Daten und freigegebene Konten werden zusammengeführt.",
                      "Combining Discord, bot data and authorized accounts.",
                    )
                  : t(
                      "Kopiere die Nutzer-ID in Discord über den Entwicklermodus und füge sie oben ein.",
                      "Copy a user ID in Discord using developer mode and paste it above.",
                    )}
              </p>
              <div className={styles.sourcePreview}>
                {[
                  t("Discord-Profil", "Discord profile"),
                  t("Bot-Server", "Bot servers"),
                  t("OAuth-Freigaben", "OAuth authorizations"),
                  t("Öffentliche Quellen", "Public sources"),
                ].map((label) => (
                  <span key={label}>
                    <ShieldCheck size={14} />
                    {label}
                  </span>
                ))}
              </div>
              <small>
                {t(
                  "Ergebnisse zeigen ihre Quelle und ihren Datenstand. Fehlende Daten sind kein Nachweis, dass nichts existiert.",
                  "Results show their source and capture time. Missing data is not proof that nothing exists.",
                )}
              </small>
            </section>
          )}
        </DashboardTabFrame>
      )}
    </div>
  );
}
