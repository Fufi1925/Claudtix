"use client";

import * as React from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { PopoverLayer } from "@/components/ui/popover-layer";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { translateWebsiteText } from "@/lib/i18n/dom-translations";
import { cn } from "@/lib/utils";
import styles from "./website-select.module.css";

interface Option {
  value: string;
  label: React.ReactNode;
  text: string;
  disabled: boolean;
  hidden: boolean;
  literal: boolean;
  group?: string;
}
function text(node: React.ReactNode): string {
  return React.Children.toArray(node).map(child => React.isValidElement(child)
    ? text((child.props as any).children) : String(child)).join("");
}
function optionsOf(children: React.ReactNode, group?: string, disabled = false): Option[] {
  return React.Children.toArray(children).flatMap(child => {
    if (!React.isValidElement(child)) return [];
    const props = child.props as any;
    if (child.type === "option") return [{ value: String(props.value ?? text(props.children)),
      label: props.children, text: text(props.children), disabled: disabled || Boolean(props.disabled),
      hidden: Boolean(props.hidden), literal: props.translate === "no", group }];
    return optionsOf(props.children, child.type === "optgroup" ? props.label : group, disabled || Boolean(props.disabled));
  });
}

type Props = React.SelectHTMLAttributes<HTMLSelectElement> & {
  /** Long lists are searchable by default; a form can opt in explicitly. */
  searchable?: boolean;
  wrapperClassName?: string;
};

/** The hidden select handles forms/events only. Users always operate our menu. */
export const WebsiteSelect = React.forwardRef<HTMLSelectElement, Props>(
  function WebsiteSelect({ children, className, wrapperClassName, style, id, onChange,
    value, defaultValue, disabled, multiple, searchable, autoFocus, ...props }, forwardedRef) {
    const { language } = useLanguage();
    const en = language === "en";
    const native = React.useRef<HTMLSelectElement | null>(null);
    const anchor = React.useRef<HTMLDivElement>(null);
    const trigger = React.useRef<HTMLButtonElement>(null);
    const search = React.useRef<HTMLInputElement>(null);
    const uid = React.useId();
    const options = optionsOf(children).map(option => ({ ...option,
      text: option.literal ? option.text : translateWebsiteText(option.text, language),
      group: option.group ? translateWebsiteText(option.group, language) : undefined }));
    const signature = JSON.stringify(options.map(option => [option.value, option.disabled, option.hidden]));
    const [selection, setSelection] = React.useState<string[]>(() => {
      const initial = value ?? defaultValue;
      return Array.isArray(initial) ? initial.map(String) : multiple && initial === undefined ? []
        : [String(initial ?? options.find(option => !option.disabled)?.value ?? "")];
    });
    const selected = value === undefined ? selection : (Array.isArray(value) ? value.map(String) : [String(value)]);
    const [open, setOpen] = React.useState(false);
    const [query, setQuery] = React.useState("");
    const [active, setActive] = React.useState(-1);
    const typeahead = React.useRef({ text: "", at: 0 });
    const canSearch = searchable ?? options.length > 8;
    const visible = options.map((option, index) => ({ ...option, index }))
      .filter(option => !option.hidden && (!query.trim() || `${option.text} ${option.value} ${option.group || ""}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())));
    const enabled = visible.filter(option => !option.disabled);
    const activeOption = enabled.find(option => option.index === active) || enabled[0];
    const activeId = open && activeOption ? `${uid}-${activeOption.index}` : undefined;
    const close = React.useCallback(() => { setOpen(false); setQuery(""); }, []);
    const isDisabled = () => disabled || Boolean(native.current?.matches(":disabled"));
    const openMenu = () => {
      if (isDisabled()) return;
      setQuery("");
      setActive(options.findIndex(option => !option.disabled && !option.hidden && selected.includes(option.value)));
      setOpen(true);
    };

    React.useEffect(() => {
      if (open && native.current?.matches(":disabled")) close();
    });
    React.useEffect(() => {
      if (value !== undefined || !native.current) return;
      const next = Array.from(native.current.selectedOptions, option => option.value);
      setSelection(old => old.length === next.length && old.every((item, i) => item === next[i]) ? old : next);
    }, [signature, value]);
    React.useEffect(() => {
      const form = native.current?.form;
      if (!form || value !== undefined) return;
      let frame = 0;
      const reset = () => { close(); frame = requestAnimationFrame(() => setSelection(Array.from(native.current?.selectedOptions || [], option => option.value))); };
      form.addEventListener("reset", reset);
      return () => { form.removeEventListener("reset", reset); cancelAnimationFrame(frame); };
    }, [close, value]);
    React.useEffect(() => {
      if (!open) return;
      const frame = requestAnimationFrame(() => { if (canSearch) search.current?.focus(); });
      return () => cancelAnimationFrame(frame);
    }, [open, canSearch]);
    React.useEffect(() => {
      if (!activeId) return;
      const frame = requestAnimationFrame(() => document.getElementById(activeId)?.scrollIntoView({ block: "nearest" }));
      return () => cancelAnimationFrame(frame);
    }, [activeId]);

    const choose = (index: number) => {
      const option = options[index];
      if (!option || option.disabled || option.hidden || !native.current || isDisabled()) return;
      if (!multiple && selected.includes(option.value)) { close(); trigger.current?.focus(); return; }
      const control = native.current;
      if (multiple) {
        for (const item of Array.from(control.options)) {
          item.selected = item.value === option.value ? !selected.includes(item.value) : selected.includes(item.value);
        }
      } else control.value = option.value;
      // Preserve existing handlers, selectedOptions, validation and FormData.
      control.dispatchEvent(new Event("input", { bubbles: true }));
      control.dispatchEvent(new Event("change", { bubbles: true }));
      if (!multiple) { close(); trigger.current?.focus(); }
    };
    const keyboard = (event: React.KeyboardEvent, inSearch = false) => {
      if (event.key === "Escape" && open) {
        event.preventDefault(); event.stopPropagation(); close(); trigger.current?.focus(); return;
      }
      if (event.key === "Tab") {
        if (open) { close(); if (inSearch) trigger.current?.focus(); }
        return;
      }
      if (isDisabled()) return;
      if (["ArrowDown", "ArrowUp", "Home", "End", "Enter"].includes(event.key) || event.key === " " && !inSearch) {
        // Home/End inside the filter retain their normal text-editing behavior.
        if (inSearch && ["Home", "End"].includes(event.key)) return;
        event.preventDefault();
        if (!open) { openMenu(); return; }
        const current = enabled.findIndex(option => option.index === activeOption?.index);
        if (event.key === "Home") setActive(enabled[0]?.index ?? -1);
        else if (event.key === "End") setActive(enabled[enabled.length - 1]?.index ?? -1);
        else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          const step = event.key === "ArrowDown" ? 1 : -1;
          setActive(enabled[(current + step + enabled.length) % enabled.length]?.index ?? -1);
        } else if (activeOption) choose(activeOption.index);
      } else if (!inSearch && event.key.length === 1 && !event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        if (canSearch) {
          if (!open) openMenu();
          setQuery(old => open ? old + event.key : event.key); setActive(-1); return;
        }
        const now = Date.now();
        typeahead.current.text = (now - typeahead.current.at > 700 ? "" : typeahead.current.text) + event.key.toLocaleLowerCase();
        typeahead.current.at = now;
        const index = options.findIndex(option => !option.disabled && !option.hidden && option.text.toLocaleLowerCase().startsWith(typeahead.current.text));
        if (!open) openMenu();
        if (index >= 0) setActive(index);
      }
    };
    // Width/flex utilities must still size the control when it lives in a toolbar.
    const layoutClasses = className?.split(/\s+/).filter(part => /^(?:[\w-]+:)*(?:w-|min-w-|max-w-|flex-|col-|row-|self-|order-)/.test(part)).join(" ");
    const label = props["aria-label"] || props.title;
    return <div ref={anchor} data-website-select="" className={cn(styles.wrapper, layoutClasses, wrapperClassName)}>
      <button ref={trigger} id={id || uid} type="button" disabled={disabled} role="combobox" aria-expanded={open}
        data-website-select-trigger="" aria-controls={open ? `${uid}-list` : undefined} aria-haspopup="listbox" aria-activedescendant={activeId}
        aria-label={label} aria-labelledby={props["aria-labelledby"]} aria-describedby={props["aria-describedby"]}
        aria-invalid={props["aria-invalid"]} aria-required={props.required} title={props.title} autoFocus={autoFocus}
        style={{ ...style, display: style?.display || "flex" }} onKeyDown={event => keyboard(event)} onClick={() => open ? close() : openMenu()}
        className={cn(styles.trigger, className)}>
        <span className={styles.label} data-no-translate>{options.filter(option => selected.includes(option.value)).map(option => option.text).join(", ") || "—"}</span>
        <ChevronDown aria-hidden="true" className={cn(styles.chevron, open && styles.expanded)} />
      </button>
      <select {...props} ref={node => {
        native.current = node;
        if (typeof forwardedRef === "function") forwardedRef(node);
        else if (forwardedRef) forwardedRef.current = node;
      }} hidden style={{ display: "none" }} aria-hidden="true" tabIndex={-1} value={value} defaultValue={defaultValue} disabled={disabled} multiple={multiple}
        onChange={event => { setSelection(Array.from(event.target.selectedOptions, item => item.value)); onChange?.(event); }}
        onInvalid={event => { event.preventDefault(); trigger.current?.focus(); props.onInvalid?.(event); }}>
        {children}
      </select>
      <PopoverLayer anchor={anchor} open={open} onClose={close} maxHeight={360} minHeight={80} className={styles.menu}>
        {canSearch && <div className={styles.search}><Search size={15} aria-hidden="true" /><input ref={search} type="text" value={query}
          role="combobox" aria-expanded={open} aria-controls={`${uid}-list`} aria-activedescendant={activeId}
          aria-label={en ? "Search options" : "Optionen suchen"} placeholder={en ? "Search …" : "Suchen …"}
          autoComplete="off" onChange={event => { setQuery(event.target.value); setActive(-1); }} onKeyDown={event => keyboard(event, true)} /></div>}
        <div id={`${uid}-list`} role="listbox" aria-label={label}
          aria-labelledby={label ? undefined : props["aria-labelledby"] || id || uid}
          aria-multiselectable={multiple || undefined} className={styles.list}>
          {visible.map((option, index) => <React.Fragment key={`${option.value}-${option.index}`}>
            {option.group && option.group !== visible[index - 1]?.group && <div className={styles.group}>{option.group}</div>}
            <button id={`${uid}-${option.index}`} type="button" role="option" aria-selected={selected.includes(option.value)} disabled={option.disabled}
              data-current={activeOption?.index === option.index}
              tabIndex={-1} onMouseDown={event => event.preventDefault()} onMouseEnter={() => !option.disabled && setActive(option.index)} onClick={() => choose(option.index)}
              className={cn(styles.option, activeOption?.index === option.index && styles.active, selected.includes(option.value) && styles.selected)}>
              <span data-no-translate={option.literal || undefined}>{typeof option.label === "string" ? option.text : option.label}</span>{selected.includes(option.value) && <Check aria-hidden="true" size={15} />}
            </button>
          </React.Fragment>)}
          {!visible.length && <div className={styles.empty}>{en ? "No matching options" : "Keine passenden Optionen"}</div>}
        </div>
      </PopoverLayer>
    </div>;
  }
);
