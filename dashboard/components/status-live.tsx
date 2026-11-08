"use client";

import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Bot,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock3,
  Globe2,
  Radio,
  RefreshCw,
  Server,
  ShieldCheck,
  Terminal,
  TriangleAlert,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import {
  SERVICE_IDS,
  currentState,
  dayState,
  serviceDays,
  uptime,
  type ServiceId,
  type ServiceState,
  type StatusDay,
  type StatusHistory,
  type StatusSnapshot,
} from "@/lib/public-status";
import styles from "./status-live.module.css";

const ICONS = { server: Server, website: Globe2, api: Terminal, bot: Bot };
const LABELS = {
  server: ["Server", "Server"],
  website: ["Website", "Website"],
  api: ["API", "API"],
  bot: ["Discord-Bot", "Discord bot"],
};
const DESCRIPTIONS = {
  server: ["Erreichbarkeit des Bot-Servers", "Bot server reachability"],
  website: ["Homepage und Web-Dienst", "Homepage and web service"],
  api: ["Verbindung zum Bot-Backend", "Connection to the bot backend"],
  bot: [
    "Bereitschaft und Discord-Verbindung",
    "Readiness and Discord connection",
  ],
};
const STATES: Record<ServiceState, [string, string]> = {
  operational: ["Betriebsbereit", "Operational"],
  degraded: ["Eingeschränkt", "Degraded"],
  down: ["Störung", "Outage"],
  maintenance: ["Wartung", "Maintenance"],
  unknown: ["Nicht bestätigt", "Unconfirmed"],
};

async function read<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
  });
  if (!response.ok) throw Error("Unavailable");
  const payload = await response.json();
  if (!payload.ok || !payload.data || typeof payload.data !== "object")
    throw Error("Invalid status");
  return payload.data;
}

export function StatusLive() {
  const { language } = useLanguage();
  const copy = (de: string, en: string) => (language === "de" ? de : en);
  const locale = language === "de" ? "de-DE" : "en-US";
  const [snapshot, setSnapshot] = useState<StatusSnapshot | null>(null);
  const [history, setHistory] = useState<StatusHistory | null>(null);
  const [days, setDays] = useState(30);
  const [now, setNow] = useState<number | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [statusFailed, setStatusFailed] = useState(false);
  const [historyFailed, setHistoryFailed] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [selection, setSelection] = useState<{
    id: ServiceId;
    start: number;
  } | null>(null);
  const active = useRef<{ controller: AbortController; days: number } | null>(
    null,
  );

  const refresh = useCallback(() => {
    if (active.current?.days === days) return;
    active.current?.controller.abort();
    const controller = new AbortController();
    active.current = { controller, days };
    return Promise.allSettled([
      read<StatusSnapshot>("/api/status", controller.signal),
      read<StatusHistory>(
        `/api/status?was=history&stunden=${days * 24}`,
        controller.signal,
      ),
    ]).then(([status, record]) => {
      if (controller.signal.aborted) return;
      if (status.status === "fulfilled" && status.value.components) {
        setSnapshot(status.value);
        setStatusFailed(false);
      } else setStatusFailed(true);
      if (record.status === "fulfilled") {
        setHistory(record.value);
        setHistoryFailed(false);
      } else setHistoryFailed(true);
      setNow(Date.now() / 1000);
      setLoaded(true);
      setHistoryLoading(false);
      setRefreshing(false);
      if (active.current?.controller === controller) active.current = null;
    });
  }, [days]);

  useEffect(() => {
    void refresh();
    const interval = window.setInterval(() => {
      if (!document.hidden) void refresh();
    }, 30_000);
    const visible = () => {
      if (!document.hidden) void refresh();
    };
    document.addEventListener("visibilitychange", visible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", visible);
      active.current?.controller.abort();
      active.current = null;
    };
  }, [refresh]);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now() / 1000), 10_000);
    return () => window.clearInterval(timer);
  }, []);

  const percent = (value: number | null) =>
    value === null
      ? "—"
      : `${value.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} %`;
  const date = (unix: number, full = false) =>
    new Date(unix * 1000).toLocaleDateString(locale, {
      timeZone: "UTC",
      day: "numeric",
      month: full ? "long" : "short",
      ...(full ? { year: "numeric" } : {}),
    });
  const stateFor = (id: ServiceId): ServiceState =>
    statusFailed
      ? "unknown"
      : currentState(snapshot?.components?.[id], now ?? 0);
  const states = SERVICE_IDS.map(stateFor);
  const working = states.filter((state) => state === "operational").length;
  const issue = states.some(
    (state) => state === "down" || state === "degraded",
  );
  const maintenance = snapshot?.maintenance || states.includes("maintenance");
  const overall: ServiceState =
    !loaded || statusFailed
      ? "unknown"
      : maintenance
        ? "maintenance"
        : issue
          ? "degraded"
          : working === 4
            ? "operational"
            : "unknown";
  const headline =
    overall === "operational"
      ? copy("Alle Systeme laufen.", "All systems operational.")
      : overall === "maintenance"
        ? copy("Geplante Wartung.", "Scheduled maintenance.")
        : overall === "degraded"
          ? copy(
              "Einige Systeme sind eingeschränkt.",
              "Some systems are affected.",
            )
          : loaded
            ? copy(
                "Noch nicht alles bestätigt.",
                "Not every system is confirmed.",
              )
            : copy("Systeme werden geprüft …", "Checking systems …");
  const source =
    snapshot?.source === "monitor"
      ? copy("Unabhängige Überwachung", "Independent monitoring")
      : copy("Aktuelle Direktprüfung", "Current direct check");
  const measured = loaded && now !== null;
  const lastChecked = Math.max(
    0,
    ...SERVICE_IDS.map(
      (id) => snapshot?.components?.[id]?.checked_at ?? 0,
    ).filter(Number.isFinite),
  );

  return (
    <main
      className={`${styles.page} theme-filter-reset`}
      data-status-page
      data-no-translate
    >
      <div className={styles.grid} aria-hidden="true" />
      <div className={styles.container}>
        <header className={styles.hero} data-public-reveal>
          <Link href="/" className={styles.back}>
            <ArrowLeft size={13} /> CloudTIX
          </Link>
          <span className={styles.eyebrow}>
            <Radio size={13} /> {copy("SYSTEMSTATUS", "SYSTEM STATUS")}
          </span>
          <h1>
            {copy("Alles im Blick.", "Everything in view.")}
            <br />
            <span>{copy("In Echtzeit.", "In real time.")}</span>
          </h1>
          <p>
            {copy(
              "Server, Website, API und Bot. Hier siehst du, was läuft – und wie die letzten Tage waren.",
              "Server, website, API and bot. See what's running and how things have been over the past days.",
            )}
          </p>
          <div className={styles.signalArt} aria-hidden="true"><span>CloudTIX / SYSTEM SIGNAL</span><svg viewBox="0 0 420 150" fill="none"><path d="M0 80H95L118 80L137 42L160 112L183 18L207 132L230 57L250 80H420" /></svg><div><i />{copy("Ein System. Vier Perspektiven.", "One system. Four perspectives.")}</div></div>
        </header>

        <section
          className={styles.overview}
          data-state={overall}
          aria-labelledby="current-status-title"
        >
          <div className={styles.overviewTop}>
            <span className={styles.signal} aria-hidden="true">
              {overall === "operational" ? (
                <Check size={23} />
              ) : overall === "unknown" ? (
                <CircleHelp size={23} />
              ) : (
                <TriangleAlert size={23} />
              )}
            </span>
            <div className={styles.overviewText}>
              <span className={styles.smallLabel}>
                {copy("GERADE JETZT", "RIGHT NOW")}
              </span>
              <h2 id="current-status-title" aria-live="polite">
                {headline}
              </h2>
            </div>
            <button
              type="button"
              className={styles.refresh}
              onClick={() => {
                if (active.current) return;
                setRefreshing(true);
                void refresh();
              }}
              disabled={refreshing || !loaded}
              aria-label={copy("Status aktualisieren", "Refresh status")}
            >
              <RefreshCw
                size={15}
                className={refreshing ? styles.spinning : undefined}
              />
              <span>{copy("Aktualisieren", "Refresh")}</span>
            </button>
          </div>
          {snapshot?.maintenance && snapshot.maintenance_note && (
            <p className={styles.maintenance}>{snapshot.maintenance_note}</p>
          )}
          <div
            className={styles.systemPath}
            aria-label={copy(
              "Aktueller Status je Bereich",
              "Current status by service",
            )}
          >
            {SERVICE_IDS.map((id) => {
              const Icon = ICONS[id];
              return (
                <a href={`#status-${id}`} key={id} data-state={stateFor(id)}>
                  <Icon size={16} />
                  <span>{copy(...(LABELS[id] as [string, string]))}</span>
                  <i aria-label={copy(...STATES[stateFor(id)])} />
                </a>
              );
            })}
          </div>
          <div className={styles.overviewFooter}>
            <span>
              <i className={styles.liveDot} />
              {loaded
                ? source
                : copy("Verbindung wird aufgebaut", "Connecting")}
            </span>
            <span>
              <Clock3 size={12} />
              {lastChecked > 0
                ? `${copy("Geprüft", "Checked")} ${new Date(lastChecked * 1000).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", second: "2-digit" })} · `
                : ""}
              {copy("alle 30 Sekunden", "every 30 seconds")}
            </span>
          </div>
        </section>

        {statusFailed && (
          <p className={styles.notice} role="status">
            <TriangleAlert size={16} />
            {copy(
              "Die aktuelle Prüfung ist fehlgeschlagen. Frühere Messungen bleiben im Verlauf; der aktuelle Zustand ist unbekannt. Wir versuchen es automatisch erneut.",
              "The current check failed. Previous measurements remain in the history; current status is unknown. We'll retry automatically.",
            )}
          </p>
        )}

        <section
          className={styles.services}
          aria-labelledby="services-title"
          aria-busy={historyLoading}
        >
          <div className={styles.sectionHeading}>
            <div>
              <span className={styles.smallLabel}>
                01 / {copy("VERFÜGBARKEIT", "AVAILABILITY")}
              </span>
              <h2 id="services-title">
                {copy("Jeder Tag zählt.", "Every day counts.")}
              </h2>
              <p>
                {copy(
                  "Ein Balken pro Tag. Von links nach rechts bis heute.",
                  "One bar per day. Left to right, through today.",
                )}
              </p>
            </div>
            <div
              className={styles.periods}
              aria-label={copy("Zeitraum", "Time range")}
            >
              {[7, 30, 90].map((count) => (
                <button
                  type="button"
                  key={count}
                  aria-pressed={days === count}
                  onClick={() => {
                    setHistory(null);
                    setHistoryLoading(true);
                    setSelection(null);
                    setDays(count);
                  }}
                >
                  {count} {copy("Tage", "days")}
                </button>
              ))}
            </div>
          </div>
          <div className={styles.legend}>
            {(
              [
                "operational",
                "degraded",
                "down",
                "maintenance",
                "unknown",
              ] as const
            ).map((state) => (
              <span key={state} data-state={state}>
                <i />
                {state === "unknown"
                  ? copy("Keine Messung", "No measurement")
                  : copy(...STATES[state])}
              </span>
            ))}
          </div>
          <div className={styles.serviceList}>
            {SERVICE_IDS.map((id) => {
              const Icon = ICONS[id];
              const state = stateFor(id);
              const component = snapshot?.components?.[id];
              const buckets = measured
                ? serviceDays(history, id, days, now)
                : [];
              const summary = uptime(buckets);
              const selected =
                selection?.id === id
                  ? buckets.find((day) => day.start === selection.start)
                  : undefined;
              const activeDay = selected ?? buckets.at(-1);
              const activeIndex = activeDay
                ? buckets.findIndex((day) => day.start === activeDay.start)
                : -1;
              const selectOffset = (offset: number, focus = false) => {
                const index = Math.max(
                  0,
                  Math.min(buckets.length - 1, activeIndex + offset),
                );
                const day = buckets[index];
                if (!day) return;
                setSelection({ id, start: day.start });
                if (focus)
                  document.getElementById(`${id}-day-${day.start}`)?.focus();
              };
              return (
                <article
                  key={id}
                  id={`status-${id}`}
                  className={styles.service}
                  data-public-reveal="line"
                  data-service={id}
                >
                  <div className={styles.serviceHeader}>
                    <span className={styles.serviceIcon}>
                      <Icon size={21} />
                    </span>
                    <div className={styles.serviceTitle}>
                      <h3>{copy(...(LABELS[id] as [string, string]))}</h3>
                      <p>{copy(...(DESCRIPTIONS[id] as [string, string]))}</p>
                    </div>
                    <span className={styles.badge} data-state={state}>
                      <i />
                      {!loaded
                        ? copy("Wird geprüft", "Checking")
                        : copy(...STATES[state])}
                    </span>
                  </div>
                  <div className={styles.rowMetrics}>
                    <span>
                      <strong data-uptime={id}>
                        {percent(summary.percent)}
                      </strong>{" "}
                      {copy("Verfügbarkeit", "availability")}
                    </span>
                    <span>
                      {summary.percent !== null
                        ? `${copy("Messabdeckung", "Measurement coverage")} ${percent(summary.coverage)}`
                        : copy(
                            "Noch keine Tagesmessungen",
                            "No daily measurements yet",
                          )}
                      {state !== "unknown" &&
                        typeof component?.latency_ms === "number" &&
                        Number.isFinite(component.latency_ms) && (
                          <em> · {Math.round(component.latency_ms)} ms</em>
                        )}
                    </span>
                  </div>
                  <div
                    className={styles.timeline}
                    data-timeline={id}
                    style={{ "--days": days } as React.CSSProperties}
                    aria-label={copy("Täglicher Verlauf", "Daily history")}
                  >
                    {(buckets.length
                      ? buckets
                      : Array.from({ length: days }, (_, i) => ({ start: i }))
                    ).map((entry, index) => {
                      if (!measured)
                        return (
                          <span key={index} className={styles.placeholder} />
                        );
                      const day = entry as StatusDay;
                      const tone = dayState(day);
                      const coverage = Math.min(
                        100,
                        (day.known_seconds / Math.max(1, day.end - day.start)) *
                          100,
                      );
                      const value = uptime([day]);
                      return (
                        <button
                          type="button"
                          key={day.start}
                          id={`${id}-day-${day.start}`}
                          data-day-state={tone}
                          data-selected={activeDay?.start === day.start}
                          className={styles.day}
                          style={
                            {
                              "--coverage": `${coverage}%`,
                            } as React.CSSProperties
                          }
                          tabIndex={activeDay?.start === day.start ? 0 : -1}
                          aria-label={`${date(day.start, true)} UTC: ${copy(...STATES[tone])}, ${percent(value.percent)}`}
                          aria-pressed={selected?.start === day.start}
                          onClick={() => setSelection({ id, start: day.start })}
                          onPointerEnter={(event) => {
                            if (event.pointerType === "mouse")
                              setSelection({ id, start: day.start });
                          }}
                          onFocus={() => setSelection({ id, start: day.start })}
                          onKeyDown={(event) => {
                            if (
                              [
                                "ArrowLeft",
                                "ArrowRight",
                                "Home",
                                "End",
                              ].includes(event.key)
                            ) {
                              event.preventDefault();
                              selectOffset(
                                event.key === "Home"
                                  ? -days
                                  : event.key === "End"
                                    ? days
                                    : event.key === "ArrowLeft"
                                      ? -1
                                      : 1,
                                true,
                              );
                            }
                          }}
                        />
                      );
                    })}
                  </div>
                  <div className={styles.timelineAxis}>
                    <span>{buckets[0] ? date(buckets[0].start) : "—"}</span>
                    <span>
                      {copy("Heute", "Today")}{" "}
                      <span className={styles.utc}>UTC</span>
                    </span>
                  </div>
                  <div className={styles.dayDetail} aria-live="polite">
                    <div>
                      <strong>
                        {activeDay
                          ? date(activeDay.start, true)
                          : copy("Verlauf wird geladen", "Loading history")}
                      </strong>
                      <span>
                        {activeDay?.known_seconds
                          ? `${copy(...STATES[dayState(activeDay)])} · ${percent(uptime([activeDay]).percent)} · ${copy("gemessen", "measured")} ${percent(uptime([activeDay]).coverage)}`
                          : copy(
                              "Für diesen Tag liegen keine Messwerte vor.",
                              "No measurements recorded for this day.",
                            )}
                      </span>
                    </div>
                    <div className={styles.dayNavigation}>
                      <button
                        type="button"
                        onClick={() => selectOffset(-1)}
                        disabled={activeIndex <= 0}
                        aria-label={copy("Vorheriger Tag", "Previous day")}
                      >
                        <ChevronLeft size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={() => selectOffset(1)}
                        disabled={
                          activeIndex < 0 || activeIndex >= buckets.length - 1
                        }
                        aria-label={copy("Nächster Tag", "Next day")}
                      >
                        <ChevronRight size={16} />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
          {historyFailed && (
            <p className={styles.notice} role="status">
              <TriangleAlert size={16} />
              {copy(
                "Der Verlauf konnte gerade nicht aktualisiert werden. Zuletzt geladene Messungen bleiben sichtbar. Neuer Versuch in 30 Sekunden.",
                "History could not be refreshed. Previously loaded measurements remain visible. Retrying in 30 seconds.",
              )}
            </p>
          )}
        </section>

        <section data-public-reveal className={styles.notes} aria-labelledby="measurements-title">
          <div>
            <ShieldCheck size={21} />
            <h2 id="measurements-title">
              {copy(
                "Messwerte statt Vermutungen.",
                "Measurements, not guesses.",
              )}
            </h2>
          </div>
          <p>
            {copy(
              "Prozente beziehen sich auf die tatsächlich gemessene Zeit im gewählten Zeitraum. Messlücken bleiben grau und zählen nicht als erfolgreiche Prüfungen. Heute wird bis zur letzten Aktualisierung gezählt; alle Tage richten sich nach UTC.",
              "Percentages use the time actually monitored in the selected range. Gaps stay gray and do not count as successful checks. Today runs up to the latest update; all dates use UTC.",
            )}
          </p>
          <p>
            {snapshot?.source === "monitor"
              ? copy(
                  "Der unabhängige Statusdienst beobachtet die Dienste von außen. Die Messabdeckung zeigt dir, wie viel des Zeitraums aufgezeichnet wurde.",
                  "The independent status service checks services externally. Measurement coverage shows how much of the range was recorded.",
                )
              : copy(
                  "Aktuell prüft die Website die Verbindung zum Bot-Server und zur API direkt. Der Website-Status bestätigt die Antwort dieses Web-Dienstes. Ein unabhängiger Verlauf ist momentan nicht verfügbar; vergangene Verfügbarkeit bleibt deshalb offen.",
                  "The website currently checks its connection to the bot server and API directly. Website status confirms this web service is responding. Independent history is currently unavailable, so past availability remains unconfirmed.",
                )}
          </p>
          {history?.persistent === false && (
            <p className={styles.storageNotice}>
              {copy(
                "Die Aufzeichnung ist nicht dauerhaft gespeichert und kann nach einem Neustart erneut beginnen.",
                "History is not stored persistently and may restart after a service reboot.",
              )}
            </p>
          )}
        </section>
        <footer className={styles.footer}>
          <span>
            <Activity size={14} /> CloudTIX{" "}
            {copy("Systemstatus", "system status")}
          </span>
          <Link href="/docs">
            {copy("Hilfe & Dokumentation", "Help & documentation")}
            <ArrowRight size={13} />
          </Link>
        </footer>
      </div>
    </main>
  );
}
