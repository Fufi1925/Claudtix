"use client";

import { useRef, useState } from "react";
import { dayState, uptime, type ServiceId, type StatusDay } from "@/lib/public-status";
import type { StatusText } from "./status-text";
import styles from "./status.module.css";

/**
 * One measured day per element. `bars` is the wide desktop strip, `calendar`
 * the phone version with full-size touch targets. Both share the same roving
 * focus, so the whole range is a single Tab stop.
 */
export function DayChart({
  id,
  days,
  text,
  variant,
}: {
  id: ServiceId;
  days: StatusDay[];
  text: StatusText;
  variant: "bars" | "calendar";
}) {
  const { t } = text;
  const [chosen, setChosen] = useState<number | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const last = days.length - 1;
  const find = (start: number | null) =>
    start === null ? -1 : days.findIndex((day) => day.start === start);
  const focusIndex = find(chosen) < 0 ? last : find(chosen);
  const shownIndex = find(hovered) >= 0 ? find(hovered) : find(chosen);
  const shown = days[shownIndex];
  const calendar = variant === "calendar";
  const total = uptime(days);

  const move = (event: React.KeyboardEvent) => {
    const step = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: calendar ? -7 : 0,
      ArrowDown: calendar ? 7 : 0,
      Home: -days.length,
      End: days.length,
    }[event.key];
    if (!step) return;
    event.preventDefault();
    const target = Math.max(0, Math.min(last, focusIndex + step));
    setChosen(days[target].start);
    root.current?.querySelectorAll("button")[target]?.focus();
  };

  // Monday first: 1 January 1970 was a Thursday.
  const offset = days[0] ? (Math.floor(days[0].start / 86400) + 3) % 7 : 0;
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Date((4 + i) * 86400_000).toLocaleDateString(text.locale, {
      timeZone: "UTC",
      weekday: "short",
    }).slice(0, 2),
  );

  const readout = (
    <p className={styles.readout} data-detail={shown ? "" : undefined}>
      {shown ? (
        <>
          <strong>{text.date(shown.start)}</strong> {text.day(shown)}
        </>
      ) : (
        <>
          <strong>{text.percent(total.percent)}</strong>{" "}
          {t("verfügbar in der gemessenen Zeit", "available in the measured time")}
        </>
      )}
    </p>
  );

  return (
    <div className={calendar ? styles.calendar : styles.bars}>
      {calendar && readout}
      {calendar && (
        <div className={styles.weekdays} aria-hidden="true">
          {weekdays.map((name, i) => (
            <span key={i}>{name}</span>
          ))}
        </div>
      )}
      <div
        ref={root}
        className={styles.days}
        role="group"
        aria-label={t(
          `Tagesverlauf, ${days.length} Tage. Mit den Pfeiltasten wechseln.`,
          `Daily history, ${days.length} days. Use the arrow keys to move.`,
        )}
        onKeyDown={move}
        onPointerLeave={() => setHovered(null)}
      >
        {days.map((day, index) => (
          <button
            type="button"
            key={day.start}
            data-day-state={dayState(day)}
            data-day={`${id}-${index}`}
            aria-label={text.dayLabel(day)}
            aria-pressed={chosen === day.start}
            data-shown={shownIndex === index || undefined}
            tabIndex={index === focusIndex ? 0 : -1}
            style={
              {
                "--i": index / Math.max(1, last),
                ...(calendar && index === 0 ? { gridColumnStart: offset + 1 } : {}),
              } as React.CSSProperties
            }
            onClick={() => setChosen(chosen === day.start ? null : day.start)}
            onFocus={(event) => {
              if (event.currentTarget.matches(":focus-visible")) setChosen(day.start);
            }}
            onPointerEnter={(event) => {
              if (event.pointerType === "mouse") setHovered(day.start);
            }}
          >
            {calendar && (
              <span aria-hidden="true">
                {(index === 0 || new Date(day.start * 1000).getUTCDate() === 1) && (
                  <small>
                    {new Date(day.start * 1000).toLocaleDateString(text.locale, { timeZone: "UTC", month: "short" })}
                  </small>
                )}
                {new Date(day.start * 1000).getUTCDate()}
                <i />
              </span>
            )}
          </button>
        ))}
      </div>
      {!calendar && (
        <div className={styles.axis}>
          <span>{days[0] && text.date(days[0].start, "short")}</span>
          {readout}
          <span>{t("Heute", "Today")}</span>
        </div>
      )}
    </div>
  );
}
