"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, MessageSquare, Moon, Users } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { SwitchToggle } from "@/components/dashboard/form-elements";
import { WebsiteSelect } from "@/components/ui/website-select";
import styles from "./ticket-notify-panel.module.css";

type Direction = "user" | "staff";
type DurationKey = `${Direction}_${"delay" | "cooldown"}`;
type Settings = Record<DurationKey, number> &
  Record<`${Direction}_dm_enabled` | "quiet_enabled", boolean> &
  Record<"quiet_start" | "quiet_end", number>;
type Limits = Partial<Record<DurationKey, { min: number; max: number }>>;

function isSettings(data: unknown): data is Settings {
  if (!data || typeof data !== "object") return false;
  const values = data as Record<string, unknown>;
  return ["user_dm_enabled", "staff_dm_enabled", "quiet_enabled"].every(key => typeof values[key] === "boolean")
    && ["user_delay", "staff_delay", "user_cooldown", "staff_cooldown", "quiet_start", "quiet_end"]
      .every(key => Number.isInteger(values[key]));
}

function useCopy() {
  const { language } = useLanguage();
  return (de: string, en: string) => language === "en" ? en : de;
}

// Edit in minutes and keep untouched server values in seconds, including
// durations that cannot be represented exactly as decimal minutes.
function DurationField({ label, hint, value, limits, onChange, disabled }: {
  label: string; hint: string; value: number; limits: { min: number; max: number };
  onChange: (seconds: number) => void; disabled: boolean;
}) {
  const t = useCopy();
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const minutes = (s: number) => String(Math.round((s / 60) * 1000) / 1000).replace(".", t(",", "."));
  const unit = t("Minuten", "minutes");
  function commit() {
    if (draft === null) return;
    const input = draft.trim().replace(",", ".");
    const seconds = Math.round(Number(input) * 60);
    setDraft(null);
    if (!/^\d*\.?\d+$/.test(input) || seconds < limits.min || seconds > limits.max) {
      setError(true);
      return;
    }
    setError(false);
    if (seconds !== value) onChange(seconds);
  }

  return <div className={styles.field}>
    <label htmlFor={id}>{label}<span className="sr-only"> ({unit})</span></label>
    <div className={styles.value}>
      <input id={id} type="text" inputMode="decimal" autoComplete="off" disabled={disabled}
        aria-describedby={id + "-hint"} value={draft ?? minutes(value)}
        onChange={event => { setError(false); setDraft(event.currentTarget.value); }}
        onBlur={commit}
        onKeyDown={event => {
          if (event.key === "Escape" && draft !== null) {
            event.stopPropagation();
            setDraft(null);
            setError(false);
          } else if (event.key === "Enter") {
            event.preventDefault();
            commit();
          }
        }} />
      <span>{unit}</span>
    </div>
    <p id={id + "-hint"}>{hint}</p>
    {error && <p role="alert">{t(
      `Bitte gib ${minutes(limits.min)} bis ${minutes(limits.max)} Minuten ein. Der bisherige Wert bleibt erhalten.`,
      `Enter ${minutes(limits.min)} to ${minutes(limits.max)} minutes. Your previous value is unchanged.`,
    )}</p>}
  </div>;
}

export function TicketNotifyPanel({ guildId }: { guildId: string }) {
  const t = useCopy();
  const id = useId();
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [limits, setLimits] = useState<Limits>({});
  const [pending, setPending] = useState<Partial<Record<Direction, number>>>({});
  const confirmed = useRef<Settings | null>(null);
  const changes = useRef<Partial<Settings>[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let current = true;
    setLoading(true);
    api.getTicketNotify(guildId).then(data => {
      if (!current || !isSettings(data?.settings)) return;
      confirmed.current = data.settings;
      setSettings(data.settings);
      setLimits(data.limits ?? {});
      setPending(data.pending ?? {});
    }).catch(() => {
      if (current) setSettings(null);
    }).finally(() => {
      if (current) setLoading(false);
    });
    return () => { current = false; };
  }, [guildId, attempt]);

  // A blur may be followed immediately by a switch or a second edit.
  // Serialize PATCH calls and keep subsequent edits visible while saving.
  async function patch(change: Partial<Settings>) {
    if (!confirmed.current) return;
    const queue = changes.current;
    queue.push(change);
    setSettings(previous => previous && { ...previous, ...change });
    if (queue.length > 1) return;
    setSaving(true);
    while (queue.length) {
      try {
        const data = await api.saveTicketNotify(guildId, queue[0]);
        if (!isSettings(data?.settings)) throw new Error();
        confirmed.current = data.settings;
      } catch {
        toast.error(t("Die Änderung konnte nicht gespeichert werden. Bitte versuche es erneut.",
          "Couldn’t save your change. Please try again."));
      }
      queue.shift();
      setSettings(Object.assign({}, confirmed.current, ...queue));
    }
    setSaving(false);
  }

  if (loading) return <p role="status">{t("Erinnerungen werden geladen …", "Loading reminders…")}</p>;
  if (!settings) return <div className={styles.retry}>
    <p role="alert">{t("Die Erinnerungen konnten nicht geladen werden.", "Couldn’t load reminders.")}</p>
    <button type="button" onClick={() => setAttempt(n => n + 1)}>{t("Erneut versuchen", "Try again")}</button>
  </div>;

  const quiet = t("Ruhezeit", "Quiet hours");
  return <div className={styles.panel} data-no-translate>
    <span className="sr-only" role="status">{saving && t("Wird gespeichert …", "Saving…")}</span>
    {(["user", "staff"] as const).map(direction => {
      const team = direction === "staff";
      const title = team ? t("Team erinnern", "Remind staff") : t("Ersteller erinnern", "Remind the ticket creator");
      const Icon = team ? Users : MessageSquare;
      const enabled = settings[`${direction}_dm_enabled`];
      const count = pending[direction];
      return <section key={direction} className={styles.section} aria-labelledby={id + direction}>
        <div className={styles.heading}>
          <Icon aria-hidden size={19} />
          <h4 id={id + direction}>{title}</h4>
          <SwitchToggle label={title} checked={enabled} onCheckedChange={v => patch({ [`${direction}_dm_enabled`]: v })} />
        </div>
        <p>{team
          ? t("Wartet der Ersteller auf eine Antwort, bekommt das zuletzt aktive Teammitglied eine Direktnachricht.",
              "When the creator is waiting for a reply, the last staff member to respond gets a direct message.")
          : t("Der Ersteller bekommt eine Direktnachricht, wenn er dem Team noch nicht geantwortet hat.",
              "The creator gets a direct message if they haven’t replied to the team.")}</p>
        <div className={styles.columns}>
          {(["delay", "cooldown"] as const).map(kind => {
            const delay = kind === "delay";
            const key = `${direction}_${kind}` as const;
            return <DurationField key={key} disabled={!enabled}
              label={delay ? t("Wartezeit", "Delay") : t("Mindestabstand", "Minimum interval")}
              hint={delay ? t("Bis zur ersten Erinnerung.", "Before the first reminder.")
                : t("Zwischen zwei Erinnerungen im selben Ticket.", "Between reminders for this ticket.")}
              limits={limits[key] ?? (delay ? { min: 30, max: 86400 } : { min: 60, max: 604800 })}
              value={settings[key]} onChange={seconds => patch({ [key]: seconds })} />;
          })}
        </div>
        {count != null && count > 0 && <p>{count === 1
          ? t("Eine Erinnerung steht aus.", "One reminder pending.")
          : t(`${count} Erinnerungen stehen aus.`, `${count} reminders pending.`)}</p>}
      </section>;
    })}
    <section className={styles.section} aria-labelledby={id + "-quiet"}>
      <div className={styles.heading}>
        <Moon size={19} aria-hidden />
        <h4 id={id + "-quiet"}>{quiet}</h4>
        <SwitchToggle label={quiet} checked={settings.quiet_enabled}
          onCheckedChange={v => patch({ quiet_enabled: v })} />
      </div>
      <p>{t("Pausiere alle Erinnerungen, auch über Mitternacht. Die Uhrzeiten gelten in UTC.",
        "Pause all reminders, including overnight. Times are in UTC.")}</p>
      <div className={styles.columns}>
        {(["quiet_start", "quiet_end"] as const).map(key =>
          <div className={styles.field} key={key}>
            <label htmlFor={id + key}>{key === "quiet_start" ? t("Von", "From") : t("Bis", "Until")} (UTC)</label>
            <WebsiteSelect id={id + key} value={settings[key]} disabled={!settings.quiet_enabled}
              onChange={e => patch({ [key]: Number(e.target.value) })}>
              {Array.from({ length: 24 }, (_, i) =>
                <option key={i} value={i}>{String(i).padStart(2, "0")}:00</option>)}
            </WebsiteSelect>
          </div>)}
      </div>
      {settings.quiet_enabled && settings.quiet_start === settings.quiet_end && <p role="status">
        {t("Bei gleichen Uhrzeiten gibt es keine Pause.", "Matching times mean reminders stay on.")}
      </p>}
    </section>
    <details className={styles.rules}>
      <summary>{t("Wann sendet der Bot eine Erinnerung?", "When does the bot send reminders?")}<ChevronDown size={18} aria-hidden /></summary>
      <ul>
        <li>{t("Erinnerungen beginnen nach der ersten Teamantwort. Aktiviere sie für jede Seite einzeln.",
          "Reminders start after the first staff reply. Enable them separately for each side.")}</li>
        <li>{t("Wer vor Ablauf der Wartezeit antwortet, bekommt keine Erinnerung.",
          "Anyone who replies before the delay ends won’t get a reminder.")}</li>
        <li>{t("Während der Ruhezeit pausieren beide Seiten. Für jedes Ticket gilt der gewählte Mindestabstand.",
          "Quiet hours apply to both sides. Each ticket follows the selected minimum interval.")}</li>
        <li><code>&gt;sleep</code> {t("pausiert beide Seiten, bis du das Ticket schließt oder mit",
          "pauses both sides until you close the ticket or resume reminders with")} <code>&gt;wake</code>{t(" fortfährst.", ".")}</li>
        <li>{t("Sind Direktnachrichten gesperrt, startet der Mindestabstand erst nach erfolgreicher Zustellung.",
          "If direct messages are blocked, the minimum interval starts only after successful delivery.")}</li>
      </ul>
    </details>
  </div>;
}
