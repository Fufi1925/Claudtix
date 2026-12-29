import "server-only";
import { api } from "@/lib/api";
import type { GuildSummary } from "@/types/api";

const GRACE_MS = 700, USABLE_MS = 10 * 60_000;
let saved: { guilds: GuildSummary[]; at: number } | null = null;
let running: Promise<GuildSummary[]> | null = null;

/** Names and badges of the bot's servers. Access is decided elsewhere, so the
 * last list of this worker may bridge a slow bot. New answers always win. */
export async function listBotGuilds(): Promise<GuildSummary[]> {
  const work = running ??= api.listGuilds()
    .then(guilds => { saved = { guilds, at: Date.now() }; return guilds; })
    .finally(() => { running = null; });
  const known = saved && Date.now() - saved.at < USABLE_MS ? saved.guilds : null;
  if (!known) return work;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([work.catch(() => known),
      new Promise<GuildSummary[]>(resolve => { timer = setTimeout(() => resolve(known), GRACE_MS); })]);
  } finally { clearTimeout(timer); }
}
