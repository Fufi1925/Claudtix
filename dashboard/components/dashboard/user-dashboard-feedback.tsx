"use client";

import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { CircleAlert } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { PopoverLayer } from "@/components/ui/popover-layer";

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
type Hint = { anchor: HTMLElement; text: string; error?: boolean };
const withinDashboard = (el: Element) => el.closest('[data-user-dashboard="true"]');

function guidance(field: Field, en: boolean): string {
  const valid = field.validity;
  if (valid.valueMissing) {
    if (field.closest("[data-date-picker]")) return en ? "Choose a date and time." : "Wähle Datum und Uhrzeit.";
    if (field instanceof HTMLSelectElement) {
      return en ? "Choose an option to continue." : "Wähle einen Eintrag aus.";
    }
    if (field.type === "checkbox") return en ? "Select this option to continue." : "Aktiviere diese Option, um fortzufahren.";
    return en ? "Fill in this field." : "Fülle dieses Feld aus.";
  }
  if (field instanceof HTMLInputElement) {
    if (valid.typeMismatch && field.type === "email") return en ? "Enter a valid email address." : "Gib eine gültige E-Mail-Adresse ein.";
    if (valid.typeMismatch && field.type === "url") return en ? "Enter the full link, including https://." : "Gib den vollständigen Link mit https:// ein.";
    if (valid.rangeUnderflow) return en ? "Enter at least " + field.min + "." : "Gib mindestens " + field.min + " ein.";
    if (valid.rangeOverflow) return en ? "Enter at most " + field.max + "." : "Gib höchstens " + field.max + " ein.";
    if (valid.stepMismatch) return en ? "Use increments of " + (field.step || "1") + "." : "Verwende Schritte von " + (field.step || "1") + ".";
    if (valid.badInput) return en ? "Enter a number." : "Gib eine Zahl ein.";
    if (valid.patternMismatch && field.placeholder) return (en ? "Use this format · " : "Verwende dieses Format · ") + field.placeholder;
  }
  if (valid.tooShort && "minLength" in field) return en ? "Enter at least " + field.minLength + " characters." : "Gib mindestens " + field.minLength + " Zeichen ein.";
  return en ? "Check your entry and try again." : "Prüfe deine Eingabe und versuche es erneut.";
}

function FloatingHint({ hint, close }: { hint: Hint; close: () => void }) {
  const id = useId();
  const anchor = useMemo(() => ({ current: hint.anchor }), [hint.anchor]);
  const { text, error } = hint;
  useEffect(() => {
    const node = hint.anchor;
    const describedBy = node.getAttribute("aria-describedby");
    const invalid = node.getAttribute("aria-invalid");
    node.setAttribute("aria-describedby", [describedBy, id].filter(Boolean).join(" "));
    if (error) node.setAttribute("aria-invalid", "true");
    const observer = new ResizeObserver(() => {
      if (!node.isConnected || !node.getClientRects().length) close();
    });
    observer.observe(node);
    return () => {
      observer.disconnect();
      const current = node.getAttribute("aria-describedby")?.split(" ").filter(key => key !== id).join(" ");
      if (current) node.setAttribute("aria-describedby", current);
      else node.removeAttribute("aria-describedby");
      if (error) {
        if (invalid === null) node.removeAttribute("aria-invalid");
        else node.setAttribute("aria-invalid", invalid);
      }
    };
  }, [hint, id, error, close]);
  return <PopoverLayer open anchor={anchor} onClose={close} width={280} minHeight={0} maxHeight={166} className="ct-user-hint">
    <div id={id} role={error ? "alert" : "tooltip"}>
      {error && <CircleAlert aria-hidden size={17} />}{text}
    </div>
  </PopoverLayer>;
}

/** One host for both user layouts. Keep form constraints and report the first
 * issue at the visible control, including fields backed by a hidden form value. */
export function UserDashboardFeedback() {
  const { language } = useLanguage();
  const [hint, setHint] = useState<Hint | null>(null);
  const close = useCallback(() => setHint(null), []);
  useEffect(() => {
    let frame = 0;
    let delay = 0;
    let source: HTMLElement | null = null;
    let title = "";
    let temporaryLabel = false;

    function clearTitle() {
      window.clearTimeout(delay);
      if (!source) return;
      if (source.title === "") source.title = title;
      if (temporaryLabel && source.getAttribute("aria-label") === title) source.removeAttribute("aria-label");
      source = null;
      temporaryLabel = false;
      setHint(current => current?.error ? current : null);
    }

    function show(event: PointerEvent | FocusEvent) {
      if (!(event.target instanceof Element) || !withinDashboard(event.target)) return;
      if ("pointerType" in event && event.pointerType === "touch") return;
      if (event.type === "focusin" && !event.target.matches(":focus-visible")) return;
      const node = event.target.closest<HTMLElement>("[title]");
      if (!node?.title || source === node) return;
      clearTitle();
      source = node;
      title = node.title;
      // The title can also be the only accessible name of an icon.
      temporaryLabel = !node.textContent?.trim() && !node.hasAttribute("aria-label") && !node.hasAttribute("aria-labelledby");
      if (temporaryLabel) node.setAttribute("aria-label", title);
      node.title = "";
      delay = window.setTimeout(() => {
        if (!node.isConnected || !node.getClientRects().length) return;
        setHint(current => current?.error ? current : { anchor: node, text: title });
      }, event.type === "focusin" ? 140 : 480);
    }

    function leave(event: PointerEvent | FocusEvent) {
      if (!source || !(event.target instanceof Node) || !source.contains(event.target)) return;
      if (!(event.relatedTarget instanceof Node && source.contains(event.relatedTarget))) clearTitle();
    }

    function invalid(event: Event) {
      const field = event.target;
      if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement) || !withinDashboard(field)) return;
      event.preventDefault();
      if (frame) return;
      const anchor = field.hidden
        ? field.parentElement?.querySelector<HTMLElement>("[data-website-select-trigger], [data-date-picker] button")
        : field;
      if (!anchor || !anchor.getClientRects().length) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (!anchor.isConnected || field.validity.valid) return;
        clearTitle();
        anchor.focus({ preventScroll: true });
        anchor.scrollIntoView({ block: "center", behavior: "instant" });
        setHint({ anchor, error: true, text: guidance(field, language === "en") });
      });
    }
    function dismiss() {
      window.clearTimeout(delay);
      close();
    }
    document.addEventListener("invalid", invalid, true);
    document.addEventListener("pointerover", show);
    document.addEventListener("pointerout", leave);
    document.addEventListener("focusin", show);
    document.addEventListener("focusout", leave);
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("keydown", dismiss, true);
    document.addEventListener("input", dismiss, true);
    return () => {
      document.removeEventListener("invalid", invalid, true);
      document.removeEventListener("pointerover", show);
      document.removeEventListener("pointerout", leave);
      document.removeEventListener("focusin", show);
      document.removeEventListener("focusout", leave);
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("keydown", dismiss, true);
      document.removeEventListener("input", dismiss, true);
      cancelAnimationFrame(frame);
      clearTitle();
    };
  }, [language, close]);
  return hint ? <FloatingHint hint={hint} close={close} /> : null;
}
