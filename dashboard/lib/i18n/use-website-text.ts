"use client";

import { useCallback } from "react";
import { useLanguage } from "./LanguageContext";
import { translateWebsiteText } from "./dom-translations";

/** Render legacy phrases through React, including live API diagnostics. */
export function useWebsiteText() {
  const { language } = useLanguage();
  return useCallback((text: string) => translateWebsiteText(text, language), [language]);
}
