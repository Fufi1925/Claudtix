"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { ArrowLeft, ArrowRight, Check, Info, ShieldCheck } from "lucide-react";
import { BRAND, BRAND_LOGO, brandAsset } from "@/lib/brand";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { loginDestination } from "@/lib/auth-navigation";
import { AuthStatusGlyph } from "@/components/auth-status-glyph";
import { prepareDashboardDiscordSignIn, startDashboardDiscordSignIn } from "@/lib/dashboard-discord-signin";
import styles from "./login.module.css";

function DiscordIcon() {
  return <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M19.7 5.3a18 18 0 0 0-4.2-1.4l-.6 1.2a16 16 0 0 0-5.8 0l-.6-1.2a18 18 0 0 0-4.2 1.4C1.6 9.4.9 13.4 1.3 17.3a18 18 0 0 0 5.2 2.6l1.1-1.8-1.7-.8.4-.3a13 13 0 0 0 11.4 0l.4.3-1.7.8 1.1 1.8a18 18 0 0 0 5.2-2.6c.5-4.5-.8-8.5-3-12ZM8.3 14.8c-1.1 0-1.9-1-1.9-2.2s.8-2.2 1.9-2.2 1.9 1 1.9 2.2-.8 2.2-1.9 2.2Zm7.4 0c-1.1 0-1.9-1-1.9-2.2s.8-2.2 1.9-2.2 1.9 1 1.9 2.2-.8 2.2-1.9 2.2Z" /></svg>;
}

function LoginPanel() {
  const params = useSearchParams();
  const { data: session, status } = useSession();
  const { language } = useLanguage();
  const [extendedConsent, setExtendedConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loginError, setLoginError] = useState<"unavailable" | "failed" | null>(null);
  const verified = params.get("reauth") !== "1" && status === "authenticated" && Boolean(session?.user?.id && session.hasDiscordToken && !session.revoked);
  const submitting = useRef(false);
  const requested = params.get("next") || params.get("callbackUrl");
  const copy = (de: string, en: string) => language === "en" ? en : de;
  const requestedPath = loginDestination(requested).split(/[?#]/)[0];
  const destinationName = requestedPath.startsWith("/dashboard/admin") ? copy("Admin-Dashboard", "Admin dashboard")
    : requestedPath.startsWith("/dashboard/guild/") ? copy("Serververwaltung", "Server workspace")
    : requestedPath.startsWith("/dashboard/guilds") ? copy("Deine Server", "Your servers")
    : requestedPath.startsWith("/dashboard/premium") ? "Premium"
    : requestedPath === "/dashboard" ? copy("Dein Dashboard", "Your dashboard")
    : copy("Deine ausgewählte Seite", "Your selected page");

  const destination = () => {
    let target = loginDestination(requested, "/dashboard", window.location.origin);
    if (!target.includes("#")) target += window.location.hash;
    return target;
  };

  useEffect(() => {
    if (verified) {
      let target = loginDestination(requested, "/dashboard", window.location.origin);
      if (!target.includes("#")) target += window.location.hash;
      if (target === "/dashboard") target = "/dashboard/guilds";
      window.location.replace(session?.securityUnavailable
        ? "/auth/check?next=" + encodeURIComponent(target)
        : target);
    }
  }, [requested, verified, session?.securityUnavailable]);

  useEffect(() => {
    if (status === "unauthenticated") prepareDashboardDiscordSignIn();
  }, [status]);

  const continueWithDiscord = async () => {
    if (submitting.current || status === "loading") return;
    submitting.current = true;
    setBusy(true);
    setLoginError(null);
    try {
      const result = await startDashboardDiscordSignIn(destination(), window.location.origin, extendedConsent);
      if (result.kind === "authorize") {
        window.location.assign(result.url);
        return;
      }
      setLoginError(result.kind);
    } catch {
      setLoginError("failed");
    }
    submitting.current = false;
    setBusy(false);
  };

  return (
    <main className={`${styles.page} cloudtix-dotted`}>
      <div className={styles.topbar}>
        <Link href="/" className={styles.back}><ArrowLeft size={15} />{copy("Zur Startseite", "Back to home")}</Link>
      </div>
      <div className={styles.layout} data-no-translate>
      <section className={styles.intro} aria-labelledby="workspace-title">
        <div className={styles.wordmark}><img src={BRAND_LOGO} alt="" width={38} height={38} />{BRAND}<span>WORKSPACE</span></div>
        <p className={styles.eyebrow}>{copy("ALLES FÜR DEINE COMMUNITY", "EVERYTHING FOR YOUR COMMUNITY")}</p>
        <h1 id="workspace-title">{copy("Deine Community.", "Your community.")}<br /><span>{copy("Dein Überblick.", "Your workspace.")}</span></h1>
        <p className={styles.introDescription}>{copy("Von der ersten Begrüßung bis zum letzten Support-Ticket. Gestalte deinen Server mit CloudTIX an einem Ort.", "From the first welcome to the latest support ticket. Shape your server with CloudTIX in one place.")}</p>
        <div className={styles.artwork}><img src={brandAsset("cloudtix_pf weiß.gif")} alt="" width={1000} height={400} /></div>
        <div className={styles.features}>{[copy("Server verwalten", "Manage servers"), copy("Community gestalten", "Build your community"), copy("Schutz einrichten", "Set up protection")].map(label => <span key={label}><Check size={13} />{label}</span>)}</div>
      </section>
      <section className={styles.card} aria-labelledby="login-title">
        <div className={styles.logo}><ShieldCheck size={24} /></div>
        <p className={styles.eyebrow}>{copy("DEIN ZUGANG ZU CLOUDTIX", "YOUR ACCESS TO CLOUDTIX")}</p>
        <h2 id="login-title">{copy("Willkommen zurück.", "Welcome back.")}</h2>
        <p className={styles.description}>{copy("Melde dich bei CloudTIX an. Der Button öffnet die offizielle Discord-Anmeldung auf discord.com.", "Sign in to CloudTIX. The button opens the official Discord sign-in on discord.com.")}</p>
        <div className={styles.destination}><span>{copy("Nach der Anmeldung", "After signing in")}</span><strong>{destinationName}<ArrowRight size={14} /></strong></div>
        <p className={styles.label}>{copy("ANMELDUNG", "AUTHENTICATION")}</p>
        <div className={styles.permissions}>
          <p>{copy("CloudTIX ist ein eigenständiger Dienst und wird nicht von Discord betrieben.", "CloudTIX is an independent service and is not operated by Discord.")}</p>
          <p>{copy("Discord zeigt dir die angeforderten Rechte vor deiner Zustimmung. CloudTIX verarbeitet dein Profil und deine Serverliste; bei zusätzlichen Freigaben auch verknüpfte Konten und deine eigenen Servermitgliedschaften.", "Discord shows the requested permissions before you authorise them. CloudTIX processes your profile and server list; additional permissions can also provide connected accounts and your own server memberships.")}</p>
          <p>{copy("Freigegebene Angaben und Anmeldezeiten werden wie in unserer ", "Authorized data and sign-in times are stored as described in our ")}<Link href="/privacy" target="_blank" rel="noopener noreferrer">{copy("Datenschutzerklärung", "privacy policy")}</Link>{copy(" beschrieben gespeichert und können nur von konfigurierten Ownern mit zusätzlicher TOTP-Bestätigung eingesehen werden.", " and can be viewed only by configured owners with additional TOTP authentication.")}</p>
        </div>
        <label className={styles.description}><input type="checkbox" checked={extendedConsent} onChange={e => setExtendedConsent(e.target.checked)} /> {copy("Optional: Verknüpfte Konten und eigene Servermitgliedschaften für Owner-Support freigeben (bis zu 24 Stunden gespeichert, Zugriff nur mit Owner-Recht und TOTP).", "Optional: Share connected accounts and your server memberships for owner support (retained up to 24 hours; access requires owner permission and TOTP).")}</label>
        <button type="button" className={`${styles.continue} ${busy || status === "loading" || verified ? styles.pending : ""}`} disabled={busy || status === "loading" || verified} aria-label={verified ? copy("Erfolgreich angemeldet", "Signed in successfully") : busy || status === "loading" ? copy("Anmeldung läuft", "Signing in") : copy("Mit Discord fortfahren", "Continue with Discord")} aria-busy={!verified && (busy || status === "loading")} onClick={() => void continueWithDiscord()}>
          <DiscordIcon />
          <span>{copy("Mit Discord fortfahren", "Continue with Discord")}</span>
          {(busy || status === "loading" || verified) && <AuthStatusGlyph success={verified} compact />}
        </button>
        {loginError && (
          <p role="alert" className={styles.description}>
            {loginError === "unavailable"
              ? copy("Die Sicherheitsprüfung ist gerade nicht erreichbar. Warte kurz und versuche es erneut.", "The security check is temporarily unavailable. Wait a moment and try again.")
              : copy("Die Discord-Anmeldung konnte nicht geöffnet werden. Bitte versuche es erneut.", "Discord sign-in could not open. Please try again.")}
          </p>
        )}
        <p className={styles.label}>{copy("INFORMATIONEN", "INFORMATION")}</p>
        <div className={styles.info}><Info size={17} /><p>{copy("Die Anmeldung erfolgt sicher über Discord. Es gelten unsere ", "Sign in securely through Discord. Our ")}<Link href="/terms" target="_blank" rel="noopener noreferrer">{copy("Nutzungsbedingungen", "Terms of Service")}</Link>{copy(". Wie wir deine Daten verarbeiten, erfährst du in der ", " apply. Read about how we process your data in our ")}<Link href="/privacy" target="_blank" rel="noopener noreferrer">{copy("Datenschutzerklärung", "Privacy Policy")}</Link>.</p></div>
        <p className={styles.secure}><ShieldCheck size={13} />{copy("Dein Passwort bleibt bei Discord.", "Your password stays with Discord.")}</p>
      </section>
      </div>
      <p className={styles.bottom} data-no-translate><Link href="/imprint">{copy("Impressum", "Legal notice")}</Link> · <Link href="/cookies">Cookies</Link></p>
    </main>
  );
}

export default function LoginPage() {
  return <Suspense fallback={<main className={`${styles.page} cloudtix-dotted`} />}><LoginPanel /></Suspense>;
}
