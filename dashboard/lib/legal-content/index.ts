import { cookies } from "./cookies";
import { imprint } from "./imprint";
import { privacy } from "./privacy";
import { terms } from "./terms";
import type { LegalLanguage, LegalSlug } from "./types";

/** Order used in every navigation. */
export const LEGAL_DOCUMENTS = [imprint, privacy, terms, cookies];

export function legalDocument(slug: LegalSlug) {
  return LEGAL_DOCUMENTS.find((entry) => entry.slug === slug)!;
}

/** Fixed to UTC, so server and browser always print the same day. */
export function legalDate(iso: string, language: LegalLanguage): string {
  return new Intl.DateTimeFormat(language === "de" ? "de-DE" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(`${iso}T00:00:00Z`));
}
