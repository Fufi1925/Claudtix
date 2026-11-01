"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Clock, Loader2, LogIn, Send, Shield, Sparkles, Video, Wrench, X } from "lucide-react";
import { toast } from "sonner";
import { SiteNav } from "@/components/site-nav";
import { PublicPageArt } from "@/components/public-page-art";
import { openLoginPanel } from "@/lib/login-panel";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { WEBSITE_REDUCED_MOTION_QUERY } from "@/lib/website-motion";
import { applicationDraftKey, applicationError, applicationQuestion, applicationRole } from "@/lib/application-copy";
import { api } from "@/lib/api";
import styles from "./application.module.css";

interface Role { key: string; label: string; short: string; questions: number; question_list: string[]; open: boolean }
const ICONS: Record<string, typeof Shield> = { content: Video, designer: Sparkles, moderator: Shield, tester: Wrench };
const STATES = {
  open: { icon: Clock, de: "In Prüfung", en: "Under review", text: ["Deine Bewerbung liegt beim Team. Wir melden uns per Discord-Direktnachricht, sobald eine Entscheidung vorliegt.", "Your application is with the team. We will contact you by Discord direct message once a decision has been made."] },
  accepted: { icon: CheckCircle2, de: "Angenommen", en: "Accepted", text: ["Willkommen im Team! Deine Rolle wird auf dem zugehörigen Discord-Server vergeben.", "Welcome to the team! Your role is assigned on the relevant Discord server."] },
  denied: { icon: X, de: "Abgelehnt", en: "Not accepted", text: ["Diesmal hat es nicht gereicht. Das Team kann deine Bewerbung für einen neuen Versuch freigeben.", "It did not work out this time. The team can reopen your application so you can try again."] },
  withdrawn: { icon: X, de: "Zurückgezogen", en: "Withdrawn", text: ["Du hast deine Bewerbung zurückgezogen. Für einen neuen Versuch kannst du dich beim Team melden.", "You have withdrawn your application. Contact the team if you would like to try again."] },
};

export default function ApplyPage() {
  return <Suspense fallback={<main className="public-container" aria-busy="true"><Loader2 className="my-16 animate-spin" aria-label="Loading" /></main>}><Application /></Suspense>;
}

function Application() {
  const { language } = useLanguage();
  const t = (de: string, en: string) => language === "de" ? de : en;
  const { data: session, status } = useSession();
  const uid = session?.user?.id || "";
  const params = useSearchParams();
  const [roles, setRoles] = useState<Role[]>([]);
  const [limits, setLimits] = useState({ min: 10, max: 2000 });
  const [loading, setLoading] = useState(true), [revision, setRevision] = useState(0), [error, setError] = useState("");
  const [mine, setMine] = useState<any>(null), [loadedUser, setLoadedUser] = useState("");
  const [selected, setSelected] = useState<Role | null>(null), [answers, setAnswers] = useState<string[]>([]);
  const [busy, setBusy] = useState(false), [validated, setValidated] = useState(false), [current, setCurrent] = useState(0);
  const [draftState, setDraftState] = useState<"pending" | "saved" | "unavailable">("pending");
  const initialRole = useRef("");
  const fields = useRef<Array<HTMLTextAreaElement | null>>([]);

  useEffect(() => {
    let active = true; setLoading(true); setError("");
    api.getApplyRoles().then(data => {
      if (!active) return;
      setRoles(Array.isArray(data?.roles) ? data.roles : []);
      setLimits({ min: data?.min_answer ?? 10, max: data?.max_answer ?? 2000 });
    }).catch(() => { if (active) setError("roles"); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [revision]);

  useEffect(() => {
    let active = true;
    setMine(null); setSelected(null); setAnswers([]); setLoadedUser("");
    if (!uid) return;
    api.getMyApplication(uid).then(data => {
      if (active) { setMine(data?.application || null); setLoadedUser(uid); }
    }).catch(() => { if (active) setError("application"); });
    return () => { active = false; };
  }, [uid, revision]);

  const choose = useCallback((role: Role) => {
    if (!uid) { openLoginPanel(); return; }
    let draft: string[] = new Array(role.question_list.length).fill("");
    try {
      const saved = JSON.parse(localStorage.getItem(applicationDraftKey(uid, role.key)) || "null");
      if (Array.isArray(saved) && saved.length === draft.length) draft = saved.map(value => typeof value === "string" ? value : "");
    } catch { /* A broken draft never prevents a new application. */ }
    setDraftState("pending"); setSelected(role); setAnswers(draft); setCurrent(0); setValidated(false);
  }, [uid]);

  useEffect(() => {
    const key = params.get("rolle");
    if (!uid || loadedUser !== uid || selected || mine || !key) return;
    const role = roles.find(value => value.key === key && value.open);
    if (role && initialRole.current !== `${uid}:${key}`) { initialRole.current = `${uid}:${key}`; choose(role); }
  }, [params, uid, loadedUser, selected, mine, roles, choose]);

  useEffect(() => {
    if (!uid || !selected) return;
    const timer = setTimeout(() => {
      try { localStorage.setItem(applicationDraftKey(uid, selected.key), JSON.stringify(answers)); setDraftState("saved"); } catch { setDraftState("unavailable"); }
    }, 450);
    return () => clearTimeout(timer);
  }, [uid, selected, answers]);

  const count = answers.filter(value => value.trim().length >= limits.min).length;
  const complete = Boolean(selected && answers.length === selected.question_list.length && count === selected.question_list.length);
  const jump = (index: number) => {
    setCurrent(index);
    fields.current[index]?.focus({ preventScroll: true });
    fields.current[index]?.scrollIntoView({ behavior: matchMedia(WEBSITE_REDUCED_MOTION_QUERY).matches ? "instant" : "smooth", block: "center" });
  };
  const submit = async () => {
    if (!selected || !uid || busy) return;
    if (!complete) {
      setValidated(true);
      const index = answers.findIndex(value => value.trim().length < limits.min);
      if (index >= 0) { jump(index); toast.error(t("Bitte beantworte Frage " + (index + 1) + ".", "Please answer question " + (index + 1) + ".")); }
      return;
    }
    setBusy(true);
    try {
      const result = await api.submitApplication(selected.key, answers);
      try { localStorage.removeItem(applicationDraftKey(uid, selected.key)); } catch {}
      setMine(result?.application || null); setSelected(null); setAnswers([]);
      toast.success(t("Bewerbung abgeschickt.", "Application submitted."));
    } catch (reason: any) {
      if (reason?.status === 409) {
        try {
          const result = await api.getMyApplication(uid);
          if (result?.application) { setMine(result.application); setSelected(null); return; }
        } catch {}
      }
      toast.error(applicationError(reason?.message || t("Das hat nicht geklappt.", "Your application could not be submitted."), language));
    } finally { setBusy(false); }
  };
  const withdraw = async () => {
    if (!uid || busy) return;
    setBusy(true);
    try {
      await api.withdrawApplication(uid);
      const result = await api.getMyApplication(uid); setMine(result?.application || null);
      toast.success(t("Bewerbung zurückgezogen.", "Application withdrawn."));
    } catch (reason: any) { toast.error(applicationError(reason?.message || t("Bitte erneut versuchen.", "Please try again."), language)); }
    finally { setBusy(false); }
  };
  const state = STATES[(mine?.status || "open") as keyof typeof STATES] || STATES.open;
  const StateIcon = state.icon;
  const roleCopy = selected ? applicationRole(selected, language) : null;

  return <div data-no-translate data-page-layout="application" className={styles.page}><SiteNav />
    <main className="public-container">
      <header className={styles.hero}>
        <div><Link className={styles.back} href="/team"><ArrowLeft size={14} />{t("Unser Team", "Our team")}</Link>
          <p className="public-eyebrow">{t("DEIN NÄCHSTES KAPITEL", "YOUR NEXT CHAPTER")}</p>
          <h1 className="public-title">{t("Deine Perspektive.", "Your perspective.")}<br /><span>{t("Unser nächster Schritt.", "Our next step.")}</span></h1>
          <p className="public-description">{t("Du möchtest mitgestalten? Finde deine Rolle und erzähl uns, was dich ausmacht. Deine Antworten zählen — nicht die perfekte Formulierung.", "Want to help shape what comes next? Find your role and tell us what makes you, you. Your answers matter more than perfect wording.")}</p>
          <div className={styles.steps} aria-label={t("Bewerbungsablauf", "Application process")}>{[t("Rolle finden", "Find your role"), t("Von dir erzählen", "Tell your story"), t("Antwort erhalten", "Hear from us")].map((text, i) => <span key={i}><b>0{i + 1}</b>{text}</span>)}</div>
        </div><PublicPageArt kind="application" />
      </header>

      {error && <div className={styles.notice} role="alert"><p>{t(error === "roles" ? "Die Rollen konnten nicht geladen werden." : "Deine Bewerbung konnte nicht geladen werden.", error === "roles" ? "Roles could not be loaded." : "Your application could not be loaded.")}</p><button className="public-action" onClick={() => setRevision(value => value + 1)}>{t("Erneut versuchen", "Try again")}</button></div>}

      {status === "loading" || (uid && loadedUser !== uid && !error) ? <div className={styles.loading} role="status"><Loader2 className="animate-spin" size={20} />{t("Dein Bereich wird geladen …", "Loading your application space …")}</div> : null}

      {!uid && status !== "loading" && <section className={styles.login} data-public-reveal><div><LogIn size={25} /><h2>{t("Dein Discord-Konto. Deine Bewerbung.", "Your Discord account. Your application.")}</h2><p>{t("Melde dich an, um deine Antworten zu speichern und deinen Bewerbungsstand hier zu verfolgen. Eine Bewerbung pro Person.", "Sign in to save your answers and track your application here. One application per person.")}</p></div><button className="public-action public-action-primary" onClick={() => openLoginPanel()}>{t("Mit Discord anmelden", "Sign in with Discord")}<ArrowRight size={16} /></button></section>}

      {!mine && !selected && (!uid || loadedUser === uid) && <section className={styles.roles} aria-label={t("Offene Rollen", "Available roles")}>
        <div className="public-chapter-label"><span>01 / {t("Finde deinen Platz", "Find your place")}</span><span>{t("Vier Perspektiven", "Four perspectives")}</span></div>
        {loading ? <Loader2 className="animate-spin" aria-label={t("Rollen werden geladen", "Loading roles")} /> : <div className={styles.roleGrid}>{roles.map((role, index) => {
          const Icon = ICONS[role.key] || Sparkles, copy = applicationRole(role, language);
          return <button data-public-reveal key={role.key} className={styles.role} onClick={() => choose(role)} disabled={!role.open}>
            <span className={styles.roleTop}><Icon size={24} strokeWidth={1.25} /><span>0{index + 1}</span></span><h2>{copy.label}</h2><p>{copy.short}</p>
            <span className={styles.roleBottom}>{role.open ? role.questions + t(" Fragen", " questions") : t("Derzeit geschlossen", "Currently closed")}<ArrowRight size={17} /></span>
          </button>;
        })}</div>}
      </section>}

      {uid && loadedUser === uid && mine && <section className={styles.review}>
        <aside className={styles.summary}><p className="public-eyebrow">{t("DEINE BEWERBUNG", "YOUR APPLICATION")}</p><strong className={styles.ticket}>{mine.ticket}</strong><span className={styles.status} data-status={mine.status}><StateIcon size={15} />{language === "de" ? state.de : state.en}</span>
          <dl><div><dt>{t("Rolle", "Role")}</dt><dd>{mine.role_label}</dd></div><div><dt>{t("Eingereicht", "Submitted")}</dt><dd>{new Date(mine.created_at * 1000).toLocaleDateString(language === "de" ? "de-DE" : "en-GB")}</dd></div>{mine.decided_at > 0 && <div><dt>{t("Entschieden", "Decision")}</dt><dd>{new Date(mine.decided_at * 1000).toLocaleDateString(language === "de" ? "de-DE" : "en-GB")}</dd></div>}</dl>
          {mine.status === "open" && <button disabled={busy} onClick={withdraw} className="public-action">{t("Bewerbung zurückziehen", "Withdraw application")}</button>}
        </aside>
        <div><article className={styles.result}><StateIcon size={30} strokeWidth={1.2} /><h2>{language === "de" ? state.de : state.en}</h2><p>{state.text[language === "de" ? 0 : 1]}</p>{mine.reason && <div className={styles.reason}><h3>{t("Rückmeldung des Teams", "Feedback from the team")}</h3><p>{mine.reason}</p></div>}</article>
          <div className="public-chapter-label mt-8"><span>{t("Deine Antworten", "Your answers")}</span><span>{t("Nur für dich und unser Team", "For you and our team")}</span></div>
          {(mine.questions || []).map((question: string, index: number) => <article className={styles.question} key={index}><h3><span>{String(index + 1).padStart(2, "0")}</span>{applicationQuestion(question, language)}</h3><p className={styles.savedAnswer}>{mine.answers?.[index] || "—"}</p></article>)}
        </div>
      </section>}

      {uid && selected && !mine && <section className={styles.editor}>
        <aside className={styles.progress}>
          <div className={styles.progressHead}><span className={styles.progressRing} style={{ "--completion": (selected.question_list.length ? count / selected.question_list.length * 100 : 0) + "%" } as React.CSSProperties}><span>{count}<small>/{selected.question_list.length}</small></span></span><div><p>{t("BEWERBUNG ALS", "APPLYING AS")}</p><h2>{roleCopy?.label}</h2></div></div>
          <p className={styles.autosave}>{draftState === "saved" && <Check size={13} />}{draftState === "saved" ? t("Entwurf auf diesem Gerät gespeichert", "Draft saved on this device") : draftState === "unavailable" ? t("Entwurf kann auf diesem Gerät nicht gespeichert werden", "Draft cannot be saved on this device") : t("Entwurf wird gespeichert …", "Saving draft …")}</p>
          <nav className={styles.questionIndex} aria-label={t("Fragenübersicht", "Question navigation")}>{selected.question_list.map((question, index) => <button type="button" key={index} onClick={() => jump(index)} aria-current={index === current ? "step" : undefined}><span>{(answers[index] || "").trim().length >= limits.min ? <Check size={13} /> : String(index + 1).padStart(2, "0")}</span><span>{applicationQuestion(question, language)}</span></button>)}</nav>
          <button className={styles.changeRole} onClick={() => { try { localStorage.setItem(applicationDraftKey(uid, selected.key), JSON.stringify(answers)); } catch {} setSelected(null); const url = new URL(location.href); url.searchParams.delete("rolle"); history.replaceState(history.state, "", url); }}>{t("Andere Rolle wählen", "Choose another role")}</button>
        </aside>
        <div><div className="public-chapter-label"><span>02 / {t("Erzähl uns von dir", "Tell us your story")}</span><span>{count} / {selected.question_list.length}</span></div>
          {selected.question_list.map((question, index) => {
            const value = answers[index] || "", enough = value.trim().length >= limits.min, missing = validated && !enough;
            return <article key={index} className={styles.question} id={"application-question-" + index} data-missing={missing}>
              <label htmlFor={"answer-" + index}><span className={styles.number}>{enough ? <Check size={15} /> : String(index + 1).padStart(2, "0")}</span><span>{applicationQuestion(question, language)}</span></label>
              <textarea id={"answer-" + index} ref={element => { fields.current[index] = element; }} rows={4} value={value} maxLength={limits.max} aria-invalid={missing} aria-describedby={"answer-hint-" + index} placeholder={t("Deine Antwort …", "Your answer …")} onFocus={() => setCurrent(index)} onChange={event => { setDraftState("pending"); setAnswers(values => values.map((answer, i) => i === index ? event.target.value : answer)); }} />
              <div id={"answer-hint-" + index} className={styles.answerHint}><span>{enough ? t("Sieht gut aus", "Looking good") : t("Noch mindestens ", "At least ") + Math.max(0, limits.min - value.trim().length) + t(" Zeichen", " more characters")}</span><span>{value.length} / {limits.max}</span></div>
            </article>;
          })}
          <div className={styles.submit}><p>{complete ? t("Alles bereit. Nach dem Abschicken findest du deinen Stand hier.", "All set. After submitting, you can track your application here.") : t("Nimm dir Zeit. Wir freuen uns darauf, dich kennenzulernen.", "Take your time. We look forward to getting to know you.")}</p><button disabled={busy} onClick={submit} className="public-action public-action-primary">{busy ? <Loader2 className="animate-spin" size={16} /> : <Send size={16} />}{t("Bewerbung abschicken", "Submit application")}</button></div>
        </div>
      </section>}
    </main>
  </div>;
}
