"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { ChevronLeft, ChevronRight, Heart, RotateCcw, X } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import {
  alongPath,
  cloudBlocked,
  CLOUDY_HEIGHT,
  CLOUDY_WIDTH,
  fallbackPoint,
  flightPath,
  flightSafePoint,
  circleFlight,
  measureWorld,
  perchPoint,
  safePoint,
  visibleBox,
  wanderPoints,
  type Box,
  type Perch,
  type Point,
} from "@/lib/cloudy";
import { useCloudy } from "./cloudy-provider";
import { CloudyFace, type CloudyAction } from "./cloudy-face";
import { CLOUDY_SETTINGS_SAVED_EVENT } from "@/lib/cloudy-events";

type TourStep = {
  id: string;
  title: [string, string];
  text: [string, string];
  target?: HTMLElement;
};
const WELCOME: TourStep = {
  id: "welcome",
  title: ["Hey, ich bin Cloudy!", "Hey, I'm Cloudy!"],
  text: [
    "Deine kleine Wolke bei CloudTIX. Ich begleite dich durch die Website, schaue deiner Maus hinterher und freue mich, wenn du mich streichelst. Darf ich dir kurz dein Dashboard zeigen?",
    "Your little cloud at CloudTIX. I keep you company, follow your mouse with my eyes and love a little pat. Let me show you around your dashboard!",
  ],
};
const DONE: TourStep = {
  id: "done",
  title: ["Jetzt bist du dran!", "You're ready to go!"],
  text: [
    "Ich suche mir gleich wieder einen gemütlichen Platz. Klick mich an, wenn du mich streicheln möchtest. Diese Einführung kannst du über meine Sprechblase oder in deinen Kontoeinstellungen erneut starten.",
    "I'll find a cosy place to sit. Click me whenever you'd like to give me a pat. You can replay this introduction from my speech bubble or your account settings.",
  ],
};
function tourSteps(): TourStep[] {
  const definitions: {
    id: string;
    selector: string;
    title: [string, string];
    text: [string, string];
  }[] = [
    {
      id: "servers",
      selector:
        '[data-cloudy-tour="servers"], #cloudtix-workspace-navigation a[href="/dashboard/guilds"], main a[href="/dashboard/guilds"]',
      title: ["Deine Server", "Your servers"],
      text: [
        "Hier findest du die Server, die du verwalten darfst. Wähle einen Server aus, um seine Tickets, Module und Einstellungen zu öffnen.",
        "Find the servers you can manage here. Choose one to open its tickets, modules and settings.",
      ],
    },
    {
      id: "navigation",
      selector:
        '[data-cloudy-tour="navigation"], #cloudtix-workspace-navigation, #cloudtix-admin-navigation',
      title: ["Alles hat seinen Platz", "Everything has its place"],
      text: [
        "Mit der Seitenleiste wechselst du zwischen den verfügbaren Bereichen. Im Server-Workspace findest du deine Module und kannst nach einem Bereich suchen.",
        "Use the sidebar to move between the areas available to you. Your server workspace contains your modules and a search for finding an area.",
      ],
    },
    {
      id: "premium",
      selector:
        '#cloudtix-workspace-navigation a[href$="/premium"], [data-cloudy-tour="premium"]',
      title: ["Dein Premium-Zugang", "Your Premium access"],
      text: [
        "Hier siehst du deine Mitgliedschaft und verwaltest deine Serverplätze. Freigeschaltete Premium-Funktionen findest du danach in den passenden Serverbereichen.",
        "View your membership and manage your server slots here. Unlocked Premium features live in the corresponding server areas.",
      ],
    },
    {
      id: "account",
      selector: '[data-cloudy-tour="account"]',
      title: ["Dein Konto & deine Sprache", "Your account & language"],
      text: [
        "Über dein Profil öffnest du dein Konto. Dort kannst du Sprache, Darstellung und andere persönliche Einstellungen ändern – und mich bei Bedarf ausblenden.",
        "Open your account through your profile. You can change your language, appearance and personal settings there, and hide me if you need to.",
      ],
    },
  ];
  return [
    WELCOME,
    ...definitions.flatMap((definition) => {
      const target = Array.from(
        document.querySelectorAll<HTMLElement>(definition.selector),
      ).find((element) => visibleBox(element));
      return target ? [{ ...definition, target }] : [];
    }),
    DONE,
  ];
}
function clampBox(rect: DOMRect): Box {
  return {
    left: Math.max(8, rect.left - 6),
    top: Math.max(8, rect.top - 6),
    right: Math.min(innerWidth - 8, rect.right + 6),
    bottom: Math.min(innerHeight - 8, rect.bottom + 6),
  };
}

type CloudyHost = HTMLElement & { cloudyOwner?: symbol };

/** A single document host owns the pet, including during remounts/navigation. */
export default function CloudyScene() {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const target = document.getElementById(
      "cloudtix-cloudy-root",
    ) as CloudyHost | null;
    if (!target || target.cloudyOwner) return;
    const owner = Symbol("Cloudy");
    target.cloudyOwner = owner;
    setHost(target);
    return () => {
      if (target.cloudyOwner === owner) delete target.cloudyOwner;
    };
  }, []);
  return host ? <CloudyActor portalHost={host} /> : null;
}

function CloudyActor({ portalHost }: { portalHost: HTMLElement }) {
  const cloudy = useCloudy();
  const { userId, introVersion, tourPending, beginTour, finishTour } = cloudy;
  const { language } = useLanguage();
  const pathname = usePathname();
  const en = language === "en";
  const pet = useRef<HTMLButtonElement>(null);
  const pupils = useRef<SVGElement | null>(null);
  const position = useRef<Point>({ x: 24, y: 110 });
  const landing = useRef<Perch | null>(null);
  const movingRef = useRef(false);
  const cancelFlight = useRef<(() => void) | null>(null);
  const flightOrigin = useRef<Point | null>(null);
  const pointer = useRef<Point | null>(null);
  const introduced = useRef(cloudy.introVersion > 0);
  const world = useRef<ReturnType<typeof measureWorld>>({
    perches: [],
    obstacles: [],
    flightObstacles: [],
  });
  const [point, setPoint] = useState(position.current);
  const [present, setPresent] = useState(false);
  const presentRef = useRef(false);
  const finishing = useRef(false);
  const [leaving, setLeaving] = useState(false);
  const [perched, setPerched] = useState(false);
  const [moving, setMoving] = useState(false);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [held, setHeld] = useState(false);
  const [bubble, setBubble] = useState<"hello" | "love" | null>(null);
  const [happy, setHappy] = useState(false);
  const [burst, setBurst] = useState(0);
  const [heartsActive, setHeartsActive] = useState(false);
  const [arriving, setArriving] = useState(false);
  const [action, setAction] = useState<CloudyAction>("idle");
  const actionRef = useRef<CloudyAction>("idle");
  const actionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastAction = useRef(-Infinity);
  const lastActivity = useRef(0);
  const lastNap = useRef(-Infinity);
  const lastMouseReaction = useRef(-Infinity);
  const previousPath = useRef(pathname);
  const restingSince = useRef(0);
  const recentPlaces = useRef<Point[]>([]);
  const [steps, setSteps] = useState<TourStep[]>([WELCOME, DONE]);
  const [step, setStep] = useState(0);
  const [highlight, setHighlight] = useState<Box | null>(null);
  const [speech, setSpeech] = useState({
    x: 150,
    y: 100,
    side: "right",
    tail: 40,
  });
  const speechRef = useRef<HTMLDivElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const tourPanel = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const happyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const heartTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const arrivalTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeStep = steps[step] || WELCOME;
  const tour = cloudy.tourActive;
  const languageIndex = en ? 1 : 0;
  const runAction = useCallback(
    (next: CloudyAction, duration = 1600, done?: () => void) => {
      if (actionTimer.current) clearTimeout(actionTimer.current);
      if (actionRef.current === next) {
        // Repeated pats/tricks restart the existing animation, without clones.
        const body = pet.current?.querySelector<HTMLElement>(".cloudy-body");
        for (const animation of body?.getAnimations?.() || []) {
          animation.currentTime = 0;
          animation.play();
        }
      }
      actionRef.current = next;
      setAction(next);
      lastAction.current = performance.now();
      pet.current?.style.setProperty(
        "--cloudy-action-duration",
        `${duration}ms`,
      );
      actionTimer.current = setTimeout(() => {
        actionTimer.current = null;
        actionRef.current = "idle";
        setAction("idle");
        done?.();
      }, duration);
    },
    [],
  );
  const holdBriefly = useCallback(() => {
    setHeld(true);
    lastActivity.current = performance.now();
    if (
      actionRef.current === "idle" &&
      performance.now() - lastAction.current > 2000
    )
      runAction("curious");
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
    if (pet.current?.matches(":focus-visible")) return;
    hoverTimer.current = setTimeout(() => {
      if (!pet.current?.matches(":focus-visible")) setHeld(false);
    }, 1300);
  }, [runAction]);
  const celebrate = useCallback(() => {
    if (happyTimer.current) clearTimeout(happyTimer.current);
    if (heartTimer.current) clearTimeout(heartTimer.current);
    setHappy(true);
    setHeartsActive(true);
    setBurst((value) => value + 1);
    heartTimer.current = setTimeout(() => setHeartsActive(false), 2200);
    happyTimer.current = setTimeout(() => setHappy(false), 2600);
  }, []);
  const updateEyes = useCallback(() => {
    const target = pointer.current;
    const svg = pet.current?.querySelector<SVGElement>(".cloudy-pupils");
    pupils.current = svg || null;
    if (!svg) return;
    const face = pet.current?.querySelector<SVGSVGElement>(".cloudy-face");
    const rect = face?.getBoundingClientRect();
    if (!rect) return;
    const center = {
      x: rect.left + rect.width * 0.504,
      y: rect.top + rect.height * 0.57,
    };
    const dx = target ? target.x - center.x : 0,
      dy = target ? target.y - center.y : 0;
    const distance = Math.hypot(dx, dy);
    const amount = Math.min(1, distance / 120);
    // SVG coordinates work consistently without a CSS transform on a <g>.
    svg.setAttribute(
      "transform",
      `translate(${distance ? (dx / distance) * 4.2 * amount : 0} ${distance ? (dy / distance) * 3 * amount : 0})`,
    );
  }, []);
  const paint = useCallback(
    (value: Point) => {
      position.current = value;
      if (pet.current) {
        pet.current.style.left = `${value.x}px`;
        pet.current.style.top = `${value.y}px`;
      }
      updateEyes();
    },
    [updateEyes],
  );
  const travel = useCallback(
    (
      route: Point[],
      maximumDuration = 4000,
      avoidObstacles = false,
      fixedDuration?: number,
    ) => {
      cancelFlight.current?.();
      landing.current = null;
      setPerched(false);
      setArriving(false);
      flightOrigin.current = { ...position.current };
      movingRef.current = true;
      setMoving(true);
      setPresent(true);
      presentRef.current = true;
      const distance = route
        .slice(1)
        .reduce(
          (sum, target, i) =>
            sum + Math.hypot(target.x - route[i].x, target.y - route[i].y),
          0,
        );
      const duration =
        fixedDuration ??
        (reduced ? 2 : 1) *
          Math.max(
            Math.min(1000, maximumDuration),
            Math.min(maximumDuration, distance * 3.6),
          );
      return new Promise<boolean>((resolve) => {
        let frame = 0,
          started: number | null = null,
          previousTick: number | null = null,
          bank = 0;
        const cancel = () => {
          cancelAnimationFrame(frame);
          movingRef.current = false;
          setMoving(false);
          setPoint(position.current);
          cancelFlight.current = null;
          flightOrigin.current = null;
          restingSince.current = performance.now();
          pet.current?.style.setProperty("--cloudy-bank", "0deg");
          resolve(false);
        };
        cancelFlight.current = cancel;
        const tick = (time: number) => {
          if (started === null) started = time;
          const t = Math.min(1, (time - started) / duration);
          // Smooth acceleration/deceleration; banking is refresh-rate independent.
          const ease = t * t * t * (t * (t * 6 - 15) + 10);
          const next = alongPath(route, ease);
          if (avoidObstacles) {
            if (flightSafePoint(next, world.current.flightObstacles))
              flightOrigin.current = null;
            else if (
              !flightSafePoint(
                next,
                world.current.flightObstacles,
                flightOrigin.current || undefined,
              )
            ) {
              cancel();
              return;
            }
          }
          const elapsed = Math.max(
            1,
            Math.min(50, time - (previousTick ?? time - 16.67)),
          );
          previousTick = time;
          const desiredBank = Math.max(
            -5,
            Math.min(
              5,
              ((next.x - position.current.x) / elapsed) * 16.67 * 1.4,
            ),
          );
          bank += (desiredBank - bank) * (1 - Math.exp(-elapsed / 95));
          pet.current?.style.setProperty(
            "--cloudy-bank",
            `${bank.toFixed(2)}deg`,
          );
          paint(next);
          if (t < 1) frame = requestAnimationFrame(tick);
          else {
            movingRef.current = false;
            setMoving(false);
            setPoint(position.current);
            cancelFlight.current = null;
            flightOrigin.current = null;
            restingSince.current = performance.now();
            pet.current?.style.setProperty("--cloudy-bank", "0deg");
            resolve(true);
          }
        };
        frame = requestAnimationFrame(tick);
      });
    },
    [paint, reduced],
  );
  const settle = useCallback(
    (perch: Perch | null, value: Point) => {
      // Only the first invisible placement may paint immediately. Visible
      // relocations belong to travel(), including scroll and resize recovery.
      if (
        presentRef.current &&
        Math.hypot(value.x - position.current.x, value.y - position.current.y) >
          1
      )
        return;
      if (
        !presentRef.current ||
        Math.hypot(value.x - position.current.x, value.y - position.current.y) >
          12
      )
        restingSince.current = performance.now();
      const anchor = perch && perchPoint(perch);
      const validPerch =
        anchor &&
        Math.hypot(anchor.x - value.x, anchor.y - value.y) <= 1 &&
        safePoint(value, world.current.obstacles)
          ? perch
          : null;
      landing.current = validPerch;
      if (!presentRef.current) paint(value);
      setPoint(value);
      setPerched(Boolean(validPerch));
      setPresent(true);
      presentRef.current = true;
    },
    [paint],
  );

  const runTrick = useCallback(
    async (manual = false) => {
      if (
        tour ||
        paused ||
        !presentRef.current ||
        (!manual &&
          (movingRef.current || held || bubble || actionRef.current !== "idle"))
      )
        return;
      if (manual) {
        lastActivity.current = performance.now();
        if (closeTimer.current) clearTimeout(closeTimer.current);
        setBubble(null);
        setHeld(false);
      }
      cancelFlight.current?.();
      world.current = measureWorld();
      const start = { ...position.current };
      const originalPerch = landing.current;
      const route =
        !reduced && (manual || Math.random() < 0.5)
          ? circleFlight(start, world.current.flightObstacles)
          : null;
      if (route) {
        runAction("orbit", 2800);
        const arrived = await travel(route, 2800, true, 2600);
        if (arrived) {
          const seat = originalPerch && perchPoint(originalPerch);
          settle(
            seat &&
              Math.hypot(seat.x - start.x, seat.y - start.y) <= 1 &&
              safePoint(start, world.current.obstacles)
              ? originalPerch
              : null,
            position.current,
          );
        }
        return;
      }
      const spaceToFlip =
        !reduced &&
        [-26, 0, 26].every((dx) =>
          [-42, 0, 24].every((dy) =>
            flightSafePoint(
              { x: start.x + dx, y: start.y + dy },
              world.current.flightObstacles,
            ),
          ),
        );
      runAction(spaceToFlip ? "backflip" : "waving", 1600);
      restingSince.current = performance.now();
    },
    [tour, paused, held, bubble, reduced, runAction, travel, settle],
  );

  useEffect(() => {
    updateEyes();
  }, [happy, updateEyes]);
  useEffect(() => {
    introduced.current = false;
    setBubble(null);
    setHappy(false);
    setBurst(0);
    setHeartsActive(false);
    setHeld(false);
    setArriving(false);
    setAction("idle");
    actionRef.current = "idle";
    lastActivity.current = performance.now();
    lastNap.current = -Infinity;
    lastAction.current = -Infinity;
    lastMouseReaction.current = -Infinity;
    recentPlaces.current = [];
    for (const timer of [
      closeTimer,
      happyTimer,
      heartTimer,
      hoverTimer,
      arrivalTimer,
      actionTimer,
    ]) {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    }
  }, [userId]);
  useEffect(() => {
    if (!burst) return;
    // Restart the existing celebration without replacing Cloudy's body.
    const body = pet.current?.querySelector<HTMLElement>(".cloudy-body");
    for (const animation of body?.getAnimations?.() || []) {
      if (
        ["cloudy-wiggle", "cloudy-proud"].includes(
          (animation as CSSAnimation).animationName,
        )
      ) {
        animation.currentTime = 0;
        animation.play();
      }
    }
  }, [burst]);
  useEffect(() => {
    if (!bubble && !pet.current?.matches(":focus-visible")) setHeld(false);
  }, [bubble]);
  useEffect(() => {
    recentPlaces.current = [];
  }, [pathname]);
  useEffect(() => {
    if (introVersion > 0) introduced.current = true;
  }, [introVersion, userId]);
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  useEffect(() => {
    let frame = 0;
    const move = (event: MouseEvent | PointerEvent) => {
      if ("pointerType" in event && event.pointerType === "touch") return;
      pointer.current = { x: event.clientX, y: event.clientY };
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0;
          updateEyes();
        });
    };
    const leave = () => {
      pointer.current = null;
      updateEyes();
    };
    window.addEventListener("pointermove", move, {
      passive: true,
      capture: true,
    });
    window.addEventListener("mousemove", move, {
      passive: true,
      capture: true,
    });
    window.addEventListener("blur", leave);
    document.documentElement.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("mousemove", move, true);
      window.removeEventListener("blur", leave);
      document.documentElement.removeEventListener("pointerleave", leave);
    };
  }, [updateEyes]);
  useEffect(() => {
    const sync = () => setPaused(document.hidden || cloudBlocked());
    const observer = new MutationObserver((mutations) => {
      if (
        mutations.some(
          (mutation) =>
            !(mutation.target instanceof Element) ||
            !mutation.target.closest("[data-cloudy-layer]"),
        )
      )
        sync();
    });
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["open", "aria-modal", "data-cloudy-blocking"],
    });
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);

  // Measure after layout changes, never on every animation frame or pointer event.
  useEffect(() => {
    if (tour || paused) {
      cancelFlight.current?.();
      return;
    }
    let active = true;
    let frame = 0,
      timer: ReturnType<typeof setTimeout> | null = null;
    let watched: HTMLElement | null = null;
    let ownedFlight: (() => void) | null = null;
    const measure = () => {
      frame = 0;
      world.current = measureWorld();
      if (
        movingRef.current &&
        flightSafePoint(
          position.current,
          world.current.flightObstacles,
          flightOrigin.current || undefined,
        )
      )
        return;
      if (movingRef.current) cancelFlight.current?.();
      const current = landing.current && perchPoint(landing.current);
      const anchor = landing.current?.element || null;
      if (anchor !== watched) {
        if (watched) resize.unobserve(watched);
        watched = anchor;
        if (watched) resize.observe(watched);
      }
      if (current && safePoint(current, world.current.obstacles)) {
        if (
          Math.hypot(
            current.x - position.current.x,
            current.y - position.current.y,
          ) <= 1
        )
          return;
      }
      if (
        presentRef.current &&
        !landing.current &&
        flightSafePoint(position.current, world.current.flightObstacles)
      )
        return;
      const keepSeat = current && safePoint(current, world.current.obstacles);
      const seat = keepSeat
        ? landing.current
        : world.current.perches[0] || null;
      const target = keepSeat
        ? current
        : seat?.point || fallbackPoint(world.current.flightObstacles);
      if (!target) {
        landing.current = null;
        setPerched(false);
        return;
      }
      if (!presentRef.current) {
        settle(seat, target);
        return;
      }
      const route = flightPath(
        position.current,
        target,
        world.current.flightObstacles,
      );
      if (!route) {
        landing.current = null;
        setPerched(false);
        return;
      }
      const journey = travel(route, 4000, true);
      ownedFlight = cancelFlight.current;
      void journey.then((arrived) => {
        if (active && arrived) settle(seat, position.current);
      });
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    const observer = new MutationObserver((mutations) => {
      if (
        !mutations.some(
          (mutation) =>
            !(mutation.target instanceof Element) ||
            !mutation.target.closest("[data-cloudy-layer]"),
        )
      )
        return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(schedule, 180);
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "hidden", "open"],
    });
    window.addEventListener("scroll", schedule, {
      passive: true,
      capture: true,
    });
    window.addEventListener("resize", schedule, { passive: true });
    const resize = new ResizeObserver(schedule);
    resize.observe(document.body);
    const layout = document.querySelector("main");
    if (layout) resize.observe(layout);
    schedule();
    return () => {
      active = false;
      observer.disconnect();
      resize.disconnect();
      cancelAnimationFrame(frame);
      if (timer) clearTimeout(timer);
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
      if (ownedFlight && cancelFlight.current === ownedFlight) ownedFlight();
    };
  }, [pathname, tour, paused, settle, travel]);
  useEffect(() => {
    if (tour || paused || held || bubble || !present) return;
    let timer: ReturnType<typeof setTimeout>;
    let active = true;
    let ownedFlight: (() => void) | null = null;
    const visit = async () => {
      if (!active) return;
      if (
        movingRef.current ||
        ["backflip", "orbit", "yawning", "sleepy"].includes(actionRef.current)
      ) {
        timer = setTimeout(visit, 500);
        return;
      }
      world.current = measureWorld();
      const seats = world.current.perches.map((perch) => ({
        point: perch.point,
        perch,
      }));
      const air = wanderPoints(
        position.current,
        world.current.flightObstacles,
      ).map((point) => ({ point, perch: null }));
      const shuffle = <T,>(items: T[]) =>
        items
          .map((item) => ({ item, rank: Math.random() }))
          .sort((a, b) => a.rank - b.rank)
          .map(({ item }) => item);
      const choices = [
        ...shuffle(seats).slice(0, 18),
        ...shuffle(air).slice(0, 18),
      ]
        .filter(
          ({ point }) =>
            Math.hypot(
              point.x - position.current.x,
              point.y - position.current.y,
            ) >= (reduced ? 24 : 40) &&
            (!reduced ||
              Math.hypot(
                point.x - position.current.x,
                point.y - position.current.y,
              ) <= 100),
        )
        .map((destination) => {
          const distance = Math.hypot(
            destination.point.x - position.current.x,
            destination.point.y - position.current.y,
          );
          const novelty = Math.min(
            250,
            ...recentPlaces.current.map((place) =>
              Math.hypot(
                destination.point.x - place.x,
                destination.point.y - place.y,
              ),
            ),
          );
          return {
            ...destination,
            score:
              Math.min(distance, 650) / 650 +
              novelty / 250 +
              Math.random() * 0.5,
          };
        })
        .sort((a, b) => b.score - a.score);
      let arrivedSomewhere = false;
      // Bound routing work per visit so dense forms cannot hold up the UI.
      const planningStarted = performance.now();
      for (const destination of choices.slice(0, 16)) {
        if (performance.now() - planningStarted > 20) break;
        if (
          pointer.current &&
          Math.hypot(
            destination.point.x + CLOUDY_WIDTH / 2 - pointer.current.x,
            destination.point.y + CLOUDY_HEIGHT / 2 - pointer.current.y,
          ) < 70
        )
          continue;
        const route = flightPath(
          position.current,
          destination.point,
          world.current.flightObstacles,
        );
        if (route) {
          const journey = travel(route, 4000, true);
          ownedFlight = cancelFlight.current;
          const arrived = await journey;
          if (active && arrived) {
            arrivedSomewhere = true;
            settle(destination.perch, position.current);
            recentPlaces.current = [
              ...recentPlaces.current.slice(-4),
              destination.point,
            ];
            setArriving(true);
            if (arrivalTimer.current) clearTimeout(arrivalTimer.current);
            arrivalTimer.current = setTimeout(() => setArriving(false), 500);
          }
          break;
        }
      }
      if (active)
        timer = setTimeout(
          visit,
          arrivedSomewhere
            ? 2700 + Math.random() * 600
            : 800 + Math.random() * 400,
        );
    };
    timer = setTimeout(
      visit,
      Math.max(
        100,
        2700 + Math.random() * 600 - (performance.now() - restingSince.current),
      ),
    );
    return () => {
      active = false;
      clearTimeout(timer);
      if (ownedFlight && cancelFlight.current === ownedFlight) ownedFlight();
    };
  }, [tour, paused, reduced, held, bubble, present, travel, settle]);

  // These reactions use one body and one action timer; they never mount a pet.
  useEffect(() => {
    if (tour || paused || !present) return;
    let sample: { point: Point; time: number } | null = null;
    const wake = () => {
      lastActivity.current = performance.now();
      if (actionRef.current === "sleepy" || actionRef.current === "yawning")
        runAction("waving");
    };
    const mouse = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      wake();
      const time = performance.now();
      const next = { x: event.clientX, y: event.clientY };
      if (!sample) {
        sample = { point: next, time };
        return;
      }
      const elapsed = time - sample.time;
      if (elapsed < 45) return;
      const distance = Math.hypot(
        next.x - sample.point.x,
        next.y - sample.point.y,
      );
      sample = { point: next, time };
      if (
        !reduced &&
        elapsed < 180 &&
        distance > 85 &&
        distance / elapsed > 1.3 &&
        time - lastMouseReaction.current > 8000 &&
        actionRef.current === "idle"
      ) {
        lastMouseReaction.current = time;
        runAction("playful");
      }
    };
    const nap = setInterval(() => {
      const now = performance.now();
      if (
        now - lastActivity.current < 35000 ||
        now - lastNap.current < 60000 ||
        movingRef.current ||
        held ||
        bubble ||
        actionRef.current !== "idle" ||
        document.activeElement?.matches(
          'input, textarea, select, [contenteditable="true"]',
        )
      )
        return;
      lastNap.current = now;
      runAction("yawning", 2000, () => runAction("sleepy", 6000));
    }, 2000);
    window.addEventListener("pointermove", mouse, { passive: true });
    window.addEventListener("pointerdown", wake, { passive: true });
    window.addEventListener("keydown", wake);
    window.addEventListener("scroll", wake, { passive: true, capture: true });
    return () => {
      clearInterval(nap);
      window.removeEventListener("pointermove", mouse);
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", wake);
      window.removeEventListener("scroll", wake, true);
    };
  }, [tour, paused, present, reduced, held, bubble, runAction]);

  useEffect(() => {
    const changed = previousPath.current !== pathname;
    previousPath.current = pathname;
    if (!changed || tour || paused) return;
    const timer = setTimeout(() => {
      if (presentRef.current && actionRef.current === "idle")
        runAction("waving");
    }, 650);
    return () => clearTimeout(timer);
  }, [pathname, tour, paused, runAction]);

  useEffect(() => {
    if (tour || paused || !present) return;
    let timer: ReturnType<typeof setTimeout>;
    const nextTrick = () => {
      if (performance.now() - lastAction.current > 7000) void runTrick();
      timer = setTimeout(nextTrick, 11000 + Math.random() * 7000);
    };
    timer = setTimeout(nextTrick, 11000 + Math.random() * 7000);
    return () => clearTimeout(timer);
  }, [tour, paused, present, runTrick]);

  useEffect(() => {
    if (tour || paused || !pathname.startsWith("/dashboard")) return;
    let lastSaved = -Infinity;
    const saved = () => {
      const now = performance.now();
      if (!presentRef.current || now - lastSaved < 2000) return;
      lastSaved = now;
      lastActivity.current = now;
      celebrate();
      if (actionRef.current !== "orbit" && actionRef.current !== "backflip")
        runAction("proud", 2000);
    };
    window.addEventListener(CLOUDY_SETTINGS_SAVED_EVENT, saved);
    return () => window.removeEventListener(CLOUDY_SETTINGS_SAVED_EVENT, saved);
  }, [tour, paused, pathname, celebrate, runAction]);

  useEffect(() => {
    if (!tour && !paused) return;
    if (actionTimer.current) clearTimeout(actionTimer.current);
    actionTimer.current = null;
    actionRef.current = "idle";
    setAction("idle");
  }, [tour, paused]);

  useEffect(() => {
    if (!tourPending || tour) return;
    let quietSince = performance.now();
    const timer = setInterval(() => {
      const editing = document.activeElement?.matches(
        'input, textarea, select, [contenteditable="true"]',
      );
      const dashboardReady = document.querySelector(
        "#cloudtix-workspace-navigation, #cloudtix-admin-navigation",
      );
      if (document.hidden || cloudBlocked() || editing || !dashboardReady) {
        quietSince = performance.now();
        return;
      }
      if (performance.now() - quietSince >= 1000) {
        setSteps(tourSteps());
        setStep(0);
        setBubble(null);
        beginTour();
      }
    }, 250);
    return () => clearInterval(timer);
  }, [tourPending, tour, beginTour]);

  useEffect(() => {
    if (!tour || paused || leaving) return;
    const update = () => {
      const rect = activeStep.target && visibleBox(activeStep.target);
      const bounds = rect ? clampBox(rect) : null;
      setHighlight(bounds);
      let destination = {
        x: innerWidth / 2 - CLOUDY_WIDTH / 2,
        y: Math.max(100, innerHeight / 2 - 155),
      };
      if (bounds) {
        // In a guided tour, sit above the highlighted box whenever it fits;
        // otherwise float alongside it, never inside it.
        const above = bounds.top - CLOUDY_HEIGHT - 16;
        if (above >= 24)
          destination = {
            x: Math.max(
              20,
              Math.min(innerWidth - CLOUDY_WIDTH - 20, bounds.left + 18),
            ),
            y: above,
          };
        else if (bounds.right + CLOUDY_WIDTH + 24 < innerWidth)
          destination = {
            x: bounds.right + 18,
            y: Math.max(
              28,
              Math.min(innerHeight - CLOUDY_HEIGHT - 28, bounds.top + 30),
            ),
          };
        else
          destination = {
            x: Math.max(20, bounds.left - CLOUDY_WIDTH - 18),
            y: Math.max(
              28,
              Math.min(innerHeight - CLOUDY_HEIGHT - 28, bounds.top + 30),
            ),
          };
      }
      void travel([position.current, destination]);
    };
    update();
    const resize = () => {
      cancelFlight.current?.();
      update();
    };
    window.addEventListener("resize", resize);
    return () => {
      window.removeEventListener("resize", resize);
      cancelFlight.current?.();
    };
  }, [tour, paused, activeStep, travel, leaving]);
  useEffect(() => {
    if (!tour) {
      finishing.current = false;
      setLeaving(false);
    }
  }, [tour]);
  useEffect(() => {
    if (!tour) {
      setHighlight(null);
      return;
    }
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusTimer = setTimeout(() => nextButton.current?.focus(), 100);
    const keys = (event: KeyboardEvent) => {
      if (cloudBlocked()) return;
      if (event.key === "Escape") {
        event.preventDefault();
        finishTour();
        return;
      }
      if (event.key !== "Tab") return;
      const buttons = Array.from(
        tourPanel.current?.querySelectorAll<HTMLButtonElement>(
          "button:not(:disabled)",
        ) || [],
      );
      const first = buttons[0],
        last = buttons[buttons.length - 1];
      if (!first) {
        event.preventDefault();
      } else if (!tourPanel.current?.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", keys);
    return () => {
      clearTimeout(focusTimer);
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", keys);
      if (previousFocus?.isConnected)
        previousFocus.focus({ preventScroll: true });
    };
  }, [tour, finishTour]);
  useLayoutEffect(() => {
    if ((!bubble && !tour) || !speechRef.current) return;
    const rect = speechRef.current.getBoundingClientRect();
    if (tour && !highlight) {
      setSpeech({
        x: Math.max(
          20,
          Math.min(
            innerWidth - rect.width - 20,
            innerWidth / 2 - rect.width / 2,
          ),
        ),
        y: Math.max(
          20,
          Math.min(
            innerHeight - rect.height - 24,
            point.y + CLOUDY_HEIGHT + 16,
          ),
        ),
        side: "top",
        tail: rect.width / 2,
      });
    } else {
      const right = point.x + CLOUDY_WIDTH + 16 + rect.width <= innerWidth - 20;
      const x = right ? point.x + CLOUDY_WIDTH + 16 : point.x - rect.width - 16;
      const y = Math.max(
        20,
        Math.min(innerHeight - rect.height - 20, point.y - 8),
      );
      setSpeech({
        x: Math.max(20, Math.min(innerWidth - rect.width - 20, x)),
        y,
        side: right ? "right" : "left",
        tail: Math.max(20, Math.min(rect.height - 20, point.y + 34 - y)),
      });
    }
  }, [bubble, tour, point, language, step, highlight]);
  useEffect(() => {
    if (!bubble) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setBubble(null);
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [bubble]);
  useEffect(
    () => () => {
      finishing.current = false;
      if (closeTimer.current) clearTimeout(closeTimer.current);
      if (happyTimer.current) clearTimeout(happyTimer.current);
      if (heartTimer.current) clearTimeout(heartTimer.current);
      if (hoverTimer.current) clearTimeout(hoverTimer.current);
      if (arrivalTimer.current) clearTimeout(arrivalTimer.current);
      if (actionTimer.current) clearTimeout(actionTimer.current);
      cancelFlight.current?.();
    },
    [],
  );

  const pat = () => {
    if (tour) return;
    lastActivity.current = performance.now();
    cancelFlight.current?.();
    if (closeTimer.current) clearTimeout(closeTimer.current);
    const greeting = !introduced.current;
    if (greeting) {
      introduced.current = true;
      runAction("curious");
      setBubble("hello");
    } else {
      runAction("proud", 2000);
      celebrate();
      setBubble("love");
    }
    closeTimer.current = setTimeout(
      () => setBubble(null),
      greeting ? 5000 : 2400,
    );
  };
  const finish = async () => {
    if (finishing.current) return;
    finishing.current = true;
    setLeaving(true);
    setHighlight(null);
    // Keep the background blurred for the return flight. Starting on the next
    // frame lets the tour-step effect release its previous animation first.
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => resolve()),
    );
    if (!finishing.current) return;
    const nextWorld = measureWorld();
    const destination = nextWorld.perches[0];
    const target = destination?.point || fallbackPoint(nextWorld.obstacles);
    if (target) {
      const arrived = await travel([position.current, target], 900);
      if (arrived) settle(destination || null, target);
    }
    if (!finishing.current) return;
    introduced.current = true;
    celebrate();
    finishTour();
  };
  const next = () => {
    if (step === steps.length - 1) void finish();
    else {
      setStep((value) => value + 1);
      nextButton.current?.focus();
    }
  };
  const scrimStyle = (
    left: number,
    top: number,
    width: number,
    height: number,
  ) => ({ left, top, width: Math.max(0, width), height: Math.max(0, height) });
  return createPortal(
    <div
      data-cloudy-layer
      data-no-translate
      className={`cloudy-layer ${tour ? "is-touring" : ""} ${paused ? "is-paused" : ""} ${reduced ? "is-reduced" : ""}`}
    >
      {tour && (
        <div className="cloudy-tour-backdrop" aria-hidden="true">
          {highlight ? (
            <>
              <div
                className="cloudy-scrim"
                style={scrimStyle(0, 0, innerWidth, highlight.top)}
              />
              <div
                className="cloudy-scrim"
                style={scrimStyle(
                  0,
                  highlight.bottom,
                  innerWidth,
                  innerHeight - highlight.bottom,
                )}
              />
              <div
                className="cloudy-scrim"
                style={scrimStyle(
                  0,
                  highlight.top,
                  highlight.left,
                  highlight.bottom - highlight.top,
                )}
              />
              <div
                className="cloudy-scrim"
                style={scrimStyle(
                  highlight.right,
                  highlight.top,
                  innerWidth - highlight.right,
                  highlight.bottom - highlight.top,
                )}
              />
              <div
                className="cloudy-spotlight"
                style={scrimStyle(
                  highlight.left,
                  highlight.top,
                  highlight.right - highlight.left,
                  highlight.bottom - highlight.top,
                )}
              />
            </>
          ) : (
            <div className="cloudy-scrim cloudy-scrim-full" />
          )}
        </div>
      )}
      <button
        ref={pet}
        type="button"
        className={`cloudy-pet ${present || tour ? "is-present" : ""} ${moving ? "is-flying" : ""} ${perched && !tour ? "is-perched" : ""} ${happy ? "is-happy" : ""} ${arriving && !tour ? "is-arriving" : ""} ${action === "idle" ? "" : `is-${action === "backflip" ? "backflipping" : action === "orbit" ? "orbiting" : action}`}`}
        style={{ left: point.x, top: point.y }}
        tabIndex={tour || !present || paused ? -1 : 0}
        aria-hidden={(!present && !tour) || undefined}
        aria-label={
          en
            ? introduced.current
              ? "Pet Cloudy"
              : "Meet Cloudy"
            : introduced.current
              ? "Cloudy streicheln"
              : "Cloudy kennenlernen"
        }
        title={
          en
            ? "Cloudy · click to pet, double-click for a trick (keyboard: T)"
            : "Cloudy · Klick zum Streicheln, Doppelklick für einen Trick (Tastatur: T)"
        }
        onClick={(event) => {
          if (event.detail < 2) pat();
        }}
        onDoubleClick={() => {
          void runTrick(true);
        }}
        onKeyDown={(event) => {
          if (
            event.key.toLowerCase() === "t" ||
            (event.key === "Enter" && event.shiftKey)
          ) {
            event.preventDefault();
            void runTrick(true);
          }
        }}
        onPointerEnter={holdBriefly}
        onPointerLeave={() => {
          if (hoverTimer.current) clearTimeout(hoverTimer.current);
          setHeld(Boolean(pet.current?.matches(":focus-visible")));
        }}
        onFocus={() => {
          if (pet.current?.matches(":focus-visible")) {
            if (hoverTimer.current) clearTimeout(hoverTimer.current);
            setHeld(true);
          }
        }}
        onBlur={() => {
          if (pet.current?.matches(":hover")) holdBriefly();
          else setHeld(false);
        }}
      >
        <span className="cloudy-perch-shadow" />
        <span className="cloudy-float theme-filter-reset">
          <span className="cloudy-body">
            <CloudyFace happy={happy} action={action} />
          </span>
          {heartsActive && (
            <span className="cloudy-hearts" key={burst} aria-hidden="true">
              {[0, 1, 2, 3, 4].map((i) => (
                <Heart
                  key={i}
                  className="cloudy-heart"
                  style={{ "--heart-index": i } as React.CSSProperties}
                  size={13 + (i % 3) * 3}
                  fill="currentColor"
                />
              ))}
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <span
                  key={`sparkle-${i}`}
                  className="cloudy-sparkle"
                  style={{ "--sparkle-index": i } as React.CSSProperties}
                />
              ))}
            </span>
          )}
        </span>
      </button>
      {(bubble || tour) && (
        <div
          ref={speechRef}
          className={`cloudy-speech ${tour ? "is-tour" : ""}`}
          data-side={speech.side}
          style={
            {
              left: speech.x,
              top: speech.y,
              "--cloudy-tail": `${speech.tail}px`,
            } as React.CSSProperties
          }
        >
          {tour ? (
            <div
              ref={tourPanel}
              role="dialog"
              aria-modal="true"
              aria-labelledby="cloudy-tour-title"
              aria-describedby="cloudy-tour-description"
            >
              <div className="cloudy-speech-heading">
                <span className="cloudy-eyebrow">
                  CLOUDY · {en ? "YOUR LITTLE GUIDE" : "DEIN KLEINER BEGLEITER"}
                </span>
                <button
                  className="cloudy-close"
                  aria-label={
                    en ? "Skip introduction" : "Einführung überspringen"
                  }
                  onClick={finish}
                  disabled={leaving}
                >
                  <X size={16} />
                </button>
              </div>
              <h2 id="cloudy-tour-title">{activeStep.title[languageIndex]}</h2>
              <p id="cloudy-tour-description">
                {activeStep.text[languageIndex]}
              </p>
              <div
                className="cloudy-tour-progress"
                aria-label={
                  en
                    ? `Step ${step + 1} of ${steps.length}`
                    : `Schritt ${step + 1} von ${steps.length}`
                }
              >
                {steps.map((item, index) => (
                  <i
                    key={item.id}
                    className={index <= step ? "is-complete" : ""}
                  />
                ))}
                <span>
                  {step + 1}/{steps.length}
                </span>
              </div>
              <div className="cloudy-tour-actions">
                {step > 0 ? (
                  <button
                    className="cloudy-secondary"
                    onClick={() => setStep((value) => value - 1)}
                    disabled={leaving}
                  >
                    <ChevronLeft size={14} />
                    {en ? "Back" : "Zurück"}
                  </button>
                ) : (
                  <button
                    className="cloudy-secondary"
                    onClick={finish}
                    disabled={leaving}
                  >
                    {en ? "Not now" : "Nicht jetzt"}
                  </button>
                )}
                <button
                  ref={nextButton}
                  className="cloudy-primary"
                  onClick={next}
                  disabled={leaving}
                >
                  {step === steps.length - 1
                    ? en
                      ? "Let's go!"
                      : "Los geht’s!"
                    : en
                      ? "Next"
                      : "Weiter"}
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          ) : (
            <div
              onPointerEnter={() => {
                setHeld(true);
                if (closeTimer.current) clearTimeout(closeTimer.current);
              }}
              onPointerLeave={() => {
                setHeld(false);
                closeTimer.current = setTimeout(
                  () => setBubble(null),
                  bubble === "hello" ? 2000 : 500,
                );
              }}
            >
              <div className="cloudy-speech-heading">
                <span className="cloudy-eyebrow">CLOUDY</span>
                <button
                  className="cloudy-close"
                  aria-label={
                    en ? "Close speech bubble" : "Sprechblase schließen"
                  }
                  onClick={() => setBubble(null)}
                >
                  <X size={14} />
                </button>
              </div>
              <p aria-live="polite">
                {bubble === "hello"
                  ? en
                    ? "Hi! I'm Cloudy, your little friend at CloudTIX. I love cosy places and a little pat. Click me again!"
                    : "Hey! Ich bin Cloudy, dein kleiner Freund bei CloudTIX. Ich mag gemütliche Plätze und Streicheleinheiten. Klick mich nochmal an!"
                  : en
                    ? "Aww, thank you! That makes my little cloud heart happy."
                    : "Ohh, danke! Da freut sich mein kleines Wolkenherz."}
              </p>
              {cloudy.userId && (
                <button
                  className="cloudy-replay"
                  onClick={() => {
                    setBubble(null);
                    void cloudy.replayTour();
                  }}
                >
                  <RotateCcw size={12} />
                  {en ? "Show me the dashboard" : "Zeig mir das Dashboard"}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>,
    portalHost,
  );
}
