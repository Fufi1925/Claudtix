"use client";

import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from "react";
import { Language, translations, TranslationKey } from "./translations";
import { translateDashboardDom } from "./dom-translations";
import { startDomTranslations } from "./dom-observer";
import { validLanguage } from "./browser-language";
import { notifyLocaleChange } from "./locale";

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: TranslationKey) => string;
}

const LanguageContext = createContext<LanguageContextType>({
  language: "en",
  setLanguage: () => {},
  t: (key: TranslationKey) => key,
});

export function LanguageProvider({ children, initialLanguage = "en" }: { children: ReactNode; initialLanguage?: Language }) {
  const [language, setLanguageState] = useState<Language>(initialLanguage);

  useEffect(() => {
    // Explicit links (including the signed OAuth result) take priority. The
    // cookie also lets server-rendered pages start in the selected language.
    const requested = validLanguage(new URLSearchParams(window.location.search).get("lang"));
    let saved: Language | null = null;
    try { saved = validLanguage(localStorage.getItem("language")); } catch {}
    const selected = requested || saved || initialLanguage;
    setLanguageState(selected);
    document.documentElement.lang = selected;
    notifyLocaleChange();
    document.cookie = `website-language=${selected}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
    try { localStorage.setItem("language", selected); } catch {}
  }, [initialLanguage]);

  useEffect(() => {
    document.documentElement.lang = language;
    notifyLocaleChange();
    return startDomTranslations(language, translateDashboardDom);
  }, [language]);

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    const url = new URL(window.location.href);
    if (url.searchParams.has("lang")) {
      url.searchParams.set("lang", lang);
      window.history.replaceState(window.history.state, "", url);
    }
    try { localStorage.setItem("language", lang); } catch {}
    document.cookie = `website-language=${lang}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
    document.documentElement.lang = lang;
    notifyLocaleChange();
    translateDashboardDom(lang);
  }, []);

  const t = (key: TranslationKey): string => {
    return translations[language][key] || translations.en[key] || key;
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
