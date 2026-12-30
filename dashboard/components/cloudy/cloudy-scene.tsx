"use client";
import { WEBSITE_REDUCED_MOTION_QUERY } from "@/lib/website-motion";


import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { CloudyTask } from "./cloudy-task";
import type { CloudyIntent, CloudyGuild } from "@/lib/cloudy-intent";
import { usePathname } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Heart,
  X,
  MessageCircle,
  HelpCircle,
} from "lucide-react";
import { toast } from "sonner";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import {
  alongPath,
  cloudBlocked,
  cloudyDimensions,
  cloudyMovementDuration,
  cloudyViewport,
  cloudBounds,
  CLOUDY_AVOIDANCE_EVENT,
  CLOUDY_SEAT,
  setCloudyAvoidance,
  fallbackPoint,
  flightPath,
  flightSafePoint,
  circleFlight,
  measureWorld,
  perchPoint,
  safePoint,
  restSafePoint,
  visibleBox,
  wanderPoints,
  type Box,
  type Perch,
  type Point,
} from "@/lib/cloudy";
import { useDayPhase } from "@/lib/day-phase";
import { useCloudy } from "./cloudy-provider";
import { CloudyFace, type CloudyAction } from "./cloudy-face";
import { CloudyChat } from "./cloudy-chat";
import {
  CLOUDY_STAGE_TRICKS,
  isStageTrick,
  nextAmbientTrick,
  type CloudyTrick,
} from "@/lib/cloudy-tricks";
import { CLOUDY_FACE_CENTER } from "@/lib/cloudy-shape";
import {
  createSixSevenDetector,
  loadSixSevenSound,
  playSixSeven,
} from "@/lib/cloudy-six-seven";
import { playSneeze } from "@/lib/cloudy-sneeze-sound";
import {
  guideControl,
  guideDisclosure,
  guideVisible,
  guidePoint,
  guideWait,
  guideAtDestination,
  guideAllowedControl,
} from "@/lib/cloudy-navigation";
import { CloudyMenu } from "./cloudy-menu";
import {
  useHomepageVisits,
  type CloudyHomeVisitSession,
} from "./use-homepage-visits";
import type { CloudyHomeReaction } from "@/lib/cloudy-home";
import {
  createCloudyVoice,
  CLOUDY_PAT_LINES,
  CLOUDY_TIPS,
  cloudyPraise,
} from "@/lib/cloudy-personality";
import {
  helpForPage,
  cloudyDestinations,
  showCloudyPageHint,
  CLOUDY_ADMIN_NAVIGATION_TABS,
  cloudyNavigationMetadata,
  resolveCloudyDestination,
  type CloudyDestination,
} from "@/lib/cloudy-help";
import {
  CLOUDY_SETTINGS_SAVED_EVENT,
  CLOUDY_SETTINGS_FAILED_EVENT,
  type CloudySettingsFailedDetail,
  type CloudySettingsSavedDetail,
  type CloudySettingsFeature,
} from "@/lib/cloudy-events";
import {
  buildCloudyTour as tourSteps,
  CLOUDY_TOUR_WELCOME as WELCOME,
  CLOUDY_TOUR_DONE as DONE,
  type CloudyTourStep as TourStep,
} from "@/lib/cloudy-tour";

function clampBox(rect: DOMRect): Box {
  return {
    left: Math.max(8, rect.left - 6),
    top: Math.max(8, rect.top - 6),
    right: Math.min(innerWidth - 8, rect.right + 6),
    bottom: Math.min(innerHeight - 8, rect.bottom + 6),
  };
}

type CloudyHost = HTMLElement & { cloudyOwner?: symbol };
type FeedbackBubble = {
  kind: "feedback" | "help" | "error";
  text: [string, string];
  sad: boolean;
};
type Bubble = "hello" | "love" | FeedbackBubble | null;
const FEATURE_NAMES: Record<CloudySettingsFeature, [string, string]> = {
  antinuke: ["Anti-Nuke", "Anti-Nuke"],
  automod: ["AutoMod", "AutoMod"],
  verification: ["Verifizierung", "Verification"],
  logging: ["Logging", "Logging"],
  tickets: ["Tickets", "Tickets"],
  ticket_ai: ["Ticket-KI", "Ticket AI"],
  leveling: ["Leveling", "Leveling"],
  welcome: ["Begrüßungen", "Welcome messages"],
  autorole: ["Autorollen", "Autoroles"],
  module: ["Das Modul", "The module"],
  feature: ["Die Funktion", "The feature"],
};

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
  const {
    userId,
    introVersion,
    tourPending,
    beginTour,
    finishTour,
    pauseTour,
    saveTourProgress,
    resumeStep,
  } = cloudy;
  const { compact } = cloudy;
  const {
    width: CLOUDY_WIDTH,
    height: CLOUDY_HEIGHT,
    scale,
  } = cloudyDimensions();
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
  const plannedDestination = useRef<Point | null>(null);
  const pointer = useRef<Point | null>(null);
  const touchGesture = useRef<{ id: number; x: number; y: number } | null>(
    null,
  );
  const lastTouchTap = useRef(-Infinity);
  const touchHandledAt = useRef(-Infinity);
  const lastTouchInput = useRef(-Infinity);
  const introduced = useRef(cloudy.introVersion > 0);
  const world = useRef<ReturnType<typeof measureWorld>>({
    perches: [],
    obstacles: [],
    flightObstacles: [],
    restObstacles: [],
  });
  const [point, setPoint] = useState(position.current);
  const [present, setPresent] = useState(false);
  const visibleRef = useRef(false);
  visibleRef.current = present;
  const presentRef = useRef(false);
  const finishing = useRef(false);
  const [leaving, setLeaving] = useState(false);
  const [perched, setPerched] = useState(false);
  const [moving, setMoving] = useState(false);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [interactionHeld, setHeld] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [guiding, setGuiding] = useState(false);
  const [guideRoute, setGuideRoute] = useState<CloudyDestination | null>(null);
  const [task, setTask] = useState<{ id: string; intent: CloudyIntent } | null>(
    null,
  );
  const guideSession = useRef<AbortController | null>(null);
  const homeVisit = useRef<CloudyHomeVisitSession | null>(null);
  const [homePlay, setHomePlay] = useState<CloudyHomeReaction | null>(null);
  const [guideClick, setGuideClick] = useState<Point | null>(null);
  const held =
    interactionHeld ||
    chatOpen ||
    menuOpen ||
    guiding ||
    Boolean(task) ||
    Boolean(homePlay);
  const [storm, setStorm] = useState(false);
  const stormUntil = useRef(0);
  const stormTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const petClicks = useRef<number[]>([]);
  const voice = useRef(createCloudyVoice());
  const praiseTime = useRef(-Infinity);
  const praiseSignature = useRef("");
  const lastTip = useRef(performance.now());
  const tipDelay = useRef(60000 + Math.random() * 30000);
  const tipCount = useRef(0);
  const seenTips = useRef(new Set<string>());
  const [evening, setEvening] = useState(false);
  const helpCleanup = useRef<() => void>(() => {});
  const returningPending = useRef(false);
  const [bubble, setBubble] = useState<Bubble>(null);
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
  const [navigationKey, setNavigationKey] = useState(pathname);
  const navigationPending = useRef(false);
  const pendingBackflip = useRef(false);
  const pendingBackflipUntil = useRef(0);
  const pendingFeedback = useRef<CloudySettingsSavedDetail | null>(null);
  const restingSince = useRef(0);
  const recentPlaces = useRef<Point[]>([]);
  const [steps, setSteps] = useState<TourStep[]>([WELCOME, DONE]);
  const [step, setStep] = useState(0);
  const [highlight, setHighlight] = useState<Box | null>(null);
  const speech = useRef({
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
  /** On phones the menu is a bottom sheet; Cloudy then sits above its edge. */
  const menuSheet = menuOpen && compact && !tour;
  const speechContext = useRef({ tour, highlight, menuSheet });
  speechContext.current = { tour, highlight, menuSheet };
  const docked = useRef(false);
  docked.current = !tour && (chatOpen || menuSheet || Boolean(task));
  const flightTurn = useRef({ turn: 0, nod: 0 });
  const lastTrick = useRef<string | null>(null);
  const sixSeven = useRef(createSixSevenDetector());
  const speechSize = useRef({ width: 300, height: 180 });
  const languageIndex = en ? 1 : 0;
  const runAction = useCallback(
    (next: CloudyAction, duration = 1600, done?: () => void) => {
      if (
        stormUntil.current > performance.now() &&
        (isStageTrick(next) || ["proud", "playful"].includes(next))
      )
        next = "idle";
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
    if (!["orbit", "backflip"].includes(actionRef.current))
      runAction("curious", 1800);
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
    if (pet.current?.matches(":focus-visible")) return;
    hoverTimer.current = setTimeout(() => {
      if (!pet.current?.matches(":focus-visible")) setHeld(false);
    }, 1300);
  }, [runAction]);
  const celebrate = useCallback(() => {
    if (stormUntil.current > performance.now()) return;
    if (happyTimer.current) clearTimeout(happyTimer.current);
    if (heartTimer.current) clearTimeout(heartTimer.current);
    setHappy(true);
    setHeartsActive(true);
    setBurst((value) => value + 1);
    heartTimer.current = setTimeout(() => setHeartsActive(false), 2200);
    happyTimer.current = setTimeout(() => setHappy(false), 2600);
  }, []);
  const say = useCallback(
    (text: [string, string], sad = false, duration = 4200) => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
      setBubble({ kind: "feedback", text, sad });
      closeTimer.current = setTimeout(() => setBubble(null), duration);
    },
    [],
  );
  const updateEyes = useCallback(() => {
    const target = pointer.current;
    const svg = pet.current?.querySelector<SVGElement>(".cloudy-pupils");
    pupils.current = svg || null;
    if (!svg) return;
    const face = pet.current?.querySelector<SVGSVGElement>(".cloudy-face");
    const rect = face?.getBoundingClientRect();
    if (!rect) return;
    const center = {
      x: rect.left + rect.width * CLOUDY_FACE_CENTER.x,
      y: rect.top + rect.height * CLOUDY_FACE_CENTER.y,
    };
    const dx = target ? target.x - center.x : 0,
      dy = target ? target.y - center.y : 0;
    const distance = Math.hypot(dx, dy);
    const amount = Math.min(1, distance / 120);
    // SVG coordinates work consistently without a CSS transform on a <g>.
    svg.setAttribute(
      "transform",
      `translate(${distance ? (dx / distance) * 3.4 * amount : 0} ${distance ? (dy / distance) * 2.6 * amount : 0})`,
    );
    // The whole head follows a little, and leans into the direction of flight.
    const { turn, nod } = flightTurn.current;
    const lookX = distance ? (dx / distance) * 2.4 * amount : 0,
      lookY = distance ? (dy / distance) * 1.6 * amount : 0;
    pet.current?.style.setProperty(
      "--cloudy-turn",
      Math.max(-7, Math.min(7, lookX + turn)).toFixed(2),
    );
    pet.current?.style.setProperty(
      "--cloudy-nod",
      Math.max(-3, Math.min(3, lookY + nod)).toFixed(2),
    );
  }, []);
  const positionSpeech = useCallback(
    (value: Point) => {
      const element = speechRef.current;
      if (!element) return;
      const visible = cloudyViewport();
      element.style.setProperty(
        "--cloudy-viewport-width",
        `${visible.width}px`,
      );
      element.style.setProperty(
        "--cloudy-viewport-height",
        `${visible.height}px`,
      );
      const { width, height } = speechSize.current;
      if (speechContext.current.menuSheet) {
        // Anchored to the edge, so the sheet never follows Cloudy around.
        element.style.removeProperty("max-width");
        const next = {
          x: visible.left + (visible.width - width) / 2,
          y: Math.max(visible.top + 8, visible.bottom - height - 8),
          side: "none",
          tail: 0,
        };
        speech.current = next;
        element.style.left = `${next.x}px`;
        element.style.top = `${next.y}px`;
        element.dataset.side = next.side;
        return;
      }
      if (compact) {
        const viewport = cloudyViewport();
        element.style.maxWidth = `${Math.max(1, viewport.width - 24)}px`;
        element.style.setProperty(
          "--cloudy-viewport-height",
          `${viewport.height}px`,
        );
        const x = Math.max(
          viewport.left + 12,
          Math.min(
            viewport.right - width - 12,
            value.x + CLOUDY_WIDTH / 2 - width / 2,
          ),
        );
        const above = value.y - height - 12 >= viewport.top + 12;
        const y = speechContext.current.tour
          ? viewport.bottom - height - 16
          : above
            ? value.y - height - 12
            : value.y + CLOUDY_HEIGHT + 12;
        const next = {
          x: speechContext.current.tour
            ? viewport.left + (viewport.width - width) / 2
            : x,
          y: Math.max(
            viewport.top + 12,
            Math.min(viewport.bottom - height - 12, y),
          ),
          side: speechContext.current.tour || !above ? "top" : "bottom",
          tail: Math.max(
            18,
            Math.min(
              width - 28,
              value.x +
                CLOUDY_WIDTH / 2 -
                (speechContext.current.tour
                  ? viewport.left + (viewport.width - width) / 2
                  : x),
            ),
          ),
        };
        speech.current = next;
        element.style.left = `${next.x}px`;
        element.style.top = `${next.y}px`;
        element.style.setProperty("--cloudy-tail", `${next.tail}px`);
        element.dataset.side = next.side;
        return;
      }
      element.style.removeProperty("max-width");
      const centered =
        speechContext.current.tour && !speechContext.current.highlight;
      const right = value.x + CLOUDY_WIDTH + width + 16 <= innerWidth - 20;
      const next = centered
        ? {
            x: Math.max(
              20,
              Math.min(innerWidth - width - 20, innerWidth / 2 - width / 2),
            ),
            y: Math.max(
              20,
              Math.min(innerHeight - height - 24, value.y + CLOUDY_HEIGHT + 16),
            ),
            side: "top",
            tail: width / 2,
          }
        : {
            x: Math.max(
              20,
              Math.min(
                innerWidth - width - 20,
                right ? value.x + CLOUDY_WIDTH + 16 : value.x - width - 16,
              ),
            ),
            y: Math.max(20, Math.min(innerHeight - height - 20, value.y - 8)),
            side: right ? "right" : "left",
            tail: 40,
          };
      if (!centered)
        next.tail = Math.max(20, Math.min(height - 20, value.y + 34 - next.y));
      speech.current = next;
      element.style.left = `${next.x}px`;
      element.style.top = `${next.y}px`;
      element.style.setProperty("--cloudy-tail", `${next.tail}px`);
      element.dataset.side = next.side;
    },
    [compact, CLOUDY_WIDTH, CLOUDY_HEIGHT],
  );
  const paint = useCallback(
    (value: Point) => {
      position.current = value;
      if (pet.current) {
        pet.current.style.left = `${value.x}px`;
        pet.current.style.top = `${value.y}px`;
      }
      updateEyes();
      positionSpeech(value);
    },
    [updateEyes, positionSpeech],
  );
  const travel = useCallback(
    (
      route: Point[],
      maximumDuration = 2800,
      avoidObstacles = false,
      fixedDuration?: number,
    ) => {
      cancelFlight.current?.();
      landing.current = null;
      setPerched(false);
      setArriving(false);
      flightOrigin.current = { ...position.current };
      plannedDestination.current = route[route.length - 1];
      movingRef.current = true;
      setMoving(true);
      setPresent(true);
      visibleRef.current = true;
      presentRef.current = true;
      const distance = route
        .slice(1)
        .reduce(
          (sum, target, i) =>
            sum + Math.hypot(target.x - route[i].x, target.y - route[i].y),
          0,
        );
      const baseDuration =
        fixedDuration ??
        (reduced ? 2 : 1) *
          Math.max(
            Math.min(700, maximumDuration),
            Math.min(maximumDuration, distance * 2.25),
          );
      const duration = cloudyMovementDuration(baseDuration, cloudy.movementMs);
      return new Promise<boolean>((resolve) => {
        let frame = 0,
          started: number | null = null,
          previousTick: number | null = null,
          bank = 0;
        let speed = 0;
        const rest = () => {
          flightTurn.current = { turn: 0, nod: 0 };
          pet.current?.style.setProperty("--cloudy-bank", "0deg");
          pet.current?.style.setProperty("--cloudy-speed", "0");
          updateEyes();
        };
        const cancel = () => {
          cancelAnimationFrame(frame);
          movingRef.current = false;
          setMoving(false);
          setPoint(position.current);
          cancelFlight.current = null;
          flightOrigin.current = null;
          plannedDestination.current = null;
          restingSince.current = performance.now();
          rest();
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
          // Pixels per 60 Hz frame, so the pose is the same on every display.
          const vx = ((next.x - position.current.x) / elapsed) * 16.67,
            vy = ((next.y - position.current.y) / elapsed) * 16.67;
          const follow = 1 - Math.exp(-elapsed / 110);
          const desiredBank = Math.max(-13, Math.min(13, vx * 2.1));
          bank += (desiredBank - bank) * follow;
          speed += (Math.min(1, Math.hypot(vx, vy) / 7) - speed) * follow;
          if (!reduced) {
            const lean = flightTurn.current;
            lean.turn += (Math.max(-5, Math.min(5, vx * 0.95)) - lean.turn) * follow;
            lean.nod += (Math.max(-2.4, Math.min(2.4, vy * 0.6)) - lean.nod) * follow;
            pet.current?.style.setProperty("--cloudy-speed", speed.toFixed(3));
            if (Math.abs(vx) > 0.3)
              pet.current?.style.setProperty("--cloudy-dir", vx > 0 ? "1" : "-1");
          }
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
            plannedDestination.current = null;
            rest();
            resolve(true);
          }
        };
        frame = requestAnimationFrame(tick);
      });
    },
    [paint, updateEyes, reduced, cloudy.movementMs],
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
        safePoint(value, world.current.obstacles) &&
        restSafePoint(value, world.current.restObstacles)
          ? perch
          : null;
      landing.current = validPerch;
      if (!presentRef.current) paint(value);
      setPoint(value);
      setPerched(Boolean(validPerch));
      setPresent(true);
      visibleRef.current = true;
      presentRef.current = true;
    },
    [paint],
  );

  const resetHomeAction = useCallback(() => {
    if (actionTimer.current) clearTimeout(actionTimer.current);
    actionTimer.current = null;
    actionRef.current = "idle";
    setAction("idle");
  }, []);
  const desktopHomeMotion = useHomepageVisits({
    pathname,
    userId,
    blocked:
      paused || tour || tourPending || storm || !cloudy.enabled,
    reduced,
    busy:
      interactionHeld ||
      chatOpen ||
      menuOpen ||
      guiding ||
      Boolean(task) ||
      leaving,
    bubble: Boolean(bubble),
    present,
    session: homeVisit,
    position,
    moving: movingRef,
    action: actionRef,
    cancelFlight,
    world,
    restingSince,
    setPlay: setHomePlay,
    act: runAction,
    resetAction: resetHomeAction,
    travel,
    settle,
  });

  const runTrick = useCallback(
    async (manual = false, preferFlip = false) => {
      if (
        tour ||
        paused ||
        chatOpen ||
        guideSession.current ||
        !visibleRef.current ||
        (!manual && homeVisit.current) ||
        (!manual &&
          (movingRef.current || held || bubble || actionRef.current !== "idle"))
      )
        return;
      if (!manual && !reduced && Math.random() < 0.6) {
        const trick = nextAmbientTrick(lastTrick.current);
        lastTrick.current = trick;
        runAction(trick, CLOUDY_STAGE_TRICKS[trick]);
        restingSince.current = performance.now();
        return;
      }
      if (manual) {
        homeVisit.current?.controller.abort();
        lastActivity.current = performance.now();
        if (closeTimer.current) clearTimeout(closeTimer.current);
        setBubble(null);
        setMenuOpen(false);
        setHeld(false);
      }
      if (["backflip", "orbit"].includes(actionRef.current)) return;
      world.current = measureWorld();
      if (!restSafePoint(position.current, world.current.restObstacles)) {
        if (manual) {
          pendingBackflip.current = true;
          pendingBackflipUntil.current = performance.now() + 8000;
        }
        if (!movingRef.current) setPoint({ ...position.current });
        return;
      }
      cancelFlight.current?.();
      const start = { ...position.current };
      const originalPerch = landing.current;
      const route =
        !reduced && !preferFlip && (manual || Math.random() < 0.4)
          ? circleFlight(start, world.current.flightObstacles)
          : null;
      if (route) {
        runAction("orbit", 2200);
        const arrived = await travel(route, 2200, true, 2000);
        if (arrived) {
          const seat = originalPerch && perchPoint(originalPerch);
          settle(
            seat &&
              Math.hypot(seat.x - start.x, seat.y - start.y) <= 1 &&
              safePoint(start, world.current.obstacles) &&
              restSafePoint(start, world.current.restObstacles)
              ? originalPerch
              : null,
            position.current,
          );
        }
        return;
      }
      const spaceToFlip =
        !reduced &&
        [-28, 0, 28].every((dx) =>
          [-64, 0, 28].every((dy) =>
            flightSafePoint(
              { x: start.x + dx, y: start.y + dy },
              world.current.flightObstacles,
            ),
          ),
        );
      if (preferFlip && !reduced && !spaceToFlip) {
        const flipFits = (point: Point) =>
          [-28, 0, 28].every((dx) =>
            [-64, 0, 28].every((dy) =>
              flightSafePoint(
                { x: point.x + dx, y: point.y + dy },
                world.current.flightObstacles,
              ),
            ),
          );
        const places = wanderPoints(
          start,
          world.current.flightObstacles,
          world.current.restObstacles,
        )
          .filter((point) => flipFits(point))
          .sort(
            (a, b) =>
              Math.hypot(a.x - start.x, a.y - start.y) -
              Math.hypot(b.x - start.x, b.y - start.y),
          );
        const planned = performance.now();
        for (const target of places.slice(0, 12)) {
          if (performance.now() - planned > 20) break;
          const path = flightPath(start, target, world.current.flightObstacles);
          if (!path) continue;
          const arrived = await travel(path, 1800, true);
          if (!arrived || !pet.current || document.hidden || cloudBlocked())
            return;
          world.current = measureWorld();
          if (
            restSafePoint(position.current, world.current.restObstacles) &&
            flipFits(position.current)
          )
            runAction("backflip", 1550);
          else {
            pendingBackflip.current = true;
            pendingBackflipUntil.current = performance.now() + 4000;
            setPoint({ ...position.current });
          }
          return;
        }
        say(
          [
            "Für meinen Salto brauche ich etwas mehr freien Platz. Ich winke dir solange!",
            "I need a little more space for my backflip. Here's a wave for now!",
          ],
          false,
          2600,
        );
      }
      runAction(spaceToFlip ? "backflip" : "waving", spaceToFlip ? 1550 : 1600);
      restingSince.current = performance.now();
    },
    [
      tour,
      paused,
      chatOpen,
      held,
      bubble,
      reduced,
      runAction,
      travel,
      settle,
      say,
    ],
  );

  const performTrick = useCallback(
    (trick: CloudyTrick | "sixseven") => {
      if (trick === "backflip" || trick === "orbit") {
        void runTrick(true, trick === "backflip");
        return;
      }
      if (tour || paused || guideSession.current) return;
      homeVisit.current?.controller.abort();
      cancelFlight.current?.();
      lastActivity.current = performance.now();
      lastTrick.current = trick;
      // The chosen trick replaces the greeting which opened the menu.
      if (happyTimer.current) clearTimeout(happyTimer.current);
      setHappy(false);
      setHeartsActive(false);
      // Only the trick you ask for makes a sound; idle sneezes stay silent.
      if (trick === "sneeze") playSneeze(CLOUDY_STAGE_TRICKS.sneeze);
      if (trick === "sixseven") void playSixSeven();
      runAction(trick, CLOUDY_STAGE_TRICKS[trick]);
      restingSince.current = performance.now();
    },
    [runTrick, runAction, tour, paused],
  );

  useEffect(() => {
    updateEyes();
  }, [happy, updateEyes]);
  useEffect(() => {
    homeVisit.current?.controller.abort();
    cancelFlight.current?.();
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
    pendingFeedback.current = null;
    setMenuOpen(false);
    setStorm(false);
    stormUntil.current = 0;
    petClicks.current = [];
    pendingBackflip.current = false;
    navigationPending.current = false;
    for (const timer of [
      closeTimer,
      happyTimer,
      heartTimer,
      hoverTimer,
      arrivalTimer,
      actionTimer,
      stormTimer,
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
  }, [bubble, menuOpen]);
  useEffect(() => {
    recentPlaces.current = [];
  }, [navigationKey]);
  useEffect(() => {
    if (introVersion > 0) introduced.current = true;
  }, [introVersion, userId]);
  useEffect(() => {
    const media = matchMedia(WEBSITE_REDUCED_MOTION_QUERY);
    const sync = () => setReduced(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  useEffect(() => {
    let frame = 0;
    let touchTimer: ReturnType<typeof setTimeout> | null = null;
    const move = (event: MouseEvent | PointerEvent) => {
      if ("pointerType" in event && event.pointerType === "touch")
        lastTouchInput.current = performance.now();
      else if (
        !("pointerType" in event) &&
        performance.now() - lastTouchInput.current < 2000
      )
        return;
      if (touchTimer) clearTimeout(touchTimer);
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
    const lift = (event: PointerEvent) => {
      if (event.pointerType !== "touch") return;
      if (touchTimer) clearTimeout(touchTimer);
      touchTimer = setTimeout(leave, 1800);
    };
    window.addEventListener("pointermove", move, {
      passive: true,
      capture: true,
    });
    window.addEventListener("mousemove", move, {
      passive: true,
      capture: true,
    });
    window.addEventListener("pointerdown", move, {
      passive: true,
      capture: true,
    });
    window.addEventListener("pointerup", lift, {
      passive: true,
      capture: true,
    });
    window.addEventListener("pointercancel", lift, {
      passive: true,
      capture: true,
    });
    window.addEventListener("blur", leave);
    document.documentElement.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(frame);
      if (touchTimer) clearTimeout(touchTimer);
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("mousemove", move, true);
      window.removeEventListener("pointerdown", move, true);
      window.removeEventListener("pointerup", lift, true);
      window.removeEventListener("pointercancel", lift, true);
      window.removeEventListener("blur", leave);
      document.documentElement.removeEventListener("pointerleave", leave);
    };
  }, [updateEyes]);
  useEffect(() => {
    const sync = () => {
      const keyboard =
        compact &&
        Boolean(
          document.activeElement?.matches(
            'input, textarea, [contenteditable]:not([contenteditable="false"])',
          ),
        ) &&
        !document.activeElement?.closest("[data-cloudy-chat]") &&
        Boolean(
          window.visualViewport &&
            window.visualViewport.height < innerHeight - 100,
        );
      const blocked = cloudBlocked(Boolean(guideSession.current));
      if (guideSession.current && (document.hidden || blocked || keyboard))
        guideSession.current.abort("interrupted");
      setPaused(document.hidden || blocked || keyboard);
    };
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
    document.addEventListener("focusin", sync);
    document.addEventListener("focusout", sync);
    window.visualViewport?.addEventListener("resize", sync);
    sync();
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
      document.removeEventListener("focusin", sync);
      document.removeEventListener("focusout", sync);
      window.visualViewport?.removeEventListener("resize", sync);
    };
  }, [compact, guiding]);

  // Measure after layout changes, never on every animation frame or pointer event.
  useEffect(() => {
    if (guiding) return;
    if (tour || paused) {
      cancelFlight.current?.();
      return;
    }
    let active = true;
    let frame = 0,
      timer: ReturnType<typeof setTimeout> | null = null;
    let watched: HTMLElement | null = null;
    let ownedFlight: (() => void) | null = null;
    let scrollTimer: ReturnType<typeof setTimeout> | null = null;
    let lastScrollMeasurement = 0;
    const measure = () => {
      frame = 0;
      world.current = measureWorld();
      if (docked.current) return;
      if (homeVisit.current) {
        const target = plannedDestination.current || position.current;
        if (restSafePoint(target, world.current.restObstacles)) return;
        homeVisit.current.controller.abort();
      }
      if (
        presentRef.current &&
        !visibleRef.current &&
        restSafePoint(position.current, world.current.restObstacles)
      ) {
        visibleRef.current = true;
        setPresent(true);
        setPoint(position.current);
      }
      if (
        movingRef.current &&
        plannedDestination.current &&
        restSafePoint(
          plannedDestination.current,
          world.current.restObstacles,
        ) &&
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
      if (
        current &&
        safePoint(current, world.current.obstacles) &&
        restSafePoint(current, world.current.restObstacles)
      ) {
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
        restSafePoint(position.current, world.current.restObstacles)
      )
        return;
      const keepSeat =
        current &&
        safePoint(current, world.current.obstacles) &&
        restSafePoint(current, world.current.restObstacles);
      const seat = keepSeat
        ? landing.current
        : world.current.perches[0] || null;
      const target = keepSeat
        ? current
        : seat?.point || fallbackPoint(world.current.restObstacles);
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
      const journey = travel(route, 2800, true);
      ownedFlight = cancelFlight.current;
      void journey.then((arrived) => {
        if (active && arrived) settle(seat, position.current);
      });
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    const scheduleScroll = () => {
      if (scrollTimer) clearTimeout(scrollTimer);
      const remaining = 100 - (performance.now() - lastScrollMeasurement);
      if (remaining <= 0) {
        lastScrollMeasurement = performance.now();
        schedule();
      } else
        scrollTimer = setTimeout(() => {
          lastScrollMeasurement = performance.now();
          schedule();
        }, remaining);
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
    window.addEventListener("scroll", scheduleScroll, {
      passive: true,
      capture: true,
    });
    window.addEventListener("resize", schedule, { passive: true });
    const avoid = () => {
      schedule();
      setPoint({ ...position.current });
    };
    window.addEventListener(CLOUDY_AVOIDANCE_EVENT, avoid);
    window.visualViewport?.addEventListener("resize", schedule);
    window.visualViewport?.addEventListener("scroll", scheduleScroll);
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
      if (scrollTimer) clearTimeout(scrollTimer);
      window.removeEventListener("scroll", scheduleScroll, true);
      window.removeEventListener("resize", schedule);
      window.removeEventListener(CLOUDY_AVOIDANCE_EVENT, avoid);
      window.visualViewport?.removeEventListener("resize", schedule);
      window.visualViewport?.removeEventListener("scroll", scheduleScroll);
      if (ownedFlight && cancelFlight.current === ownedFlight) ownedFlight();
    };
  }, [navigationKey, tour, paused, guiding, settle, travel]);
  useEffect(() => {
    if (tour || paused || held || !present) return;
    let timer: ReturnType<typeof setTimeout>;
    let active = true;
    let ownedFlight: (() => void) | null = null;
    const visit = async () => {
      if (!active) return;
      if (
        homeVisit.current ||
        movingRef.current ||
        isStageTrick(actionRef.current) ||
        ["backflip", "orbit", "yawning", "sleepy"].includes(actionRef.current)
      ) {
        timer = setTimeout(visit, 500);
        return;
      }
      world.current = measureWorld();
      // A page with a reserved seat keeps Cloudy there instead of over its cards.
      const reserved = world.current.perches.find((perch) =>
        perch.element.hasAttribute(CLOUDY_SEAT),
      );
      if (
        reserved &&
        Math.hypot(
          reserved.point.x - position.current.x,
          reserved.point.y - position.current.y,
        ) <= 1
      ) {
        if (landing.current?.element !== reserved.element)
          settle(reserved, position.current);
        timer = setTimeout(visit, 3000);
        return;
      }
      const seats = world.current.perches.map((perch) => ({
        point: perch.point,
        perch,
      }));
      const air = wanderPoints(
        position.current,
        world.current.flightObstacles,
        world.current.restObstacles,
      ).map((point) => ({ point, perch: null }));
      const shuffle = <T,>(items: T[]) =>
        items
          .map((item) => ({ item, rank: Math.random() }))
          .sort((a, b) => a.rank - b.rank)
          .map(({ item }) => item);
      const choices = reserved
        ? [{ point: reserved.point, perch: reserved, score: 0 }]
        : [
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
          ) < (compact ? 48 : 70)
        )
          continue;
        const route = flightPath(
          position.current,
          destination.point,
          world.current.flightObstacles,
        );
        if (route) {
          const journey = travel(route, 2800, true);
          ownedFlight = cancelFlight.current;
          const arrived = await journey;
          if (active && arrived) {
            if (homeVisit.current) return;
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
      if (
        ownedFlight &&
        cancelFlight.current === ownedFlight &&
        restSafePoint(position.current, world.current.restObstacles)
      )
        ownedFlight();
    };
  }, [
    tour,
    paused,
    reduced,
    held,
    present,
    travel,
    settle,
    navigationKey,
    compact,
    CLOUDY_WIDTH,
    CLOUDY_HEIGHT,
  ]);

  // A cancelled flight or new text must never leave Cloudy covering a label.
  useEffect(() => {
    if (tour || paused || guiding || !present || movingRef.current || docked.current)
      return;
    world.current = measureWorld();
    if (restSafePoint(position.current, world.current.restObstacles)) return;
    homeVisit.current?.controller.abort();
    const fallback = fallbackPoint(world.current.restObstacles);
    const candidates = [
      ...world.current.perches.map((perch) => ({ point: perch.point, perch })),
      ...(fallback ? [{ point: fallback, perch: null }] : []),
      ...wanderPoints(
        position.current,
        world.current.flightObstacles,
        world.current.restObstacles,
      ).map((point) => ({ point, perch: null })),
    ].sort(
      (a, b) =>
        Math.hypot(
          a.point.x - position.current.x,
          a.point.y - position.current.y,
        ) -
        Math.hypot(
          b.point.x - position.current.x,
          b.point.y - position.current.y,
        ),
    );
    const started = performance.now();
    for (const destination of candidates.slice(0, 16)) {
      if (performance.now() - started > 20) break;
      const route = flightPath(
        position.current,
        destination.point,
        world.current.flightObstacles,
      );
      if (!route) continue;
      const journey = travel(route, 1800, true);
      void journey.then((arrived) => {
        if (arrived && pet.current) settle(destination.perch, position.current);
      });
      return;
    }
    // Keep passing over text while looking for somewhere to rest. If controls
    // block even that, fade out at this position until the layout has room.
    const airStarted = performance.now();
    const passingPoints = wanderPoints(
      position.current,
      world.current.flightObstacles,
    )
      .filter(
        (target) =>
          Math.hypot(
            target.x - position.current.x,
            target.y - position.current.y,
          ) >= 45,
      )
      .sort(
        (a, b) =>
          Math.hypot(a.x - position.current.x, a.y - position.current.y) -
          Math.hypot(b.x - position.current.x, b.y - position.current.y),
      );
    for (const target of passingPoints.slice(0, 8)) {
      if (performance.now() - airStarted > 20) break;
      const route = flightPath(
        position.current,
        target,
        world.current.flightObstacles,
      );
      if (!route) continue;
      void travel(route, 1800, true);
      return;
    }
    setPresent(false);
    visibleRef.current = false;
    setBubble(null);
  }, [
    point,
    present,
    moving,
    tour,
    paused,
    guiding,
    chatOpen,
    menuSheet,
    task,
    navigationKey,
    settle,
    travel,
  ]);

  // These reactions use one body and one action timer; they never mount a pet.
  useEffect(() => {
    if (tour || paused || !present) return;
    let sample: { point: Point; time: number } | null = null;
    const wake = () => {
      lastActivity.current = performance.now();
      if (homeVisit.current) return;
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
        !homeVisit.current &&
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
        now - lastActivity.current < 18000 ||
        now - lastNap.current < 30000 ||
        movingRef.current ||
        homeVisit.current ||
        held ||
        bubble ||
        actionRef.current !== "idle" ||
        !restSafePoint(position.current, world.current.restObstacles)
      )
        return;
      lastNap.current = now;
      runAction("yawning", 1600, () => runAction("sleepy", 8000));
    }, 1000);
    window.addEventListener("pointermove", mouse, { passive: true });
    window.addEventListener("pointerdown", wake, { passive: true });
    window.addEventListener("keydown", wake);
    document.addEventListener("input", wake, { passive: true });
    window.addEventListener("scroll", wake, { passive: true, capture: true });
    return () => {
      clearInterval(nap);
      window.removeEventListener("pointermove", mouse);
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", wake);
      document.removeEventListener("input", wake);
      window.removeEventListener("scroll", wake, true);
    };
  }, [tour, paused, present, reduced, held, bubble, runAction]);

  useEffect(() => {
    const detect = () => {
      const next = `${window.location.pathname}${window.location.hash}`;
      if (previousPath.current === next) return;
      previousPath.current = next;
      navigationPending.current = true;
      lastActivity.current = performance.now();
      setNavigationKey(next);
    };
    detect();
    // replaceState used by dashboard tabs does not emit hashchange.
    const timer = setInterval(detect, 400);
    window.addEventListener("hashchange", detect);
    window.addEventListener("popstate", detect);
    return () => {
      clearInterval(timer);
      window.removeEventListener("hashchange", detect);
      window.removeEventListener("popstate", detect);
    };
  }, [pathname]);
  useEffect(() => {
    if (tour || paused || !present) return;
    const greet = () => {
      if (
        !navigationPending.current ||
        homeVisit.current ||
        held ||
        isStageTrick(actionRef.current) ||
        ["backflip", "orbit", "proud", "sad"].includes(actionRef.current)
      )
        return;
      navigationPending.current = false;
      runAction("waving", 1800);
    };
    const timer = setInterval(greet, 300);
    return () => clearInterval(timer);
  }, [navigationKey, tour, paused, present, held, runAction]);

  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (
        event.repeat ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        tour ||
        paused ||
        !visibleRef.current
      )
        return;
      const target = event.target;
      if (
        target instanceof Element &&
        target.closest(
          'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="combobox"]',
        )
      )
        return;
      if (sixSeven.current(key, performance.now())) {
        // One round at a time keeps hands and sound together.
        if (
          actionRef.current !== "sixseven" &&
          stormUntil.current <= performance.now()
        )
          performTrick("sixseven");
        return;
      }
      if (key === "6") loadSixSevenSound();
      if (key !== "k") return;
      event.preventDefault();
      void runTrick(true, true);
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, [tour, paused, runTrick, performTrick]);
  useEffect(() => {
    if (paused || tour || !present) return;
    const retry = () => {
      if (!pendingBackflip.current) return;
      if (performance.now() > pendingBackflipUntil.current) {
        pendingBackflip.current = false;
        return;
      }
      if (movingRef.current) return;
      if (homeVisit.current) return;
      world.current = measureWorld();
      if (!restSafePoint(position.current, world.current.restObstacles)) {
        setPoint({ ...position.current });
        return;
      }
      pendingBackflip.current = false;
      void runTrick(true, true);
    };
    const timer = setInterval(retry, 400);
    return () => clearInterval(timer);
  }, [paused, tour, present, runTrick]);

  useEffect(() => {
    if (tour || paused || !present) return;
    let timer: ReturnType<typeof setTimeout>;
    const nextTrick = () => {
      if (performance.now() - lastAction.current > 7000) void runTrick();
      timer = setTimeout(nextTrick, 8500 + Math.random() * 6500);
    };
    timer = setTimeout(nextTrick, 8500 + Math.random() * 6500);
    return () => clearTimeout(timer);
  }, [tour, paused, present, runTrick]);

  useEffect(() => {
    if (
      !pathname.startsWith("/dashboard") &&
      !["/konto", "/account"].includes(pathname)
    )
      return;
    const react = () => {
      if (
        tour ||
        paused ||
        chatOpen ||
        menuOpen ||
        guiding ||
        !visibleRef.current ||
        !pendingFeedback.current
      )
        return;
      const detail = pendingFeedback.current;
      pendingFeedback.current = null;
      const now = performance.now();
      const feedback = detail.feedback;
      const signature = feedback
        ? `${feedback.feature}:${feedback.enabled}`
        : "saved";
      if (
        now - praiseTime.current < 2000 &&
        signature === praiseSignature.current
      )
        return;
      // Keep settings feedback useful without commenting on rapid autosaves.
      if (now - praiseTime.current < 6000 && !feedback) return;
      praiseTime.current = now;
      praiseSignature.current = signature;
      lastActivity.current = now;
      const name = feedback
        ? FEATURE_NAMES[feedback.feature] || FEATURE_NAMES.feature
        : FEATURE_NAMES.feature;
      const praise = cloudyPraise(detail, name);
      if (feedback?.enabled === false) {
        if (happyTimer.current) clearTimeout(happyTimer.current);
        if (heartTimer.current) clearTimeout(heartTimer.current);
        setHappy(false);
        setHeartsActive(false);
        runAction("sad", 2400);
      } else {
        celebrate();
        runAction("proud", 2000);
      }
      say(
        voice.current(praise.key, praise.lines),
        feedback?.enabled === false,
        4800,
      );
    };
    const saved = (event: Event) => {
      const detail = (event as CustomEvent<CloudySettingsSavedDetail>).detail;
      if (!detail || !["guild", "admin", "account"].includes(detail.scope))
        return;
      pendingFeedback.current = detail;
      react();
    };
    const timer = setInterval(react, 250);
    window.addEventListener(CLOUDY_SETTINGS_SAVED_EVENT, saved);
    return () => {
      clearInterval(timer);
      window.removeEventListener(CLOUDY_SETTINGS_SAVED_EVENT, saved);
    };
  }, [
    tour,
    paused,
    chatOpen,
    menuOpen,
    guiding,
    pathname,
    celebrate,
    runAction,
    say,
  ]);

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
      if (
        document.hidden ||
        cloudBlocked() ||
        guiding ||
        editing ||
        !dashboardReady
      ) {
        quietSince = performance.now();
        return;
      }
      if (performance.now() - quietSince >= 1000) {
        const nextSteps = tourSteps();
        setSteps(nextSteps);
        setStep(
          Math.max(
            0,
            nextSteps.findIndex((item) => item.id === resumeStep),
          ),
        );
        setBubble(null);
        beginTour();
      }
    }, 250);
    return () => clearInterval(timer);
  }, [tourPending, tour, guiding, beginTour, resumeStep]);
  useEffect(() => {
    if (tour && !leaving) saveTourProgress(activeStep.id, pathname);
  }, [tour, leaving, activeStep.id, pathname, saveTourProgress]);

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
      if (compact) {
        const viewport = cloudyViewport();
        const panelHeight =
          speechRef.current?.getBoundingClientRect().height ||
          Math.min(360, viewport.height * 0.5);
        destination = {
          x: Math.max(
            viewport.left + 18,
            Math.min(
              viewport.right - CLOUDY_WIDTH - 18,
              bounds
                ? bounds.left + 8
                : viewport.left + viewport.width / 2 - CLOUDY_WIDTH / 2,
            ),
          ),
          y: Math.max(
            viewport.top + 24,
            viewport.bottom - panelHeight - CLOUDY_HEIGHT - 36,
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
    window.visualViewport?.addEventListener("resize", resize);
    window.visualViewport?.addEventListener("scroll", resize);
    return () => {
      window.removeEventListener("resize", resize);
      window.visualViewport?.removeEventListener("resize", resize);
      window.visualViewport?.removeEventListener("scroll", resize);
      cancelFlight.current?.();
    };
  }, [
    tour,
    paused,
    activeStep,
    travel,
    leaving,
    compact,
    CLOUDY_WIDTH,
    CLOUDY_HEIGHT,
  ]);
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
      if (finishing.current) {
        if (["ArrowLeft", "ArrowRight", "Escape"].includes(event.key))
          event.preventDefault();
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        pauseTour();
        return;
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        nextButton.current?.click();
        return;
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        setStep((value) => Math.max(0, value - 1));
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
  }, [tour, pauseTour]);
  useLayoutEffect(() => {
    if ((!bubble && !tour && !menuOpen) || !speechRef.current) return;
    const element = speechRef.current;
    const measureSpeech = () => {
      // Layout size: the bounding box is still scaled while the bubble opens.
      speechSize.current = {
        width: element.offsetWidth,
        height: element.offsetHeight,
      };
      positionSpeech(position.current);
    };
    measureSpeech();
    const resize = new ResizeObserver(measureSpeech);
    resize.observe(element);
    window.addEventListener("resize", measureSpeech);
    window.visualViewport?.addEventListener("resize", measureSpeech);
    window.visualViewport?.addEventListener("scroll", measureSpeech);
    return () => {
      resize.disconnect();
      window.removeEventListener("resize", measureSpeech);
      window.visualViewport?.removeEventListener("resize", measureSpeech);
      window.visualViewport?.removeEventListener("scroll", measureSpeech);
    };
  }, [bubble, tour, menuOpen, menuSheet, language, step, highlight, positionSpeech]);
  useEffect(() => {
    if (!bubble && !menuOpen) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setBubble(null);
        setMenuOpen(false);
        setHeld(false);
      }
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [bubble, menuOpen]);
  useEffect(
    () => () => {
      finishing.current = false;
      guideSession.current?.abort("unmount");
      document.body.removeAttribute("data-cloudy-guiding");
      if (closeTimer.current) clearTimeout(closeTimer.current);
      if (happyTimer.current) clearTimeout(happyTimer.current);
      if (heartTimer.current) clearTimeout(heartTimer.current);
      if (hoverTimer.current) clearTimeout(hoverTimer.current);
      if (arrivalTimer.current) clearTimeout(arrivalTimer.current);
      if (actionTimer.current) clearTimeout(actionTimer.current);
      if (stormTimer.current) clearTimeout(stormTimer.current);
      cancelFlight.current?.();
    },
    [],
  );

  const parkAtChat = useCallback(
    (rect: DOMRect) => {
      world.current = measureWorld();
      const desired = {
        x: rect.right - CLOUDY_WIDTH - 18,
        y: rect.top - CLOUDY_HEIGHT - 12,
      };
      // Sit on the panel's edge. Free of text is best; controls stay clear always.
      const edge = [0, 1, 2, 3, 4, 5].map((slot) => ({
        x: desired.x - (slot * Math.max(0, rect.width - CLOUDY_WIDTH - 36)) / 5,
        y: desired.y,
      }));
      const above = [
        ...world.current.perches.map((item) => item.point),
        ...wanderPoints(
          position.current,
          world.current.flightObstacles,
          world.current.restObstacles,
        ),
      ]
        .filter(
          (item) =>
            cloudBounds(item).bottom < rect.top - 4 &&
            restSafePoint(item, world.current.restObstacles),
        )
        .sort(
          (a, b) =>
            Math.hypot(a.x - desired.x, a.y - desired.y) -
            Math.hypot(b.x - desired.x, b.y - desired.y),
        );
      const target =
        edge.find((item) => restSafePoint(item, world.current.restObstacles)) ||
        edge.find((item) => safePoint(item, world.current.flightObstacles)) ||
        above[0];
      if (!target) return;
      if (!presentRef.current) {
        settle(null, target);
        return;
      }
      if (
        Math.hypot(
          target.x - position.current.x,
          target.y - position.current.y,
        ) < 2
      )
        return;
      const path = flightPath(
        position.current,
        target,
        world.current.flightObstacles,
      );
      // The panel itself is no obstacle, so a direct glide is always possible.
      void travel(path || [{ ...position.current }, target], 1200, false).then(
        (arrived) => {
          if (arrived) settle(null, position.current);
        },
      );
    },
    [CLOUDY_WIDTH, CLOUDY_HEIGHT, travel, settle],
  );
  useLayoutEffect(() => {
    const element = speechRef.current;
    if (!menuSheet || !element) return;
    const park = () => {
      const view = cloudyViewport();
      const width = element.offsetWidth,
        height = element.offsetHeight;
      parkAtChat(
        new DOMRect(
          view.left + (view.width - width) / 2,
          Math.max(view.top + 8, view.bottom - height - 8),
          width,
          height,
        ),
      );
    };
    park();
    const observer = new ResizeObserver(park);
    observer.observe(element);
    return () => observer.disconnect();
  }, [menuSheet, parkAtChat]);
  const chatThinking = useCallback(
    (thinking: boolean) => {
      if (thinking) runAction("curious", 60000);
      else if (actionRef.current === "curious") runAction("idle");
    },
    [runAction],
  );
  const chatExpression = useCallback(
    (expression: CloudyAction) => {
      if (expression === "proud") celebrate();
      runAction(expression);
    },
    [runAction, celebrate],
  );
  const closeChat = useCallback(() => {
    setChatOpen(false);
    runAction("idle");
    requestAnimationFrame(() => pet.current?.focus({ preventScroll: true }));
  }, [runAction]);
  const startGuidedNavigation = useCallback(
    async (id: string, guild?: CloudyGuild): Promise<boolean> => {
      if (tour || paused || guideSession.current) return false;
      const focused = document.activeElement;
      if (
        focused instanceof HTMLElement &&
        focused.closest("[data-cloudy-layer]") &&
        focused.matches('input, textarea, [contenteditable="true"]')
      )
        focused.blur();
      const destination = resolveCloudyDestination(
        id,
        window.location.pathname,
        guild,
      );
      if (!destination) {
        say(
          [
            "Wähle bitte zuerst den Server, zu dem wir gehen sollen.",
            "Choose the server we should visit first.",
          ],
          false,
          6500,
        );
        return false;
      }
      const controller = new AbortController(),
        signal = controller.signal;
      guideSession.current = controller;
      setGuiding(true);
      setChatOpen(false);
      setMenuOpen(false);
      setHeld(false);
      setBubble(null);
      if (closeTimer.current) clearTimeout(closeTimer.current);
      document.body.setAttribute("data-cloudy-guiding", "true");
      cancelFlight.current?.();
      runAction("idle");
      const marked = new Set<HTMLElement>();
      let expandedDesktop = false,
        openedPanel: string | null = null,
        manualNavigationInput = false;
      let activeDestination = destination;
      const deadline = setTimeout(() => controller.abort("timeout"), 60000);
      const cancelGuideFlight = () => {
        if (guideSession.current === controller) cancelFlight.current?.();
      };
      signal.addEventListener("abort", cancelGuideFlight, { once: true });
      const stopOnInput = (event: Event) => {
        if (!event.isTrusted) return;
        if (
          event.target instanceof Element &&
          event.target.closest(
            "#cloudtix-workspace-navigation, #cloudtix-admin-navigation, #public-navigation-drawer",
          )
        )
          manualNavigationInput = true;
        if (
          event instanceof KeyboardEvent &&
          (event.key === "Escape" ||
            (event.target instanceof Element &&
              !event.target.closest("[data-cloudy-layer]") &&
              !["Shift", "Control", "Alt", "Meta"].includes(event.key)))
        )
          controller.abort("cancelled");
        if (
          event.type === "pointerdown" &&
          event.target instanceof Element &&
          !event.target.closest("[data-cloudy-layer]")
        )
          controller.abort("cancelled");
      };
      document.addEventListener("pointerdown", stopOnInput, true);
      document.addEventListener("keydown", stopOnInput, true);
      const flyTo = async (control: HTMLElement) => {
        control.scrollIntoView({
          block: "nearest",
          inline: "nearest",
          behavior: reduced ? "auto" : "smooth",
        });
        await guideWait(reduced ? 100 : 350, signal);
        const box = guideVisible(control);
        if (!box || !control.isConnected || cloudBlocked(true))
          throw new Error("Unavailable control");
        control.classList.add("cloudy-guide-target");
        marked.add(control);
        const from = { ...position.current },
          target = guidePoint(box);
        const mid = {
          x: (from.x + target.x) / 2,
          y: Math.max(
            cloudyViewport().top + 8,
            Math.min(from.y, target.y) - 22,
          ),
        };
        const arrived = await travel([from, mid, target], 1400, false);
        if (!arrived || signal.aborted)
          throw new DOMException("Stopped", "AbortError");
        await guideWait(160, signal);
        if (
          !guideVisible(control) ||
          !control.isConnected ||
          cloudBlocked(true)
        )
          throw new Error("Changed control");
        const current = resolveCloudyDestination(
          activeDestination.id,
          window.location.pathname,
          guild,
        );
        if (!current || current.href !== activeDestination.href)
          throw new Error("Changed destination");
        const destinationControl = guideControl(activeDestination);
        if (
          guideAllowedControl(control, activeDestination)
            ? destinationControl !== control
            : guideDisclosure(destinationControl, activeDestination) !== control
        )
          throw new Error("Unsupported control");
        const rect = control.getBoundingClientRect();
        setGuideClick({
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
        });
        control.focus({ preventScroll: true });
        control.click();
        await guideWait(300, signal);
        setGuideClick(null);
        control.classList.remove("cloudy-guide-target");
      };
      try {
        await guideWait(200, signal);
        const hops: CloudyDestination[] = [];
        const wantedGuild = destination.href.match(
          /^\/dashboard\/guild\/(\d{17,20})(?:\/|$)/,
        )?.[1];
        const currentGuild = window.location.pathname.match(
          /^\/dashboard\/guild\/(\d{17,20})(?:\/|$)/,
        )?.[1];
        if (wantedGuild && wantedGuild !== currentGuild) {
          const picker = resolveCloudyDestination(
            "guilds",
            window.location.pathname,
          );
          const server =
            guild &&
            resolveCloudyDestination(
              `guild:${guild.id}`,
              window.location.pathname,
              guild,
            );
          if (picker && !guideAtDestination(picker)) hops.push(picker);
          if (server && server.href !== destination.href) hops.push(server);
        }
        if (
          destination.href.startsWith("/dashboard/admin#") &&
          window.location.pathname !== "/dashboard/admin"
        ) {
          const admin = resolveCloudyDestination(
            "admin",
            window.location.pathname,
          );
          if (admin) hops.push(admin);
        }
        hops.push(destination);
        for (const hop of hops) {
          const adminTab = CLOUDY_ADMIN_NAVIGATION_TABS.find(
            (entry) => entry.id === hop.id,
          );
          if (
            adminTab &&
            !Array.from(
              document.querySelectorAll<HTMLElement>(
                "#cloudtix-admin-navigation [data-cloudy-nav-tabs]",
              ),
            ).some((group) =>
              cloudyNavigationMetadata(group, "data-cloudy-nav-tabs").includes(
                adminTab.tab,
              ),
            )
          )
            throw new Error("Unavailable admin tab");
          activeDestination = hop;
          if (guideAtDestination(hop)) continue;
          setGuideRoute(hop);
          await guideWait(180, signal);
          let clicked = false;
          for (let step = 0; step < 8; step++) {
            const target = guideControl(hop),
              disclosure = guideDisclosure(target, hop);
            if (disclosure) {
              const panelId = disclosure.getAttribute("aria-controls");
              if (
                panelId &&
                [
                  "cloudtix-workspace-navigation",
                  "cloudtix-admin-navigation",
                  "public-navigation-drawer",
                ].includes(panelId)
              )
                openedPanel = panelId;
              if (disclosure.hasAttribute("data-cloudy-nav-expand"))
                expandedDesktop = true;
              await flyTo(disclosure);
              await guideWait(350, signal);
              continue;
            }
            if (!target) throw new Error("Missing destination control");
            if (guideControl(hop) !== target)
              throw new Error("Changed navigation");
            await flyTo(target);
            clicked = true;
            break;
          }
          if (!clicked) throw new Error("Navigation not reachable");
          for (let tick = 0; tick < 45 && !guideAtDestination(hop); tick++)
            await guideWait(200, signal);
          if (!guideAtDestination(hop))
            throw new Error("Navigation not completed");
          await guideWait(500, signal);
          if (cloudBlocked(true)) throw new Error("Page unavailable");
        }
        world.current = measureWorld();
        const safe =
          world.current.perches[0]?.point ||
          fallbackPoint(world.current.restObstacles);
        if (safe) {
          const arrived = await travel([position.current, safe], 1000, false);
          if (!arrived || signal.aborted)
            throw new DOMException("Stopped", "AbortError");
          settle(null, position.current);
        }
        celebrate();
        runAction("proud", 1800);
        say(
          [
            `Hier ist ${destination.title[0]}.`,
            `Here's ${destination.title[1]}.`,
          ],
          false,
          5200,
        );
        return true;
      } catch {
        if (!["unmount", "cancelled", "interrupted"].includes(signal.reason))
          say(
            [
              "Ich konnte den Bereich gerade nicht öffnen. Prüfe deinen Zugriff und versuche es erneut.",
              "I couldn't open this area. Check your access and try again.",
            ],
            false,
            6500,
          );
        return false;
      } finally {
        clearTimeout(deadline);
        signal.removeEventListener("abort", cancelGuideFlight);
        document.removeEventListener("pointerdown", stopOnInput, true);
        document.removeEventListener("keydown", stopOnInput, true);
        marked.forEach((control) =>
          control.classList.remove("cloudy-guide-target"),
        );
        if (
          signal.reason !== "unmount" &&
          signal.aborted &&
          !manualNavigationInput &&
          openedPanel
        )
          document
            .getElementById(openedPanel)
            ?.querySelector<HTMLButtonElement>("[data-cloudy-nav-close]")
            ?.click();
        if (
          signal.reason !== "unmount" &&
          expandedDesktop &&
          !manualNavigationInput
        )
          document
            .querySelector<HTMLButtonElement>(
              '#cloudtix-workspace-navigation button[data-cloudy-nav-expand][aria-expanded="true"]',
            )
            ?.click();
        if (guideSession.current === controller) {
          guideSession.current = null;
          document.body.removeAttribute("data-cloudy-guiding");
          cancelFlight.current?.();
          if (signal.reason !== "unmount") {
            setGuideClick(null);
            setGuideRoute(null);
            setGuiding(false);
            setPoint({ ...position.current });
          }
        }
      }
    },
    [tour, paused, reduced, travel, settle, celebrate, runAction, say],
  );

  const showHelp = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    const help = helpForPage(navigationKey);
    setBubble({ kind: "help", text: [help.text[0], help.text[1]], sad: false });
    helpCleanup.current();
    helpCleanup.current = showCloudyPageHint();
    closeTimer.current = setTimeout(() => setBubble(null), 18000);
  };
  const hideCloudy = async () => {
    try {
      await cloudy.setEnabled(false);
    } catch {
      toast.info(
        en
          ? "Cloudy is hidden on this device. Your choice will sync when the connection returns."
          : "Cloudy ist auf diesem Gerät ausgeblendet. Deine Auswahl wird bei erneuter Verbindung synchronisiert.",
      );
    }
  };
  useEffect(() => {
    const sync = () => {
      const hour = new Date().getHours();
      setEvening(hour >= 20 || hour < 7);
    };
    sync();
    const timer = setInterval(sync, 60000);
    document.addEventListener("visibilitychange", sync);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);
  useEffect(() => {
    const key = `cloudtix.cloudy.lastVisit.${userId || "guest"}`;
    try {
      const previous = Number(localStorage.getItem(key));
      returningPending.current =
        previous > 0 && Date.now() - previous > 10 * 60000;
    } catch {}
    const seen = () => {
      if (!document.hidden) {
        try {
          localStorage.setItem(key, String(Date.now()));
        } catch {}
      }
    };
    seen();
    const visit = setInterval(seen, 30000);
    return () => clearInterval(visit);
  }, [userId]);
  useEffect(() => {
    const greeting = setInterval(() => {
      if (
        !returningPending.current ||
        homeVisit.current ||
        guiding ||
        tour ||
        tourPending ||
        paused ||
        chatOpen ||
        menuOpen ||
        bubble ||
        !visibleRef.current
      )
        return;
      returningPending.current = false;
      runAction("waving");
      say(
        [
          "Willkommen zurück! Schön, dass du wieder da bist. Brauchst du Hilfe?",
          "Welcome back! Good to see you again. Need a little help?",
        ],
        false,
        5000,
      );
    }, 500);
    return () => clearInterval(greeting);
  }, [
    tour,
    tourPending,
    paused,
    chatOpen,
    menuOpen,
    guiding,
    bubble,
    runAction,
    say,
  ]);
  useEffect(() => {
    if (tour || paused) {
      setCloudyAvoidance([]);
      return;
    }
    let hoverTimer: ReturnType<typeof setTimeout> | null = null;
    let touchTimer: ReturnType<typeof setTimeout> | null = null;
    let hover: Box[] = [],
      touch: Box[] = [],
      selected: Box[] = [];
    let hovered: Element | null = null;
    const expand = (rect: DOMRect, margin = 18): Box => ({
      left: rect.left - margin,
      top: rect.top - margin,
      right: rect.right + margin,
      bottom: rect.bottom + margin,
    });
    const update = () => setCloudyAvoidance([...selected, ...touch, ...hover]);
    const mouse = (event: PointerEvent) => {
      if (event.pointerType === "touch" || !(event.target instanceof Element))
        return;
      const target = event.target.closest(
        "p, h1, h2, h3, h4, label, li, td, span",
      );
      if (target === hovered) return;
      hovered = target;
      if (hoverTimer) clearTimeout(hoverTimer);
      if (hover.length) {
        hover = [];
        update();
      }
      if (
        !target ||
        target.closest("[data-cloudy-layer], button, a, nav, header") ||
        !target.textContent?.trim()
      )
        return;
      hoverTimer = setTimeout(() => {
        const rect = visibleBox(target as HTMLElement);
        if (rect && rect.width < innerWidth * 0.95) {
          hover = [expand(rect)];
          update();
        }
      }, 900);
    };
    const finger = (event: PointerEvent) => {
      if (
        event.pointerType !== "touch" ||
        (event.target instanceof Element &&
          event.target.closest("[data-cloudy-layer]"))
      )
        return;
      if (touchTimer) clearTimeout(touchTimer);
      touch = [
        {
          left: event.clientX - 48,
          top: event.clientY - 48,
          right: event.clientX + 48,
          bottom: event.clientY + 48,
        },
      ];
      update();
      touchTimer = setTimeout(() => {
        touch = [];
        update();
      }, 1800);
    };
    const selection = () => {
      selected = [];
      const value = document.getSelection();
      if (
        value &&
        !value.isCollapsed &&
        !value.anchorNode?.parentElement?.closest("[data-cloudy-layer]")
      ) {
        for (let i = 0; i < Math.min(value.rangeCount, 3); i++)
          selected.push(
            ...Array.from(value.getRangeAt(i).getClientRects())
              .slice(0, 12)
              .map((rect) => expand(rect, 12)),
          );
      }
      update();
    };
    const leave = () => {
      hovered = null;
      if (hoverTimer) clearTimeout(hoverTimer);
      if (hover.length) {
        hover = [];
        update();
      }
    };
    window.addEventListener("pointermove", mouse, { passive: true });
    window.addEventListener("pointerdown", finger, { passive: true });
    document.addEventListener("selectionchange", selection);
    document.documentElement.addEventListener("pointerleave", leave);
    selection();
    return () => {
      if (hoverTimer) clearTimeout(hoverTimer);
      if (touchTimer) clearTimeout(touchTimer);
      window.removeEventListener("pointermove", mouse);
      window.removeEventListener("pointerdown", finger);
      document.removeEventListener("selectionchange", selection);
      document.documentElement.removeEventListener("pointerleave", leave);
      setCloudyAvoidance([]);
    };
  }, [tour, paused]);
  useEffect(() => {
    const failed = (event: Event) => {
      if (
        tour ||
        paused ||
        chatOpen ||
        menuOpen ||
        guiding ||
        !visibleRef.current
      )
        return;
      const reason = (event as CustomEvent<CloudySettingsFailedDetail>).detail
        ?.reason;
      const hints: Record<
        CloudySettingsFailedDetail["reason"],
        [string, string]
      > = {
        permission: [
          "Nicht gespeichert. Prüfe deine Anmeldung und deine Rechte für diesen Bereich.",
          "Not saved. Check your sign-in and access to this area.",
        ],
        invalid: [
          "Nicht gespeichert. Prüfe die markierten Eingaben und speichere anschließend erneut.",
          "Not saved. Check the highlighted fields, then save again.",
        ],
        conflict: [
          "Nicht gespeichert. Die Daten haben sich geändert. Lade den Bereich neu und prüfe deine Auswahl.",
          "Not saved. The data has changed. Reload this area and review your choices.",
        ],
        rate: [
          "Nicht gespeichert. Bitte warte kurz und versuche es dann erneut.",
          "Not saved. Please wait a moment, then try again.",
        ],
        network: [
          "Das Speichern konnte nicht bestätigt werden. Prüfe deine Verbindung und den aktuellen Stand, bevor du erneut speicherst.",
          "Saving could not be confirmed. Check your connection and the current state before saving again.",
        ],
        unavailable: [
          "Das Speichern konnte nicht bestätigt werden. Prüfe den aktuellen Stand und versuche es später erneut oder frage den Support.",
          "Saving could not be confirmed. Check the current state and try later, or ask support.",
        ],
      };
      if (!reason || !hints[reason]) return;
      if (closeTimer.current) clearTimeout(closeTimer.current);
      setBubble({ kind: "error", text: hints[reason], sad: true });
      runAction("sad", 2400);
      closeTimer.current = setTimeout(() => setBubble(null), 9000);
    };
    window.addEventListener(CLOUDY_SETTINGS_FAILED_EVENT, failed);
    return () =>
      window.removeEventListener(CLOUDY_SETTINGS_FAILED_EVENT, failed);
  }, [tour, paused, chatOpen, menuOpen, guiding, runAction]);
  useEffect(() => () => helpCleanup.current(), []);

  // Local, documented tips: no unsolicited provider requests or form reads.
  useEffect(() => {
    const hint = () => {
      const now = performance.now();
      if (
        tipCount.current >= 3 ||
        now - lastTip.current < tipDelay.current ||
        tour ||
        tourPending ||
        paused ||
        menuOpen ||
        chatOpen ||
        bubble ||
        held ||
        storm ||
        !visibleRef.current ||
        document.hidden ||
        cloudBlocked() ||
        movingRef.current ||
        actionRef.current !== "idle" ||
        now - lastActivity.current < 4500 ||
        window.getSelection()?.toString() ||
        document.activeElement?.closest(
          'input, textarea, select, [contenteditable="true"], [role="textbox"]',
        )
      )
        return;
      const area = helpForPage(navigationKey);
      const lines =
        CLOUDY_TIPS[area.id] ||
        (area.id !== "other"
          ? [
              [
                `Kleiner Tipp zu ${area.title[0]}: ${area.text[0].split(/(?<=[.!?])\s/)[0]}`,
                `A little tip about ${area.title[1]}: ${area.text[1].split(/(?<=[.!?])\s/)[0]}`,
              ] as const,
            ]
          : []);
      const available = lines.filter((line) => !seenTips.current.has(line[0]));
      if (!available.length) return;
      const text = voice.current(`tip-${area.id}`, available);
      seenTips.current.add(text[0]);
      tipCount.current++;
      lastTip.current = now;
      tipDelay.current = 180000 + Math.random() * 120000;
      runAction("curious", 1800);
      say(text, false, 8000);
    };
    const timer = setInterval(hint, 5000);
    return () => clearInterval(timer);
  }, [
    navigationKey,
    tour,
    tourPending,
    paused,
    menuOpen,
    chatOpen,
    bubble,
    held,
    storm,
    runAction,
    say,
  ]);

  const registerPetClick = () => {
    const now = performance.now();
    if (tour || paused || guideSession.current || now < stormUntil.current)
      return;
    petClicks.current = [
      ...petClicks.current.filter((at) => now - at < 4000),
      now,
    ];
    if (petClicks.current.length < 7) return;
    petClicks.current = [];
    stormUntil.current = now + 20000;
    setStorm(true);
    setHappy(false);
    setHeartsActive(false);
    if (happyTimer.current) clearTimeout(happyTimer.current);
    if (heartTimer.current) clearTimeout(heartTimer.current);
    if (actionTimer.current) clearTimeout(actionTimer.current);
    actionRef.current = "idle";
    setAction("idle");
    if (stormTimer.current) clearTimeout(stormTimer.current);
    stormTimer.current = setTimeout(() => {
      stormTimer.current = null;
      stormUntil.current = 0;
      petClicks.current = [];
      setStorm(false);
    }, 20000);
  };
  const closeMenu = () => {
    setMenuOpen(false);
    setBubble(null);
    setHeld(false);
  };
  const pat = () => {
    if (tour || paused) return;
    if (guideSession.current) {
      guideSession.current.abort("cancelled");
      return;
    }
    if (task) return;
    if (chatOpen) {
      closeChat();
      return;
    }
    lastActivity.current = performance.now();
    if (closeTimer.current) clearTimeout(closeTimer.current);
    const greeting = !introduced.current;
    if (greeting) {
      introduced.current = true;
      runAction("curious");
      setBubble("hello");
    } else {
      if (!["backflip", "orbit"].includes(actionRef.current))
        runAction("proud", 2000);
      celebrate();
      setBubble({
        kind: "feedback",
        text: voice.current("pat", CLOUDY_PAT_LINES),
        sad: false,
      });
    }
    setMenuOpen(true);
  };
  const finish = async (complete = false) => {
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
    world.current = nextWorld;
    const destination = nextWorld.perches[0];
    const target = destination?.point || fallbackPoint(nextWorld.restObstacles);
    if (target) {
      const arrived = await travel([position.current, target], 900);
      if (arrived) settle(destination || null, target);
    }
    if (!finishing.current) return;
    introduced.current = true;
    if (complete) {
      celebrate();
      finishTour();
    } else pauseTour();
  };
  const next = () => {
    if (step === steps.length - 1) void finish(true);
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
  const seat = perched && !tour ? landing.current?.element : null;
  const seated = Boolean(seat?.hasAttribute(CLOUDY_SEAT));
  const quiet = !bubble && !menuOpen && !chatOpen && !task && !storm;
  // The page may show its own words next to the seat while Cloudy says nothing.
  useEffect(() => {
    if (!seated || !seat || !quiet) return;
    seat.setAttribute("data-seated", "true");
    return () => seat.removeAttribute("data-seated");
  }, [seated, seat, quiet]);
  const bedtime = useDayPhase() === "night" && seated;
  const asleep = bedtime && quiet && action === "idle" && !happy && !held;
  return createPortal(
    <div
      data-cloudy-layer
      data-home-desktop-motion={desktopHomeMotion ? "true" : undefined}
      data-no-translate
      className={`cloudy-layer ${guiding ? "is-guiding" : ""} ${compact ? "is-compact" : ""} ${tour ? "is-touring" : ""} ${paused ? "is-paused" : ""} ${reduced ? "is-reduced" : ""}`}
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
        data-storm={storm ? "true" : "false"}
        data-seated={seated || undefined}
        data-asleep={asleep || undefined}
        data-home-play={homePlay?.phase === "play" ? homePlay.play : undefined}
        type="button"
        className={`cloudy-pet ${present || tour ? "is-present" : ""} ${moving ? "is-flying" : ""} ${perched && !tour ? "is-perched" : ""} ${happy && !storm ? "is-happy" : ""} ${arriving && !tour ? "is-arriving" : ""} ${action === "idle" ? "" : `is-${action === "backflip" ? "backflipping" : action === "orbit" ? "orbiting" : action}`}`}
        style={
          {
            left: point.x,
            top: point.y,
            width: CLOUDY_WIDTH,
            height: CLOUDY_HEIGHT,
            "--cloudy-scale": scale,
          } as React.CSSProperties
        }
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
          compact
            ? en
              ? "Cloudy · tap to pet, double-tap for a trick"
              : "Cloudy · tippen zum Streicheln, doppelt tippen für einen Trick"
            : en
              ? "Cloudy · click to pet, double-click for a trick, K for a backflip"
              : "Cloudy · Klick zum Streicheln, Doppelklick für einen Trick, K für einen Rückwärtssalto"
        }
        onClick={(event) => {
          if (performance.now() - touchHandledAt.current < 700) return;
          registerPetClick();
          if (event.detail < 2) pat();
        }}
        onDoubleClick={() => {
          if (performance.now() - touchHandledAt.current < 700) return;
          void runTrick(true, true);
        }}
        onPointerDown={(event) => {
          if (event.pointerType !== "touch" || touchGesture.current) return;
          touchGesture.current = {
            id: event.pointerId,
            x: event.clientX,
            y: event.clientY,
          };
          event.currentTarget.setPointerCapture(event.pointerId);
          setHeld(true);
        }}
        onPointerUp={(event) => {
          const gesture = touchGesture.current;
          if (
            event.pointerType !== "touch" ||
            !gesture ||
            gesture.id !== event.pointerId
          )
            return;
          touchGesture.current = null;
          if (event.currentTarget.hasPointerCapture(event.pointerId))
            event.currentTarget.releasePointerCapture(event.pointerId);
          setHeld(false);
          const now = performance.now();
          touchHandledAt.current = now;
          if (
            Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) >
            12
          ) {
            lastTouchTap.current = -Infinity;
            return;
          }
          registerPetClick();
          if (now - lastTouchTap.current < 330) {
            lastTouchTap.current = -Infinity;
            void runTrick(true, true);
          } else {
            lastTouchTap.current = now;
            pat();
          }
        }}
        onPointerCancel={(event) => {
          if (touchGesture.current?.id !== event.pointerId) return;
          touchGesture.current = null;
          touchHandledAt.current = performance.now();
          lastTouchTap.current = -Infinity;
          setHeld(false);
        }}
        onKeyDown={(event) => {
          if (
            event.key.toLowerCase() === "t" ||
            (event.key === "Enter" && event.shiftKey)
          ) {
            event.preventDefault();
            void runTrick(true, true);
          }
        }}
        onPointerEnter={(event) => {
          if (event.pointerType !== "touch") holdBriefly();
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === "touch") return;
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
          if (!compact && pet.current?.matches(":hover")) holdBriefly();
          else setHeld(false);
        }}
      >
        <span className="cloudy-perch-shadow" />
        <span className="cloudy-size">
          <span className="cloudy-trail" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span className="cloudy-float theme-filter-reset">
            <span className="cloudy-body">
              <CloudyFace
                happy={happy && !storm}
                action={asleep ? "asleep" : action}
                accessories={
                  bedtime
                    ? { ...cloudy.accessories, hat: "none" }
                    : cloudy.accessories
                }
                evening={evening || bedtime}
                storm={storm}
              />
            </span>
            {heartsActive && !storm && (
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
        </span>
      </button>
      {(bubble || tour || menuOpen) && (
        <div
          ref={speechRef}
          className={`cloudy-speech ${menuOpen ? "is-menu" : ""} ${tour ? "is-tour" : ""} ${!menuOpen && !tour && typeof bubble === "object" && bubble ? `is-feedback ${bubble.sad ? "is-sad" : ""}` : ""}`}
          data-side={speech.current.side}
          style={
            {
              left: speech.current.x,
              top: speech.current.y,
              "--cloudy-tail": `${speech.current.tail}px`,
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
              <div className="cloudy-tour-content">
                <div className="cloudy-speech-heading">
                  <span className="cloudy-eyebrow">
                    Cloudy ·{" "}
                    {en ? "Your little guide" : "Dein kleiner Begleiter"}
                  </span>
                  <button
                    className="cloudy-close"
                    aria-label={
                      en ? "Pause introduction" : "Einführung pausieren"
                    }
                    onClick={() => void finish()}
                    disabled={leaving}
                  >
                    <X size={16} />
                  </button>
                </div>
                <span className="cloudy-tour-step-label">
                  {en ? "Quick tour" : "Dein Dashboard"} · {step + 1} /{" "}
                  {steps.length}
                </span>
                <h2 id="cloudy-tour-title">
                  {activeStep.title[languageIndex]}
                </h2>
                <p id="cloudy-tour-description">
                  {activeStep.text[languageIndex]}
                </p>
                {activeStep.id === "welcome" && (
                  <ul className="cloudy-tour-feature-list">
                    <li>
                      {en
                        ? "Find your server and its modules"
                        : "Deinen Server und seine Module finden"}
                    </li>
                    <li>
                      {en
                        ? "Discover settings, protection and support"
                        : "Einstellungen, Schutz und Support entdecken"}
                    </li>
                    <li>
                      {en
                        ? "Meet your little cloud companion"
                        : "Deine kleine Begleitwolke kennenlernen"}
                    </li>
                  </ul>
                )}
                <div
                  className="cloudy-tour-progress"
                  aria-label={
                    en
                      ? `Step ${step + 1} of ${steps.length}`
                      : `Schritt ${step + 1} von ${steps.length}`
                  }
                >
                  {steps.map((item, index) => (
                    <button
                      type="button"
                      key={item.id}
                      className={index <= step ? "is-complete" : ""}
                      aria-label={`${en ? "Go to step" : "Zu Schritt"} ${index + 1}: ${item.title[languageIndex]}`}
                      aria-current={index === step ? "step" : undefined}
                      disabled={leaving}
                      onClick={() => {
                        setStep(index);
                        nextButton.current?.focus();
                      }}
                    />
                  ))}
                  <span>
                    {step + 1}/{steps.length}
                  </span>
                </div>
                <p className="cloudy-tour-hint">
                  {compact
                    ? en
                      ? "Tap Next, Back or a step dot. You can replay this tour from Cloudy's bubble."
                      : "Tippe auf Weiter, Zurück oder einen Schrittpunkt. Über Cloudys Sprechblase kannst du die Einführung erneut öffnen."
                    : en
                      ? "Use ← / → to move through the tour. Escape closes it. You can replay it from Cloudy's bubble."
                      : "Mit ← / → wechselst du die Schritte. Escape beendet die Einführung. Über Cloudys Sprechblase kannst du sie erneut öffnen."}
                </p>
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
                    onClick={() => void finish()}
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
          ) : menuOpen ? (
            <CloudyMenu
              text={
                typeof bubble === "object" && bubble
                  ? bubble.text[languageIndex]
                  : en
                    ? "Hi, I'm Cloudy, your virtual cloud companion. Pick what you'd like to do together."
                    : "Hey, ich bin Cloudy, dein virtueller Wolkenbegleiter. Such dir aus, was wir zusammen machen."
              }
              storm={storm}
              onClose={closeMenu}
              onChat={() => {
                closeMenu();
                setChatOpen(true);
              }}
              onHelp={() => {
                closeMenu();
                showHelp();
              }}
              onTrick={(trick) => {
                closeMenu();
                performTrick(trick);
              }}
              onHide={() => void hideCloudy()}
            />
          ) : (
            <div
              onPointerEnter={(event) => {
                if (event.pointerType === "touch") return;
                setHeld(true);
                if (closeTimer.current) clearTimeout(closeTimer.current);
              }}
              onPointerLeave={(event) => {
                if (event.pointerType === "touch") return;
                setHeld(false);
                closeTimer.current = setTimeout(() => setBubble(null), 1600);
              }}
            >
              <div className="cloudy-speech-heading">
                <span className="cloudy-eyebrow">
                  Cloudy
                </span>
                <button
                  className="cloudy-close"
                  aria-label={
                    en ? "Close speech bubble" : "Sprechblase schließen"
                  }
                  onClick={closeMenu}
                >
                  <X size={16} />
                </button>
              </div>
              <p aria-live="polite">
                {typeof bubble === "object" && bubble
                  ? bubble.text[languageIndex]
                  : en
                    ? "Hi! Want to chat or need a hand?"
                    : "Hey! Magst du plaudern oder brauchst du Hilfe?"}
              </p>
              <div className="cloudy-help-actions">
                <button
                  type="button"
                  className="cloudy-button"
                  onClick={() => {
                    if (closeTimer.current) clearTimeout(closeTimer.current);
                    setMenuOpen(true);
                  }}
                >
                  <MessageCircle size={14} />
                  {en ? "Open Cloudy" : "Cloudy öffnen"}
                </button>
                {typeof bubble === "object" &&
                  bubble &&
                  (bubble.kind === "help" || bubble.kind === "error") && (
                    <>
                      <button
                        type="button"
                        className="cloudy-button"
                        onClick={() => {
                          helpCleanup.current();
                          helpCleanup.current = showCloudyPageHint();
                        }}
                      >
                        <HelpCircle size={14} />
                        {en ? "Show this area" : "Bereich zeigen"}
                      </button>
                      {cloudyDestinations(pathname)
                        .filter((item) => item.id === "support")
                        .map((item) => (
                          <a
                            key={item.id}
                            className="cloudy-button"
                            href={item.href}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {item.title[languageIndex]} ↗
                          </a>
                        ))}
                    </>
                  )}
              </div>
            </div>
          )}
        </div>
      )}
      {guiding && (
        <div className="cloudy-guide-status" role="status">
          <span>
            {en ? "Cloudy is showing the way…" : "Cloudy zeigt dir den Weg…"}
          </span>
          {guideRoute && (
            <Link data-cloudy-guide-link href={guideRoute.href}>
              {guideRoute.title[languageIndex]}
            </Link>
          )}
          <button
            type="button"
            onClick={() => guideSession.current?.abort("cancelled")}
            aria-label={en ? "Stop guidance" : "Begleitung stoppen"}
          >
            <X size={16} />
          </button>
        </div>
      )}
      {guideClick && (
        <span
          className="cloudy-guide-click"
          aria-hidden="true"
          style={{ left: guideClick.x, top: guideClick.y }}
        />
      )}
      {task && !tour && (
        <CloudyTask
          key={task.id}
          intent={task.intent}
          onNavigate={startGuidedNavigation}
          onRect={parkAtChat}
          onClose={() => {
            guideSession.current?.abort("cancelled");
            setTask(null);
            setChatOpen(true);
          }}
          onComplete={() => {
            setTask(null);
            celebrate();
            runAction("proud", 2000);
            // The explicitly labelled Done action refreshes server-rendered
            // configuration as well as forms with their own client state.
            if (task.intent.kind === "configure") window.location.reload();
          }}
        />
      )}
      {chatOpen && !tour && (
        <CloudyChat
          onClose={closeChat}
          onThinking={chatThinking}
          onExpression={chatExpression}
          onRect={parkAtChat}
          onNavigate={(id) => void startGuidedNavigation(id)}
          onIntent={(intent) => {
            setChatOpen(false);
            setMenuOpen(false);
            setTask({ id: crypto.randomUUID(), intent });
          }}
        />
      )}
    </div>,
    portalHost,
  );
}
