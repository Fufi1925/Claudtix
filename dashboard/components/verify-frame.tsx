"use client";

import Link from "next/link";
import { ArrowRight, Check, ShieldCheck, ShieldX, ShieldAlert, Fingerprint } from "lucide-react";
import { BRAND_LOGO } from "@/lib/brand";

type Props = {
  language: "de" | "en";
  change: (language: "de" | "en") => void;
  state: "check" | "success" | "denied" | "error";
  title: string;
  description: string;
  children: React.ReactNode;
};

export function VerifyFrame({ language, change, state, title, description, children }: Props) {
  const de = language === "de";
  const Icon = { check: Fingerprint, success: ShieldCheck, denied: ShieldX, error: ShieldAlert }[state];
  const steps = de ? ["Discord", "Sicherheit", "Zugang"] : ["Discord", "Security", "Access"];
  return <main className="vx" data-no-translate data-state={state} lang={language}>
    <div className="vx-body">
      <header className="vx-top">
        <Link href="/"><img src={BRAND_LOGO} width="32" height="32" alt="" />CloudTIX</Link>
        <div role="group" aria-label={de ? "Sprache" : "Language"}>
          {(["de","en"] as const).map(lang => <button key={lang} type="button" lang={lang}
            aria-label={lang === "de" ? "Deutsch" : "English"} aria-pressed={lang === language}
            onClick={() => { if (lang !== language) change(lang); }}>{lang.toUpperCase()}</button>)}
        </div>
      </header>
      <section className="vx-card" aria-labelledby="vx-title">
        <div className="vx-hero">
          <div className="vx-emblem" aria-hidden="true"><Icon size={38} strokeWidth={1.6}/></div>
          {state === "check" ? <ol aria-label={de ? "Fortschritt" : "Progress"}>
            {steps.map((step,i) => <li key={step} aria-current={i===1 ? "step" : undefined}>
              {i === 0 ? <Check size={16}/> : <span>{i+1}</span>}{step}
              {i<2 && <ArrowRight size={12} aria-hidden="true"/>}
            </li>)}
          </ol> : <small>{de ? "Discord-Verifizierung" : "Discord verification"}</small>}
          <h1 id="vx-title">{title}</h1>
          <p>{description}</p>
        </div>
        {children}
      </section>
    </div>
  </main>;
}
