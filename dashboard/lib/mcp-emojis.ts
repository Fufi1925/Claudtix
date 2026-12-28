import type { BotEmoji } from "@/components/dashboard/emoji-picker";
import { backendApiBaseUrl, backendFetch } from "./backend-url";
import { emojiKey, emojiSection, normalizeSearch, searchEmojis } from "./emoji-search";

export type EmojiFilters = { search?: string; category?: string };

// Use the picker's verified response, not preview artwork or bot defaults.
// manual_only controls automatic replacements, not explicit selections.
export async function pickerCodes({ search, category }: EmojiFilters = {}) {
  const response = await backendFetch(backendApiBaseUrl() + "/compose/emojis", {
    headers: { Authorization: "Bearer " + process.env.DASHBOARD_API_KEY },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error("Emoji picker unavailable");
  const { emojis } = await response.json();
  if (!Array.isArray(emojis)) throw new Error("Invalid picker response");
  let entries: BotEmoji[] = emojis.filter((item: BotEmoji) =>
    item.source === "cloudtix" && !item.retired && !!item.raw &&
    /^[1-9]\d{16,19}$/.test(item.id || "") &&
    item.raw === `<${item.animated ? "a" : ""}:${item.name}:${item.id}>`
  );
  if (category?.trim()) {
    const term = normalizeSearch(category);
    entries = entries.filter(entry => {
      const section = emojiSection(entry);
      return [section.name, section.en, entry.category || ""].some(label => normalizeSearch(label) === term);
    });
  }
  if (search?.trim()) {
    const key = search.trim().toLowerCase();
    const exact = entries.filter(entry => emojiKey(entry) === key);
    entries = exact.length ? exact : searchEmojis(entries, search);
  }
  return Object.fromEntries(entries.map(entry => [emojiKey(entry), entry.raw!]));
}
