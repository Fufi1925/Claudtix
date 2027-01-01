import { Language } from "./translations";
import copy from "./website-copy.json";

/**
 * Übersetzt fest geschriebene Texte der Oberfläche. Neue Komponenten geben
 * ihre Texte zweisprachig an; diese Brücke deckt alle übrigen ab.
 *
 * Die Daten entstehen aus locales/ mit tools/localization.py.
 * Regeln und Ablauf: LOCALIZATION.md.
 */
const generatedRows = copy.messages as [source: string, en: string, de: string][];
export const phrasePairs = copy.phrases as [de: string, en: string][];

/**
 * Vorlagen für Texte, in die React zur Laufzeit Werte einsetzt. `{1}`, `{2}`
 * stehen für die eingesetzten Teile und werden zu Fanggruppen.
 */
export const patternPairs = copy.patterns as [de: string, en: string][];

interface PatternMatcher {
  pattern: RegExp;
  replacement: string;
  hint: string;
  /** Kaum fester Text wie in "{1} von {2}": gilt nur für kurze Werte. */
  weak: boolean;
}

function escapeRegex(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function templateToRegex(template: string) {
  // Erst alles escapen, dann die (escapten) Platzhalter zu
  // Fanggruppen machen — so kann kein Template-Inhalt die Regex
  // umbiegen.
  const seen = new Set<string>();
  return new RegExp("^" + escapeRegex(template).replace(/\\\{(\d+)\\\}/g, (_, number: string) => {
    if (seen.has(number)) return `\\k<p${number}>`;
    seen.add(number);
    return `(?<p${number}>.*?)`;
  }) + "$");
}

function templateToReplacement(template: string) {
  return template.replace(/\{(\d+)\}/g, (_, number: string) => `$<p${number}>`);
}

function buildPatternMatchers(language: Language): PatternMatcher[] {
  const generatedPatterns = generatedRows.filter(row => /\{\d+\}/.test(row[0])).flatMap(([source, en, de]) => [...new Set([source, en, de])].map(original => [original, language === "de" ? de : en]));
  return [...patternPairs.map(([de, en]) => [language === "de" ? en : de, language === "de" ? de : en]), ...generatedPatterns].map(([source, target]) => {
    return {
      pattern: templateToRegex(normalise(source)),
      replacement: templateToReplacement(target),
      hint: normalise(source).split(/\{\d+\}/).sort((a, b) => b.length - a.length)[0],
      weak: source.replace(/\{\d+\}/g, "").replace(/[^\p{L}]/gu, "").length < 5,
    };
  }).sort((a, b) => b.hint.length - a.hint.length);
}

function normalise(text: string) {
  return text.replace(/\s+/g, " ").trim();
}

function preserveWhitespace(original: string, translated: string) {
  const leading = original.match(/^\s*/)?.[0] ?? "";
  const trailing = original.match(/\s*$/)?.[0] ?? "";
  return `${leading}${translated}${trailing}`;
}

function buildMap(language: Language) {
  const map = new Map<string, string>();
  for (const [de, en] of phrasePairs) {
    const source = normalise(language === "de" ? en : de);
    const target = language === "de" ? de : en;
    map.set(source, target);
    // Überschriften unterscheiden sich im Bestand teilweise nur durch die
    // Großschreibung (z. B. "All Servers"/"All servers"). Der exakte Eintrag
    // bleibt maßgeblich; der kleingeschriebene Schlüssel ist nur ein Fallback.
    const folded = source.toLocaleLowerCase();
    if (!map.has(folded)) map.set(folded, target);
  }
  // Zuerst die Ausgangstexte selbst, danach ihre Übersetzungen als Rückweg.
  // So verdeckt ein Rückweg nie den eigenen Eintrag eines anderen Textes.
  const target = ([, en, de]: [string, string, string]) => language === "de" ? de : en;
  for (const row of generatedRows) map.set(normalise(row[0]), target(row));
  for (const row of generatedRows) {
    for (const original of [row[1], row[2]]) {
      const key = normalise(original);
      if (!map.has(key)) map.set(key, target(row));
    }
  }
  return map;
}

function buildTranslator(language: Language) {
  return {
    map: buildMap(language),
    known: new Set(phrasePairs.map(([de, en]) => normalise(language === "de" ? de : en))),
    patterns: buildPatternMatchers(language),
  };
}

function translateValue(
  value: string,
  map: Map<string, string>,
  patterns: PatternMatcher[],
  known: Set<string>,
) {
  const key = normalise(value);
  if (!key) return value;
  // Der kleingeschriebene Schlüssel ist nur ein Notbehelf. Steht der Text
  // bereits in der Zielsprache da, darf er weder Wort noch Schreibweise ändern.
  const exact = map.get(key);
  const translated = exact ?? (known.has(key) ? undefined : map.get(key.toLocaleLowerCase()));
  if (!exact && translated && translated.toLocaleLowerCase() === key.toLocaleLowerCase()) return value;
  if (translated) return preserveWhitespace(value, translated);
  // Kein exakter Treffer — dann die Vorlagen probieren. Die laufen auf
  // dem normalisierten Text, damit Zeilenumbrueche in Bestaetigungen
  // nicht zum Match killer werden.
  for (const { pattern, replacement, hint, weak } of patterns) {
    if (hint && !key.includes(hint)) continue;
    const found = pattern.exec(key);
    if (found && !(weak && found.slice(1).some(part => part?.split(" ").length > 3))) {
      return preserveWhitespace(value, key.replace(pattern, replacement));
    }
  }
  return value;
}

const translators = { de: buildTranslator("de"), en: buildTranslator("en") };
const originalText = new WeakMap<Text, { source: string; rendered: string }>();
const originalAttributes = new WeakMap<Element, Map<string, { source: string; rendered: string }>>();

/** Also used for native browser dialogs, which have no translatable DOM. */
export function translateWebsiteText(value: string, language: Language): string {
  const { map, patterns, known } = translators[language];
  return translateValue(value, map, patterns, known);
}

function shouldSkipNode(node: Node) {
  const parent = node.parentElement;
  if (!parent) return true;
  if (parent.closest("script,style,noscript,code,pre,textarea,[contenteditable],[data-no-translate]")) return true;
  return false;
}

export function translateDashboardDom(language: Language, root: ParentNode = document) {
  if (typeof document === "undefined") return;
  const { map, patterns, known } = translators[language];

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (shouldSkipNode(node)) return NodeFilter.FILTER_REJECT;
      return normalise(node.textContent || "") ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    },
  });

  const textNodes: Text[] = [];
  while (walker.nextNode()) {
    textNodes.push(walker.currentNode as Text);
  }

  for (const node of textNodes) {
    const current = node.textContent || "";
    const previous = originalText.get(node);
    // React or an API update can replace the text without replacing its node.
    // Store that new source, while preserving the original across language changes.
    const source = previous?.rendered === current ? previous.source : current;
    const translated = translateValue(source, map, patterns, known);
    originalText.set(node, { source, rendered: translated });
    if (translated !== current) node.textContent = translated;
  }

  const selector = "input[placeholder], textarea[placeholder], [title], [aria-label], [alt]";
  root.querySelectorAll?.(selector).forEach((element) => {
    if (element.closest("[data-no-translate], code, pre")) return;
    let sources = originalAttributes.get(element);
    if (!sources) {
      sources = new Map();
      originalAttributes.set(element, sources);
    }
    for (const attr of ["placeholder", "title", "aria-label", "alt"]) {
      const value = element.getAttribute(attr);
      if (!value) continue;
      const previous = sources.get(attr);
      const source = previous?.rendered === value ? previous.source : value;
      const translated = translateValue(source, map, patterns, known);
      sources.set(attr, { source, rendered: translated });
      if (translated !== value) element.setAttribute(attr, translated);
    }
  });
}
