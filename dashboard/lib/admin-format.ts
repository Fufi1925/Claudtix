import { websiteLocale } from "@/lib/i18n/locale";

/** Zahlen und Zeiten des Admin-Dashboards in der gewählten Sprache. */
const english = () => websiteLocale().startsWith("en");

export function number(value: number | null | undefined, digits = 0) {
  return value == null || !Number.isFinite(value) ? "—" : value.toLocaleString(websiteLocale(), { maximumFractionDigits: digits });
}

/** Sekunden seit 1970, wie sie der Bot liefert. */
export function dateTime(unix?: number | null) {
  if (!unix) return "—";
  return new Date(unix * 1000).toLocaleString(websiteLocale(), { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function date(unix?: number | null) {
  if (!unix) return "—";
  return new Date(unix * 1000).toLocaleDateString(websiteLocale(), { day: "2-digit", month: "2-digit", year: "numeric" });
}

export function day(iso: string) {
  const value = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(value.getTime()) ? iso : value.toLocaleDateString(websiteLocale(), { day: "numeric", month: "short", timeZone: "UTC" });
}

export function ago(unix?: number | null) {
  if (!unix) return "—";
  const seconds = unix - Date.now() / 1000, size = Math.abs(seconds);
  const format = new Intl.RelativeTimeFormat(english() ? "en" : "de", { numeric: "auto", style: "short" });
  if (size < 60) return english() ? "just now" : "gerade eben";
  if (size < 3600) return format.format(Math.round(seconds / 60), "minute");
  if (size < 86400) return format.format(Math.round(seconds / 3600), "hour");
  if (size < 86400 * 60) return format.format(Math.round(seconds / 86400), "day");
  return date(unix);
}

export function duration(seconds: number) {
  const days = Math.floor(seconds / 86400), hours = Math.floor(seconds % 86400 / 3600), minutes = Math.floor(seconds % 3600 / 60);
  const d = english() ? "d" : "T", h = english() ? "h" : "Std.", m = english() ? "min" : "Min.";
  if (days) return `${days} ${d} ${hours} ${h}`;
  if (hours) return `${hours} ${h} ${minutes} ${m}`;
  return `${minutes} ${m}`;
}

export function bytes(size?: number | null) {
  if (size == null || !Number.isFinite(size)) return "—";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = size, unit = 0;
  while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit += 1; }
  return `${number(value, unit ? 1 : 0)} ${units[unit]}`;
}
