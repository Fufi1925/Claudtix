import type { BotEmoji } from "@/components/dashboard/emoji-picker";

let saved: BotEmoji[] = [];
let savedAt = 0;
let pending: Promise<BotEmoji[]> | null = null;
let artwork: Promise<BotEmoji[]> | null = null;

/** Public artwork is useful even during a bot restart; it never invents IDs. */
export function emojiArtwork(): Promise<BotEmoji[]> {
  if (!artwork)
    artwork = fetch("/emojis/cloudtix/emojis.json", {
      signal: AbortSignal.timeout(5000),
    })
      .then(async (response) => {
        if (!response.ok)
          throw new Error("Emoji-Bilder konnten nicht geladen werden.");
        const data = await response.json();
        return (data.emojis || [])
          .filter((entry: any) => entry.dashboard_visible !== false)
          .map((entry: any) => ({
            ...entry,
            id: null,
            raw: null,
            source: "cloudtix",
            group: `CloudTIX ${entry.style === "gray" ? "Grau" : "Farbe"} · ${entry.category || "Sonstiges"}`,
            url: `/emojis/cloudtix/${entry.file}`,
          }));
      })
      .catch((error) => {
        artwork = null;
        throw error;
      });
  return artwork!;
}

export function cachedBotEmojis() {
  return saved;
}

/** Share requests across fields/StrictMode; empty/error responses never erase art. */
export function loadBotEmojis(
  load: (signal: AbortSignal) => Promise<any>,
  force = false,
): Promise<BotEmoji[]> {
  if (pending) return pending;
  if (!force && saved.length && Date.now() - savedAt < 60_000)
    return Promise.resolve(saved);
  pending = (async () => {
    let failure: any;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const answer = await load(AbortSignal.timeout(5000));
        if (!Array.isArray(answer?.emojis) || !answer.emojis.length)
          throw new Error("Die Emoji-Liste ist gerade nicht verfügbar.");
        saved = answer.emojis;
        savedAt = Date.now();
        return saved;
      } catch (error: any) {
        failure = error;
        if (error?.status === 401 || error?.status === 403) break;
        if (!attempt) await new Promise((resolve) => setTimeout(resolve, 300));
      }
    }
    throw failure;
  })().finally(() => {
    pending = null;
  });
  return pending;
}
