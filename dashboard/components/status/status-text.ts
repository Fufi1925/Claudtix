import {
  dayState,
  flooredPercent,
  uptime,
  type ServiceId,
  type ServiceState,
  type StatusDay,
} from "@/lib/public-status";

type Pair = readonly [string, string];
export const NAMES: Record<ServiceId, Pair> = {
  server: ["Bot-Server", "Bot server"],
  website: ["Website", "Website"],
  api: ["API", "API"],
  bot: ["Discord-Bot", "Discord bot"],
};
export const ABOUT: Record<ServiceId, Pair> = {
  server: ["Rechner, auf dem der Bot läuft", "The machine the bot runs on"],
  website: ["Startseite, Anmeldung und Dashboard", "Homepage, sign-in and dashboard"],
  api: ["Verbindung zwischen Dashboard und Bot", "Link between dashboard and bot"],
  bot: ["Befehle, Tickets und Moderation", "Commands, tickets and moderation"],
};
export const STATES: Record<ServiceState, Pair> = {
  operational: ["Läuft", "Operational"],
  degraded: ["Eingeschränkt", "Degraded"],
  down: ["Ausfall", "Outage"],
  maintenance: ["Wartung", "Maintenance"],
  unknown: ["Unbestätigt", "Unconfirmed"],
};

export function statusText(language: string) {
  const german = language === "de";
  const locale = german ? "de-DE" : "en-US";
  const t = (de: string, en: string) => (german ? de : en);
  const pick = (pair: Pair) => pair[german ? 0 : 1];
  const percent = (value: number | null) =>
    value === null
      ? "–"
      : `${flooredPercent(value).toLocaleString(locale, { maximumFractionDigits: 2 })}${german ? "\u00a0" : ""}%`;
  const date = (unix: number, style: "short" | "long" | "entry" = "long") =>
    new Date(unix * 1000).toLocaleDateString(locale, {
      timeZone: "UTC",
      day: "numeric",
      month: style === "long" ? "long" : "short",
      ...(style !== "short" ? { weekday: "short" } : {}),
    });
  const duration = (seconds: number) => {
    const minutes = Math.round(seconds / 60);
    if (minutes < 1) return t("unter 1 Min.", "under 1 min");
    if (minutes < 60) return `${minutes} ${t("Min.", "min")}`;
    const rest = minutes % 60;
    return `${Math.floor(minutes / 60)} ${t("Std.", "hr")}${rest ? ` ${rest} ${t("Min.", "min")}` : ""}`;
  };
  const day = (value: StatusDay) => {
    const state = dayState(value);
    if (state === "unknown") return t("Keine Messung", "No measurement");
    if (state === "operational") return t("Keine Störung gemessen", "No disruption measured");
    return [
      [value.down_seconds, STATES.down],
      [value.degraded_seconds, STATES.degraded],
      [value.maintenance_seconds, STATES.maintenance],
    ]
      .filter(([seconds]) => (seconds as number) > 0)
      .map(([seconds, label]) => `${pick(label as Pair)} ${duration(seconds as number)}`)
      .join(", ");
  };
  const dayLabel = (value: StatusDay) => {
    const share = uptime([value]).percent;
    return `${date(value.start)}: ${day(value)}${share === null ? "" : `, ${percent(share)} ${t("verfügbar", "available")}`}`;
  };
  return { t, pick, percent, date, duration, day, dayLabel, locale };
}
export type StatusText = ReturnType<typeof statusText>;
