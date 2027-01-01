import catalog from "./application-copy.json";
import type { Language } from "./i18n/translations";
import { translateWebsiteText } from "./i18n/dom-translations";

const normalize = (value: string) => value.normalize("NFC").toLowerCase()
  .replace(/ä/g,"ae").replace(/ö/g,"oe").replace(/ü/g,"ue").replace(/ß/g,"ss")
  .replace(/[–—]/g,"-").replace(/\s+/g," ").trim();
const questions = new Map(Object.values(catalog).flatMap(role => role.questions.map(q => [normalize(q.de), q] as const)));

/** Render proper spelling in both languages; never change question order or submitted answers. */
export function applicationQuestion(value: string, language: Language) {
  const known = questions.get(normalize(value));
  return known ? known[language] : language === "en" ? translateWebsiteText(value, language) : value;
}
export function applicationRole(role: { key: string; label: string; short?: string }, language: Language) {
  const copy = catalog[role.key as keyof typeof catalog];
  const known = copy && normalize(role.short || "") === normalize(copy.short.de);
  return { label: role.label, short: known ? copy.short[language] : role.short || "" };
}
export function applicationError(value: string, language: Language) {
  if (language !== "en") return value;
  const errors: Record<string,string> = {
    "Diese Rolle gibt es nicht.": "This role does not exist.",
    "Für diese Rolle nehmen wir gerade niemanden auf.": "Applications for this role are currently closed.",
    "Nicht angemeldet.": "Please sign in with Discord.",
    "Da ist keine offene Bewerbung.": "There is no open application.",
  };
  const short = /^Frage (\d+) ist zu kurz — bitte mindestens (\d+) Zeichen\.$/.exec(value);
  if (short) return `The answer to question ${short[1]} is too short. Please write at least ${short[2]} characters.`;
  return errors[value] || translateWebsiteText(value, language);
}
