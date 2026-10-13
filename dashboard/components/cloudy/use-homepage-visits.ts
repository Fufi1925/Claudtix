"use client";

import { useEffect, useRef, useState, type MutableRefObject } from "react";
import {
  cloudBlocked,
  cloudyDimensions,
  cloudyViewport,
  flightPath,
  measureWorld,
  restSafePoint,
  visibleBox,
  type Point,
  type Perch,
} from "@/lib/cloudy";
import {
  CLOUDY_HOME_DESKTOP_MOTION_QUERY,
  CLOUDY_HOME_PLAY_REQUEST_EVENT,
  CLOUDY_HOME_REACTION_EVENT,
  CLOUDY_HOME_TARGET_SELECTOR,
  type CloudyHomePlay,
  type CloudyHomePlayRequest,
  type CloudyHomeReaction,
} from "@/lib/cloudy-home";
import type { CloudyAction } from "./cloudy-face";

export type CloudyHomeVisitSession = {
  controller: AbortController;
  id: string;
  play: CloudyHomePlay;
};

type VisitOptions = {
  pathname: string;
  userId: string | null;
  blocked: boolean;
  reduced: boolean;
  busy: boolean;
  bubble: boolean;
  present: boolean;
  session: MutableRefObject<CloudyHomeVisitSession | null>;
  position: MutableRefObject<Point>;
  moving: MutableRefObject<boolean>;
  action: MutableRefObject<CloudyAction>;
  cancelFlight: MutableRefObject<(() => void) | null>;
  world: MutableRefObject<ReturnType<typeof measureWorld>>;
  restingSince: MutableRefObject<number>;
  setPlay: (play: CloudyHomeReaction | null) => void;
  act: (action: CloudyAction, duration?: number) => void;
  resetAction: () => void;
  travel: (
    route: Point[],
    duration: number,
    avoid: boolean,
  ) => Promise<boolean>;
  settle: (perch: Perch | null, point: Point) => void;
};

const PLAYS: CloudyHomePlay[] = ["hello", "dance", "highfive", "peekaboo"];
const PLAY_ACTION: Record<CloudyHomePlay, CloudyAction> = {
  hello: "waving",
  dance: "playful",
  highfive: "proud",
  peekaboo: "curious",
};

/** Locate the real artwork in the current visual viewport; no image analysis. */
function targetBox(target: HTMLElement): DOMRect | null {
  if (
    !target.isConnected ||
    target.dataset.cloudyHomeVisible === "false" ||
    target.closest("[hidden], [inert]")
  )
    return null;
  const rect = visibleBox(target);
  if (!rect || rect.width < 40 || rect.height < 32) return null;
  const view = cloudyViewport();
  const visibleWidth = Math.max(
    0,
    Math.min(rect.right, view.right) - Math.max(rect.left, view.left),
  );
  const visibleHeight = Math.max(
    0,
    Math.min(rect.bottom, view.bottom) - Math.max(rect.top, view.top),
  );
  if (visibleWidth * visibleHeight < rect.width * rect.height * 0.65)
    return null;
  const x = Math.max(
    view.left + 8,
    Math.min(view.right - 8, rect.left + rect.width / 2),
  );
  const y = Math.max(
    view.top + 8,
    Math.min(view.bottom - 8, rect.top + rect.height / 2),
  );
  const hit = document
    .elementsFromPoint(x, y)
    .find((element) => !element.closest("[data-cloudy-layer]"));
  return hit && (hit === target || target.contains(hit)) ? rect : null;
}

function rendezvous(
  rect: DOMRect,
  obstacles: ReturnType<typeof measureWorld>,
): Point[] {
  const { width, height } = cloudyDimensions();
  const gap = 24;
  const center = rect.left + rect.width / 2 - width / 2;
  const middle = rect.top + rect.height * 0.57 - height / 2;
  // Protect the whole mascot button too, even when the normal flight planner
  // allows passing over large clickable cards. All gestures stay in free air.
  const protectedArea = [...obstacles.restObstacles, rect];
  const candidates: Point[] = [];
  for (const delta of [0, -height * 0.7, height * 0.7]) {
    candidates.push({ x: rect.left - width - gap, y: middle + delta });
    candidates.push({ x: rect.right + gap, y: middle + delta });
  }
  for (const delta of [0, -width * 0.9, width * 0.9]) {
    candidates.push({ x: center + delta, y: rect.top - height - gap });
    candidates.push({ x: center + delta, y: rect.bottom + gap });
  }
  return candidates.filter((point) => restSafePoint(point, protectedArea));
}

/** A low-frequency guest visit shares the existing pet, flight, and action timer. */
export function useHomepageVisits(options: VisitOptions) {
  const latest = useRef(options);
  latest.current = options;
  const { pathname, userId } = options;
  const sequence = useRef(0);
  const lastTarget = useRef("");
  const [desktopMotion, setDesktopMotion] = useState(false);

  useEffect(() => {
    const media = window.matchMedia(CLOUDY_HOME_DESKTOP_MOTION_QUERY);
    const sync = () => setDesktopMotion(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (pathname !== "/") return;
    let active = true;
    let nextVisit = performance.now() + 9000;
    let requested: string | null = null;
    let requestUntil = 0;
    let lastRequest = -Infinity;
    let lastLayoutInput = performance.now();
    const canContinue = () => {
      const current = latest.current;
      return (
        active &&
        current.pathname === "/" &&
        !current.blocked &&
        (!current.reduced || desktopMotion) &&
        !current.busy &&
        current.present &&
        !document.hidden &&
        !cloudBlocked()
      );
    };
    const visit = async (
      target: HTMLElement,
      route: Point[],
      rect: DOMRect,
    ) => {
      const current = latest.current;
      const id = target.dataset.cloudyHomeTarget;
      if (!id) return;
      const play = PLAYS[sequence.current++ % PLAYS.length];
      const session: CloudyHomeVisitSession = {
        controller: new AbortController(),
        id,
        play,
      };
      let ownedFlight: (() => void) | null = null;
      let ownsAction = false;
      let cleaned = false;
      const reaction = (phase: CloudyHomeReaction["phase"]) => {
        window.dispatchEvent(
          new CustomEvent<CloudyHomeReaction>(CLOUDY_HOME_REACTION_EVENT, {
            detail: { id, play, phase },
          }),
        );
      };
      const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        if (ownedFlight && latest.current.cancelFlight.current === ownedFlight)
          ownedFlight();
        reaction("leave");
        if (latest.current.session.current === session) {
          latest.current.session.current = null;
          latest.current.setPlay(null);
          latest.current.restingSince.current = performance.now();
          if (ownsAction && latest.current.action.current === PLAY_ACTION[play])
            latest.current.resetAction();
        }
      };
      session.controller.signal.addEventListener("abort", cleanup, {
        once: true,
      });
      current.cancelFlight.current?.();
      current.resetAction();
      current.session.current = session;
      current.setPlay({ id, play, phase: "approach" });
      reaction("approach");
      nextVisit = performance.now() + 34000 + Math.random() * 16000;
      lastTarget.current = id;
      const monitor = setInterval(() => {
        const next = targetBox(target);
        const changed =
          !next ||
          Math.abs(next.left - rect.left) > 40 ||
          Math.abs(next.top - rect.top) > 40 ||
          Math.abs(next.width - rect.width) > 40;
        const unsafe =
          !latest.current.moving.current &&
          !restSafePoint(latest.current.position.current, [
            ...latest.current.world.current.restObstacles,
            ...(next ? [next] : []),
          ]);
        if (!canContinue() || changed || unsafe) session.controller.abort();
      }, 160);
      try {
        const journey = latest.current.travel(route, 2400, true);
        ownedFlight = latest.current.cancelFlight.current;
        const arrived = await journey;
        if (
          !arrived ||
          session.controller.signal.aborted ||
          !canContinue() ||
          !targetBox(target)
        )
          return;
        latest.current.settle(null, latest.current.position.current);
        latest.current.setPlay({ id, play, phase: "play" });
        reaction("play");
        ownsAction = true;
        latest.current.act(PLAY_ACTION[play], 3300);
        await new Promise<void>((resolve) => {
          const finish = () => {
            clearTimeout(timer);
            resolve();
          };
          const timer = setTimeout(() => {
            session.controller.signal.removeEventListener("abort", finish);
            resolve();
          }, 3300);
          session.controller.signal.addEventListener("abort", finish, {
            once: true,
          });
          if (session.controller.signal.aborted) finish();
        });
      } finally {
        clearInterval(monitor);
        session.controller.signal.removeEventListener("abort", cleanup);
        cleanup();
      }
    };
    const attempt = () => {
      const current = latest.current;
      if (current.session.current) {
        if (!canContinue()) current.session.current.controller.abort();
        return;
      }
      const now = performance.now();
      if (requested && now > requestUntil) requested = null;
      if (
        (!requested && now < nextVisit) ||
        now - lastLayoutInput < 900 ||
        !canContinue() ||
        current.bubble ||
        (!requested && !desktopMotion && current.moving.current) ||
        (!requested && current.action.current !== "idle") ||
        window.getSelection()?.toString() ||
        document.activeElement?.matches(
          'input, textarea, select, [contenteditable="true"]',
        )
      )
        return;
      const targets = Array.from(
        document.querySelectorAll<HTMLElement>(CLOUDY_HOME_TARGET_SELECTOR),
      );
      const visible = targets
        .map((target) => ({ target, rect: targetBox(target) }))
        .filter((item): item is { target: HTMLElement; rect: DOMRect } =>
          Boolean(item.rect),
        );
      const choices = requested
        ? visible.filter(
            ({ target }) => target.dataset.cloudyHomeTarget === requested,
          )
        : visible.sort(
            (a, b) =>
              Number(a.target.dataset.cloudyHomeTarget === lastTarget.current) -
              Number(b.target.dataset.cloudyHomeTarget === lastTarget.current),
          );
      if (!choices.length) return;
      current.world.current = measureWorld();
      const planning = performance.now();
      for (const { target, rect } of choices.slice(0, 4)) {
        const points = rendezvous(rect, current.world.current).sort(
          (a, b) =>
            Math.hypot(
              a.x - current.position.current.x,
              a.y - current.position.current.y,
            ) -
            Math.hypot(
              b.x - current.position.current.x,
              b.y - current.position.current.y,
            ),
        );
        for (const point of points.slice(0, 8)) {
          if (performance.now() - planning > (desktopMotion ? 36 : 20)) {
            if (!requested) nextVisit = now + 4000;
            return;
          }
          const route = flightPath(current.position.current, point, [
            ...current.world.current.flightObstacles,
            rect,
          ]);
          if (!route) continue;
          requested = null;
          void visit(target, route, rect);
          return;
        }
      }
      // Retry safely later when controls/text leave no room beside the artwork.
      if (!requested) nextVisit = now + 4000;
    };
    const interrupt = () => {
      lastLayoutInput = performance.now();
      latest.current.session.current?.controller.abort();
    };
    const request = (event: Event) => {
      const id = (event as CustomEvent<CloudyHomePlayRequest>).detail?.id;
      if (
        typeof id !== "string" ||
        id.length > 40 ||
        performance.now() - lastRequest < 4000 ||
        !canContinue()
      )
        return;
      lastRequest = performance.now();
      requested = id;
      requestUntil = performance.now() + 10000;
      attempt();
    };
    const timer = setInterval(attempt, 550);
    window.addEventListener(CLOUDY_HOME_PLAY_REQUEST_EVENT, request);
    window.addEventListener("scroll", interrupt, {
      passive: true,
      capture: true,
    });
    window.addEventListener("resize", interrupt, { passive: true });
    window.addEventListener("pointerdown", interrupt, {
      passive: true,
      capture: true,
    });
    window.addEventListener("keydown", interrupt, true);
    document.addEventListener("focusin", interrupt, true);
    document.addEventListener("visibilitychange", interrupt);
    window.visualViewport?.addEventListener("resize", interrupt);
    window.visualViewport?.addEventListener("scroll", interrupt);
    return () => {
      active = false;
      clearInterval(timer);
      latest.current.session.current?.controller.abort();
      window.removeEventListener(CLOUDY_HOME_PLAY_REQUEST_EVENT, request);
      window.removeEventListener("scroll", interrupt, true);
      window.removeEventListener("resize", interrupt);
      window.removeEventListener("pointerdown", interrupt, true);
      window.removeEventListener("keydown", interrupt, true);
      document.removeEventListener("focusin", interrupt, true);
      document.removeEventListener("visibilitychange", interrupt);
      window.visualViewport?.removeEventListener("resize", interrupt);
      window.visualViewport?.removeEventListener("scroll", interrupt);
    };
  }, [pathname, userId, desktopMotion]);

  return pathname === "/" && desktopMotion;
}
