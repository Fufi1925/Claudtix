"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Hash,
  Loader2,
  Search,
  Volume2,
  X,
} from "lucide-react";
import { useWebsiteText } from "@/lib/i18n/use-website-text";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { api } from "@/lib/api";
import { sortDiscordChoices } from "@/lib/discord-order";
import { cn } from "@/lib/utils";
import { PopoverLayer } from "@/components/ui/popover-layer";

/* ------------------------------------------------------------------ *
 * Shared cache
 *
 * Several forms on the same page ask for the same roles and channels.
 * Fetching once per guild keeps the dashboard from firing the same
 * request five times on mount.
 * ------------------------------------------------------------------ */
const cache = new Map<string, { promise: Promise<any[]>; expires: number }>();
const CACHE_TTL = 30_000;

/** Shared by every picker and by pages that need names and colours of the same list. */
export function loadChoices(kind: "roles" | "channels", guildId?: string): Promise<any[]> {
  if (!guildId) return Promise.resolve([]);
  const key = `${kind}:${guildId}`;
  if (!cache.has(key) || cache.get(key)!.expires <= Date.now()) {
    const p: Promise<any[]> = (
      kind === "roles" ? api.getRoles(guildId) : api.getChannels(guildId)
    )
      .then((r: any) => {
        if (!Array.isArray(r))
          throw new Error("Die Auswahlliste hat ein ungültiges Format.");
        return r;
      })
      .catch((error) => {
        if (cache.get(key)?.promise === p) cache.delete(key);
        throw error;
      });
    cache.set(key, { promise: p, expires: Date.now() + CACHE_TTL });
  }
  return cache.get(key)!.promise;
}

/** Drop the cache so a picker re-reads after roles/channels changed. */
export function invalidatePickerCache(guildId?: string) {
  if (!guildId) return cache.clear();
  cache.delete(`roles:${guildId}`);
  cache.delete(`channels:${guildId}`);
}

/* ------------------------------------------------------------------ *
 * Warum die Menues per `PopoverLayer` gezeichnet werden
 *
 * Vorher stand hier `absolute z-50`. Das reichte nicht: mehrere
 * Bausteine eroeffnen einen Stapelkontext -- `.prox-row` per
 * `transform`, `.admin-glass` per `backdrop-filter`, frueher auch der
 * Rand-Schimmer der Karten (der ist inzwischen weg). Ein Kind kann
 * seinen Stapelkontext nicht verlassen -- der z-index zaehlt nur
 * innerhalb der Karte. Die naechste Karte im Dokument lag also immer
 * darueber, und auf dem Handy lief das Menue zusaetzlich unten aus
 * dem Bild, weil `max-h-64` mehr ist als dort Platz war.
 *
 * `PopoverLayer` haengt das Menue per Portal an `document.body` und
 * rechnet seine Groesse gegen das echte Fenster. Es kuemmert sich
 * ausserdem um Klick-daneben und Escape -- deshalb braucht es hier
 * keinen eigenen Aussenklick-Haken mehr.
 * ------------------------------------------------------------------ */

function roleColor(color?: number) {
  if (!color) return "#99aab5";
  return `#${color.toString(16).padStart(6, "0")}`;
}

function PickerLoadError({
  kind,
  retry,
  disabled,
}: {
  kind: "roles" | "channels";
  retry: () => void;
  disabled?: boolean;
}) {
  const { language } = useLanguage();
  const en = language === "en";
  return (
    <div className="px-4 py-5 text-center text-xs text-slate-400" role="alert">
      <p>
        {kind === "roles"
          ? en ? "Couldn’t load roles." : "Die Rollen konnten nicht geladen werden."
          : en ? "Couldn’t load channels." : "Die Kanäle konnten nicht geladen werden."}
      </p>
      <button
        type="button"
        disabled={disabled}
        onClick={retry}
        className="mt-3 rounded-lg border border-white/15 px-3 py-2 text-white"
      >
        {en ? "Try again" : "Erneut laden"}
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Single select (channel or role)
 * ------------------------------------------------------------------ */
type Choice = { id: string | number; name: string; color?: number; type?: string | number; managed?: boolean; position?: number; bot_top_position?: number };
type Kind = "roles" | "channels";

function Mark({ kind, item }: { kind: Kind; item?: Choice }) {
  if (kind === "roles") {
    return <span aria-hidden className="h-3 w-3 rounded-full shrink-0" style={{ background: roleColor(item?.color) }} />;
  }
  return String(item?.type) === "2" ? <Volume2 size={16} aria-hidden /> : <Hash size={16} aria-hidden />;
}

/** The trigger and removal actions are siblings. Keyboard focus stays with the
 * combobox or its search field while the active option moves in the list. */
function ChoicePicker({ kind, guildId, placeholder, selected, items, usable, loading, loadError,
  disabled, searchable, multiple, allowClear = true, maxSelected, menuClass, open, query,
  toggleMenu, setQuery, close, retry, choose }: {
  kind: Kind; guildId?: string; placeholder?: string; selected: string[]; items: Choice[]; usable: Choice[];
  loading: boolean; loadError: boolean; disabled?: boolean; searchable?: boolean; multiple?: boolean;
  allowClear?: boolean; maxSelected?: number; menuClass?: string; open: boolean; query: string;
  toggleMenu: () => void; setQuery: (text: string) => void; close: () => void;
  retry: () => void; choose: (value: string) => void;
}) {
  const { language } = useLanguage();
  const en = language === "en";
  const tr = useWebsiteText();
  const label = placeholder ? tr(placeholder) : (kind === "roles" ? (en ? "Choose a role" : "Rolle auswählen") : (en ? "Choose a channel" : "Kanal auswählen"));
  const prompt = !guildId ? (en ? "Choose a server first" : "Wähle zuerst einen Server") : loading ? (en ? "Loading…" : "Wird geladen …") : label;
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const list = React.useId();
  const [highlighted, highlight] = useState("");
  const canSearch = searchable || items.length > 8;
  const blocked = (item: Choice) => maxSelected !== undefined && selected.length >= maxSelected && !selected.includes(String(item.id));
  const options = usable.filter(item => !blocked(item));
  const current = items.find(item => String(item.id) === selected[0]);
  const active = options.find(item => String(item.id) === highlighted)
    || options.find(item => selected.includes(String(item.id))) || options[0];
  const activeId = open && !loadError && active ? list + "-" + active.id : undefined;

  useEffect(() => {
    if (!activeId) return;
    const frame = requestAnimationFrame(() => document.getElementById(activeId)?.scrollIntoView({ block: "nearest" }));
    return () => cancelAnimationFrame(frame);
  }, [activeId]);
  if (!open && highlighted) highlight("");

  function finish() {
    close();
    trigger.current?.focus({ preventScroll: true });
  }
  function retryWithFocus() {
    // The retry button disappears while loading. Keep keyboard navigation
    // inside this control even if the request fails a second time.
    (search.current || trigger.current)?.focus({ preventScroll: true });
    retry();
  }
  function select(id: string) {
    if (disabled || !guildId || trigger.current?.matches(":disabled")) return;
    choose(id);
    if (!multiple) finish();
    else {
      highlight(id);
      (search.current || trigger.current)?.focus({ preventScroll: true });
    }
  }
  function keyboard(event: React.KeyboardEvent) {
    if (!open) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        toggleMenu();
      }
      return;
    }
    const input = event.target === search.current;
    if (event.key === "Tab") { finish(); return; }
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); finish(); return; }
    if (event.key === "Enter" || (!input && event.key === " ")) {
      event.preventDefault();
      if (loadError) retryWithFocus();
      else if (active) select(String(active.id));
      return;
    }
    if (!options.length || (input && (event.key === "Home" || event.key === "End"))) return;
    const index = active ? options.indexOf(active) : -1;
    const next = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: options.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    highlight(String(options[(next + options.length) % options.length].id));
  }

  return <div ref={box} className="ct-choice">
    <div className="ct-choice-field">
      <button ref={trigger} type="button" disabled={disabled || !guildId} className="ct-choice-trigger" role="combobox"
        aria-haspopup="listbox" aria-controls={open ? list : undefined} aria-expanded={open} aria-activedescendant={activeId}
        aria-label={!multiple && current ? label + " · " + current.name : prompt}
        onKeyDown={keyboard} onClick={toggleMenu}>
        {!multiple && current ? <>
          <Mark kind={kind} item={current} /><span data-no-translate className="truncate">{current.name}</span>
        </> : <span className="truncate">{prompt}</span>}
        {loading && <Loader2 className="animate-spin" size={16} aria-hidden />}
        <ChevronDown size={16} aria-hidden />
      </button>
      {allowClear && !multiple && current && !disabled && <button type="button"
        aria-label={(en ? "Clear selection" : "Auswahl löschen") + " · " + current.name}
        onClick={() => select("")}><X size={16} aria-hidden /></button>}
    </div>
    {multiple && selected.length > 0 && <div className="ct-choice-tags">
      {selected.map(id => {
        const item = items.find(option => String(option.id) === id);
        return <button key={id} type="button" disabled={disabled || !guildId}
          onClick={() => { select(id); if (!open) trigger.current?.focus({ preventScroll: true }); }}
          aria-label={(en ? "Remove " : "Entfernen · ") + (item?.name || id)}>
          <Mark kind={kind} item={item} /><span data-no-translate>{item?.name || id}</span>{!disabled && <X size={14} aria-hidden />}
        </button>;
      })}
    </div>}
    <PopoverLayer anchor={box} open={open} onClose={close} className={cn("ct-choice-popup", menuClass)}>
      {canSearch && <div className="ct-choice-search">
        <Search size={16} aria-hidden />
        <input ref={search} type="text" autoFocus autoComplete="off" value={query} onKeyDown={keyboard}
          role="combobox" aria-expanded="true" aria-controls={list} aria-activedescendant={activeId}
          onChange={event => { setQuery(event.target.value); highlight(""); }}
          aria-label={en ? "Search by name or ID" : "Nach Name oder ID suchen"} placeholder={en ? "Search…" : "Suchen …"} />
      </div>}
      {loadError && <PickerLoadError kind={kind} disabled={disabled} retry={retryWithFocus} />}
      {!loadError && !usable.length && <p role="status">{loading ? prompt : en ? "No results." : "Keine Treffer."}</p>}
      <div id={list} className="flex-1 min-h-0 overflow-y-auto" role="listbox" aria-label={label} aria-multiselectable={multiple || undefined}>
        {!loadError && usable.map(item => {
          const id = String(item.id);
          const checked = selected.includes(id);
          return <button key={id} type="button" role="option" tabIndex={-1} aria-selected={checked}
            id={list + "-" + id} disabled={disabled || blocked(item)} data-current={active === item}
            onMouseDown={event => event.preventDefault()} onClick={() => select(id)}>
            <Mark kind={kind} item={item} />
            <span data-no-translate>{item.name}</span>
            {checked && <Check size={16} aria-hidden />}
          </button>;
        })}
      </div>
    </PopoverLayer>
  </div>;
}

const emptyChoices: Choice[] = [];

// Both pickers are keyed by guild. Keep the last successful list visible
// during refresh, and ignore results from a closed or superseded request.
function useChoiceList(kind: Kind, guildId?: string, disabled?: boolean, options?: Choice[]) {
  const [result, setResult] = useState<{ items: Choice[]; revision: number; failed: boolean }>();
  const [revision, setRevision] = useState(0);
  const [query, setQuery] = useState<string | null>(null);
  const loading = !!guildId && !options && result?.revision !== revision;
  const open = query !== null;
  if (disabled && open) setQuery(null);

  useEffect(() => {
    if (!guildId || options) return;
    let active = true;
    loadChoices(kind, guildId).then(
      items => {
        if (active) setResult({ items, revision, failed: false });
      },
      () => {
        if (active) setResult(prev => ({ items: prev?.items ?? emptyChoices, revision, failed: true }));
      },
    );
    return () => { active = false; };
  }, [kind, guildId, options, revision]);

  function retry() {
    if (!guildId || options || loading || disabled) return;
    cache.delete(kind + ":" + guildId);
    setRevision(value => value + 1);
  }

  function toggleMenu() {
    if (disabled || !guildId) return;
    if (!open) retry();
    setQuery(open ? null : "");
  }

  return {
    items: options ?? result?.items ?? emptyChoices,
    loading, loadError: !loading && !options && !!result?.failed,
    open, query: query ?? "", setQuery, close: () => setQuery(null), toggleMenu, retry,
  };
}

function SinglePicker({
  kind,
  guildId,
  value,
  onChange,
  placeholder,
  disabled,
  allowClear = true,
  searchable = false,
  options,
  channelTypes,
  excludeIds = [],
  excludeManaged = false,
  assignable = false,
}: {
  kind: "roles" | "channels";
  guildId?: string;
  value: string | number | null | undefined;
  onChange: (id: string | null) => void;
  placeholder?: string;
  disabled?: boolean;
  allowClear?: boolean;
  searchable?: boolean;
  options?: any[];
  channelTypes?: string[];
  /** Hide entries that are already selected elsewhere. */
  excludeIds?: string[];
  /** Managed Discord roles cannot be assigned manually. */
  excludeManaged?: boolean;
  /** Only roles the bot can give: not managed and below its own role. */
  assignable?: boolean;
}) {
  const { items, loading, loadError, open, query, toggleMenu, setQuery, close, retry } =
    useChoiceList(kind, guildId, disabled, options);
  const usable = useMemo(() => {
    let list = sortDiscordChoices(kind, items);
    if (kind === "channels" && channelTypes?.length) {
      list = list.filter((c) => channelTypes.includes(String(c.type)));
    }
    if (kind === "roles") {
      // @everyone is never a useful choice here. Some security-sensitive
      // pickers also hide integration/bot roles, which Discord manages itself.
      list = list.filter((r) => r.name !== "@everyone");
      if (excludeManaged || assignable) list = list.filter((r) => !r.managed);
      if (assignable) list = list.filter((r) => !r.bot_top_position || (r.position ?? 0) < r.bot_top_position);
    }
    const excluded = new Set(excludeIds.map(String));
    list = list.filter((item) => !excluded.has(String(item.id)));
    const q = query.trim().replace(/^#/, "").toLowerCase();
    return q
      ? list.filter(
          (i) =>
            String(i.name).toLowerCase().includes(q) ||
            String(i.id).includes(q),
        )
      : list;
  }, [items, query, kind, channelTypes, excludeIds, excludeManaged, assignable]);

  return <ChoicePicker kind={kind} guildId={guildId} placeholder={placeholder}
    selected={value == null ? [] : [String(value)]} items={items} usable={usable}
    loading={loading} loadError={loadError} disabled={disabled} searchable={searchable} allowClear={allowClear}
    menuClass={options && "ct-todo-picker-menu"} open={open} query={query}
    toggleMenu={toggleMenu} setQuery={setQuery} close={close} retry={retry} choose={id => onChange(id || null)} />;
}

export function ChannelPicker(
  props: Omit<Parameters<typeof SinglePicker>[0], "kind">,
) {
  return <SinglePicker key={props.guildId} kind="channels" {...props} />;
}

export function RolePicker(
  props: Omit<Parameters<typeof SinglePicker>[0], "kind">,
) {
  return <SinglePicker key={props.guildId} kind="roles" {...props} />;
}

/* ------------------------------------------------------------------ *
 * Multi select — replaces the "ID1, ID2, ..." text fields
 * ------------------------------------------------------------------ */
/**
 * Multi select for roles or channels.
 *
 * One widget for both, a second near-identical copy would mean fixing
 * every future bug twice.
 */
function MultiPicker({
  kind,
  guildId,
  value,
  onChange,
  placeholder,
  disabled,
  channelTypes,
  options,
  searchable = false,
  excludeManaged = false,
  maxSelected,
}: {
  kind: "roles" | "channels";
  guildId?: string;
  value: Array<string | number>;
  onChange: (ids: string[]) => void;
  placeholder?: string;
  disabled?: boolean;
  channelTypes?: string[];
  options?: any[];
  searchable?: boolean;
  excludeManaged?: boolean;
  maxSelected?: number;
}) {
  const { items, loading, loadError, open, query, toggleMenu, setQuery, close, retry } =
    useChoiceList(kind, guildId, disabled, options);
  const selected = (value || []).map(String);
  const usable = useMemo(() => {
    let list = sortDiscordChoices(kind, items);
    if (kind === "roles") {
      list = list.filter(
        (r) => r.name !== "@everyone" && (!excludeManaged || !r.managed),
      );
    } else if (channelTypes?.length) {
      list = list.filter((c) => channelTypes.includes(String(c.type)));
    }
    const q = query.trim().toLowerCase();
    return q
      ? list.filter(
          (r) =>
            String(r.name).toLowerCase().includes(q) ||
            String(r.id).includes(q),
        )
      : list;
  }, [items, query, kind, channelTypes, excludeManaged]);

  const displayedSelection = [...sortDiscordChoices(kind, items).filter(item => selected.includes(String(item.id))).map(item => String(item.id)), ...selected.filter(id => !items.some(item => String(item.id) === id))];

  const toggle = (id: string) => {
    if (
      disabled ||
      (!selected.includes(id) &&
        maxSelected !== undefined &&
        selected.length >= maxSelected)
    )
      return;
    onChange(
      selected.includes(id)
        ? selected.filter((s) => s !== id)
        : [...selected, id],
    );
  };

  return <ChoicePicker kind={kind} guildId={guildId} placeholder={placeholder}
    selected={displayedSelection} items={items} usable={usable} multiple maxSelected={maxSelected}
    loading={loading} loadError={loadError} disabled={disabled} searchable={searchable}
    menuClass={options && "ct-todo-picker-menu"} open={open} query={query}
    toggleMenu={toggleMenu} setQuery={setQuery} close={close} retry={retry} choose={toggle} />;
}

export function MultiRolePicker(
  props: Omit<Parameters<typeof MultiPicker>[0], "kind">,
) {
  return <MultiPicker key={props.guildId} kind="roles" {...props} />;
}

export function MultiChannelPicker(
  props: Omit<Parameters<typeof MultiPicker>[0], "kind">,
) {
  return <MultiPicker key={props.guildId} kind="channels" {...props} />;
}
