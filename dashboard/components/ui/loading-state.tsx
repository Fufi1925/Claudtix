"use client";

import { useLanguage } from "@/lib/i18n/LanguageContext";
import { Loader2 } from "lucide-react";

export function LoadingState({ section = "page" }: { section?: "page" | "dashboard" | "server" }) {
  const { language } = useLanguage();
  const en = language === "en";
  const label = section === "server" ? (en ? "Loading server settings …" : "Server-Einstellungen werden geladen …")
    : section === "dashboard" ? (en ? "Loading your dashboard …" : "Dein Dashboard wird geladen …")
    : (en ? "Loading page …" : "Seite wird geladen …");
  return <div className="ct-loading" aria-busy="true" data-no-translate>
    <p role="status" className="ct-loading-label"><Loader2 size={18} className="animate-spin" aria-hidden="true" />{label}</p>
    <div aria-hidden="true">
      <div className="ct-skeleton ct-loading-heading" />
      <div className="ct-skeleton ct-loading-description" />
      <div className="ct-loading-grid">{[0, 1, 2, 3].map(i => <div key={i} className="ct-loading-panel"><div className="ct-skeleton" /><div className="ct-skeleton" /></div>)}</div>
      <div className="ct-loading-content"><div className="ct-loading-panel" /><div className="ct-loading-panel" /></div>
    </div>
  </div>;
}
