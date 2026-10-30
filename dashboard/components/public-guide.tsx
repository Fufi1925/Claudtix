"use client";
import Link from "next/link";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { publicCopy, type PublicGuide as Guide } from "@/lib/public-site-content";

export function PublicGuide({ guide }: { guide: Guide }) {
  const { language } = useLanguage();
  return <div data-no-translate className="space-y-5 text-[15px] leading-relaxed text-slate-400">
    <p>{publicCopy(guide.summary, language)}</p>
    <ol className="list-decimal space-y-3 pl-5">
      {guide.steps.map((step, i) => <li key={i}>{publicCopy(step, language)}</li>)}
    </ol>
    <p className="rounded-xl border border-slate-700 bg-white/[0.025] p-4">{publicCopy(guide.note, language)}</p>
    <div className="flex flex-wrap gap-4 text-sm">
      <Link href="/dashboard/guilds" className="text-indigo-300 underline underline-offset-4">{language === "de" ? "Server auswählen" : "Choose a server"}</Link>
      {guide.id === "premium" && <Link href="/premium" className="text-indigo-300 underline underline-offset-4">{language === "de" ? "Premium-Angebote" : "Premium offers"}</Link>}
      {guide.id === "cloudy" && <Link href="/konto" className="text-indigo-300 underline underline-offset-4">{language === "de" ? "Cloudy im Konto einstellen" : "Cloudy account settings"}</Link>}
    </div>
  </div>;
}
