"use client";

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { PopoverLayer } from "@/components/ui/popover-layer";

export type DesignStyleOption = { value: string; label: string; sample?: ReactNode };

/** Searchable, keyboard-accessible choice with a genuine preview for each option. */
export function DesignStylePicker({ label, value, options, disabled, onChange }: {
  label: string; value: string; options: DesignStyleOption[]; disabled: boolean; onChange: (value: string) => void;
}) {
  const id = useId();
  const anchor = useRef<HTMLButtonElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [active, setActive] = useState(0);
  const close = useCallback(() => setOpen(false), []);
  const selected = options.find(option => option.value === value) || options[0];
  const filtered = options.filter(option => option.label.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  const choose = (option?: DesignStyleOption) => {
    if (!option || disabled) return;
    onChange(option.value);
    close();
    anchor.current?.focus({ preventScroll: true });
  };
  const begin = () => {
    setSearch("");
    setActive(Math.max(0, options.findIndex(option => option.value === value)));
    setOpen(true);
  };
  useEffect(() => { if (disabled) close(); }, [disabled, close]);
  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => searchInput.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, [open]);
  useEffect(() => {
    if (open) document.getElementById(`${id}-option-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [id, open, active, search]);

  return <>
    <button ref={anchor} type="button" className="ct-design-choice-trigger" disabled={disabled}
      aria-label={`${label}: ${selected?.label || "Bitte auswählen"}`} aria-haspopup="dialog" aria-expanded={open} aria-controls={`${id}-popup`}
      onClick={() => open ? close() : begin()}
      onKeyDown={event => { if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); begin(); } }}>
      <span>{selected?.sample || selected?.label}</span><ChevronDown size={16} className={open ? "rotate-180" : ""} />
    </button>
    <PopoverLayer anchor={anchor} open={open} onClose={close} width="anchor" minHeight={160} maxHeight={380}
      className="ct-design-choice-popup">
      <div id={`${id}-popup`} role="dialog" aria-label={`${label} auswählen`}>
        <div className="ct-design-choice-search"><Search size={16} aria-hidden="true" />
          <input ref={searchInput} value={search} placeholder="Suchen …" aria-label={`${label} suchen`}
            autoComplete="off" spellCheck={false} role="combobox" aria-autocomplete="list" aria-expanded="true"
            aria-controls={`${id}-list`} aria-activedescendant={filtered[active] ? `${id}-option-${active}` : undefined}
            onChange={event => { setSearch(event.target.value); setActive(0); }}
            onKeyDown={event => {
              if (event.key === "Escape") { event.preventDefault(); close(); anchor.current?.focus(); }
              else if (event.key === "Tab") close();
              else if (event.key === "Enter") { event.preventDefault(); choose(filtered[active]); }
              else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                if (filtered.length) setActive(current => (current + (event.key === "ArrowDown" ? 1 : -1) + filtered.length) % filtered.length);
              }
            }} />
        </div>
        <div id={`${id}-list`} role="listbox" aria-label={label} className="ct-design-choice-options">
          {filtered.map((option, index) => <button key={option.value} id={`${id}-option-${index}`}
            type="button" role="option" tabIndex={-1} aria-selected={option.value === value}
            data-active={index === active} onMouseEnter={() => setActive(index)} onClick={() => choose(option)}>
            <span>{option.sample || option.label}</span>{option.value === value && <Check size={15} aria-hidden="true" />}
          </button>)}
          {!filtered.length && <p role="status">Keine Treffer für „{search}“.</p>}
        </div>
      </div>
    </PopoverLayer>
  </>;
}
