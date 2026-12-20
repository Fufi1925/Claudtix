"use client";
import { DashboardHeadingContent, DashboardPrimaryAction } from "@/components/dashboard/dashboard-page-header";

/**
 * ╔══════════════════════════════════════════════════════════════════╗
 * ║                                                                  ║
 * ║   ░█▀▀░█▀█░█▀▄░█▀▀░█░█   ░█▀▄░█▀▀░█░█░█▀▀                     ║
 * ║   ░█░░░█░█░█░█░█▀▀░▄▀▄   ░█░█░█▀▀░▀▄▀░▀▀█                     ║
 * ║   ░▀▀▀░▀▀▀░▀▀░░▀▀▀░▀░▀   ░▀▀░░▀▀▀░░▀░░▀▀▀                     ║
 * ║                                                                  ║
 * ║           © 2026 CloudTIX Devs — All Rights Reserved               ║
 * ║                                                                  ║
 * ║   discord  ──  https://discord.gg/F3TedBAVZT                      ║
 * ║   youtube  ──  https://youtube.com/@UniversityBotDevs                   ║
 * ║                                                                  ║
 * ╚══════════════════════════════════════════════════════════════════╝
 */

import { use, useEffect, useRef, useState } from "react";
import { Info, Plus, RefreshCcw, Smile, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmojiPicker } from "@/components/dashboard/emoji-picker";
import { StickySaveBar, useSaveGuard } from "@/components/dashboard/save-bar";

type Trigger = { trigger: string; emojis: string };
type Row = Trigger & { key: number };
const limit = 10;
const emojiCount = (value: string) => value.trim().split(/\s+/).filter(Boolean).length;

export default function AutoReactPage(props: { params: Promise<{ guildId: string }> }) {
  const { guildId } = use(props.params);
  return <ReactionEditor key={guildId} guildId={guildId} />;
}

function ReactionEditor({ guildId }: { guildId: string }) {
  const { language } = useLanguage();
  const en = language === "en";
  const t = (de: string, english: string) => en ? english : de;
  const [revision, retry] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<Row[] | null>(null);
  const [draft, setDraft] = useState<Row[]>([]);
  const [validate, setValidate] = useState(false);
  const nextId = useRef(0);

  useEffect(() => {
    let active = true;
    api.getAutoReact(guildId).then(response => {
      if (!active) return;
      if (!Array.isArray(response.triggers)) throw new Error("Missing triggers");
      const rows = response.triggers.map((item: Trigger, key: number) => ({ ...item, key }));
      nextId.current = rows.length;
      setSaved(rows);
      setDraft(rows);
    }).catch(() => { if (active) setLoadError(true); });
    return () => { active = false; };
  }, [guildId, revision]);

  const dirty = saved && JSON.stringify(saved) !== JSON.stringify(draft) ? 1 : 0;
  const guard = useSaveGuard(dirty, "autoreact-save-bar");
  const original = (row: Row) => saved?.find(item => item.key === row.key);
  // The event listener compares message.content.strip().lower() to the entire
  // saved trigger. Preserve untouched entries, including imported values.
  const normalize = (row: Row): Row => original(row)?.trigger === row.trigger
    ? row : { ...row, trigger: row.trigger.trim().toLowerCase() };

  // Match the Discord command for new input. Older entries can still be
  // kept verbatim when saving an unrelated reaction.
  const rows = draft.map(normalize);
  const errors = rows.map((row, index) => {
    const previous = original(row);
    if (!row.trigger.trim() || !row.emojis.trim()) {
      return { word: !row.trigger.trim(), emoji: !row.emojis.trim(),
        text: t("Gib ein Wort und mindestens ein Emoji ein.", "Enter a word and at least one emoji.") };
    }
    if (row.trigger !== previous?.trigger) {
      if (/\s/.test(row.trigger)) {
        return { word: true, text: t("Verwende ein einzelnes Wort.", "Use a single word.") };
      }
      const duplicate = rows.findIndex((other, i) => other.trigger === row.trigger &&
        (i < index || (i !== index && original(other)?.trigger === other.trigger)));
      if (duplicate !== -1) {
        return { word: true, text: en ? "Reaction " + (duplicate + 1) + " already uses this word."
          : "Reaktion " + (duplicate + 1) + " verwendet dieses Wort bereits." };
      }
    }
    if (row.emojis !== previous?.emojis && emojiCount(row.emojis) > limit) {
      return { emoji: true, text: t("Verwende höchstens zehn Emojis.", "Use up to ten emojis.") };
    }
    return null;
  });

  function update(key: number, patch: Partial<Trigger>) {
    setDraft(rows => rows.map(row => row.key === key ? { ...row, ...patch } : row));
  }

  function add() {
    if (!saved || saving || draft.length >= limit) return;
    const key = nextId.current++;
    setDraft(rows => [...rows, { key, trigger: "", emojis: "" }]);
    requestAnimationFrame(() => document.getElementById("trigger-word-" + key)?.focus());
  }

  function remove(index: number) {
    const row = draft[index];
    const next = draft[index + 1] ?? draft[index - 1];
    setDraft(rows => rows.filter(item => item.key !== row.key));
    requestAnimationFrame(() => {
      document.getElementById(next ? "trigger-word-" + next.key : "first-trigger")?.focus();
    });
  }

  async function handleSave() {
    if (!saved || saving) return;
    const invalid = errors.findIndex(Boolean);
    if (invalid >= 0) {
      setValidate(true);
      const prefix = errors[invalid]?.word ? "trigger-word-" : "trigger-emoji-";
      document.getElementById(prefix + draft[invalid].key)?.focus();
      return;
    }
    setSaving(true);
    try {
      await api.updateAutoReact(guildId, { triggers: rows.map(({ trigger, emojis }) => ({ trigger, emojis })) });
      setSaved(rows);
      setDraft(rows);
      setValidate(false);
      toast.success(t("Gespeichert.", "Saved."));
    } catch (error) {
      toast.error(error instanceof Error && error.message || t("Speichern fehlgeschlagen.", "Couldn’t save reactions."));
    } finally {
      setSaving(false);
    }
  }

  if (loadError) return <div className="cloudtix-settings-card space-y-4">
    <p role="alert">{t("Die Reaktionen konnten nicht geladen werden.", "Couldn’t load reactions.")}</p>
    <Button type="button" onClick={() => { setLoadError(false); retry(index => index + 1); }}>
      <RefreshCcw size={16} aria-hidden />{t("Erneut laden", "Try again")}
    </Button>
  </div>;

  if (!saved) return <p role="status" className="flex items-center gap-3 p-6 text-sm">
    <RefreshCcw size={18} aria-hidden className="animate-spin" />{t("Lade Reaktionen …", "Loading reactions…")}
  </p>;

  const addLabel = t("Reaktion hinzufügen", "Add reaction");
  return <div className="ct-reactions">
    <DashboardHeadingContent><h2>{t("Auto-Reaktionen", "Auto reactions")}</h2></DashboardHeadingContent>
    <DashboardPrimaryAction>
      <button type="button" onClick={add} disabled={saving || draft.length >= limit}>
        <Plus size={17} aria-hidden />{addLabel}
      </button>
    </DashboardPrimaryAction>

    <header>
      <h2>{t("Auslöser", "Triggers")}</h2>
      <span aria-live="polite">{draft.length} / {limit}</span>
    </header>

    {!draft.length && <section className="ct-reactions-empty">
      <Smile size={26} aria-hidden />
      <h3>{t("Noch keine Reaktionen", "No reactions yet")}</h3>
      <p>{t("Wähle ein Wort und die Emojis für die Antwort.", "Choose a word and the emojis to react with.")}</p>
      <Button id="first-trigger" type="button" variant="outline" onClick={add} disabled={saving}>
        <Plus size={16} aria-hidden />{t("Erste Reaktion hinzufügen", "Add first reaction")}
      </Button>
    </section>}

    {draft.map((item, index) => {
      const wordId = "trigger-word-" + item.key;
      const emojiId = "trigger-emoji-" + item.key;
      const error = validate ? errors[index] : null;
      const errorId = wordId + "-error";
      const count = emojiCount(item.emojis);
      const name = t("Reaktion ", "Reaction ") + (index + 1);
      return <section key={item.key} aria-labelledby={wordId + "-title"}>
        <header>
          <h3 id={wordId + "-title"}>{name}</h3>
          <button type="button" className="ct-reaction-remove" onClick={() => remove(index)} disabled={saving}
            aria-label={en ? "Remove " + name : name + " entfernen"}>
            <Trash2 size={17} aria-hidden />
          </button>
        </header>
        <div className="ct-reaction-inputs">
          <div>
            <label htmlFor={wordId}>{t("Auslösendes Wort", "Trigger word")}</label>
            <Input id={wordId} value={item.trigger} autoCapitalize="none" autoComplete="off" disabled={saving}
              placeholder={t("z. B. hallo", "e.g. hello")} aria-describedby={error?.word ? errorId + " trigger-help" : "trigger-help"}
              aria-invalid={!!error?.word}
              onChange={event => update(item.key, { trigger: event.target.value })}
              onBlur={() => {
                const normal = normalize(item);
                if (normal.trigger !== item.trigger) update(item.key, { trigger: normal.trigger });
              }} />
          </div>
          <div>
            <label htmlFor={emojiId}>{t("Emojis mit Leerzeichen trennen", "Separate emojis with spaces")}</label>
            <div className="ct-reaction-emoji">
              <Input id={emojiId} value={item.emojis} placeholder="👋 ✨" autoComplete="off" disabled={saving}
                aria-invalid={!!error?.emoji} aria-describedby={error?.emoji ? errorId : undefined}
                onChange={event => update(item.key, { emojis: event.target.value })} />
              <EmojiPicker disabled={saving || count >= limit} onPick={raw => update(item.key, { emojis: [item.emojis.trim(), raw].filter(Boolean).join(" ") })} />
            </div>
            {count > limit && !error?.emoji && <p role="status">{t("Mehr als zehn Emojis ausgewählt.", "More than ten emojis selected.")}</p>}
            {count === limit && !error?.emoji && <p role="status">{t("Zehn Emojis erreicht. Entferne zuerst ein Emoji.", "Ten emojis selected. Remove one to add another.")}</p>}
          </div>
        </div>
        {error && <p id={errorId} role="alert">{error.text}</p>}
      </section>;
    })}

    <aside>
      <h3><Info size={17} aria-hidden />{t("Wann reagiert der Bot?", "When does the bot react?")}</h3>
      <p id="trigger-help">{t("Die gesamte Nachricht muss dem Auslöser entsprechen. Neue und bearbeitete Wörter werden kleingeschrieben.",
        "The whole message must match the trigger. New and edited words are saved in lowercase.")}</p>
      <p>{t("Du kannst bis zu zehn Auslöser mit je bis zu zehn Emojis einrichten.",
        "Set up to ten triggers with up to ten emojis each.")}</p>
    </aside>
    <StickySaveBar id="autoreact-save-bar" count={dirty} busy={saving} shake={guard.shake}
      onDiscard={() => { setDraft(saved); setValidate(false); }} onSave={handleSave} />
  </div>;
}
