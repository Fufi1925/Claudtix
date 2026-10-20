/** This visual experiment is exclusive to one server; never infer it from preferences. */
export const MONOCHROME_GUILD_ID = "1558791919444697191";
export function isMonochromeGuild(value: unknown): boolean {
  return value === MONOCHROME_GUILD_ID;
}
export function isMonochromeGuildPath(pathname: string): boolean {
  const base = `/dashboard/guild/${MONOCHROME_GUILD_ID}`;
  return pathname === base || pathname.startsWith(base + "/");
}
