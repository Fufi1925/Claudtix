export type Language = "de" | "en";

/** Nur Beschriftungen mit festem Schlüssel. Alles andere steht in locales/. */
export const translations = {
  de: { automod: "AutoMod", tickets: "Tickets", language: "Sprache" },
  en: { automod: "AutoMod", tickets: "Tickets", language: "Language" },
};

export type TranslationKey = keyof typeof translations.de;

export function t(lang: Language, key: TranslationKey): string {
  return translations[lang][key] || translations.en[key];
}
