import { BROWSER_STORAGE } from "@/lib/browser-storage";
import { COOKIES } from "@/lib/cookie-consent";
import { LEGAL_DOCUMENTS } from "./index";
import { pick, plainText, type LegalBlock, type LegalLanguage, type LegalSlug } from "./types";

export type LegalSearchEntry = { slug: LegalSlug; path: string; document: string; id: string; title: string; text: string };
export type LegalSearchHit = LegalSearchEntry & { excerpt: string; match: [start: number, end: number] | null };

function blockText(block: LegalBlock, language: LegalLanguage): string {
  const all = (rows: (readonly [string, string])[]) => rows.map((row) => pick(row, language)).join(" ");
  switch (block.type) {
    case "text": case "note": case "quote": return pick(block.text, language);
    case "list": case "steps": return all(block.items);
    case "facts": return block.rows.map((row) => `${pick(row.label, language)}: ${pick(row.value, language)}`).join(" ");
    case "table": return block.rows.map((row) => all(row)).join(" ");
    case "storage": return block.kind === "cookies"
      ? COOKIES.map((entry) => `${entry.name} ${language === "de" ? entry.zweck : entry.zweckEn}`).join(" ")
      : BROWSER_STORAGE.map((entry) => `${entry.key} ${pick(entry.purpose, language)}`).join(" ");
  }
}

export function legalSearchIndex(language: LegalLanguage): LegalSearchEntry[] {
  return LEGAL_DOCUMENTS.flatMap((document) => document.sections.map((section) => ({
    slug: document.slug, path: document.path, document: pick(document.name, language),
    id: section.id, title: pick(section.title, language),
    text: plainText(section.blocks.map((block) => blockText(block, language)).join(" ")),
  })));
}

/** Same length as the input, so positions stay valid for the excerpt. */
const fold = (text: string) => [...text.toLowerCase()].map((char) => char.normalize("NFD")[0]).join("");

/** Words people type that the documents phrase differently. */
const SYNONYMS: Record<string, string[]> = {
  ip: ["ip-adresse", "ip address"], agb: ["geschaftsbedingungen", "general terms"], loschen: ["loschung", "geloscht"],
  delete: ["deletion", "erasure"], geld: ["kosten", "bezahl"], money: ["costs", "pay"], kundigen: ["beenden", "widerruf"],
  cancel: ["ending", "withdraw"], alter: ["mindestalter"], age: ["minimum age"], adresse: ["anschrift"], tracking: ["werbung", "advertising"],
};

/** Every word must match. Headings count more than body text. */
export function searchLegal(index: LegalSearchEntry[], query: string, limit = 12): LegalSearchHit[] {
  const words = fold(query.trim()).split(/\s+/).filter((word) => word.length > 1);
  if (!words.length) return [];
  const hits: (LegalSearchHit & { score: number })[] = [];
  for (const entry of index) {
    const title = fold(entry.title), text = fold(entry.text), name = fold(entry.document);
    let score = 0, at = -1, length = 0;
    const complete = words.every((word) => [word, ...(SYNONYMS[word] || [])].some((term, position) => {
      const place = text.indexOf(term);
      const inTitle = title.includes(term);
      if (!inTitle && place < 0 && !name.includes(term)) return false;
      if (place >= 0 && at < 0) { at = place; length = term.length; }
      score += (inTitle ? 10 : 0) + (place >= 0 ? 3 : 1) - (position ? 1 : 0);
      return true;
    }));
    if (!complete) continue;
    const start = at < 60 ? 0 : entry.text.indexOf(" ", at - 50) + 1;
    const cut = entry.text.slice(start, start + 150);
    const excerpt = `${start ? "… " : ""}${cut}${start + 150 < entry.text.length ? " …" : ""}`;
    const from = at < 0 ? -1 : at - start + (start ? 2 : 0);
    hits.push({ ...entry, excerpt, match: from >= 0 && from + length <= excerpt.length ? [from, from + length] : null, score });
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, limit);
}
