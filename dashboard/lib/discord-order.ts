/** Discord IDs exceed Number.MAX_SAFE_INTEGER; compare without rounding. */
function snowflake(a: unknown, b: unknown) {
  const left = String(a ?? ""), right = String(b ?? "");
  return left.length - right.length || (left < right ? -1 : left > right ? 1 : 0);
}
type Choice = {
  id: string | number;
  name?: string;
  position?: number;
  discord_order?: number;
  type?: string | number;
  category_id?: string | null;
  category_position?: number;
};

export function sortDiscordRoles<T extends Choice>(items: readonly T[]): T[] {
  // Metadata-free specialized endpoints already return Discord order. Never guess by name.
  if (!items.every(item => typeof item.position === "number")) return [...items];
  return [...items].sort((a, b) => Number(a.name === "@everyone") - Number(b.name === "@everyone")
    || (b.position! - a.position!) || snowflake(a.id, b.id));
}
export function sortDiscordChannels<T extends Choice>(items: readonly T[]): T[] {
  if (items.every(item => typeof item.discord_order === "number")) {
    return [...items].sort((a, b) => a.discord_order! - b.discord_order! || snowflake(a.id, b.id));
  }
  if (!items.every(item => typeof item.position === "number" && typeof item.category_position === "number")) return [...items];
  const bucket = (item: T) => [2, 13].includes(Number(item.type)) ? 2 : 0;
  return [...items].sort((a, b) => a.category_position! - b.category_position!
    || snowflake(a.category_id, b.category_id) || bucket(a) - bucket(b)
    || a.position! - b.position! || snowflake(a.id, b.id));
}
export function sortDiscordChoices<T extends Choice>(kind: "roles" | "channels", items: readonly T[]): T[] {
  return kind === "roles" ? sortDiscordRoles(items) : sortDiscordChannels(items);
}
