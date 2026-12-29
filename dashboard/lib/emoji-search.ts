import type { BotEmoji } from "@/components/dashboard/emoji-picker";

/**
 * Bereiche und Suche der Emoji-Auswahl.
 *
 * Neue Emojis bringen ihren Bereich im Manifest mit. Die älteren
 * Sammlungen kennen nur grobe Bereiche wie „Oberfläche“ mit 32 Motiven;
 * sie werden hier in dieselben Bereiche einsortiert.
 */
export interface EmojiSection {
  name: string;
  en: string;
  /** Dieses Emoji steht als Zeichen in der Leiste. */
  icon: string;
}

export const EMOJI_SECTIONS: EmojiSection[] = [
  { name: "Status", en: "Status", icon: "yes" },
  { name: "Mitglieder", en: "Members", icon: "members" },
  { name: "Moderation", en: "Moderation", icon: "gavel" },
  { name: "Schutz & Sicherheit", en: "Protection & security", icon: "shield" },
  { name: "Tickets", en: "Tickets", icon: "ticket" },
  { name: "Support", en: "Support", icon: "support" },
  { name: "Nachrichten", en: "Messages", icon: "message" },
  { name: "Kanäle", en: "Channels", icon: "channel" },
  { name: "Rollen & Rechte", en: "Roles & permissions", icon: "role" },
  { name: "Team & Ränge", en: "Team & ranks", icon: "owner" },
  { name: "Bewerbungen", en: "Applications", icon: "form" },
  { name: "Community", en: "Community", icon: "welcome" },
  { name: "Events & Giveaways", en: "Events & giveaways", icon: "giveaway" },
  { name: "Level & Shop", en: "Levels & shop", icon: "trophy" },
  { name: "Server", en: "Server", icon: "server" },
  { name: "Voice", en: "Voice", icon: "mic" },
  { name: "Musik", en: "Music", icon: "music" },
  { name: "Aktionen", en: "Actions", icon: "edit" },
  { name: "Navigation", en: "Navigation", icon: "right" },
  { name: "Technik & Bot", en: "Technology & bot", icon: "bot" },
  { name: "Spiele", en: "Games", icon: "dice" },
  { name: "Stimmung & Essen", en: "Mood & food", icon: "laughing" },
  { name: "Symbole", en: "Objects", icon: "package" },
  { name: "Partnerschaft", en: "Partnership", icon: "partner_ticket" },
  { name: "Cloudy", en: "Cloudy", icon: "cloudy_on_duty" },
];

const OTHER: EmojiSection = { name: "Weitere", en: "Other", icon: "" };
const KNOWN = new Map(EMOJI_SECTIONS.map((section) => [section.name, section]));

/** Bereich → Motive der älteren grauen Sammlung. */
const OLDER: Record<string, string> = {
  Status: "check cross dot info minus plus new verified connection_good connection_idle connection_low",
  Mitglieder: "member members profile id",
  Moderation: "timeout gavel warning_high warning_low audit",
  "Schutz & Sicherheit": "security lock unlock age_restricted",
  Tickets: "ticket",
  Support: "rating_1 rating_2 rating_3 rating_4 rating_5",
  Nachrichten: "chat mail mail_open link anonymous",
  Kanäle: "megaphone rules book",
  "Rollen & Rechte": "custom_role",
  "Team & Ränge": "admin developer management moderator notify_staff owner partner staff",
  Community: "bell like dislike game welcome discord",
  "Events & Giveaways": "calendar clock timer gift party",
  "Level & Shop": "star cash shopping_cart counting",
  Server: "boost boost_level_2 globe home servers website",
  Voice: "deafen headphone mic mic_mute join_to_create",
  Aktionen: "bookmark delete edit pin repeat search settings",
  Navigation: "external_link next previous right",
  "Technik & Bot": "ai bot cloud github statistics tools",
};
const OLDER_SECTION = new Map(
  Object.entries(OLDER).flatMap(([section, keys]) =>
    keys.split(" ").map((key): [string, string] => [`neutral_${key}`, section]),
  ),
);

/** „CT_MONO_BAN“ vom Bot und „mono_ban“ aus dem Manifest sind dasselbe. */
export function emojiKey(entry: BotEmoji) {
  return entry.key.toLowerCase().replace(/^ct_/, "");
}

export function emojiSection(entry: BotEmoji): EmojiSection {
  const key = emojiKey(entry);
  const category =
    entry.category || entry.group.replace(/^CloudTIX (Grau|Farbe) · /, "");
  return KNOWN.get(OLDER_SECTION.get(key) || category) || OTHER;
}

/** Emojis nach Bereichen, in fester Reihenfolge und ohne leere Bereiche. */
export function groupEmojis(entries: BotEmoji[]) {
  return [...EMOJI_SECTIONS, OTHER]
    .map((section) => ({
      section,
      entries: entries
        .filter((entry) => emojiSection(entry) === section)
        // Das neue Paket zuerst, die übrige Reihenfolge bleibt.
        .sort((a, b) => Number(isNewPack(b)) - Number(isNewPack(a))),
    }))
    .filter((group) => group.entries.length > 0);
}

function isNewPack(entry: BotEmoji) {
  return emojiKey(entry).startsWith("mono_");
}

export function normalizeSearch(value: string) {
  return value
    .toLowerCase()
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Höchstens ein Tippfehler: fehlend, zu viel, falsch oder vertauscht. */
function nearlySame(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let start = 0;
  while (start < a.length && a[start] === b[start]) start++;
  const restA = a.slice(start);
  const restB = b.slice(start);
  return (
    restA.slice(1) === restB.slice(1) ||
    restA === restB.slice(1) ||
    restA.slice(1) === restB ||
    (restA[0] === restB[1] &&
      restA[1] === restB[0] &&
      restA.slice(2) === restB.slice(2))
  );
}

function scoreTerm(
  term: string,
  labels: string[],
  keywords: string[],
  rest: string,
  typos: boolean,
): number {
  const words = labels.flatMap((label) => label.split(/[\s-]+/));
  if (labels.includes(term)) return 100;
  if (words.includes(term)) return 80;
  if (labels.some((label) => label.startsWith(term))) return 75;
  if (keywords.includes(term)) return 70;
  // „!“ oder „1“ meinen genau dieses Zeichen, keinen Wortteil.
  if (/^[^a-z]$/.test(term)) return 0;
  if (words.some((word) => word.startsWith(term))) return 60;
  if (keywords.some((word) => word.startsWith(term))) return 45;
  if (labels.some((label) => label.includes(term))) return 30;
  if (term.length > 2 && keywords.some((word) => word.includes(term))) return 20;
  if (term.length > 2 && rest.includes(term)) return 10;
  if (!typos || term.length < 5) return 0;
  if (words.some((word) => nearlySame(term, word))) return 9;
  return keywords.some((word) => nearlySame(term, word)) ? 5 : 0;
}

/**
 * Sucht in allen Emojis und liefert den besten Treffer zuerst.
 *
 * Gefunden wird über deutschen und englischen Namen, Suchbegriffe und
 * Bereich. Mehrere Wörter müssen alle passen. Tippfehler zählen nur,
 * wenn es sonst keinen Treffer gibt.
 */
export function searchEmojis(entries: BotEmoji[], query: string): BotEmoji[] {
  const needle = normalizeSearch(query);
  if (!needle) return [];
  const prepared = entries.map((entry, index) => {
    const section = emojiSection(entry);
    return {
      entry,
      index,
      labels: [entry.label, entry.label_en]
        .filter((label): label is string => Boolean(label))
        .map(normalizeSearch),
      keywords: (entry.keywords || []).map(normalizeSearch),
      rest: normalizeSearch(
        `${section.name} ${section.en} ${emojiKey(entry).replace(/_/g, " ")}`,
      ),
    };
  });
  const run = (text: string, typos: boolean) => {
    const terms = text.split(" ");
    return prepared
      .map((item) => {
        const scores = terms.map((term) =>
          scoreTerm(term, item.labels, item.keywords, item.rest, typos),
        );
        let score = scores.includes(0)
          ? 0
          : scores.reduce((sum, value) => sum + value, 0) / scores.length;
        if (terms.length > 1 && item.labels.includes(text)) score = 100;
        if (score && isNewPack(item.entry)) score += 2;
        // Nicht einfügbare Motive nie vor gleich gute einfügbare stellen.
        if (score && (!item.entry.raw || item.entry.retired)) score -= 4;
        return { ...item, score };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score || a.index - b.index)
      .map((item) => item.entry);
  };
  // „loeschen“ und „löschen“ sollen dasselbe finden.
  const spelled = needle.replace(/([aou])e/g, "$1");
  for (const typos of [false, true])
    for (const text of new Set([needle, spelled])) {
      const found = run(text, typos);
      if (found.length) return found;
    }
  return [];
}
