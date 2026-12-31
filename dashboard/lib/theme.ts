"use client";
import { WEBSITE_REDUCED_MOTION_QUERY } from "@/lib/website-motion";


export type DashboardTheme = "light" | "dark";
export const THEME_CHANGE = "dashboard-theme-change";
export const THEME_BUSY = "dashboard-theme-busy";
let changing = false;

type PageTransition = {
  ready: Promise<void>;
  finished: Promise<void>;
  skipTransition: () => void;
};

type TransitionDocument = Document & {
  startViewTransition?: (update: () => void) => PageTransition;
};

export function currentTheme(): DashboardTheme {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

/** Apply colours, native controls and browser chrome together. No animation on load. */
export function applyTheme(theme: DashboardTheme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = theme === "light" ? "#f5f7fb" : "#080808";
  window.dispatchEvent(new CustomEvent(THEME_CHANGE, { detail: theme }));
}

/** One transition shared by all desktop/mobile switches. */
export async function changeTheme(next: DashboardTheme, reduceMotion = false) {
  if (changing || next === currentTheme()) return;
  changing = true;
  window.dispatchEvent(new CustomEvent(THEME_BUSY, { detail: true }));
  const root = document.documentElement;
  let overlay: HTMLDivElement | undefined;
  let transition: PageTransition | undefined;
  const update = () => {
    try { localStorage.setItem("dashboard-theme", next); } catch { /* Storage is optional. */ }
    applyTheme(next);
  };
  try {
    if (reduceMotion || document.hidden || window.matchMedia(WEBSITE_REDUCED_MOTION_QUERY).matches || typeof root.animate !== "function") {
      update();
      return;
    }
    const x = window.innerWidth;
    const y = 0;
    const radius = Math.hypot(window.innerWidth, window.innerHeight);
    const clip = [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`];
    const doc = document as TransitionDocument;
    if (typeof doc.startViewTransition === "function") {
      root.dataset.themeTransition = "true";
      transition = doc.startViewTransition(update);
      // Observe rejection immediately, including when ready rejects first.
      const finished = transition.finished.catch(() => {});
      await transition.ready;
      const reveal = root.animate({ clipPath: clip }, {
        duration: 680, easing: "cubic-bezier(.22,.68,.15,1)", fill: "both",
        pseudoElement: "::view-transition-new(root)",
      });
      await reveal.finished;
      await finished;
    } else {
      // Older browsers receive a circular colour wipe, then the real new theme.
      overlay = document.createElement("div");
      overlay.className = "theme-reveal-fallback";
      overlay.setAttribute("aria-hidden", "true");
      overlay.style.background = next === "light" ? "#f5f7fb" : "#080808";
      document.body.append(overlay);
      await overlay.animate({ clipPath: clip }, { duration: 380, easing: "ease-out", fill: "forwards" }).finished;
      update();
      await overlay.animate({ opacity: [1, 0] }, { duration: 170, fill: "forwards" }).finished;
    }
  } catch {
    // Unsupported snapshots, navigation and cancelled animations cannot lock the switch.
    transition?.skipTransition();
    update();
  } finally {
    overlay?.remove();
    delete root.dataset.themeTransition;
    changing = false;
    window.dispatchEvent(new CustomEvent(THEME_BUSY, { detail: false }));
  }
}
