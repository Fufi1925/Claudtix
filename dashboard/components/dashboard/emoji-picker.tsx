"use client";
import { useWebsiteLocale } from "@/lib/i18n/locale";

/**
 * Auswahl für die eigenen Emojis des Bots.
 *
 * Links steht eine Leiste mit den Bereichen, rechts die Emojis. Die
 * Suche geht über alle Bereiche und stellt den besten Treffer nach oben;
 * Enter fügt ihn ein.
 * Ein Klick setzt das Emoji an der Stelle ein, an der der Cursor
 * gerade steht -- nicht am Ende. Wer mitten im Satz eines braucht,
 * müsste es sonst von Hand dorthin schieben.
 *
 * Der Bot liefert die Symbole mit echten Discord-Codes. Vorschauen ohne Discord-ID werden angezeigt,
 * können aber erst nach dem Upload eingefügt werden.
 */

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, RefreshCw, Search, Smile, X } from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { recoverEmojiImage } from "./discord-emoji";
import {
  cachedBotEmojis,
  emojiArtwork,
  loadBotEmojis,
} from "@/lib/bot-emoji-catalog";
import {
  emojiKey,
  emojiSection,
  groupEmojis,
  searchEmojis,
} from "@/lib/emoji-search";
import { PopoverLayer } from "@/components/ui/popover-layer";

export interface BotEmoji {
  key: string;
  name: string;
  id: string | null;
  animated: boolean;
  /** Die fertige Schreibweise, genau so wie sie in den Text muss. */
  raw: string | null;
  group: string;
  url: string;
  source?: "cloudtix";
  style?: "color" | "gray";
  label?: string;
  label_en?: string;
  keywords?: string[];
  category?: string;
  retired?: boolean;
}

/** So viele Treffer zeigt die Suche höchstens. */
const MAX_RESULTS = 40;

/**
 * Ein Emoji an der Cursorposition einsetzen.
 *
 * Exportiert, weil beide Aufrufer (das freie Textfeld und die
 * V2-Blöcke) dieselbe Rechnung brauchen und eine zweite Kopie beim
 * nächsten Sonderfall auseinanderliefe.
 */
export function insertAtCursor(
  field: HTMLTextAreaElement | HTMLInputElement | null,
  value: string,
  insert: string,
): { text: string; caret: number } {
  // Ohne Feld -- etwa wenn es gerade nicht sichtbar ist -- hinten
  // anhängen. Das ist die Stelle, an der ein Mensch es erwartet.
  if (!field) {
    const joined = value + insert;
    return { text: joined, caret: joined.length };
  }

  const start = field.selectionStart ?? value.length;
  const end = field.selectionEnd ?? start;
  const text = value.slice(0, start) + insert + value.slice(end);
  return { text, caret: start + insert.length };
}

export function EmojiPicker({
  onPick,
  label = "Emoji einfügen",
  className,
  disabled = false,
}: {
  onPick: (raw: string) => void;
  label?: string;
  className?: string;
  disabled?: boolean;
}) {
  const en = useWebsiteLocale() === "en-GB";
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [emojis, setEmojis] = useState<BotEmoji[]>(cachedBotEmojis);
  const [query, setQuery] = useState("");
  const [reload, setReload] = useState(0);
  const [active, setActive] = useState("");
  const [englishNames, setEnglishNames] = useState<Map<string, string>>(
    () => new Map(),
  );
  const listRef = useRef<HTMLDivElement | null>(null);
  /** Der Sprung aus der Leiste soll die Markierung nicht wieder ändern. */
  const jumped = useRef(false);
  // Warum das Feld per Portal an `document.body` haengt
  // ---------------------------------------------------
  // Mehrere Bausteine eroeffnen einen eigenen Stapelkontext:
  // `.prox-row` (transform) und `.admin-glass` (backdrop-filter).
  // Frueher tat es auch der Rand-Schimmer der Karten; der ist weg,
  // die beiden anderen sind geblieben.
  //
  // Ein Element kann seinen Stapelkontext nicht verlassen. Egal wie
  // hoch sein z-index ist, es konkurriert nur mit Geschwistern
  // innerhalb der Karte -- nie mit etwas ausserhalb.
  //
  // Zwei Anlaeufe sind daran gescheitert, beide aus demselben Irrtum:
  //
  //   1. `z-50` -> `z-[100]`. Der Wert war nie das Problem.
  //   2. `absolute` -> `fixed`. Auch falsch: `fixed` aendert nur den
  //      Bezugsrahmen fuer die Koordinaten. Gemalt wird weiter im
  //      Stapelkontext des Vorfahren -- `fixed` eroeffnet sogar
  //      selbst einen.
  //
  // Der einzige Ausweg ist ein Ortswechsel im DOM. Genau das macht
  // `PopoverLayer`: Portal an `document.body`, Position gerechnet,
  // Klick-daneben und Escape inklusive.
  //
  // Dieselbe Rechnung stand hier frueher als eigene Kopie -- mit
  // einem Fehler, den der gemeinsame Baustein nicht hat: sie setzte
  // die Breite fest (320 unterhalb von 640px Fensterbreite), ohne sie
  // gegen die Fensterbreite zu deckeln. Auf einem 320 breiten Geraet
  // stand das Feld damit 24 Pixel ueber dem rechten Rand.
  const boxRef = useRef<HTMLDivElement | null>(null);

  // Erst laden, wenn jemand die Auswahl öffnet. Sie hängt an jedem
  // Textfeld; alle beim Aufbau der Seite laden zu lassen wären ein
  // Dutzend gleicher Abfragen für etwas, das oft nicht gebraucht wird.
  useEffect(() => {
    if (!open || disabled) return;
    let cancelled = false;
    setLoading(true);
    setError("");
    let verified = false;
    if (!emojis.length)
      emojiArtwork()
        .then((entries) => {
          if (!cancelled && !verified) setEmojis(entries);
        })
        .catch(() => {
          /* The API can still deliver the catalog. */
        });
    loadBotEmojis((signal) => api.getBotEmojis(signal), reload > 0)
      .then((entries) => {
        verified = true;
        if (!cancelled) setEmojis(entries);
      })
      .catch((err: any) => {
        if (!cancelled)
          setError(err?.message || "Die Emojis ließen sich nicht laden.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, reload, disabled]);

  useEffect(() => {
    if (!open || !error) return;
    const retry = () => {
      if (document.visibilityState !== "hidden")
        setReload((value) => value + 1);
    };
    const timer = setTimeout(retry, 5000);
    window.addEventListener("online", retry);
    document.addEventListener("visibilitychange", retry);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("online", retry);
      document.removeEventListener("visibilitychange", retry);
    };
  }, [open, error]);

  // Especially on mobile, the search input otherwise keeps the software
  // keyboard focus when the user taps back into the rich-text field.
  useEffect(() => {
    const close = () => setOpen(false);
    window.addEventListener("close-emoji-pickers", close);
    return () => window.removeEventListener("close-emoji-pickers", close);
  }, []);

  // Klick daneben und Escape erledigt `PopoverLayer`. Ein eigener
  // Haken auf `boxRef` waere hier falsch: das Feld haengt per Portal
  // an `document.body`, liegt also nicht mehr im Knopf-Element. Jeder
  // Klick auf ein Emoji haette als "daneben" gezaehlt und die Auswahl
  // sofort geschlossen -- man haette nach jedem Emoji neu oeffnen
  // muessen.

  // Die englischen Namen stehen nur in der öffentlichen Vorschauliste.
  useEffect(() => {
    if (!open || !en || englishNames.size) return;
    let cancelled = false;
    emojiArtwork()
      .then((entries) => {
        if (!cancelled)
          setEnglishNames(
            new Map(
              entries
                .filter((entry) => entry.label_en)
                .map((entry) => [emojiKey(entry), entry.label_en as string]),
            ),
          );
      })
      .catch(() => {
        /* German names remain usable. */
      });
    return () => {
      cancelled = true;
    };
  }, [open, en, englishNames]);

  const named = useMemo(
    () =>
      englishNames.size
        ? emojis.map((entry) => ({
            ...entry,
            label_en: entry.label_en || englishNames.get(emojiKey(entry)),
          }))
        : emojis,
    [emojis, englishNames],
  );
  const groups = useMemo(() => groupEmojis(named), [named]);
  const searching = Boolean(query.trim());
  const results = useMemo(() => searchEmojis(named, query), [named, query]);
  const best = results.find((entry) => entry.raw && !entry.retired);
  const activeSection = groups.some((group) => group.section.name === active)
    ? active
    : groups[0]?.section.name;

  function nameOf(entry: BotEmoji) {
    // Ältere Motive haben keinen englischen Namen, aber englische Schlüssel.
    const fromKey = emojiKey(entry)
      .replace(/^neutral_/, "")
      .replace(/_/g, " ");
    const name = en
      ? entry.label_en ||
        fromKey.charAt(0).toUpperCase() + fromKey.slice(1)
      : entry.label || entry.key;
    if (entry.retired) return `${name} – ${en ? "disabled" : "deaktiviert"}`;
    if (!entry.raw)
      return `${name} – ${en ? "not on Discord yet" : "noch nicht bei Discord verfügbar"}`;
    return name;
  }

  function pick(entry: BotEmoji) {
    // Offen lassen: wer eines einsetzt, setzt oft gleich noch eines.
    // Zum Schließen gibt es das Kreuz, Escape und den Klick daneben.
    if (entry.raw && !entry.retired) onPick(entry.raw);
  }

  function showSection(name: string) {
    setQuery("");
    setActive(name);
    // Nach einer Suche stehen die Bereiche erst im nächsten Bild wieder da.
    requestAnimationFrame(() => {
      const list = listRef.current;
      const target = [...(list?.querySelectorAll<HTMLElement>("[data-section]") ?? [])].find(
        (node) => node.dataset.section === name,
      );
      if (!list || !target) return;
      const from = list.scrollTop;
      list.scrollTop = target.offsetTop;
      jumped.current = list.scrollTop !== from;
    });
  }

  function followScroll() {
    const list = listRef.current;
    if (!list || searching) return;
    if (jumped.current) {
      jumped.current = false;
      return;
    }
    let current = "";
    for (const node of list.querySelectorAll<HTMLElement>("[data-section]"))
      if (node.offsetTop <= list.scrollTop + 8)
        current = node.dataset.section || "";
    if (current) setActive(current);
  }

  function picture(entry: BotEmoji, className: string) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={entry.url}
        data-emoji-name={entry.name}
        onError={(event) => {
          void recoverEmojiImage(event.currentTarget);
        }}
        alt=""
        draggable={false}
        loading="lazy"
        className={cn("object-contain", className)}
      />
    );
  }

  const cloudtix = emojis.filter((entry) => entry.source === "cloudtix");
  const cloudtixReady = cloudtix.filter((entry) => entry.raw).length;
  const cloudtixRetired = cloudtix.filter((entry) => entry.retired).length;

  return (
    <div className={cn("relative", className)} ref={boxRef}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          if (!open) {
            setQuery("");
            setActive("");
          }
          setOpen((old) => !old);
        }}
        title={en && label === "Emoji einfügen" ? "Insert emoji" : label}
        className={cn(
          "inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-black uppercase tracking-wider transition-colors",
          open
            ? "border-primary/50 text-primary bg-primary/10"
            : "border-slate-800 text-slate-500 hover:text-slate-300 hover:border-slate-700",
        )}
      >
        <Smile className="h-3.5 w-3.5" />
        Emoji
      </button>

      <PopoverLayer
        anchor={boxRef}
        open={open && !disabled}
        onClose={() => setOpen(false)}
        width={420}
        maxHeight={480}
        minHeight={160}
        fill
        className="rounded-2xl border border-white/10 cloudtix-workspace-card bg-[#101010] shadow-2xl shadow-black/50"
      >
        <div className="flex items-center gap-2 p-2.5 border-b border-slate-800 shrink-0">
          <div className="relative flex-1">
            <Search className="h-3.5 w-3.5 text-slate-600 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter" || event.nativeEvent.isComposing)
                  return;
                // Sonst schickt Enter ein umgebendes Formular ab.
                event.preventDefault();
                if (best) pick(best);
              }}
              placeholder={
                en ? "Search: important, ban …" : "Suchen: wichtig, bannen …"
              }
              aria-label={en ? "Search emojis" : "Emoji suchen"}
              className="w-full min-h-[44px] cloudtix-workspace-field bg-[#0f0f0f] border border-slate-800 rounded-lg pl-8 pr-2 py-1.5 text-[14px] text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-slate-700"
            />
          </div>
          <button
            type="button"
            onClick={() => setReload((value) => value + 1)}
            disabled={loading}
            aria-label="Emoji-Auswahl aktualisieren"
            title="Emoji-Auswahl aktualisieren"
            className="grid h-11 w-9 place-items-center rounded-lg text-slate-500 hover:text-white disabled:opacity-40"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Emoji-Auswahl schließen"
            className="grid h-11 w-9 place-items-center rounded-lg text-slate-500 hover:text-slate-300"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex min-h-0 flex-1">
          <nav
            aria-label={en ? "Emoji sections" : "Emoji-Bereiche"}
            className="min-h-0 w-[52px] shrink-0 overflow-y-auto overscroll-contain border-r border-slate-800 p-1"
          >
            {groups.map(({ section, entries }) => {
              const title = en ? section.en : section.name;
              const current = !searching && section.name === activeSection;
              const icon =
                entries.find((entry) =>
                  [`mono_${section.icon}`, section.icon].includes(
                    emojiKey(entry),
                  ),
                ) || entries[0];
              return (
                <button
                  key={section.name}
                  type="button"
                  title={title}
                  aria-label={title}
                  aria-current={current || undefined}
                  onClick={() => showSection(section.name)}
                  className={cn(
                    "grid h-11 w-full place-items-center rounded-lg transition-colors",
                    current ? "bg-white/15" : "hover:bg-white/[0.08]",
                  )}
                >
                  {picture(icon, "h-6 w-6")}
                </button>
              );
            })}
          </nav>

          <div
            ref={listRef}
            onScroll={followScroll}
            className="relative min-w-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-2"
          >
          {loading && !emojis.length && (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-5 w-5 text-primary animate-spin opacity-50" />
            </div>
          )}

          {error && !loading && (
            <p className="text-[12px] text-red-300/80 py-4 px-1 leading-relaxed">
              {error}
            </p>
          )}

          {searching && (
            <p
              role="status"
              className="px-1 pb-1 pt-2.5 text-[12px] text-slate-400"
            >
              {results.length === 0
                ? en
                  ? "No emoji found. Try another word."
                  : "Kein Emoji gefunden. Versuch ein anderes Wort."
                : en
                  ? `${results.length} found · Enter inserts the first one`
                  : `${results.length} gefunden · Enter fügt das erste ein`}
            </p>
          )}

          {searching &&
            results.slice(0, MAX_RESULTS).map((entry) => (
              <button
                key={entry.key}
                type="button"
                disabled={!entry.raw || entry.retired}
                aria-label={nameOf(entry)}
                onClick={() => pick(entry)}
                className={cn(
                  "flex min-h-[44px] w-full items-center gap-3 rounded-lg px-2 py-1 text-left transition-colors enabled:hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-40",
                  entry === best && "bg-white/[0.08]",
                )}
              >
                {picture(entry, "h-8 w-8 shrink-0")}
                <span className="min-w-0 flex-1 truncate text-[14px] text-slate-200">
                  {nameOf(entry)}
                </span>
                <span className="max-w-[40%] shrink-0 truncate text-[11px] text-slate-500">
                  {en ? emojiSection(entry).en : emojiSection(entry).name}
                </span>
              </button>
            ))}

          {!searching &&
            groups.map(({ section, entries }) => (
              <section key={section.name} data-section={section.name}>
                <h3 className="sticky top-0 z-[1] bg-[#101010] px-1 py-2 text-[12px] font-semibold text-slate-400">
                  {en ? section.en : section.name} · {entries.length}
                </h3>
                <div className="grid grid-cols-[repeat(auto-fill,minmax(44px,1fr))]">
                  {entries.map((entry) => (
                    <button
                      key={entry.key}
                      type="button"
                      disabled={!entry.raw || entry.retired}
                      title={nameOf(entry)}
                      aria-label={nameOf(entry)}
                      onClick={() => pick(entry)}
                      className="grid h-11 place-items-center rounded-lg transition-colors enabled:hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {picture(entry, "h-7 w-7")}
                    </button>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </div>

        <p className="text-[10px] text-slate-600 px-3 py-2 border-t border-slate-800 leading-relaxed shrink-0">
          {cloudtix.length > 0 && (
            <span className="block mb-1">
              CloudTIX: {cloudtixReady} / {cloudtix.length}{" "}
              {en ? "available." : "verfügbar."}
              {cloudtixRetired > 0 &&
                (en
                  ? ` ${cloudtixRetired} emojis are disabled and will not be uploaded again.`
                  : ` ${cloudtixRetired} Emojis sind deaktiviert und werden nicht wieder hochgeladen.`)}
              {cloudtixRetired === 0 &&
                cloudtixReady < cloudtix.length &&
                (en
                  ? " The bot is still uploading the rest."
                  : " Den Rest lädt der Bot noch hoch.")}
            </span>
          )}
          {en
            ? "Inserted where your cursor is."
            : "Wird an der Stelle eingefügt, an der der Cursor steht."}
        </p>
      </PopoverLayer>
    </div>
  );
}
