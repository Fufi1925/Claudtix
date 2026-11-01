"use client";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { publicTeamCopy } from "@/lib/public-team-copy";
import { applicationRole } from "@/lib/application-copy";

export function PublicCopy({ de, en }: { de: string; en: string }) {
  const { language } = useLanguage();
  return <span data-no-translate>{language === "de" ? de : en}</span>;
}
export function TeamRoleDetails({ role }: { role: { key: string; label: string; short: string; questions: number } }) {
  const { language } = useLanguage();
  const copy = applicationRole(role, language);
  return <span className="min-w-0 flex-1" data-no-translate><span className="block text-base font-semibold text-white">{copy.label} ↗</span><span className="mt-2 block text-sm leading-6 text-zinc-400">{copy.short}</span><span className="mt-3 block text-xs text-zinc-600">{role.questions} {language === "de" ? role.questions === 1 ? "Frage" : "Fragen" : role.questions === 1 ? "question" : "questions"}</span></span>;
}

export function PublicTeamText({ value }: { value: string }) {
  const { language } = useLanguage();
  return <span data-no-translate>{publicTeamCopy(value, language)}</span>;
}
