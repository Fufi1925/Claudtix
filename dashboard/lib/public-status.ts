/** Public monitoring data. Missing observations are never counted as uptime. */
export const SERVICE_IDS = ["server", "website", "api", "bot"] as const;
export type ServiceId = (typeof SERVICE_IDS)[number];
export type ServiceState =
  | "operational"
  | "degraded"
  | "down"
  | "maintenance"
  | "unknown";
export interface ComponentStatus {
  state: ServiceState;
  checked_at: number;
  latency_ms?: number | null;
}
export interface StatusSnapshot {
  source: "monitor" | "direct";
  state: string;
  maintenance: boolean;
  maintenance_note: string;
  main?: { checked_at: number };
  components: Partial<Record<ServiceId, ComponentStatus>>;
}
export interface StatusDay {
  start: number;
  end: number;
  known_seconds: number;
  operational_seconds: number;
  degraded_seconds: number;
  down_seconds: number;
  maintenance_seconds: number;
  latency_ms: number | null;
}
export interface StatusHistory {
  source: "monitor" | "direct";
  components?: Partial<Record<ServiceId, StatusDay[]>>;
  persistent?: boolean;
}
export const DAY_SECONDS = 86400;
export function calendarDays(count: number, now: number): StatusDay[] {
  const today = Math.floor(now / DAY_SECONDS) * DAY_SECONDS;
  return Array.from({ length: count }, (_, i) => ({
    start: today - (count - 1 - i) * DAY_SECONDS,
    end: Math.min(today - (count - 2 - i) * DAY_SECONDS, now),
    known_seconds: 0,
    operational_seconds: 0,
    degraded_seconds: 0,
    down_seconds: 0,
    maintenance_seconds: 0,
    latency_ms: null,
  }));
}
export function serviceDays(
  history: StatusHistory | null,
  id: ServiceId,
  count: number,
  now: number,
): StatusDay[] {
  const observed =
    history?.source === "monitor" ? history.components?.[id] : undefined;
  return calendarDays(count, now).map((day) => {
    const match = (Array.isArray(observed) ? observed : undefined)?.find(
      (value) => value.start === day.start,
    );
    if (!match) return day;
    const span = day.end - day.start;
    const states = [
      match.operational_seconds,
      match.degraded_seconds,
      match.down_seconds,
      match.maintenance_seconds,
    ];
    if (
      !states.every((value) => Number.isFinite(value) && value >= 0) ||
      !Number.isFinite(match.known_seconds) ||
      match.known_seconds <= 0
    )
      return day;
    const total = states.reduce((a, b) => a + b, 0);
    // Reject corrupt buckets instead of turning them into a good day.
    if (total > span + 1 || Math.abs(total - match.known_seconds) > 1)
      return day;
    return {
      ...match,
      end: day.end,
      latency_ms:
        Number.isFinite(match.latency_ms) && (match.latency_ms ?? -1) >= 0
          ? match.latency_ms
          : null,
    };
  });
}
export function uptime(days: StatusDay[]) {
  const known = days.reduce((sum, day) => sum + day.known_seconds, 0);
  const operational = days.reduce(
    (sum, day) => sum + day.operational_seconds,
    0,
  );
  const span = days.reduce(
    (sum, day) => sum + Math.max(0, day.end - day.start),
    0,
  );
  return {
    percent: known > 0 ? (operational / known) * 100 : null,
    coverage: span > 0 ? (known / span) * 100 : 0,
  };
}
export function dayState(day: StatusDay): ServiceState {
  if (day.known_seconds <= 0) return "unknown";
  if (day.down_seconds > 0) return "down";
  if (day.degraded_seconds > 0) return "degraded";
  if (day.maintenance_seconds > 0) return "maintenance";
  return "operational";
}
export function currentState(
  component: ComponentStatus | undefined,
  now: number,
): ServiceState {
  if (
    !component ||
    !Number.isFinite(component.checked_at) ||
    component.checked_at <= 0 ||
    now - component.checked_at > 120 ||
    component.checked_at - now > 30
  )
    return "unknown";
  return ["operational", "degraded", "down", "maintenance"].includes(
    component.state,
  )
    ? component.state
    : "unknown";
}
