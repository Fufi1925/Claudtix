/**
 * The controls Cloudy may use on the open page.
 *
 * New controls register themselves through ordinary, accessible markup: a
 * role, a visible name and an enabled state. `data-cloudy-label` gives an
 * explicit product name, `data-cloudy-control="off"` keeps a control out.
 * Entered values never leave this file. A label the website does not know as
 * its own text may name a channel or person. It is marked private: our bot
 * uses it to find the control, but never passes it on to the AI provider.
 */
import { phrasePairs } from "./i18n/dom-translations";
import { visibleBox } from "./cloudy";
import { normalizeCloudyName, type CloudyStep, type CloudyStepAction } from "./cloudy-intent";
import { CLOUDY_HARMLESS_MODULES } from "./cloudy-policy";

export type CloudyControlRole =
  | "tab" | "button" | "switch" | "select" | "search" | "text" | "number" | "save" | "close" | "disclosure";
/** view: only changes what is shown. edit: changes a value. ask: needs a yes. */
export type CloudyControlRisk = "view" | "edit" | "ask";
export type CloudyControlInfo = { id: string; role: CloudyControlRole; label: string; options?: string[]; on?: boolean; private?: boolean };
type Entry = { element: HTMLElement; role: CloudyControlRole; label: string; path: string; risk: CloudyControlRisk };

const MAX_CONTROLS = 60;
const OUTSIDE =
  '[data-cloudy-layer], [data-cloudy-control="off"], [inert], [aria-hidden="true"], [hidden], nav[data-public-nav], #cloudtix-workspace-navigation, #cloudtix-admin-navigation, #public-navigation-drawer, .ct-module-status, [role="alertdialog"], [role="listbox"]';
const SECRET = /passwor|kennwort|token|secret|geheim|schlüssel|api.?key|\btotp\b|\b2fa\b|zwei.?faktor|two.?factor|kreditkarte|credit card|\biban\b/i;
const SAVE = /^(?:(?:alle |all )?(?:änderungen |einstellungen )?(?:speichern|übernehmen)|save(?: all)?(?: changes| settings)?|apply(?: changes)?)$/i;
const CLOSE = /^(?:schließen|close|zuklappen)$/i;
const OWN_WORDS = /^(?:verwerfen|discard|abbrechen|cancel|zurücksetzen|reset|hinzufügen|add|bearbeiten|edit|aktualisieren|refresh|weiter|next|zurück|back)$/i;
const SEARCH = /such|search|filter/i;
const VIEW = /filter|sortier|sort|ansicht|view|zeitraum|period|range|anzeigen|show/i;
const TEXT_TYPES = new Set(["text", "url", ""]);

let entries = new Map<string, Entry>();

const tidy = (value: string | null | undefined) =>
  (value || "").replace(/\s+/g, " ").replace(/[*:…]+$/, "").trim();

let productTexts: Set<string> | null = null;
/** Exactly a text of this website, in German or English. */
function isProductText(value: string): boolean {
  productTexts ||= new Set(phrasePairs.flatMap((pair) => pair.map(tidy)));
  return productTexts.has(value) || SAVE.test(value) || CLOSE.test(value) || OWN_WORDS.test(value);
}
/** Text of an element without symbols and nested fields. */
function ownText(element: Element): string {
  let text = "";
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) text += ` ${node.textContent || ""}`;
    else if (node instanceof Element && !node.matches('svg, select, input, textarea, [data-website-select], [aria-hidden="true"]'))
      node.childNodes.forEach(walk);
  };
  element.childNodes.forEach(walk);
  return tidy(text);
}
function controlLabel(element: HTMLElement): string {
  const explicit = tidy(element.getAttribute("data-cloudy-label"));
  if (explicit) return explicit.slice(0, 60);
  const field = element.matches("input, textarea, select, [data-website-select-trigger]");
  const references = (element.getAttribute("aria-labelledby") || "").split(/\s+/).filter(Boolean)
    .map((id) => document.getElementById(id)).filter((node): node is HTMLElement => Boolean(node)).map(ownText).join(" ");
  const labels = field && "labels" in element ? Array.from((element as HTMLInputElement).labels || []).map(ownText).join(" ") : "";
  const candidates = [tidy(references), tidy(element.getAttribute("aria-label")), tidy(labels), field ? "" : ownText(element), tidy(element.getAttribute("title")), field ? tidy(element.getAttribute("placeholder")) : ""];
  return (candidates.find((value) => value.length >= 2) || "").slice(0, 60).trim();
}

function controlRole(element: HTMLElement, label: string): CloudyControlRole | null {
  if (element.matches("[data-website-select-trigger], select")) return "select";
  if (element instanceof HTMLTextAreaElement) return "text";
  if (element.matches('[role="switch"]')) return "switch";
  if (element instanceof HTMLInputElement) {
    if (element.type === "checkbox") return "switch";
    if (element.type === "number" || element.type === "range") return "number";
    if (element.type === "search" || element.getAttribute("role") === "searchbox") return "search";
    if (!TEXT_TYPES.has(element.type)) return null;
    return SEARCH.test(label) ? "search" : "text";
  }
  if (element.matches('[role="tab"]')) return "tab";
  if (element.matches('button[aria-pressed]') && element.closest('nav, [role="tablist"], [role="group"], [role="toolbar"]')) return "tab";
  if (SAVE.test(label)) return "save";
  if (CLOSE.test(label)) return "close";
  if (element.matches("summary, button[aria-expanded]")) return "disclosure";
  return element.matches("button") ? "button" : null;
}

/** The module of the open page decides, not a label or an answer from the AI. */
export function cloudyPageIsHarmless(path: string): boolean {
  const moduleKey = path.match(/^\/dashboard\/guild\/\d{15,22}\/([a-z0-9-]+)(?:\/|$)/)?.[1];
  return Boolean(moduleKey && CLOUDY_HARMLESS_MODULES.has(moduleKey));
}
export function cloudyControlRisk(role: CloudyControlRole, label: string, path: string): CloudyControlRisk {
  if (["tab", "disclosure", "close", "search"].includes(role)) return "view";
  if (role === "select" && VIEW.test(label)) return "view";
  // What an unknown button does cannot be derived from its name.
  if (role === "button") return "ask";
  return cloudyPageIsHarmless(path) ? "edit" : "ask";
}

const nativeSelect = (element: HTMLElement) =>
  element instanceof HTMLSelectElement ? element : element.closest("[data-website-select]")?.querySelector("select") || null;
const optionText = (option: HTMLOptionElement) => tidy(option.textContent);
function isOn(element: HTMLElement): boolean {
  return element instanceof HTMLInputElement ? element.checked : element.getAttribute("aria-checked") === "true";
}
const usable = (element: HTMLElement) =>
  element.isConnected && !element.closest(OUTSIDE) && !element.matches(':disabled, [aria-disabled="true"], [readonly]') &&
  !element.closest("fieldset:disabled") && element.getClientRects().length > 0;

/** Read the page once per message. IDs are only valid for this reading. */
export function scanCloudyControls(): CloudyControlInfo[] {
  entries = new Map();
  if (typeof document === "undefined") return [];
  const root = document.querySelector("main");
  if (!root || !/^\/(?:dashboard|konto|account|commands)(?:\/|$)/.test(window.location.pathname)) return [];
  const path = window.location.pathname;
  const found: Omit<Entry, "path">[] = [];
  root.querySelectorAll<HTMLElement>("button, summary, select, textarea, input, [role='tab'], [role='switch']").forEach((element) => {
    if (found.length > 400 || !usable(element)) return;
    if (element instanceof HTMLInputElement && (/^(?:password|file|hidden|submit|reset|image|email|tel)$/.test(element.type) || /^(?:cc-|one-time|current-|new-)/.test(element.autocomplete))) return;
    const label = controlLabel(element);
    if (label.length < 2 || SECRET.test(label)) return;
    const role = controlRole(element, label);
    if (role) found.push({ element, role, label, risk: cloudyControlRisk(role, label, path) });
  });
  // The sticky bar and the page header offer the same save action twice.
  const bar = found.filter((item) => item.role === "save" && item.element.closest("[data-dashboard-save-bar]"));
  const saves = found.filter((item) => item.role === "save");
  const kept = found.filter((item) => item.role !== "save" || (bar.length ? item === bar[0] : saves.length === 1 || !saves.some((other) => other !== item && other.label === item.label)));
  // Equal names in several rows are ambiguous. The person has to press those.
  const count = new Map<string, number>();
  const name = (item: (typeof kept)[number]) => `${item.role}:${normalizeCloudyName(item.label)}`;
  kept.forEach((item) => count.set(name(item), (count.get(name(item)) || 0) + 1));
  const order: CloudyControlRole[] = ["save", "tab", "search", "switch", "select", "close", "text", "number", "disclosure", "button"];
  return kept
    .filter((item) => count.get(name(item)) === 1)
    .sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role))
    .slice(0, MAX_CONTROLS)
    .map((item, index) => {
      const id = `c${index + 1}`;
      entries.set(id, { ...item, path });
      const options = item.role === "select"
        ? Array.from(nativeSelect(item.element)?.options || []).filter((option) => !option.disabled).map(optionText).filter(Boolean)
        : [];
      const known = item.element.hasAttribute("data-cloudy-label") || isProductText(item.label);
      return {
        id, role: item.role, label: item.label,
        ...(options.length && options.length <= 25 ? { options } : {}),
        ...(item.role === "switch" ? { on: isOn(item.element) } : {}),
        ...(known && options.every(isProductText) ? {} : { private: true }),
      };
    });
}

export type CloudyPreparedStep = Readonly<{
  element: HTMLElement;
  role: CloudyControlRole;
  label: string;
  action: CloudyStepAction;
  value?: string;
  path: string;
  risk: CloudyControlRisk;
  before: string;
}>;
const FITTING: Record<CloudyControlRole, ReadonlyArray<CloudyStepAction>> = {
  tab: ["press"], button: ["press"], save: ["press"], close: ["press"], disclosure: ["press"],
  switch: ["on", "off"], select: ["choose"], search: ["fill"], text: ["fill"], number: ["fill"],
};

/** Still the same enabled control with the same name on the same page? */
export function cloudyControlUnchanged(step: Pick<CloudyPreparedStep, "element" | "label" | "path">): boolean {
  return step.path === window.location.pathname && usable(step.element) && controlLabel(step.element) === step.label;
}
/** Null rejects the whole request, so no part of a changed page is used. */
export function prepareCloudySteps(steps: ReadonlyArray<CloudyStep>): CloudyPreparedStep[] | null {
  const result: CloudyPreparedStep[] = [];
  for (const step of steps) {
    const entry = entries.get(step.control);
    if (!entry || !FITTING[entry.role].includes(step.action)) return null;
    if (!cloudyControlUnchanged(entry)) return null;
    let value = step.value, before = "";
    if (entry.role === "select") {
      const select = nativeSelect(entry.element);
      const wanted = normalizeCloudyName(step.value || "");
      const option = Array.from(select?.options || []).filter((item) => !item.disabled && normalizeCloudyName(optionText(item)) === wanted);
      if (!select || option.length !== 1) return null;
      value = optionText(option[0]);
      before = select.selectedOptions[0] ? optionText(select.selectedOptions[0]) : "";
    } else if (entry.role === "switch") before = isOn(entry.element) ? "on" : "off";
    else if (entry.element instanceof HTMLInputElement || entry.element instanceof HTMLTextAreaElement) {
      before = entry.element.value;
      const limit = entry.element.maxLength;
      if (value === undefined || (limit >= 0 && value.length > limit)) return null;
      if (entry.role === "number") {
        value = value.replace(",", ".");
        const input = entry.element as HTMLInputElement, number = Number(value);
        if (!Number.isFinite(number) || (input.min !== "" && number < Number(input.min)) || (input.max !== "" && number > Number(input.max))) return null;
      }
    }
    result.push(Object.freeze({ element: entry.element, role: entry.role, label: entry.label, action: step.action, value, path: entry.path, risk: entry.risk, before }));
  }
  return result;
}

function setNativeValue(element: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const prototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(prototype, "value")?.set?.call(element, value);
  element.dispatchEvent(new Event("input", { bubbles: true }));
  element.dispatchEvent(new Event("change", { bubbles: true }));
}
/** Uses the control exactly like a person would, with its own handlers. */
export function applyCloudyStep(step: CloudyPreparedStep): void {
  const { element, action, value } = step;
  if (!cloudyControlUnchanged(step)) throw new Error("changed");
  if (action === "press") element.click();
  else if (action === "on" || action === "off") {
    if (isOn(element) !== (action === "on")) element.click();
  } else if (action === "choose") {
    const select = nativeSelect(element);
    const option = Array.from(select?.options || []).find((item) => !item.disabled && optionText(item) === value);
    if (!select || !option) throw new Error("changed");
    if (select.value === option.value) return;
    select.value = option.value;
    select.dispatchEvent(new Event("input", { bubbles: true }));
    select.dispatchEvent(new Event("change", { bubbles: true }));
  } else if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) setNativeValue(element, value ?? "");
}
/** Compare the page with the request. Undefined: this control shows no state. */
export function cloudyStepReached(step: CloudyPreparedStep): boolean | undefined {
  const { element, action, value } = step;
  if (action === "on" || action === "off") return element.isConnected ? isOn(element) === (action === "on") : undefined;
  if (action === "choose") {
    const select = nativeSelect(element);
    return select?.isConnected ? optionText(select.selectedOptions[0] || new Option()) === value : undefined;
  }
  if (action === "fill") return element.isConnected ? (element as HTMLInputElement).value === value : undefined;
  if (step.role === "tab" && element.isConnected) return element.getAttribute("aria-pressed") === "true" || element.getAttribute("aria-selected") === "true";
  return undefined;
}
export const cloudyControlVisible = (element: HTMLElement) => Boolean(visibleBox(element));
