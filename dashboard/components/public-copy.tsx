"use client";
import { useLanguage } from "@/lib/i18n/LanguageContext";

export function PublicCopy({ de, en }: { de: string; en: string }) {
  const { language } = useLanguage();
  return <span data-no-translate>{language === "de" ? de : en}</span>;
}
