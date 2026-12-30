"use client";

/**
 * Cloudy leading through the real interface: open the menu, scroll, fly to the
 * control, press it, arrive. Only registered destinations and controls that are
 * checked again right before the press are used. The person can stop at any
 * time by clicking or typing; scrolling only makes Cloudy wait.
 */
import { useCallback, useEffect, useRef, type RefObject } from "react";
import { useRouter } from "next/navigation";
import {
  cloudBlocked,
  cloudyViewport,
  fallbackPoint,
  measureWorld,
  type Perch,
  type Point,
} from "@/lib/cloudy";
import { authorizeCloudy, CloudyDenied } from "@/lib/cloudy-authorize";
import {
  CLOUDY_ADMIN_NAVIGATION_TABS,
  cloudyNavigationMetadata,
  helpForPage,
  resolveCloudyDestination,
  type CloudyDestination,
} from "@/lib/cloudy-help";
import type { CloudyGuild } from "@/lib/cloudy-intent";
import {
  guideAllowedControl,
  guideAtDestination,
  guideControl,
  guideDisclosure,
  guidePoint,
  guideVisible,
  guideWait,
} from "@/lib/cloudy-navigation";
import { cloudyDestinationScope } from "@/lib/cloudy-policy";
import type { CloudyAction } from "./cloudy-face";

/** What Cloudy is doing right now. Each value has its own small movement. */
export type CloudyPose =
  | "think" | "search" | "navigate" | "scroll" | "press" | "success" | "fail"
  | "denied" | "wait" | "vanish" | "appear" | null;
export type CloudyGuideResult = Readonly<{
  status: "arrived" | "here" | "denied" | "stopped" | "failed";
  message: string;
}>;
export type CloudyTouch = Readonly<{
  element: () => HTMLElement | null;
  /** Runs at the moment of the press. */
  act?: () => void;
  /** Waits for the page to react before the next control. */
  after?: (signal: AbortSignal) => Promise<void>;
}>;
export type CloudyTouchResult = "done" | "stopped" | "missing";

export type CloudyGuideHost = {
  ready: boolean;
  calm: boolean;
  english: boolean;
  session: RefObject<AbortController | null>;
  position: RefObject<Point>;
  world: RefObject<ReturnType<typeof measureWorld>>;
  cancelFlight: RefObject<(() => void) | null>;
  travel: (route: Point[], maximum?: number, avoid?: boolean, fixed?: number) => Promise<boolean>;
  settle: (perch: Perch | null, value: Point) => void;
  /** Make Cloudy invisible, so that settle may place him somewhere new. */
  hide: () => void;
  runAction: (action: CloudyAction, duration?: number) => void;
  setPose: (pose: CloudyPose) => void;
  onStart: () => void;
  onRoute: (destination: CloudyDestination | null) => void;
  onPress: (point: Point | null) => void;
  onWaiting: (waiting: boolean) => void;
  onEnd: () => void;
};

const NAVIGATION = "#cloudtix-workspace-navigation, #cloudtix-admin-navigation, #public-navigation-drawer";
const stopped = () => new DOMException("Stopped", "AbortError");
class Unreachable extends Error {}

export function useCloudyGuide(host: CloudyGuideHost) {
  const router = useRouter();
  const current = useRef(host);
  current.current = host;
  const routerRef = useRef(router);
  routerRef.current = router;
  useEffect(() => () => document.body.removeAttribute("data-cloudy-guiding"), []);

  /** One session at a time. Everything opened or marked is undone at the end. */
  const guided = useCallback(async <T,>(run: (tools: ReturnType<typeof createTools>) => Promise<T>): Promise<T | null> => {
    const at = current.current;
    if (!at.ready || at.session.current) return null;
    const controller = new AbortController(), signal = controller.signal;
    at.session.current = controller;
    const focused = document.activeElement;
    if (focused instanceof HTMLElement && focused.closest("[data-cloudy-layer]") && focused.matches('input, textarea, [contenteditable="true"]'))
      focused.blur();
    document.body.setAttribute("data-cloudy-guiding", "true");
    at.cancelFlight.current?.();
    at.runAction("idle");
    at.onStart();
    let quietAt = 0, manual = false;
    const deadline = setTimeout(() => controller.abort("timeout"), 60_000);
    const cancelFlight = () => { if (at.session.current === controller) at.cancelFlight.current?.(); };
    signal.addEventListener("abort", cancelFlight, { once: true });
    const outside = (event: Event) => event.isTrusted && event.target instanceof Element && !event.target.closest("[data-cloudy-layer]");
    const takeOver = (event: Event) => {
      if (event.isTrusted && event instanceof KeyboardEvent && event.key === "Escape") { controller.abort("cancelled"); return; }
      if (!outside(event)) return;
      if (event instanceof KeyboardEvent && ["Shift", "Control", "Alt", "Meta"].includes(event.key)) return;
      if ((event.target as Element).closest(NAVIGATION)) manual = true;
      controller.abort("cancelled");
    };
    const pause = (event: Event) => { if (outside(event)) quietAt = performance.now() + 800; };
    document.addEventListener("pointerdown", takeOver, true);
    document.addEventListener("keydown", takeOver, true);
    document.addEventListener("wheel", pause, { capture: true, passive: true });
    document.addEventListener("touchmove", pause, { capture: true, passive: true });
    const tools = createTools(current, signal, () => quietAt);
    try {
      return await run(tools);
    } finally {
      clearTimeout(deadline);
      signal.removeEventListener("abort", cancelFlight);
      document.removeEventListener("pointerdown", takeOver, true);
      document.removeEventListener("keydown", takeOver, true);
      document.removeEventListener("wheel", pause, true);
      document.removeEventListener("touchmove", pause, true);
      tools.cleanUp(signal.aborted, manual);
      if (at.session.current === controller) {
        at.session.current = null;
        document.body.removeAttribute("data-cloudy-guiding");
        at.cancelFlight.current?.();
        if (signal.reason !== "unmount") current.current.onEnd();
      }
    }
  }, []);

  const failure = (error: unknown, signal: AbortSignal | null, en: boolean): CloudyGuideResult => {
    if (error instanceof CloudyDenied)
      return { status: error.forbidden ? "denied" : "failed", message: error.message };
    if (signal?.aborted && signal.reason !== "timeout")
      return { status: "stopped", message: en ? "Stopped. You’re in control." : "Gestoppt. Du übernimmst." };
    return {
      status: "failed",
      message: en ? "I couldn’t open this area. Check your access and try again." : "Ich konnte den Bereich gerade nicht öffnen. Prüfe deinen Zugriff und versuche es erneut.",
    };
  };

  const open = useCallback(async (destination: CloudyDestination, guild?: CloudyGuild): Promise<CloudyGuideResult> => {
    const en = current.current.english;
    let signal: AbortSignal | null = null;
    const title = destination.title[en ? 1 : 0];
    try {
      const result = await guided<CloudyGuideResult>(async (tools) => {
        signal = tools.signal;
        if (guideAtDestination(destination)) {
          await tools.point(destination);
          return { status: "here", message: en ? `You’re already here: ${title}.` : `Du bist schon hier: ${title}.` };
        }
        // Permission first. The page itself checks once more when it loads.
        if (cloudyDestinationScope(destination.href) !== "public") {
          current.current.setPose("think");
          await authorizeCloudy({ path: destination.href }, tools.signal, en);
        }
        for (const hop of route(destination, guild)) {
          if (guideAtDestination(hop)) continue;
          current.current.onRoute(hop);
          await tools.visit(hop, guild, routerRef.current);
        }
        await tools.point(destination);
        return { status: "arrived", message: en ? `Here’s ${title}.` : `Hier ist ${title}.` };
      });
      return result || { status: "stopped", message: "" };
    } catch (error) {
      return failure(error, signal, en);
    }
  }, [guided]);

  /** Open a catalogue page by its ID. */
  const navigate = useCallback(async (id: string, guild?: CloudyGuild): Promise<CloudyGuideResult> => {
    const en = current.current.english;
    const destination = resolveCloudyDestination(id, window.location.pathname, guild);
    if (!destination)
      return { status: "failed", message: en ? "Choose the server we should visit first." : "Wähle bitte zuerst den Server, zu dem wir gehen sollen." };
    return open(destination, guild);
  }, [open]);

  /** Return to a page of this visit, including pages without a catalogue entry. */
  const revisit = useCallback(async (path: string): Promise<CloudyGuideResult> => {
    const area = helpForPage(path);
    const guildId = path.match(/^\/dashboard\/guild\/(\d{15,22})(?:\/|$)/)?.[1];
    const guild = guildId ? { id: guildId, name: guildId, can_open: true } : undefined;
    const known = area.id !== "other" ? resolveCloudyDestination(area.id, window.location.pathname, guild) : null;
    if (known && known.href === path) return open(known, guild);
    if (!cloudyDestinationScope(path))
      return { status: "failed", message: current.current.english ? "I can’t return to that page." : "Zu dieser Seite kann ich nicht zurück." };
    return open({ id: "previous", title: ["die vorherige Seite", "the previous page"], href: path });
  }, [open]);

  /** Fly to controls of the open page and use them one after another. */
  const touch = useCallback(async (controls: ReadonlyArray<CloudyTouch>): Promise<CloudyTouchResult> => {
    let signal: AbortSignal | null = null;
    try {
      const result = await guided<CloudyTouchResult>(async (tools) => {
        signal = tools.signal;
        for (const control of controls) {
          const element = control.element();
          if (!element) return "missing";
          await tools.approach(element);
          await tools.press(element, control.act);
          await control.after?.(tools.signal);
        }
        return "done";
      });
      return result || "stopped";
    } catch {
      return (signal as AbortSignal | null)?.aborted ? "stopped" : "missing";
    }
  }, [guided]);

  return { navigate, revisit, touch };
}

/** The pages in between, in the order a person would use them. */
function route(destination: CloudyDestination, guild?: CloudyGuild): CloudyDestination[] {
  const here = window.location.pathname, hops: CloudyDestination[] = [];
  const id = (path: string) => path.match(/^\/dashboard\/guild\/(\d{15,22})(?:\/|$)/)?.[1];
  const wanted = id(destination.href);
  if (wanted && wanted !== id(here)) {
    const picker = resolveCloudyDestination("guilds", here);
    const server = guild && resolveCloudyDestination(`guild:${guild.id}`, here, guild);
    if (picker) hops.push(picker);
    if (server && server.href !== destination.href) hops.push(server);
  }
  if (destination.href.startsWith("/dashboard/admin#") && here !== "/dashboard/admin") {
    const admin = resolveCloudyDestination("admin", here);
    if (admin) hops.push(admin);
  }
  return [...hops, destination];
}

function createTools(current: RefObject<CloudyGuideHost>, signal: AbortSignal, quietAt: () => number) {
  const marked = new Set<HTMLElement>();
  let openedPanel: string | null = null, expandedDesktop = false;
  const at = () => current.current;
  const check = () => { if (signal.aborted) throw stopped(); };

  /** Scrolling hands the page to the person for a moment. */
  const yieldToPerson = async () => {
    check();
    if (performance.now() >= quietAt()) return;
    const began = performance.now();
    at().onWaiting(true);
    try {
      while (performance.now() < quietAt()) {
        if (performance.now() - began > 10_000) throw stopped();
        await guideWait(80, signal);
      }
    } finally {
      at().onWaiting(false);
    }
  };
  /** Menus and pages move while they open. Wait for rest, not for a fixed time. */
  const steady = async (element: HTMLElement, limit = 700) => {
    let last = "", calm = 0;
    const began = performance.now();
    while (performance.now() - began < limit) {
      const box = element.getBoundingClientRect();
      const next = `${Math.round(box.left)}:${Math.round(box.top)}:${Math.round(box.width)}`;
      calm = next === last ? calm + 1 : 0;
      if (calm >= 2) return;
      last = next;
      await guideWait(24, signal);
    }
  };
  const highlight = (element: HTMLElement) => {
    marked.forEach((item) => item.classList.remove("cloudy-guide-target"));
    marked.clear();
    element.classList.add("cloudy-guide-target");
    marked.add(element);
  };

  const closePanel = () => {
    if (!openedPanel) return;
    const panel = document.getElementById(openedPanel);
    openedPanel = null;
    if (panel && guideVisible(panel)) panel.querySelector<HTMLButtonElement>("[data-cloudy-nav-close]")?.click();
  };

  const approach = async (element: HTMLElement) => {
    await yieldToPerson();
    await steady(element, 350);
    if (!guideVisible(element)) {
      at().setPose("scroll");
      element.scrollIntoView({ block: element.closest(NAVIGATION) ? "nearest" : "center", inline: "nearest", behavior: at().calm ? "auto" : "smooth" });
      await steady(element, 900);
    }
    // A menu group may still be unfolding around its entry.
    for (let tick = 0; tick < 24 && element.isConnected && !guideVisible(element); tick++) {
      if (tick % 8 === 7) element.scrollIntoView({ block: "nearest", inline: "nearest" });
      await guideWait(60, signal);
    }
    for (let attempt = 0; attempt < 4; attempt++) {
      await yieldToPerson();
      const box = guideVisible(element);
      if (!box || !element.isConnected || cloudBlocked(true)) throw new Unreachable("control");
      const from = { ...at().position.current }, target = guidePoint(box);
      if (Math.hypot(from.x - target.x, from.y - target.y) < 10) break;
      highlight(element);
      at().setPose("navigate");
      const arch = { x: (from.x + target.x) / 2, y: Math.max(cloudyViewport().top + 8, Math.min(from.y, target.y) - 22) };
      const arrived = await at().travel(at().calm ? [from, target] : [from, arch, target], 620, false, at().calm ? 1 : undefined);
      if (!arrived) throw stopped();
      // The target may have moved meanwhile: a banner, a menu, a resize.
      await guideWait(40, signal);
    }
    highlight(element);
    if (!guideVisible(element) || cloudBlocked(true)) throw new Unreachable("control");
  };
  const press = async (element: HTMLElement, act?: () => void) => {
    await yieldToPerson();
    if (!guideVisible(element)) await approach(element);
    const box = element.getBoundingClientRect();
    at().setPose("press");
    at().onPress({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
    await guideWait(at().calm ? 40 : 130, signal);
    act?.();
    await guideWait(110, signal);
    at().onPress(null);
    element.classList.remove("cloudy-guide-target");
  };
  const arrive = async (destination: CloudyDestination) => {
    const start = window.location.pathname;
    let elsewhere = 0;
    for (let tick = 0; tick < 170; tick++) {
      if (guideAtDestination(destination)) return;
      // A protected page redirects instead of opening.
      if (window.location.pathname !== start && ++elsewhere > 25) break;
      await guideWait(60, signal);
    }
    throw new Error("Navigation not completed");
  };

  /** Without a sensible way through the interface: straight there. */
  const teleport = async (destination: CloudyDestination, router: ReturnType<typeof useRouter>) => {
    const scope = cloudyDestinationScope(destination.href);
    if (!scope) throw new Error("Unregistered destination");
    if (scope !== "public") await authorizeCloudy({ path: destination.href }, signal, at().english);
    await yieldToPerson();
    at().setPose("vanish");
    await guideWait(at().calm ? 0 : 190, signal);
    at().hide();
    try {
      router.push(destination.href);
      await arrive(destination);
      await guideWait(90, signal);
    } finally {
      const world = (at().world.current = measureWorld());
      const seat = world.perches[0]?.point || fallbackPoint(world.restObstacles) || at().position.current;
      at().settle(null, seat);
      at().setPose("appear");
    }
    await guideWait(at().calm ? 0 : 240, signal);
  };

  const walk = async (hop: CloudyDestination, guild: CloudyGuild | undefined) => {
    for (let step = 0; step < 8; step++) {
      const target = guideControl(hop), disclosure = guideDisclosure(target, hop);
      const control = disclosure || target;
      if (!control) throw new Unreachable("destination");
      if (disclosure) {
        const panel = disclosure.getAttribute("aria-controls");
        if (panel && NAVIGATION.includes(`#${panel}`)) openedPanel = panel;
        if (disclosure.hasAttribute("data-cloudy-nav-expand")) expandedDesktop = true;
      }
      await approach(control);
      // Everything is read again: the page may have changed during the flight.
      const now = resolveCloudyDestination(hop.id, window.location.pathname, guild);
      const latest = guideControl(hop);
      if ((now && now.href !== hop.href) || (disclosure ? guideDisclosure(latest, hop) !== control : latest !== control || !guideAllowedControl(control, hop)))
        continue;
      await press(control, () => { control.focus({ preventScroll: true }); control.click(); });
      if (!disclosure) return;
      await steady(latest || control, 500);
    }
    throw new Unreachable("navigation");
  };

  return {
    signal,
    approach,
    press,
    /** The usual way through menus and links; teleporting only when none exists. */
    visit: async (hop: CloudyDestination, guild: CloudyGuild | undefined, router: ReturnType<typeof useRouter>) => {
      const tab = CLOUDY_ADMIN_NAVIGATION_TABS.find((entry) => entry.id === hop.id);
      if (tab && !Array.from(document.querySelectorAll<HTMLElement>("#cloudtix-admin-navigation [data-cloudy-nav-tabs]"))
        .some((group) => cloudyNavigationMetadata(group, "data-cloudy-nav-tabs").includes(tab.tab)))
        // Tabs the server did not offer to this account stay closed.
        throw new CloudyDenied("admin", at().english ? "Your account has no access to this admin tab." : "Dein Konto hat keinen Zugriff auf diesen Admin-Reiter.");
      try {
        if (hop.id === "previous") throw new Unreachable("no control");
        await walk(hop, guild);
      } catch (error) {
        if (!(error instanceof Unreachable) || signal.aborted || tab) throw error;
        closePanel();
        await teleport(hop, router);
        return;
      }
      await arrive(hop);
      await guideWait(120, signal);
      if (cloudBlocked(true)) throw new Error("Page unavailable");
    },
    /** Show the part of the page that was asked for, then sit down nearby. */
    point: async (destination: CloudyDestination) => {
      const hash = destination.href.split("#")[1];
      const target = (hash && document.getElementById(hash)) ||
        document.querySelector<HTMLElement>("main .ct-module-status, main h1");
      if (target && target.getClientRects().length) {
        if (!guideVisible(target)) {
          target.scrollIntoView({ block: hash ? "start" : "nearest", behavior: at().calm ? "auto" : "smooth" });
          await steady(target, 700);
        }
        target.classList.add("cloudy-guide-target");
        setTimeout(() => target.classList.remove("cloudy-guide-target"), 1500);
      }
      const world = (at().world.current = measureWorld());
      const seat = world.perches[0]?.point || fallbackPoint(world.restObstacles);
      if (!seat) return;
      at().setPose("navigate");
      if (!await at().travel([{ ...at().position.current }, seat], 520, false, at().calm ? 1 : undefined)) throw stopped();
      at().settle(null, at().position.current);
    },
    cleanUp: (aborted: boolean, manual: boolean) => {
      marked.forEach((item) => item.classList.remove("cloudy-guide-target"));
      at().onPress(null);
      if (signal.reason === "unmount" || manual) return;
      if (aborted) closePanel();
      if (expandedDesktop)
        document.querySelector<HTMLButtonElement>('#cloudtix-workspace-navigation button[data-cloudy-nav-expand][aria-expanded="true"]')?.click();
    },
  };
}
