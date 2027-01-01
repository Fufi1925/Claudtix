"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { useSession } from "next-auth/react";
import { RotateCw } from "lucide-react";
import { api } from "@/lib/api";
import { applicationError } from "@/lib/application-copy";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { openLoginPanel } from "@/lib/login-panel";
import {
  clampStep,
  clearDrafts,
  firstMissing,
  readDraft,
  readPlace,
  writeDraft,
  writePlace,
  type ApplyRole,
  type ApplyStep,
} from "@/lib/team-application";
import { ApplyForm } from "./apply-form";
import { ApplyRoles } from "./apply-roles";
import { ApplyStatus } from "./apply-status";
import { ApplySteps } from "./apply-steps";
import { useApplication } from "./use-application";
import { useReducedMotion } from "./use-reduced-motion";
import base from "./base.module.css";
import styles from "./apply.module.css";

const storage = { // Reading the property itself can throw in strict privacy modes.
  getItem: (key: string) => window.localStorage.getItem(key),
  setItem: (key: string, value: string) => window.localStorage.setItem(key, value),
  removeItem: (key: string) => window.localStorage.removeItem(key),
};

export function ApplyPage() {
  const { language } = useLanguage();
  const t = (de: string, en: string) => (language === "de" ? de : en);
  const { data: session, status } = useSession();
  const userId = session?.user?.id || "";
  const reduced = useReducedMotion();
  const data = useApplication(userId);
  const { roles, limits, application, refreshOwn, setApplication } = data;

  const [selected, setSelected] = useState("");
  const [step, setStep] = useState<ApplyStep | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string[]>>({});
  const [stored, setStored] = useState(true);
  const [sending, setSending] = useState(false);
  const [justSent, setJustSent] = useState(false);
  const [problem, setProblem] = useState<{ text: string; signIn?: boolean } | null>(null);
  const placed = useRef(false);

  const role = roles?.find((entry) => entry.key === selected) || roles?.find((entry) => entry.open) || roles?.[0];
  const writing = Boolean(userId && role?.open && step !== null && !application);

  // Drafts belong to one account in this browser.
  useEffect(() => {
    if (!roles) return;
    setDrafts(userId ? Object.fromEntries(roles.map((entry) => [entry.key, readDraft(storage, userId, entry)])) : {});
  }, [roles, userId]);

  // The address names role and question, so Back, reload and links keep the place.
  const ready = Boolean(roles && data.ownLoaded && status !== "loading");
  useEffect(() => {
    if (!ready || !roles) return;
    const follow = () => {
      const place = readPlace(window.location.search);
      const target = roles.find((entry) => entry.key === place.role);
      if (target) setSelected(target.key);
      setProblem(null);
      setStep(target?.open && userId ? clampStep(place.step, target.question_list.length) : null);
    };
    if (!placed.current) { placed.current = true; follow(); }
    window.addEventListener("popstate", follow);
    return () => window.removeEventListener("popstate", follow);
  }, [ready, roles, userId]);

  /** The chosen sky grows into the next stage where the browser can do that. */
  const morph = useCallback((change: () => void) => {
    if (reduced || document.hidden || !document.startViewTransition) { change(); return; }
    const transition = document.startViewTransition(() => flushSync(change));
    // A resize may skip the effect. The change itself has happened by then.
    for (const step of [transition.ready, transition.finished]) step.catch(() => {});
  }, [reduced]);
  const go = (key: string, next: ApplyStep | null) => {
    window.history.pushState(null, "", writePlace(window.location.href, key, next));
    setProblem(null);
    setStep(next);
  };

  const pending = useRef<{ key: string; answers: string[] } | null>(null);
  const flush = useCallback(() => {
    const draft = pending.current;
    pending.current = null;
    if (draft && userId) setStored(writeDraft(storage, userId, draft.key, draft.answers));
  }, [userId]);
  useEffect(() => {
    const leave = () => { if (document.hidden) flush(); };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", leave);
    return () => {
      flush();
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", leave);
    };
  }, [flush]);
  useEffect(() => {
    if (!pending.current) return;
    const timer = setTimeout(flush, 400);
    return () => clearTimeout(timer);
  }, [drafts, flush]);

  const answers = (role && drafts[role.key]) || role?.question_list.map(() => "") || [];
  const answer = (index: number, value: string) => {
    if (!role) return;
    const next = answers.map((current, position) => (position === index ? value : current));
    pending.current = { key: role.key, answers: next };
    setDrafts((current) => ({ ...current, [role.key]: next }));
  };

  const start = (target: ApplyRole) => {
    if (!userId) {
      // Signing in leads straight to the first question of this role.
      openLoginPanel(new URL(writePlace(window.location.href, target.key, 0), window.location.origin).href);
      return;
    }
    const open = firstMissing(drafts[target.key] || [], limits);
    const first = drafts[target.key] ? (open < 0 ? "review" : open) : 0;
    morph(() => { setSelected(target.key); go(target.key, first); });
    window.scrollTo({ top: 0 });
  };

  const finish = () => {
    if (roles) clearDrafts(storage, userId, roles.map((entry) => entry.key));
    pending.current = null;
    setDrafts({});
    window.history.replaceState(null, "", writePlace(window.location.href, "", null));
  };
  const submit = async () => {
    if (!role || sending) return;
    flush();
    setSending(true);
    setProblem(null);
    try {
      const result = await api.submitApplication(role.key, answers);
      if (!result?.application) throw new Error("The answer contains no application.");
      morph(() => { setJustSent(true); setApplication(result.application); setStep(null); });
      finish();
      window.scrollTo({ top: 0 });
    } catch (reason) {
      const code = (reason as { status?: number })?.status;
      if (code === 401) {
        setProblem({ text: t("Deine Anmeldung ist abgelaufen. Dein Entwurf bleibt in diesem Browser.", "Your sign-in has expired. Your draft stays in this browser."), signIn: true });
      } else {
        // An earlier attempt may have arrived although its answer got lost.
        const existing = code === 400 ? null : await refreshOwn().catch(() => null);
        if (existing) { finish(); setStep(null); window.scrollTo({ top: 0 }); }
        else {
          const detail = (reason as { rawDetail?: string })?.rawDetail;
          setProblem({ text: code === 400 && detail
            ? applicationError(detail, language)
            : t("Deine Bewerbung ist nicht angekommen. Dein Entwurf ist sicher, versuch es gleich noch einmal.", "Your application didn’t get through. Your draft is safe, so please try again in a moment.") });
          // The role may have been closed. Without a stored draft the answers only live here.
          if (code === 400 && stored) data.retry();
        }
      }
    } finally {
      setSending(false);
    }
  };
  const withdraw = async (): Promise<string> => {
    try {
      await api.withdrawApplication(userId);
    } catch (reason) {
      const code = (reason as { status?: number })?.status;
      if (code === 401) return t("Deine Anmeldung ist abgelaufen. Lade die Seite neu und melde dich an.", "Your sign-in has expired. Reload the page and sign in.");
      // The team may have decided in the meantime. Then the decision is shown.
      const latest = await refreshOwn().catch(() => null);
      return latest && latest.status !== "open" ? "" : t("Das hat nicht geklappt. Bitte versuche es noch einmal.", "That didn’t work. Please try again.");
    }
    setJustSent(false);
    await refreshOwn().catch(() => { if (application) setApplication({ ...application, status: "withdrawn", updated_at: Math.floor(Date.now() / 1000) }); });
    return "";
  };

  const retry = (text: string) => (
    <div className={styles.failure} role="alert">
      <p>{text}</p>
      <button type="button" className={base.button} onClick={data.retry}><RotateCw size={18} aria-hidden="true" />{t("Erneut versuchen", "Try again")}</button>
    </div>
  );

  let content: ReactNode;
  if (userId && data.ownFailed) content = <><Intro />{retry(t("Deine Bewerbung konnte nicht geladen werden.", "Your application couldn’t be loaded."))}</>;
  else if (userId && application) content = <ApplyStatus application={application} justSent={justSent} onWithdraw={withdraw} />;
  else if (data.rolesFailed && !roles) content = <><Intro />{retry(t("Die Rollen konnten nicht geladen werden.", "The roles couldn’t be loaded."))}</>;
  else if (!ready || !roles) content = <><Intro /><Waiting label={t("Wird geladen", "Loading")} /></>;
  else if (!role) content = <><Intro />{retry(t("Gerade gibt es keine Rollen.", "There are no roles right now."))}</>;
  else if (writing && step !== null) content = (
    <ApplyForm role={role} limits={limits} answers={answers} step={step} stored={stored} sending={sending}
      problem={problem && (
        <div className={styles.problem} role="alert">
          <p>{problem.text}</p>
          {problem.signIn && <button type="button" className={base.button} onClick={() => openLoginPanel()}>{t("Neu anmelden", "Sign in again")}</button>}
        </div>
      )}
      onAnswer={answer} onStep={(next) => go(role.key, next)} onSubmit={submit}
      onLeave={() => { flush(); morph(() => go(role.key, null)); window.scrollTo({ top: 0 }); }} />
  );
  else content = (
    <>
      <Intro />
      <ApplyRoles roles={roles} limits={limits} drafts={drafts} selected={role.key} signedIn={Boolean(userId)}
        notice={role.open ? "" : t("Schau später noch mal vorbei.", "Check back later.")}
        onSelect={(key) => { setSelected(key); window.history.replaceState(null, "", writePlace(window.location.href, key, null)); }} onStart={start} />
    </>
  );

  return (
    <main data-no-translate data-page-layout="application" className={`${base.page} ${styles.page}`} aria-busy={!ready || undefined}>
      <div className={base.container}>{content}</div>
    </main>
  );
}

function Intro() {
  const de = useLanguage().language === "de";
  return (
    <header className={styles.intro}>
      <h1 className={base.title}>{de ? "Komm ins Team" : "Join the team"}</h1>
      <p className={base.lead}>{de
        ? "Such dir eine Rolle aus und beantworte ein paar Fragen. Den Stand deiner Bewerbung siehst du danach hier."
        : "Pick a role and answer a few questions. You can follow your application here afterwards."}</p>
      <ApplySteps stage="role" />
    </header>
  );
}

/** Same outline as the roles, so nothing jumps when they arrive. */
export function Waiting({ label }: { label: string }) {
  return (
    <div className={styles.roles} role="status" data-waiting>
      <span className={base.visuallyHidden}>{label}</span>
      {[0, 1, 2, 3].map((index) => <span key={index} className={`${styles.role} ${base.skeleton}`} data-open={index === 0 || undefined} />)}
    </div>
  );
}
