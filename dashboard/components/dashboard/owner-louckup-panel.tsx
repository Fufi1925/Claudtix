"use client";

/**
 * Lookup: alles, was zu einer Discord-ID vorliegt. Der Zugang braucht neben
 * der Discord-Anmeldung einen Code aus der Authenticator-App und endet nach
 * zehn Minuten. Mit dem Ende verschwindet auch das angezeigte Ergebnis.
 */

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Lock } from "lucide-react";
import { DashboardTabFrame } from "@/components/dashboard/dashboard-page-header";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { OwnerLookupResults, type LookupResult } from "./owner-lookup-results";
import { Button, Field, Input, LoadError, Notice, SearchField, Section, Skeleton } from "./admin-ui";

const ROOT = "/dashboard/admin/louckup";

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

  async function search(event?: React.FormEvent, shown?: string) {
    event?.preventDefault();
    const target = shown || id.trim();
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
  const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  if (loading) return (
    <DashboardTabFrame title="Lookup" description={null} eyebrow={null}>
      <div data-no-translate>{error ? <LoadError message={message(error)} onRetry={() => void checkAccess()} /> : <Skeleton rows={3} />}</div>
    </DashboardTabFrame>
  );
  if (mode === "login") return (
    <div className="adm-gate" data-no-translate>
      <h1>{t("Lookup entsperren", "Unlock Lookup")}</h1>
      <p>{t("Gib den aktuellen Code aus deiner Authenticator-App ein. Der Zugang gilt zehn Minuten.", "Enter the current code from your authenticator app. Access lasts ten minutes.")}</p>
      {!access!.configured ? <Notice tone="warn">{message("not_configured")}</Notice> : error && <Notice tone="bad">{message(error)}</Notice>}
      <form className="adm-form" onSubmit={unlock}>
        <Field label={t("Sechsstelliger Code", "Six-digit code")} hint={t("Der Code wechselt alle 30 Sekunden.", "The code changes every 30 seconds.")}>
          <Input ref={codeInput} className="adm-code-input" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} autoFocus
            disabled={!access!.configured || busy || coolingDown} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} />
        </Field>
        <Button type="submit" tone="primary" busy={busy} disabled={!access!.configured || code.length !== 6 || coolingDown}>
          {coolingDown ? t(`Noch ${Math.ceil((retryAt - now) / 1000)} Sekunden warten`, `Wait ${Math.ceil((retryAt - now) / 1000)} seconds`) : t("Entsperren", "Unlock")}
        </Button>
      </form>
    </div>
  );
  return (
    <DashboardTabFrame title="Lookup" description="Profil, Server, freigegebene Konten und Verlauf zu einer Discord-ID." eyebrow={null}>
      <div className="adm-stack" data-no-translate>
        <div className="adm-lookup-bar">
          <form className="adm-lookup" onSubmit={search}>
            <SearchField value={id} onChange={(value) => setId(value.replace(/\D/g, "").slice(0, 20))} onSubmit={() => void search()} busy={busy} label="Discord-ID" placeholder={t("Discord-ID einer Person", "Discord ID of a person")} />
            <Button type="submit" tone="primary" disabled={!validId(id.trim()) || busy}>{t("Nachschlagen", "Look up")}</Button>
            {id && !validId(id) && <p role="status">{t("Eine Discord-ID hat 17 bis 20 Ziffern.", "A Discord ID has 17 to 20 digits.")}</p>}
          </form>
          <p className="adm-session"><span aria-label={t("Verbleibende Zeit", "Time remaining")}>{t("Zugang noch", "Access for")} <b className="adm-num">{clock}</b></span><Button icon={Lock} disabled={operation.current === "lock"} onClick={() => void lock()}>{t("Jetzt sperren", "Lock now")}</Button></p>
        </div>
        {error && <Notice tone="bad">{message(error)}</Notice>}
        {result ? <OwnerLookupResults key={`${result.profile.user_id}-${result.retrieved_at}`} result={result} onRefresh={() => void search(undefined, result.profile.user_id)} busy={busy} />
          : busy ? <Skeleton rows={6} figures={3} /> : <Section><p className="adm-muted">{t("Jede Angabe nennt ihre Quelle und ihren Stand. In Discord kopierst du eine ID mit Rechtsklick, wenn der Entwicklermodus an ist.", "Every detail names its source and age. In Discord, copy an ID by right-clicking with developer mode on.")}</p></Section>}
      </div>
    </DashboardTabFrame>
  );
}
