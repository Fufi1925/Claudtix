"use client";

import Link from "next/link";
import { ChevronRight, RefreshCw } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import {
  SERVICE_IDS,
  currentState,
  disruptions,
  overallState,
  serviceDays,
  uptime,
  type ServiceId,
  type ServiceState,
  type StatusDay,
} from "@/lib/public-status";
import { DayChart } from "./day-chart";
import { Segmented } from "./segmented";
import { ServiceSheet } from "./service-sheet";
import { StatusGlyph } from "./status-glyph";
import { ABOUT, CHECKS, IMPACT, NAMES, STATES, statusText } from "./status-text";
import { HISTORY_DAYS, useStatus } from "./use-status";
import styles from "./status.module.css";

const FIRST_ENTRIES = 5;

export function StatusPage({ supportInvite }: { supportInvite: string }) {
  const { language } = useLanguage();
  const text = useMemo(() => statusText(language), [language]);
  const { t, pick } = text;
  const { snapshot, history, metrics, now, failed, historyFailed, checking, refresh } = useStatus();
  const [range, setRange] = useState(HISTORY_DAYS);
  // The phone calendar starts with one month so today is visible at once.
  const [sheetRange, setSheetRange] = useState(30);
  const [open, setOpen] = useState<ServiceId | null>(null);
  const [expanded, setExpanded] = useState<ServiceId | null>(null);
  const [allEntries, setAllEntries] = useState(false);
  const closeSheet = useCallback(() => setOpen(null), []);

  const loaded = now > 0;
  const stateOf = (id: ServiceId): ServiceState =>
    failed ? "unknown" : currentState(snapshot?.components?.[id], now);
  const states = SERVICE_IDS.map(stateOf);
  const overall = loaded
    ? overallState(states, !failed && snapshot?.maintenance === true)
    : "unknown";

  // The clock ticks every few seconds; the chart only needs a new minute.
  const minute = Math.floor(now / 60) * 60;
  const days = useMemo(() => {
    if (!minute || !history) return null;
    return Object.fromEntries(
      SERVICE_IDS.map((id) => [id, serviceDays(history, id, range, minute + 60)]),
    ) as Record<ServiceId, StatusDay[]>;
  }, [history, range, minute]);
  const sheetDays = useMemo(
    () => (minute && history && open ? serviceDays(history, open, sheetRange, minute + 60) : null),
    [history, open, sheetRange, minute],
  );
  const measured = !!days && SERVICE_IDS.some((id) => uptime(days[id]).percent !== null);
  // A short record must not read like a clean record for the whole range.
  const firstShown = days?.website[0]?.start ?? 0;
  const firstMeasured = days
    ? Math.min(...SERVICE_IDS.flatMap((id) => days[id].filter((day) => day.known_seconds > 0).map((day) => day.start)))
    : 0;
  const historyPending = !history && !historyFailed;
  const entries = days ? disruptions(days) : [];

  const affected = SERVICE_IDS.filter((_, i) => ["down", "degraded"].includes(states[i]));
  const unconfirmed = SERVICE_IDS.filter((_, i) => states[i] === "unknown");
  const list = (ids: ServiceId[]) =>
    new Intl.ListFormat(text.locale, { type: "conjunction" }).format(ids.map((id) => pick(NAMES[id])));

  const headline = !loaded
    ? t("Status wird geprüft", "Checking status")
    : failed
      ? t("Status nicht abrufbar", "Status unavailable")
      : overall === "operational"
        ? t("Alle Dienste laufen", "All services are running")
        : overall === "maintenance"
          ? t("Wartungsarbeiten", "Maintenance in progress")
          : overall === "unknown"
            ? t("Status teilweise unbestätigt", "Status partly unconfirmed")
            : affected.length > 1
              ? t("Mehrere Dienste sind gestört", "Several services are disrupted")
              : overall === "down"
                ? `${pick(NAMES[affected[0]])}${t(" ist ausgefallen", " is down")}`
                : `${pick(NAMES[affected[0]])}${t(" ist eingeschränkt", " is degraded")}`;
  const explanation = !loaded
    ? t("Das dauert nur einen Moment.", "This only takes a moment.")
    : failed
      ? t(
          "Die Prüfung hat keine Antwort bekommen. Das kann auch an deiner Internetverbindung liegen. Der nächste Versuch startet automatisch.",
          "The check got no answer. Your internet connection may be the cause. The next attempt starts automatically.",
        )
      : overall === "operational"
        ? t("Die letzte Prüfung hat keine Störung gefunden.", "The latest check found no disruption.")
        : overall === "maintenance"
          ? snapshot?.maintenance_note ||
            t("Einzelne Funktionen können kurz ausfallen.", "Some features may be briefly unavailable.")
          : overall === "unknown"
            ? `${t("Keine aktuelle Messung für", "No current measurement for")} ${list(unconfirmed)}.`
            : affected.length > 1
              ? `${t("Betroffen:", "Affected:")} ${list(affected)}.`
              : states.every((state) => ["operational", "down", "degraded"].includes(state))
                ? t("Alle anderen Dienste laufen.", "All other services are running.")
                : t("Nicht alle anderen Dienste sind bestätigt.", "Not every other service is confirmed.");

  const checkedAt = Math.max(
    0,
    ...SERVICE_IDS.map((id) => snapshot?.components?.[id]?.checked_at ?? 0).filter(Number.isFinite),
  );
  const clock = (unix: number) =>
    new Date(unix * 1000).toLocaleTimeString(text.locale, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const checkedLabel = checkedAt ? `${t("Geprüft um", "Checked at")} ${clock(checkedAt)}` : "";

  const response = (id: ServiceId) => {
    const value = snapshot?.components?.[id]?.latency_ms;
    return stateOf(id) !== "unknown" && typeof value === "number" && Number.isFinite(value)
      ? `${Math.round(value)} ms`
      : null;
  };
  /** Measured values only; anything unknown is left out instead of shown as 0. */
  const factsOf = (id: ServiceId): [string, string][] => {
    const facts: [string, string][] = [];
    const time = response(id);
    if (time) facts.push([t("Antwortzeit", "Response time"), time]);
    if (id === "bot" && metrics && stateOf(id) === "operational") {
      const add = (key: string, label: string, unit = "") => {
        const value = metrics[key];
        if (typeof value === "number") facts.push([label, `${Math.round(value).toLocaleString(text.locale)}${unit}`]);
      };
      add("discord_latency_ms", t("Verzögerung zu Discord", "Delay to Discord"), " ms");
      add("servers", t("Discord-Server", "Discord servers"));
      add("users", t("Nutzer auf diesen Servern", "Users in these servers"));
    }
    const at = snapshot?.components?.[id]?.checked_at;
    if (at && Number.isFinite(at)) facts.push([t("Zuletzt geprüft", "Last checked"), clock(at)]);
    return facts;
  };
  const explain = (id: ServiceId) => (
    <>
      <div>
        <dt>{t("Das prüfen wir", "What we check")}</dt>
        <dd>{pick(CHECKS[id])}</dd>
      </div>
      <div>
        <dt>{t("Bei einem Ausfall", "During an outage")}</dt>
        <dd>{pick(IMPACT[id])}</dd>
      </div>
    </>
  );
  const ranges = [7, 30, 90].map((value) => ({ value, label: `${value} ${t("Tage", "days")}` }));
  const rangeLabel = t("Zeitraum", "Time range");
  const noHistory = historyFailed && !measured
    ? t(
        "Die unabhängige Überwachung ist gerade nicht erreichbar. Den Zustand oben prüft die Website direkt. Vergangene Tage lassen sich so nicht belegen, deshalb zeigen wir hier keine Werte.",
        "The independent monitoring cannot be reached right now. The website checks the state above directly. Past days cannot be confirmed that way, so we show no figures here.",
      )
    : t(
        "Für diesen Zeitraum gibt es noch keine Messungen.",
        "There are no measurements for this period yet.",
      );

  return (
    <main className={`${styles.page} theme-filter-reset`} data-status-page data-no-translate>
      <div className={styles.container}>
        <div className={styles.toolbar}>
          <h1>{t("Systemstatus", "System status")}</h1>
          <button
            type="button"
            className={styles.refresh}
            onClick={refresh}
            aria-disabled={checking}
            aria-label={t("Status jetzt prüfen", "Check status now")}
          >
            <RefreshCw size={18} aria-hidden="true" data-busy={checking || undefined} />
            <span>{t("Jetzt prüfen", "Check now")}</span>
          </button>
        </div>

        <section
          className={styles.hero}
          data-state={overall}
          data-status-overall={loaded ? overall : "checking"}
          aria-label={t("Aktueller Zustand", "Current state")}
        >
          <span className={styles.heroGlyph} data-pending={!loaded || undefined}>
            <StatusGlyph key={overall} state={overall} size={72} draw />
          </span>
          <div className={styles.heroText} key={headline}>
            <div role="status">
              <p className={styles.headline}>{headline}</p>
              <p className={styles.explanation}>{explanation}</p>
            </div>
            <p className={styles.checked}>{checkedLabel || "\u00a0"}</p>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="status-services">
          <div className={styles.sectionHead}>
            <h2 id="status-services">{t("Dienste", "Services")}</h2>
            {measured && (
              <div className={styles.wideOnly}>
                <Segmented label={rangeLabel} value={range} options={ranges} onChange={setRange} />
              </div>
            )}
          </div>

          <ul className={styles.services}>
            {SERVICE_IDS.map((id, index) => {
              const state = stateOf(id);
              const share = days ? uptime(days[id]).percent : null;
              const label = loaded ? pick(STATES[state]) : t("Wird geprüft", "Checking");
              const time = response(id);
              return (
                <li key={id} data-service={id} style={{ "--row": index } as React.CSSProperties}>
                  <div className={styles.row}>
                    <StatusGlyph key={state} state={state} size={24} />
                    <div className={styles.rowName}>
                      <h3>{pick(NAMES[id])}</h3>
                      <p>{pick(ABOUT[id])}</p>
                    </div>
                    <p className={styles.rowState} data-state={loaded ? state : "unknown"}>
                      <strong>{label}</strong>
                      {time && (
                        <span>
                          {t("Antwort in", "Responds in")} {time}
                        </span>
                      )}
                    </p>
                    <ChevronRight data-open={expanded === id || undefined} className={styles.chevron} size={18} aria-hidden="true" />
                    <button
                      type="button"
                      className={styles.rowButton}
                      onClick={() => setOpen(id)}
                      aria-haspopup="dialog"
                      aria-label={`${pick(NAMES[id])}, ${label}${share === null ? "" : `, ${text.percent(share)} ${t("verfügbar", "available")}`}. ${t("Details öffnen", "Open details")}`}
                    />
                    <button
                      type="button"
                      className={styles.rowToggle}
                      onClick={() => setExpanded(expanded === id ? null : id)}
                      aria-expanded={expanded === id}
                      aria-controls={`status-details-${id}`}
                      aria-label={`${pick(NAMES[id])}, ${label}. ${t("Details", "Details")}`}
                    />
                  </div>
                  <div
                    id={`status-details-${id}`}
                    className={styles.details}
                    data-open={expanded === id || undefined}
                    inert={expanded !== id}
                  >
                    <div>
                      <dl>
                        {factsOf(id).map(([name, value]) => (
                          <div key={name}>
                            <dt>{name}</dt>
                            <dd>{value}</dd>
                          </div>
                        ))}
                      </dl>
                      <dl>{explain(id)}</dl>
                    </div>
                  </div>
                  {days && share !== null && (
                    <DayChart key={range} id={id} days={days[id]} text={text} variant="bars" />
                  )}
                  {historyPending && <div className={styles.barsPending} aria-hidden="true" />}
                </li>
              );
            })}
          </ul>
          {measured && (
            <p className={`${styles.legend} ${styles.wideOnly}`}>
              {(["operational", "degraded", "down", "maintenance", "unknown"] as const).map((state) => (
                <span key={state} data-day-state={state}>
                  <i aria-hidden="true" />
                  {state === "unknown" ? t("Keine Messung", "No measurement") : pick(STATES[state])}
                </span>
              ))}
            </p>
          )}
        </section>

        <section className={styles.section} aria-labelledby="status-history" aria-busy={historyPending}>
          <div className={styles.sectionHead}>
            <h2 id="status-history">{t("Frühere Störungen", "Past disruptions")}</h2>
          </div>
          {!measured ? (
            <p className={styles.note} data-history-missing={!historyPending || undefined}>
              {historyPending ? t("Verlauf wird geladen.", "Loading history.") : noHistory}
            </p>
          ) : entries.length === 0 ? (
            <p className={styles.note}>
              {firstMeasured && firstMeasured > firstShown
                ? t(
                    `Gemessen wird seit ${text.date(firstMeasured)}. Seitdem gab es keine gemessene Störung.`,
                    `Measurements started on ${text.date(firstMeasured)}. No disruption has been measured since.`,
                  )
                : t(
                    `In den letzten ${range} Tagen wurde keine Störung gemessen.`,
                    `No disruption was measured in the last ${range} days.`,
                  )}
            </p>
          ) : (
            <>
              <ul className={styles.entries}>
                {entries.slice(0, allEntries ? undefined : FIRST_ENTRIES).map((entry) => (
                  <li key={`${entry.id}-${entry.day.start}`}>
                    <StatusGlyph state={entry.state} size={20} />
                    <span>
                      <strong>{pick(NAMES[entry.id])}</strong>
                      <span>{text.day(entry.day)}</span>
                    </span>
                    <time dateTime={new Date(entry.day.start * 1000).toISOString().slice(0, 10)}>
                      {text.date(entry.day.start, "entry")}
                    </time>
                  </li>
                ))}
              </ul>
              {entries.length > FIRST_ENTRIES && (
                <button
                  type="button"
                  className={styles.more}
                  aria-expanded={allEntries}
                  onClick={() => setAllEntries(!allEntries)}
                >
                  {allEntries
                    ? t("Weniger anzeigen", "Show less")
                    : t(`Alle ${entries.length} anzeigen`, `Show all ${entries.length}`)}
                </button>
              )}
            </>
          )}
          {measured && historyFailed && (
            <p className={styles.footnote}>
              {t(
                "Der Verlauf ließ sich gerade nicht aktualisieren. Du siehst den zuletzt geladenen Stand.",
                "The history could not be refreshed. You are seeing the last loaded state.",
              )}
            </p>
          )}
        </section>

        <section className={styles.help} aria-labelledby="status-help">
          <div>
            <h2 id="status-help">{t("Bei dir geht etwas nicht?", "Something not working for you?")}</h2>
            <p>
              {t(
                "Schreib uns, auch wenn hier alles läuft. Nenne den Server, die Funktion und die Uhrzeit.",
                "Tell us, even if everything is running here. Include the server, the feature and the time.",
              )}
            </p>
          </div>
          <a href={supportInvite} target="_blank" rel="noopener noreferrer">
            {t("Problem melden", "Report a problem")}
          </a>
        </section>

        <details className={styles.method}>
          <summary>
            {t("So messen wir", "How we measure")}
            <ChevronRight size={18} aria-hidden="true" />
          </summary>
          <div>
            <p>
              {snapshot?.source === "monitor"
                ? t(
                    "Ein eigener Statusdienst prüft alle vier Dienste von außen. Diese Seite fragt das Ergebnis alle 30 Sekunden ab.",
                    "A separate status service checks all four services from outside. This page asks for the result every 30 seconds.",
                  )
                : t(
                    "Zurzeit prüft die Website den Bot-Server und die API direkt, alle 30 Sekunden. Der Punkt Website bestätigt nur, dass diese Seite antwortet.",
                    "Right now the website checks the bot server and the API directly, every 30 seconds. The website entry only confirms that this page responds.",
                  )}
            </p>
            <p>
              {t(
                "Prozentwerte beziehen sich nur auf die gemessene Zeit und werden abgerundet. Lücken zählen nicht als verfügbar. Einschränkungen, Ausfälle und Wartung senken den Wert. Ein Tag läuft von 0 bis 24 Uhr UTC.",
                "Percentages cover measured time only and are rounded down. Gaps do not count as available. Degraded service, outages and maintenance lower the figure. A day runs from 0:00 to 24:00 UTC.",
              )}
            </p>
            {measured && days && (
              <p>
                {t("Gemessener Anteil des Zeitraums:", "Measured share of the period:")}{" "}
                {SERVICE_IDS.map((id) => `${pick(NAMES[id])} ${text.percent(uptime(days[id]).coverage)}`).join(", ")}.
              </p>
            )}
            {history?.persistent === false && (
              <p>
                {t(
                  "Der Verlauf wird derzeit nicht dauerhaft gespeichert und kann nach einem Neustart neu beginnen.",
                  "The history is currently not stored permanently and may start over after a restart.",
                )}
              </p>
            )}
            <p>
              {t(
                "Alle Angaben sind Messwerte und keine zugesicherte Verfügbarkeit.",
                "All figures are measurements, not a guaranteed level of availability.",
              )}{" "}
              <Link href="/terms">{t("Nutzungsbedingungen", "Terms of Service")}</Link>
            </p>
          </div>
        </details>
      </div>

      {open && (
        <ServiceSheet title={pick(NAMES[open])} closeLabel={t("Schließen", "Close")} onClosed={closeSheet}>
          <dl className={styles.facts}>
            <div>
              <dt>{t("Zustand", "State")}</dt>
              <dd>
                <StatusGlyph state={stateOf(open)} size={18} />
                {loaded ? pick(STATES[stateOf(open)]) : t("Wird geprüft", "Checking")}
              </dd>
            </div>
            {factsOf(open).map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
            <div>
              <dt>{t("Umfasst", "Covers")}</dt>
              <dd>{pick(ABOUT[open])}</dd>
            </div>
          </dl>
          <dl className={styles.explain}>{explain(open)}</dl>
          {sheetDays && uptime(sheetDays).percent !== null ? (
            <>
              <Segmented label={rangeLabel} value={sheetRange} options={ranges} onChange={setSheetRange} />
              <DayChart key={sheetRange} id={open} days={sheetDays} text={text} variant="calendar" />
              <p className={styles.legend}>
                {(["degraded", "down", "maintenance", "unknown"] as const).map((state) => (
                  <span key={state} data-day-state={state}>
                    <i aria-hidden="true" />
                    {state === "unknown" ? t("Keine Messung", "No measurement") : pick(STATES[state])}
                  </span>
                ))}
              </p>
            </>
          ) : (
            <p className={styles.note}>
              {historyPending ? t("Verlauf wird geladen.", "Loading history.") : noHistory}
            </p>
          )}
        </ServiceSheet>
      )}
    </main>
  );
}
