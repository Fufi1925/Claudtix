"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { ArrowRight, X } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { CloudyFace } from "./cloudy-face";
import styles from "./cloudy-dashboard-preview.module.css";

const PREVIEW_USER = "1303627964734246944";
export function isCloudyDashboardPreviewUser(userId?: string, authenticated = false) {
  return authenticated && userId === PREVIEW_USER;
}
type Transition = { guildId: string; revision: number };
const PreviewContext = createContext<{ enabled: boolean; transition: Transition | null }>({ enabled: false, transition: null });
const seenThisVisit = new Set<string>();

/** The allowlist comes from the authenticated session, never a URL/storage flag. */
export function CloudyDashboardPreview({ userId, authenticated, guildId, readyGuildId, children }: {
  userId?: string; authenticated: boolean; guildId: string | null; readyGuildId?: string; children: React.ReactNode;
}) {
  const enabled = isCloudyDashboardPreviewUser(userId, authenticated);
  const previous = useRef<string | null>(null);
  const pending = useRef<string | null>(null);
  const revision = useRef(0);
  const [transition, setTransition] = useState<Transition | null>(null);

  useEffect(() => {
    if (!enabled) {
      previous.current = null;
      pending.current = null;
      setTransition(null);
      return;
    }
    if (!guildId) {
      pending.current = null;
      setTransition(null);
      return;
    }
    if (previous.current && previous.current !== guildId) pending.current = guildId;
    previous.current = guildId;
    // Wait for the destination's real name, not the previous server's label.
    if (pending.current === guildId && readyGuildId === guildId) {
      pending.current = null;
      setTransition({ guildId, revision: ++revision.current });
    }
  }, [enabled, guildId, readyGuildId]);

  useEffect(() => {
    if (!transition) return;
    const timer = setTimeout(() => setTransition(current => current === transition ? null : current), 1200);
    return () => clearTimeout(timer);
  }, [transition]);

  return <PreviewContext.Provider value={{ enabled, transition: enabled ? transition : null }}>{children}</PreviewContext.Provider>;
}

/** Bound to the name's own box: never covers the page or intercepts navigation. */
export function CloudyServerName({ guildId, children }: { guildId: string | null; children: React.ReactNode }) {
  const { enabled, transition } = useContext(PreviewContext);
  if (!enabled || !guildId) return <>{children}</>;
  const changing = transition?.guildId === guildId;
  return <span className={styles.serverName}>
    <span className={styles.serverNameText}>{children}</span>
    {changing && <span key={transition.revision} className={styles.nameCloud} aria-hidden="true">
      <svg viewBox="0 0 160 64" fill="none"><path d="M13 57C5 57 1 50 1 42c0-9 6-16 15-18C19 10 30 2 43 5c9-8 25-4 30 8 12-9 29-5 35 9 15-5 30 3 32 17 10-1 18 5 18 12 0 5-4 8-11 8H13Z" fill="currentColor" /></svg>
    </span>}
  </span>;
}

/** A small first-visit card, scoped per allowed user and server in this browser. */
export function CloudySetupCurtain({ guildId, onStart }: { guildId: string; onStart: () => void }) {
  const { enabled } = useContext(PreviewContext);
  const { language } = useLanguage();
  const en = language === "en";
  const key = `cloudtix.cloudy.setup-curtain.v1.${PREVIEW_USER}.${guildId}`;
  const checked = useRef<string | null>(null);
  const [visibleFor, setVisibleFor] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) { checked.current = null; setVisibleFor(null); return; }
    if (checked.current === key) return;
    checked.current = key;
    let seen = seenThisVisit.has(key);
    try { seen ||= localStorage.getItem(key) === "seen"; } catch { /* Session fallback when storage is unavailable. */ }
    setVisibleFor(seen ? null : key);
    if (!seen) {
      seenThisVisit.add(key);
      try { localStorage.setItem(key, "seen"); } catch { /* The session marker still prevents repeats. */ }
    }
  }, [enabled, key]);

  if (!enabled || visibleFor !== key) return null;
  return <section key={key} className={styles.setupCard} aria-labelledby="cloudy-setup-curtain-title" data-no-translate>
    <div className={styles.setupCopy}>
      <p className={styles.eyebrow}>Cloudy</p>
      <h2 id="cloudy-setup-curtain-title">{en ? "Your next step" : "Dein nächster Schritt"}</h2>
      <p>{en ? "Choose a section in the navigation and set up your server, one step at a time." : "Wähle einen Bereich in der Navigation und richte deinen Server Schritt für Schritt ein."}</p>
      <button type="button" className={styles.start} onClick={() => { setVisibleFor(null); onStart(); }}>
        {en ? "Start setup" : "Einrichtung starten"}<ArrowRight size={15} aria-hidden="true" />
      </button>
    </div>
    <div className={styles.curtains} aria-hidden="true"><span /><span /></div>
    <div className={styles.mascot} aria-hidden="true"><CloudyFace happy /><span className={styles.hand} /></div>
    <button type="button" className={styles.close} onClick={() => setVisibleFor(null)} aria-label={en ? "Dismiss setup tip" : "Einrichtungshinweis schließen"}><X size={16} aria-hidden="true" /></button>
  </section>;
}
