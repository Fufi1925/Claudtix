"use client";

import { Crown, RotateCcw, Volume2 } from "lucide-react";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import styles from "./server-stats-custom.module.css";

export type CounterStyle = { name: string; emoji: string };
export type CounterStyles = Record<string, CounterStyle>;

export function counterStyleChanges(current: CounterStyles, saved: CounterStyles) {
  const changes: Record<string, CounterStyle | null> = {};
  for (const kind of new Set([...Object.keys(current), ...Object.keys(saved)])) {
    if (current[kind]?.name !== saved[kind]?.name || current[kind]?.emoji !== saved[kind]?.emoji)
      changes[kind] = current[kind] || null;
  }
  return changes;
}

export function counterName(style: CounterStyle, count: number) {
  return `${style.emoji ? style.emoji + " " : ""}${style.name}: ${count}`;
}

export function ServerStatsStyle({ kind, value, fallback, count, premium, blocked, onChange }: {
  kind: string; value?: CounterStyle; fallback: CounterStyle; count: number;
  premium: boolean; blocked: boolean; onChange: (value: CounterStyle | null) => void;
}) {
  const de = useWebsiteLocale().startsWith("de");
  const copy = (deText: string, enText: string) => de ? deText : enText;
  const draft = value || fallback;
  return <div className={styles.styleEditor} data-no-translate data-counter-style={kind}>
    <div className={styles.styleHeading}>
      <span><Crown size={12} />{copy("Eigener Text & Emoji", "Custom text & emoji")} · Premium</span>
      <button type="button" disabled={blocked || !value} aria-label={copy("Standard wiederherstellen", "Restore default")}
        onClick={() => onChange(null)}><RotateCcw size={13} />{copy("Zurücksetzen", "Reset")}</button>
    </div>
    <fieldset className={styles.fields} disabled={blocked || !premium}>
      <div className={styles.name}>
        <label htmlFor={`counter-name-${kind}`}>{copy("Text des Zählers", "Counter text")}</label>
        <input id={`counter-name-${kind}`} value={draft.name} maxLength={60}
          onChange={event => onChange({ ...draft, name: event.target.value })} />
      </div>
      <div className={styles.icon}>
        <label htmlFor={`counter-emoji-${kind}`}>Emoji</label>
        <input id={`counter-emoji-${kind}`} value={draft.emoji} maxLength={32}
          onChange={event => onChange({ ...draft, emoji: event.target.value })} />
      </div>
      <div className={styles.emojiChoices} aria-label={copy("Emoji auswählen", "Choose emoji")}>
        {["👥", "⭐", "🎮", "🛡️", "💎", "🚀", "🏆", ""].map(icon =>
          <button type="button" key={icon} aria-label={icon || copy("Ohne Emoji", "No emoji")}
            aria-pressed={draft.emoji === icon} onClick={() => onChange({ ...draft, emoji: icon })}>{icon || "∅"}</button>)}
        <span>{copy("Normale Emojis einfügen oder auswählen. Discord zeigt Custom-Emoji-Bilder in Kanalnamen nicht an.",
          "Paste or choose regular emojis. Discord cannot display custom emoji images in channel names.")}</span>
      </div>
    </fieldset>
    <div className={styles.preview}><Volume2 size={14} /><span>{counterName(premium ? draft : fallback, count)}</span></div>
    {!premium && <p className={styles.note}>{copy("Eigene Texte und Emojis sind mit Premium verfügbar. Ohne Premium wird der Standard angezeigt.",
      "Custom text and emojis require Premium. The default is displayed without Premium.")}</p>}
  </div>;
}
