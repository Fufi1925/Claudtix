/** Runs prepared page controls and reports only what the page has confirmed. */
import { cloudBlocked } from "./cloudy";
import { applyCloudyStep, cloudyStepReached, type CloudyPreparedStep } from "./cloudy-controls";
import { beginCloudyPageAction } from "./cloudy-session";

type Outcome = { tone: "success" | "failed" | "stopped" | "waiting"; text: string; resume?: boolean };
type Touch = (controls: ReadonlyArray<{ element: () => HTMLElement | null; act: () => void; after: (signal: AbortSignal) => Promise<void> }>) => Promise<"done" | "stopped" | "missing">;

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** Enough for a control that saves in the background to start its request. */
const REACTION_MS = 450;
const SAVE_MS = 15_000;

export function describeCloudyStep(step: CloudyPreparedStep, en: boolean): string {
  const quoted = (value: string) => (en ? `“${value}”` : `„${value}“`);
  if (step.action === "on") return en ? "Switch on" : "Einschalten";
  if (step.action === "off") return en ? "Switch off" : "Ausschalten";
  if (step.action === "choose") return `${step.before ? `${quoted(step.before)} → ` : ""}${quoted(step.value || "")}`;
  if (step.action === "fill") return step.value ? (en ? `Enter ${quoted(step.value)}` : `${quoted(step.value)} eintragen`) : en ? "Clear the field" : "Feld leeren";
  return en ? "Click this button" : "Auf diesen Button klicken";
}

export async function runCloudyPageSteps(steps: ReadonlyArray<CloudyPreparedStep>, touch: Touch, en: boolean): Promise<Outcome> {
  let done = 0, changed = false, asked = false, unconfirmed: CloudyPreparedStep | null = null;
  const action = beginCloudyPageAction();
  const { writes } = action;
  const settled = async (step: CloudyPreparedStep, signal: AbortSignal) => {
    const began = performance.now();
    while (performance.now() - began < SAVE_MS) {
      await pause(50);
      // The page wants an answer of its own. That one is never given by Cloudy.
      if (cloudBlocked(true)) { asked = true; return; }
      if (signal.aborted) return;
      const waiting = writes.started > writes.succeeded + writes.failed;
      if (waiting || performance.now() - began < REACTION_MS) continue;
      const reached = cloudyStepReached(step);
      if (reached === false && performance.now() - began < 2500) continue;
      if (reached === false || (step.role === "save" && !writes.started)) unconfirmed = step;
      return;
    }
    unconfirmed = step;
  };
  try {
    const status = await touch(steps.map((step) => ({
      element: () => (asked || unconfirmed || writes.failed ? null : step.element),
      act: () => {
        try { applyCloudyStep(step); } catch { changed = true; }
      },
      after: async (signal) => {
        if (changed) throw new Error("changed");
        await settled(step, signal);
        if (!signal.aborted && !asked && !unconfirmed && !writes.failed) done++;
      },
    })));
    // Opening a dialog ends the flight. The request itself was carried out.
    if (cloudBlocked(true)) asked = true;
    if (writes.failed)
      return { tone: "failed", text: (writes.message || (en ? "The page rejected this change." : "Die Seite hat diese Änderung abgelehnt.")) + (en ? " This change was not saved." : " Diese Änderung wurde nicht gespeichert.") };
    if (asked) return { tone: "waiting", text: en ? "The page needs your answer now." : "Jetzt ist deine Antwort auf der Seite gefragt.", resume: false };
    if (changed) return { tone: "failed", text: en ? "This page has changed. Please ask me again." : "Diese Seite hat sich geändert. Frag mich bitte noch einmal." };
    const open = unconfirmed as CloudyPreparedStep | null;
    if (open)
      return { tone: "failed", text: en ? `I pressed “${open.label}”, but the page didn’t confirm it. Please check it yourself.` : `Ich habe „${open.label}“ betätigt, aber die Seite hat es nicht bestätigt. Prüfe es bitte selbst.` };
    // Sent, but not answered yet: say so instead of guessing.
    if (status === "stopped" && writes.started > writes.succeeded + writes.failed)
      return { tone: "failed", text: en ? "Stopped while saving. Please check the page before trying again." : "Während des Speicherns gestoppt. Prüfe die Seite, bevor du es erneut versuchst." };
    if (status === "stopped")
      return { tone: "stopped", text: done ? (en ? `Stopped after ${done} of ${steps.length} steps.` : `Nach ${done} von ${steps.length} Schritten gestoppt.`) : en ? "Stopped. I didn’t change anything." : "Gestoppt. Ich habe nichts geändert.", resume: false };
    if (status === "missing")
      return { tone: "failed", text: en ? "I can’t reach this control right now." : "Dieses Bedienelement kann ich gerade nicht erreichen." };
    return { tone: "success", text: summary(steps, writes.succeeded > 0, en) };
  } finally {
    action.end();
  }
}

function summary(steps: ReadonlyArray<CloudyPreparedStep>, saved: boolean, en: boolean): string {
  const last = steps[steps.length - 1];
  const draft = steps.some((step) => step.risk !== "view" && ["on", "off", "choose", "fill"].includes(step.action));
  const name = en ? `“${last.label}”` : `„${last.label}“`;
  if (last.role === "save" && saved) return en ? "Saved." : "Gespeichert.";
  if (draft && !saved) return en ? `${name} is set. Say “save” to keep it.` : `${name} ist eingestellt. Sag „Speichern“, um es zu übernehmen.`;
  if (draft) return en ? `${name} is set and saved.` : `${name} ist eingestellt und gespeichert.`;
  if (last.role === "search") return en ? `I searched for “${last.value}”.` : `Ich habe nach „${last.value}“ gesucht.`;
  if (last.action === "press" && last.role !== "tab") return en ? `I pressed ${name}.` : `Ich habe ${name} betätigt.`;
  return en ? `Here is ${name}.` : `Hier ist ${name}.`;
}
