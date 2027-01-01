"use client";

import { ArrowUpRight, BookOpen, Command, Crown } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageContext";

/** Each illustration describes its page, using the homepage's quiet geometry. */
export function PublicPageArt({ kind }: { kind: "docs" | "commands" | "premium" }) {
  const { language } = useLanguage();
  const t = (de: string, en: string) => language === "de" ? de : en;
  return <div className={`public-art public-art-${kind}`} aria-hidden="true" data-public-reveal="drift">
    <div className="public-art-orbit" />
    {kind === "docs" ? <><div className="public-art-book"><BookOpen size={34} strokeWidth={1} /><span>CloudTIX / {t("Handbuch", "Field guide")}</span><strong>{t("Alles beginnt", "Start with")}<br />{t("mit einem Schritt.", "one good step.")}</strong><i /><i /><i /></div><span className="public-art-note">01 — {t("Einrichten & entdecken", "Set up & explore")}<ArrowUpRight size={15} /></span></>
      : kind === "commands" ? <div className="public-art-terminal"><div><i /><i /><i /><span>cloudtix / commands</span></div><p><span>❯</span> help</p><p className="public-art-dim">{t("Dein nächster Befehl.", "Your next command.")}</p><p><span>❯</span> <b className="public-art-caret" /></p><Command size={42} strokeWidth={1} /></div>
      : <>{[1, 2, 3].map(n => <div key={n} className="public-art-pass"><Crown size={21} strokeWidth={1.25} /><span>CloudTIX Premium</span><strong>0{n}</strong><small>{t("Dein Serverplatz", "Your server slot")}</small></div>)}</>}
  </div>;
}
