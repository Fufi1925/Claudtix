"use client";

import { ArrowUpRight, BookOpen, Check, Command, Crown, FileText, ShieldCheck, Users } from "lucide-react";
import { publicTeamCopy } from "@/lib/public-team-copy";
import { useLanguage } from "@/lib/i18n/LanguageContext";

export function PublicPageHeading({ kind, title, subtitle }: { kind: "team" | "profile" | "privacy" | "terms" | "imprint"; title: string; subtitle?: string }) {
  const { language } = useLanguage();
  const de = language === "de";
  const copy = {
    team: [de ? "DIE MENSCHEN HINTER CLOUDTIX" : "THE PEOPLE BEHIND CLOUDTIX", de ? "Ein kleines Team." : "A small team.", de ? "Viele Möglichkeiten." : "A lot of possibility.", de ? "Wir entwickeln, gestalten und helfen weiter. Lerne die Menschen hinter CloudTIX kennen — und finde deinen Platz im Team." : "We build, create and help out. Meet the people behind CloudTIX — and find your place on the team."],
    profile: [de ? "CLOUDTIX / TEAMPROFIL" : "CLOUDTIX / TEAM PROFILE", title, "", publicTeamCopy(subtitle || "", language)],
    imprint: [de ? "KLARE INFORMATIONEN. DIREKTER KONTAKT." : "CLEAR INFORMATION. DIRECT CONTACT.", de ? "Impressum." : "Legal notice.", de ? "Wir sind erreichbar." : "Let's get in touch.", de ? "Die Angaben zu diesem Angebot und der direkte Weg zu den Menschen dahinter." : "The details behind this service, and a direct line to the people who run it."],
    privacy: [de ? "DEINE DATEN. KLARE ANTWORTEN." : "YOUR DATA. CLEAR ANSWERS.", de ? "Deine Privatsphäre." : "Your privacy.", de ? "Transparent erklärt." : "Clearly explained.", de ? "Was wir speichern, wofür wir es brauchen und wie du die Kontrolle behältst. Hier steht es im Detail." : "What we store, why we need it and how you stay in control. Here are the details."],
    terms: [de ? "EINE GEMEINSAME GRUNDLAGE" : "OUR SHARED GROUND RULES", de ? "Klar geregelt." : "Clear terms.", de ? "Fair miteinander." : "Fair for everyone.", de ? "Die Grundlage für deine Nutzung von CloudTIX — von kostenlosen Funktionen bis zu optionalen Premium-Prämien." : "The ground rules for using CloudTIX — from free features to optional Premium rewards."],
  }[kind];
  return <div data-no-translate><p className="public-eyebrow">{copy[0]}</p><h1 className="public-title">{copy[1]}{copy[2] && <><br /><span>{copy[2]}</span></>}</h1><p className="public-description">{copy[3]}</p></div>;
}

/** Each illustration describes its page, using the homepage's quiet geometry. */
export function PublicPageArt({ kind }: { kind: "docs" | "commands" | "premium" | "team" | "application" | "privacy" | "terms" }) {
  const { language } = useLanguage();
  const t = (de: string, en: string) => language === "de" ? de : en;
  return <div className={`public-art public-art-${kind}`} aria-hidden="true" data-public-reveal="drift">
    <div className="public-art-orbit" />
    {kind === "docs" ? <><div className="public-art-book"><BookOpen size={34} strokeWidth={1} /><span>CloudTIX / {t("Handbuch", "Field guide")}</span><strong>{t("Alles beginnt", "Start with")}<br />{t("mit einem Schritt.", "one good step.")}</strong><i /><i /><i /></div><span className="public-art-note">01 — {t("Einrichten & entdecken", "Set up & explore")}<ArrowUpRight size={15} /></span></>
      : kind === "commands" ? <div className="public-art-terminal"><div><i /><i /><i /><span>cloudtix / commands</span></div><p><span>❯</span> help</p><p className="public-art-dim">{t("Dein nächster Befehl.", "Your next command.")}</p><p><span>❯</span> <b className="public-art-caret" /></p><Command size={42} strokeWidth={1} /></div>
      : kind === "premium" ? <>{[1, 2, 3].map(n => <div key={n} className="public-art-pass"><Crown size={21} strokeWidth={1.25} /><span>CloudTIX Premium</span><strong>0{n}</strong><small>{t("Dein Serverplatz", "Your server slot")}</small></div>)}</>
      : kind === "team" ? <><div className="public-art-core"><Users size={40} strokeWidth={1} /><span>{t("Gemeinsam weiter.", "Better together.")}</span></div>{[t("Entwickeln", "Build"), t("Gestalten", "Create"), t("Unterstützen", "Support")].map((word, i) => <span className={`public-art-person public-art-person-${i}`} key={i}><span>0{i + 1}</span>{word}</span>)}</>
      : kind === "application" ? <div className="public-art-formcard"><FileText size={26} strokeWidth={1.2} /><span>{t("DEIN NÄCHSTES KAPITEL", "YOUR NEXT CHAPTER")}</span>{[t("Deine Rolle", "Your role"), t("Deine Perspektive", "Your perspective"), t("Unser nächster Schritt", "Our next step")].map((text, i) => <p key={i}><span>{i === 0 ? <Check size={13} /> : `0${i + 1}`}</span>{text}</p>)}</div>
      : <div className="public-art-document">{kind === "privacy" ? <ShieldCheck size={48} strokeWidth={1} /> : <FileText size={48} strokeWidth={1} />}<span>CloudTIX / {kind === "privacy" ? t("Datenschutz", "Privacy") : t("Bedingungen", "Terms")}</span><i /><i /><i /></div>}
  </div>;
}
