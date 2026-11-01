import catalog from "./application-copy.json";
import type { Language } from "./i18n/translations";
import { translateWebsiteText } from "./i18n/dom-translations";

const normalize = (value: string) => value.normalize("NFC").toLowerCase()
  .replace(/ä/g,"ae").replace(/ö/g,"oe").replace(/ü/g,"ue").replace(/ß/g,"ss")
  .replace(/[–—]/g,"-").replace(/\s+/g," ").trim();
const questions = new Map(Object.values(catalog).flatMap(role => role.questions.map(q => [normalize(q.de),q.en] as const)));

/** Render translated labels; never change question order or submitted answers. */
export function applicationQuestion(value: string, language: Language) {
  return language === "en" ? questions.get(normalize(value)) || translateWebsiteText(value, language) : value;
}
export function applicationRole(role: { key: string; label: string; short?: string }, language: Language) {
  const copy = catalog[role.key as keyof typeof catalog];
  return { label: role.label, short: language === "en" && copy && normalize(role.short || "") === normalize(copy.short.de) ? copy.short.en : role.short || "" };
}
export function applicationDraftKey(userId: string, role: string) {
  return `cloudtix-application:${encodeURIComponent(userId)}:${encodeURIComponent(role)}`;
}
export function applicationError(value: string, language: Language) {
  if (language !== "en") return value;
  const errors: Record<string,string> = {
    "Diese Rolle gibt es nicht.": "This role does not exist.",
    "Für diese Rolle nehmen wir gerade niemanden auf.": "Applications for this role are currently closed.",
    "Nicht angemeldet.": "Please sign in with Discord.",
  };
  return errors[value] || translateWebsiteText(value, language);
}
