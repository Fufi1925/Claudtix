/** German first, English second. Inline markup: **bold**, `code`, [label](href). */
export type Text = readonly [de: string, en: string];
export type LegalLanguage = "de" | "en";
export type LegalSlug = "imprint" | "privacy" | "terms" | "cookies";

export type LegalBlock =
  | { type: "text"; text: Text }
  | { type: "list"; items: Text[] }
  | { type: "steps"; items: Text[] }
  | { type: "facts"; rows: { label: Text; value: Text }[] }
  | { type: "table"; caption: Text; head: Text[]; rows: Text[][] }
  | { type: "note"; text: Text }
  | { type: "quote"; text: Text }
  | { type: "storage"; kind: "cookies" | "browser" };

export type LegalSection = {
  id: string;
  title: Text;
  blocks: LegalBlock[];
  /** Anchors from earlier versions of the page. Shared links keep working. */
  aliases?: string[];
};

export type LegalRevision = { version: string; date: string; summary: Text };

export type LegalDocument = {
  slug: LegalSlug;
  path: string;
  name: Text;
  headline: Text;
  intro: Text;
  /** One line for the overview of all documents. */
  about: Text;
  cloudy: Text;
  /** Newest first. The first entry is the version in force. */
  revisions: LegalRevision[];
  sections: LegalSection[];
};

export const pick = (text: Text, language: LegalLanguage) => text[language === "de" ? 0 : 1];
export const p = (de: string, en: string): LegalBlock => ({ type: "text", text: [de, en] });
export const note = (de: string, en: string): LegalBlock => ({ type: "note", text: [de, en] });
export const ul = (...items: Text[]): LegalBlock => ({ type: "list", items });
export const steps = (...items: Text[]): LegalBlock => ({ type: "steps", items });

/** Removes the inline markup, for search and fingerprints. */
export function plainText(text: string): string {
  return text.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/\*\*|`/g, "");
}
