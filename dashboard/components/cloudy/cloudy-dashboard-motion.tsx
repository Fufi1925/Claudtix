"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, X } from "lucide-react";
import { useGuildSetup } from "@/components/dashboard/setup/setup-boundary";
import { setupWaiting } from "@/lib/guild-setup";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { CloudyFace } from "./cloudy-face";
import styles from "./cloudy-dashboard-motion.module.css";

export function isDashboardMotionEnabled(userId?: string, authenticated = false) {
  return authenticated && Boolean(userId);
}
type Transition = { guildId: string; revision: number };
const MotionContext = createContext<{ enabled: boolean; userId: string | null; transition: Transition | null }>({ enabled: false, userId: null, transition: null });
const seenThisVisit = new Set<string>();

/** Available to every signed-in user; progress stays scoped to their account. */
export function CloudyDashboardMotion({ userId, authenticated, guildId, readyGuildId, children }: {
  userId?: string; authenticated: boolean; guildId: string | null; readyGuildId?: string; children: React.ReactNode;
}) {
  const enabled = isDashboardMotionEnabled(userId, authenticated);
  const owner = useRef<string | null>(null);
  const previous = useRef<string | null>(null);
  const pending = useRef<string | null>(null);
  const revision = useRef(0);
  const [transition, setTransition] = useState<Transition | null>(null);

  useEffect(() => {
    if (!enabled || owner.current !== userId) {
      owner.current = enabled ? userId! : null;
      previous.current = null;
      pending.current = null;
      setTransition(null);
      if (!enabled) return;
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
  }, [enabled, userId, guildId, readyGuildId]);

  useEffect(() => {
    if (!transition) return;
    const timer = setTimeout(() => setTransition(current => current === transition ? null : current), 1200);
    return () => clearTimeout(timer);
  }, [transition]);

  return <MotionContext.Provider value={{ enabled, userId: enabled ? userId! : null, transition: enabled && owner.current === userId ? transition : null }}>{children}</MotionContext.Provider>;
}

/** Bound to the name's own box: never covers the page or intercepts navigation. */
export function CloudyServerName({ guildId, children }: { guildId: string | null; children: React.ReactNode }) {
  const { enabled, transition } = useContext(MotionContext);
  if (!enabled || !guildId) return <>{children}</>;
  const changing = transition?.guildId === guildId;
  return <span className={styles.serverName}>
    <span className={styles.serverNameText}>{children}</span>
    {changing && <span key={transition.revision} className={styles.nameCloud} aria-hidden="true">
      <svg viewBox="0 0 160 64" fill="none"><path d="M13 57C5 57 1 50 1 42c0-9 6-16 15-18C19 10 30 2 43 5c9-8 25-4 30 8 12-9 29-5 35 9 15-5 30 3 32 17 10-1 18 5 18 12 0 5-4 8-11 8H13Z" fill="currentColor" /></svg>
    </span>}
  </span>;
}

/** Leads back to an unfinished setup, once per signed-in user/server in this browser. */
export function CloudySetupCurtain({ guildId, activeModules }: { guildId: string; activeModules: number }) {
  const waiting = setupWaiting(useGuildSetup()?.setup, activeModules);
  const { enabled, userId } = useContext(MotionContext);
  const { language } = useLanguage();
  const t = (de: string, en: string) => language === "en" ? en : de;
  const key = `cloudtix.cloudy.setup-curtain.v1.${userId}.${guildId}`;
  const checked = useRef<string | null>(null);
  const [visibleFor, setVisibleFor] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled || !waiting) { checked.current = null; setVisibleFor(null); return; }
    if (checked.current === key) return;
    checked.current = key;
    let seen = seenThisVisit.has(key);
    try { seen ||= localStorage.getItem(key) === "seen"; } catch { /* Session fallback when storage is unavailable. */ }
    setVisibleFor(seen ? null : key);
    if (seen) return;
    // Passing through on the way to the setup does not count as having seen it.
    const timer = setTimeout(() => {
      seenThisVisit.add(key);
      try { localStorage.setItem(key, "seen"); } catch { /* The session marker still prevents repeats. */ }
    }, 1500);
    return () => { clearTimeout(timer); checked.current = null; };
  }, [enabled, waiting, key]);

  if (!enabled || !waiting || visibleFor !== key) return null;
  return <section key={key} className={styles.setupCard} aria-labelledby="cloudy-setup-curtain-title" data-no-translate>
    <div className={styles.setupCopy}>
      <p className={styles.eyebrow}>Cloudy</p>
      <h2 id="cloudy-setup-curtain-title">{t("Weiter einrichten", "Continue setup")}</h2>
      <p>{t("Dein Stand ist gespeichert. Mach dort weiter, wo du aufgehört hast.", "Your progress is saved. Carry on where you stopped.")}</p>
      <Link className={styles.start} href={`/dashboard/guild/${guildId}/setup`}>
        {t("Einrichtung öffnen", "Open setup")}<ArrowRight size={15} aria-hidden="true" />
      </Link>
    </div>
    <div className={styles.curtains} aria-hidden="true"><span /><span /></div>
    <div className={styles.mascot} aria-hidden="true"><CloudyFace happy hands={false} /><span className={styles.hand} /></div>
    <button type="button" className={styles.close} onClick={() => setVisibleFor(null)} aria-label={t("Einrichtungshinweis schließen", "Dismiss setup tip")}><X size={16} aria-hidden="true" /></button>
  </section>;
}
