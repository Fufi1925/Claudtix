import type { LegalLanguage } from "./types";

export const LEGAL_OVERVIEW_PATH = "/legal";
/** Also tells global dialogs and the roaming Cloudy to stay out of the way. */
export const LEGAL_PATHS = [LEGAL_OVERVIEW_PATH, "/imprint", "/privacy", "/terms", "/cookies"];
export const isLegalPath = (pathname: string) => LEGAL_PATHS.includes(pathname.replace(/\/$/, ""));

/** German pages have their own address. Keep the language when moving between documents. */
export function legalHref(path: string, language: LegalLanguage, hash = ""): string {
  return `${path}${language === "de" ? "?lang=de" : ""}${hash ? `#${hash}` : ""}`;
}
