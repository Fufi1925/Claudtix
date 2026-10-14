"use client";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Check, Palette, X } from "lucide-react";
import { PopoverLayer } from "@/components/ui/popover-layer";

export function DesignColorPicker({
  value,
  onChange,
  disabled,
  allowNone = true,
  label = "Farbe",
}: {
  value: string | null;
  onChange: (value: string | null) => void;
  disabled: boolean;
  allowNone?: boolean;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [hex, setHex] = useState(value || "#F2F2F2");
  const anchor = useRef<HTMLButtonElement>(null);
  const id = useId();
  const close = useCallback(() => setOpen(false), []);
  useEffect(() => setHex(value || "#F2F2F2"), [value]);
  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);
  useEffect(() => {
    if (!open) return;
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") anchor.current?.focus();
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [open]);
  const choose = (color: string | null) => {
    onChange(color);
    setHex(color || "#F2F2F2");
  };
  return (
    <>
      <button
        type="button"
        ref={anchor}
        className="ct-design-color-trigger"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={id}
        aria-label={`${label}: ${value || "Keine Farbe"}`}
        onClick={() => setOpen(!open)}
      >
        <span style={{ background: value || "#F2F2F2" }} aria-hidden="true" />
        {value || "Keine Farbe"}
        <Palette size={16} />
      </button>
      <PopoverLayer
        anchor={anchor}
        open={open}
        onClose={close}
        width={300}
        maxHeight={350}
        minHeight={0}
        className="ct-design-color-popup"
      >
        <div id={id} role="dialog" aria-labelledby={`${id}-title`}>
          <header>
            <h3 id={`${id}-title`}>{label} wählen</h3>
            <button
              type="button"
              aria-label="Farbwahl schließen"
              onClick={() => {
                close();
                anchor.current?.focus();
              }}
            >
              <X size={17} />
            </button>
          </header>
          {allowNone && <button
            type="button"
            className="ct-design-no-color"
            onClick={() => choose(null)}
          >
            Keine Farbe {value === null && <Check size={14} />}
          </button>}
          <div className="ct-design-swatches">
            {[
              "#F2F2F2",
              "#FF9F43",
              "#83D4A3",
              "#80B7FF",
              "#F480B7",
              "#F6D57A",
              "#B9A1E8",
              "#A9AAAB",
            ].map((color) => (
              <button
                key={color}
                type="button"
                style={{ background: color }}
                aria-label={`Farbe ${color}`}
                aria-pressed={value === color}
                onClick={() => choose(color)}
              >
                {value === color && <Check size={14} />}
              </button>
            ))}
          </div>
          <label className="ct-design-custom-color">
            <input
              type="color"
              aria-label="Eigene Farbe wählen"
              value={value || "#F2F2F2"}
              onChange={(event) => choose(event.target.value.toUpperCase())}
            />
            Eigene Farbe
          </label>
          <label className="ct-design-hex">
            HEX-Code
            <input
              value={hex}
              maxLength={7}
              spellCheck={false}
              aria-invalid={!/^#[0-9a-f]{6}$/i.test(hex)}
              onChange={(event) => {
                const next = event.target.value.toUpperCase();
                setHex(next);
                if (/^#[0-9a-f]{6}$/i.test(next)) onChange(next);
              }}
            />
          </label>
          {!/^#[0-9a-f]{6}$/i.test(hex) && <p role="status">Format: #RRGGBB</p>}
        </div>
      </PopoverLayer>
    </>
  );
}
