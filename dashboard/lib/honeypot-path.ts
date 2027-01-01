export const HONEYPOT_STATS_PATH = "/honeypot/stats";
/** Cloudy belongs to this page, so the flying one stays away. */
export const isHoneypotStatsPath = (pathname: string) => pathname.replace(/\/$/, "") === HONEYPOT_STATS_PATH;
