import { CLOUDY_DEFAULT_LOOK } from "./cloudy-accessories";
/** Geometry shared by Cloudy's motion and its accessible dashboard tour. */
export const CLOUDY_INTRO_VERSION = 1;
export const CLOUDY_WIDTH = 96;
export const CLOUDY_HEIGHT = 72;
export const CLOUDY_GAP = 10;
export const CLOUDY_MARGIN = 18;
export const CLOUDY_SUPPORTED_QUERY = "(min-width: 240px)";
export const CLOUDY_COMPACT_QUERY = "(max-width: 767px), (pointer: coarse)";
const FULL_SIZE = {
  width: CLOUDY_WIDTH,
  height: CLOUDY_HEIGHT,
  scale: 1,
  compact: false,
};
const COMPACT_SIZE = { width: 72, height: 54, scale: 0.75, compact: true };
let compactMedia: MediaQueryList | null = null;
let safeInsets = { left: 0, top: 0, right: 0, bottom: 0 };
export function cloudyDimensions() {
  if (typeof window === "undefined") return FULL_SIZE;
  compactMedia ||= window.matchMedia(CLOUDY_COMPACT_QUERY);
  return compactMedia.matches ? COMPACT_SIZE : FULL_SIZE;
}
export function cloudyViewport() {
  const visual = window.visualViewport;
  const left = (visual?.offsetLeft || 0) + safeInsets.left,
    top = (visual?.offsetTop || 0) + safeInsets.top;
  const width = Math.max(
      1,
      (visual?.width || innerWidth) - safeInsets.left - safeInsets.right,
    ),
    height = Math.max(
      1,
      (visual?.height || innerHeight) - safeInsets.top - safeInsets.bottom,
    );
  return {
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
  };
}
export type CloudyAccessories = import("./cloudy-accessories").CloudyLook;
export type CloudySettings = {
  enabled: boolean;
  movement_ms: number;
  intro_version: number;
  accessories: CloudyAccessories;
  /** False while the account still has the untouched default. */
  look_chosen?: boolean;
  intro_step: string | null;
  intro_page: string | null;
};
export type CloudyPreferencesPatch = Partial<
  Pick<CloudySettings, "enabled" | "movement_ms" | "accessories" | "intro_step" | "intro_page">
> & { complete_intro?: boolean };
export const CLOUDY_DEFAULTS: CloudySettings = {
  enabled: true,
  movement_ms: 225,
  intro_version: 0,
  accessories: CLOUDY_DEFAULT_LOOK,
  intro_step: null,
  intro_page: null,
};
export function normalizeCloudyMovement(value: unknown): number {
  return typeof value === "number" && Number.isInteger(value) && value >= 50 && value <= 1000 ? value : 225;
}
/** Milliseconds per 100 pixels; keep the existing flight shape and timing caps. */
export function cloudyMovementDuration(duration: number, movementMs: number): number {
  return duration * normalizeCloudyMovement(movementMs) / 225;
}
export type Point = { x: number; y: number };
export type Box = { left: number; top: number; right: number; bottom: number };
export const CLOUDY_AVOIDANCE_EVENT = "cloudtix:cloudy-avoidance";
let temporaryAvoidance: Box[] = [];
export function setCloudyAvoidance(boxes: Box[]) {
  const next = boxes.slice(0, 16);
  if (
    next.length === temporaryAvoidance.length &&
    next.every(
      (box, i) =>
        box.left === temporaryAvoidance[i].left &&
        box.top === temporaryAvoidance[i].top &&
        box.right === temporaryAvoidance[i].right &&
        box.bottom === temporaryAvoidance[i].bottom,
    )
  )
    return;
  temporaryAvoidance = next;
  window.dispatchEvent(new Event(CLOUDY_AVOIDANCE_EVENT));
}
export type Perch = {
  element: HTMLElement;
  fraction: number;
  point: Point;
};
const CANDIDATES =
  '[data-cloudy-perch], article, main section, [class*="rounded-2xl"], [class*="rounded-3xl"], [class*="Card"], [class*="card"], .cloudtix-workspace-stat, .cloudtix-workspace-home-servers, .cloudtix-workspace-shortcuts';
export const cloudBlocked = (guidedNavigation = false) =>
  Array.from(
    document.querySelectorAll(
      'dialog[open], [aria-modal="true"], [data-cloudy-blocking="true"], [data-dashboard-surface="true"]',
    ),
  ).some(
    (element) =>
      element instanceof HTMLElement &&
      !element.closest("[data-cloudy-layer]") &&
      !(
        guidedNavigation &&
        element.matches(
          "#cloudtix-workspace-navigation, #cloudtix-admin-navigation, #public-navigation-drawer",
        )
      ) &&
      Boolean(visibleBox(element)),
  );
export function visibleBox(element: HTMLElement): DOMRect | null {
  const rect = element.getBoundingClientRect();
  if (
    rect.width <= 0 ||
    rect.height <= 0 ||
    rect.right <= 0 ||
    rect.bottom <= 0 ||
    rect.left >= innerWidth ||
    rect.top >= innerHeight
  )
    return null;
  const style = getComputedStyle(element);
  return style.visibility !== "hidden" &&
    style.display !== "none" &&
    style.opacity !== "0"
    ? rect
    : null;
}
/** A place a page keeps free for Cloudy. While visible it comes before any card. */
export const CLOUDY_SEAT = "data-cloudy-seat";
function surface(element: HTMLElement): boolean {
  if (element.hasAttribute(CLOUDY_SEAT)) return Boolean(visibleBox(element));
  // The surface around a seat must not count as an obstacle for landing on it.
  if (element.querySelector(`[${CLOUDY_SEAT}]`)) return false;
  if (
    element.closest(
      '[data-cloudy-layer], dialog, [role="dialog"], [role="menu"], header, nav, button, [data-dashboard-surface]',
    )
  )
    return false;
  const rect = visibleBox(element);
  if (
    !rect ||
    rect.width < 140 ||
    rect.height < 54 ||
    (rect.width > innerWidth * 0.95 && rect.height > innerHeight * 0.85)
  )
    return false;
  const style = getComputedStyle(element);
  return (
    element.hasAttribute("data-cloudy-perch") ||
    (parseFloat(style.borderRadius) >= 8 &&
      ((style.backgroundColor !== "rgba(0, 0, 0, 0)" &&
        style.backgroundColor !== "transparent") ||
        parseFloat(style.borderTopWidth) > 0))
  );
}
export function cloudBounds(point: Point): Box {
  const { width: CLOUDY_WIDTH, height: CLOUDY_HEIGHT } = cloudyDimensions();
  return {
    left: point.x - 6,
    top: point.y - 10,
    right: point.x + CLOUDY_WIDTH + 6,
    bottom: point.y + CLOUDY_HEIGHT + 2,
  };
}
function overlaps(a: Box, b: Box): boolean {
  return (
    a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
  );
}
export function safePoint(point: Point, obstacles: Box[]): boolean {
  const bounds = cloudBounds(point);
  const viewport = cloudyViewport();
  return (
    bounds.left >= viewport.left + 8 &&
    bounds.top >= viewport.top + 8 &&
    bounds.right <= viewport.right - 8 &&
    bounds.bottom <= viewport.bottom - 8 &&
    !obstacles.some((box) => overlaps(bounds, box))
  );
}
/** Free-air resting protects controls and visible words; landing also protects cards. */
export function restSafePoint(point: Point, restObstacles: Box[]): boolean {
  return safePoint(point, restObstacles);
}

/** Measure visible text lines only after layout changes, never during flight. */
function restingTextRects(obstacles: Box[]): Box[] {
  const textRects: Box[] = [];
  const seen = new WeakSet<Node>();
  const range = document.createRange();
  const clips = new WeakMap<HTMLElement, Box | null>();
  const textClip = (element: HTMLElement): Box | null => {
    const ancestry: HTMLElement[] = [];
    let current: HTMLElement | null = element;
    let clip: Box | null = {
      left: 0,
      top: 0,
      right: innerWidth,
      bottom: innerHeight,
    };
    // Share ancestor geometry between nested labels/spans. A clipped scroll
    // box must not reserve words which are currently outside its visible area.
    while (current && ancestry.length < 18) {
      if (clips.has(current)) {
        clip = clips.get(current) || null;
        break;
      }
      ancestry.push(current);
      current = current.parentElement;
    }
    for (const ancestor of ancestry.reverse()) {
      if (!clip) {
        clips.set(ancestor, null);
        continue;
      }
      const style = getComputedStyle(ancestor);
      if (style.opacity === "0") {
        clip = null;
        clips.set(ancestor, null);
        continue;
      }
      const clipping = /^(hidden|clip|auto|scroll|overlay)$/;
      const clipX = clipping.test(style.overflowX),
        clipY = clipping.test(style.overflowY);
      if (clipX || clipY) {
        const rect = ancestor.getBoundingClientRect();
        clip = {
          left: clipX ? Math.max(clip.left, rect.left) : clip.left,
          top: clipY ? Math.max(clip.top, rect.top) : clip.top,
          right: clipX ? Math.min(clip.right, rect.right) : clip.right,
          bottom: clipY ? Math.min(clip.bottom, rect.bottom) : clip.bottom,
        };
        if (clip.right <= clip.left || clip.bottom <= clip.top) clip = null;
      }
      clips.set(ancestor, clip);
    }
    return clip;
  };
  let visibleElements = 0,
    measuredNodes = 0;
  const elements = document.querySelectorAll<HTMLElement>(
    'p, h1, h2, h3, h4, h5, h6, label, strong, b, li, legend, figcaption, dt, dd, th, td, span, div, [role="heading"], [data-cloudy-rest-protect], [class~="font-medium"], [class~="font-semibold"]',
  );
  for (const element of Array.from(elements)) {
    if (
      visibleElements >= 500 ||
      measuredNodes >= 750 ||
      textRects.length >= 640
    )
      break;
    if (
      element.closest(
        '[data-cloudy-layer], [aria-hidden="true"], [hidden], svg',
      )
    )
      continue;
    const directNodes =
      element.tagName === "DIV"
        ? Array.from(element.childNodes).filter(
            (node) =>
              node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
          )
        : null;
    if (directNodes && !directNodes.length) continue;
    const rect = visibleBox(element);
    if (!rect) continue;
    // Navigation/controls already reserve this space. Card text must still be
    // measured: the pet may hover over a card's empty foreground, never its words.
    if (
      obstacles.some(
        (box) =>
          rect.left >= box.left &&
          rect.right <= box.right &&
          rect.top >= box.top &&
          rect.bottom <= box.bottom,
      )
    )
      continue;
    let countedElement = false;
    const walker = directNodes
      ? null
      : document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    let directIndex = 0;
    let node: Node | null;
    // Divs commonly wrap the whole page. Only their own text is reserved;
    // descendants are measured separately by their span/label/heading nodes.
    while (
      (node = directNodes
        ? directNodes[directIndex++] || null
        : walker!.nextNode())
    ) {
      if (measuredNodes >= 750 || textRects.length >= 640) break;
      if (seen.has(node) || !node.textContent?.trim()) continue;
      seen.add(node);
      const parent = node.parentElement;
      if (
        !parent ||
        parent.closest('[aria-hidden="true"], [hidden], svg') ||
        !visibleBox(parent)
      )
        continue;
      const clip = textClip(parent);
      if (!clip) continue;
      if (!countedElement) {
        visibleElements++;
        countedElement = true;
      }
      measuredNodes++;
      range.selectNodeContents(node);
      for (const line of Array.from(range.getClientRects())) {
        if (textRects.length >= 640) break;
        if (
          line.width <= 0 ||
          line.height <= 0 ||
          line.right <= clip.left ||
          line.bottom <= clip.top ||
          line.left >= clip.right ||
          line.top >= clip.bottom
        )
          continue;
        textRects.push({
          left: Math.max(clip.left, line.left - 3),
          top: Math.max(clip.top, line.top - 3),
          right: Math.min(clip.right, line.right + 3),
          bottom: Math.min(clip.bottom, line.bottom + 3),
        });
      }
    }
  }
  return textRects;
}
/**
 * A changing layout can put an obstacle under a cloud already in flight.
 * Its original overlaps may be left gently; new obstacles are never ignored.
 * The caller drops origin as soon as the cloud is in normally safe air.
 */
export function flightSafePoint(
  point: Point,
  obstacles: Box[],
  origin?: Point,
): boolean {
  if (!origin) return safePoint(point, obstacles);
  const bounds = cloudBounds(point);
  const initial = cloudBounds(origin);
  const viewport = cloudyViewport();
  return (
    bounds.left >= Math.min(viewport.left + 8, initial.left) &&
    bounds.top >= Math.min(viewport.top + 8, initial.top) &&
    bounds.right <= Math.max(viewport.right - 8, initial.right) &&
    bounds.bottom <= Math.max(viewport.bottom - 8, initial.bottom) &&
    !obstacles.some((box) => overlaps(bounds, box) && !overlaps(initial, box))
  );
}
export function measureWorld(): {
  perches: Perch[];
  obstacles: Box[];
  flightObstacles: Box[];
  restObstacles: Box[];
} {
  const { width: CLOUDY_WIDTH, height: CLOUDY_HEIGHT } = cloudyDimensions();
  const root = document.getElementById("cloudtix-cloudy-root");
  if (root) {
    const style = getComputedStyle(root);
    safeInsets = {
      left: parseFloat(style.getPropertyValue("--cloudy-safe-left")) || 0,
      top: parseFloat(style.getPropertyValue("--cloudy-safe-top")) || 0,
      right: parseFloat(style.getPropertyValue("--cloudy-safe-right")) || 0,
      bottom: parseFloat(style.getPropertyValue("--cloudy-safe-bottom")) || 0,
    };
  }
  const elements = Array.from(
    document.querySelectorAll<HTMLElement>(CANDIDATES),
  )
    .slice(0, 650)
    .filter(surface);
  const obstacles: Box[] = elements.map((element) =>
    element.getBoundingClientRect(),
  );
  const flightObstacles: Box[] = [];
  flightObstacles.push(...temporaryAvoidance);
  obstacles.push(...temporaryAvoidance);
  const viewport = cloudyViewport();
  const outsideView = [
    { left: 0, top: 0, right: innerWidth, bottom: viewport.top },
    { left: 0, top: viewport.bottom, right: innerWidth, bottom: innerHeight },
    { left: 0, top: 0, right: viewport.left, bottom: innerHeight },
    { left: viewport.right, top: 0, right: innerWidth, bottom: innerHeight },
  ].filter((box) => box.right > box.left && box.bottom > box.top);
  flightObstacles.push(...outsideView);
  obstacles.push(...outsideView);
  const blockedNavigation: HTMLElement[] = [];
  // Cards are landing surfaces, not walls through the foreground flight layer.
  // Navigation and menus are protected as a whole, including their controls.
  document
    .querySelectorAll<HTMLElement>(
      'header, nav, aside, [role="menu"], [data-dashboard-surface], [data-cloudy-tour="navigation"]',
    )
    .forEach((element) => {
      if (element.closest("[data-cloudy-layer]")) return;
      const rect = visibleBox(element);
      if (!rect) return;
      const style = getComputedStyle(element);
      const navigation =
        element.matches(
          'nav, [role="menu"], [data-dashboard-surface], [data-cloudy-tour="navigation"]',
        ) ||
        style.position === "fixed" ||
        style.position === "sticky";
      if (!navigation) return;
      if (blockedNavigation.some((parent) => parent.contains(element))) return;
      blockedNavigation.push(element);
      flightObstacles.push(rect);
      obstacles.push(rect);
    });
  // A transparent heading only reserves its actual text for resting. Text
  // and whole clickable cards may be passed while travelling above the page.
  document
    .querySelectorAll<HTMLElement>(
      'header, nav, [role="menu"], button, a, input, textarea, select, h1, h2, [data-dashboard-surface]',
    )
    .forEach((element) => {
      if (element.closest("[data-cloudy-layer]")) return;
      const rect = visibleBox(element);
      if (!rect) return;
      const style = getComputedStyle(element);
      const isControl = element.matches("button, a, input, textarea, select");
      const coveredByNavigation = blockedNavigation.some((parent) =>
        parent.contains(element),
      );
      const smallControl =
        rect.width <= 360 &&
        rect.height <= 104 &&
        rect.width * rect.height <= 24000;
      if (
        isControl &&
        !coveredByNavigation &&
        (element.matches("input, textarea, select") ||
          (smallControl &&
            !element.matches(
              ".cloudtix-workspace-module-card, .cloudtix-workspace-server-card, [data-cloudy-perch]",
            )))
      )
        flightObstacles.push(rect);
      const textOnly =
        element.matches("h1, h2") ||
        (element.tagName === "HEADER" &&
          style.position !== "fixed" &&
          style.position !== "sticky" &&
          (style.backgroundColor === "rgba(0, 0, 0, 0)" ||
            style.backgroundColor === "transparent") &&
          style.backgroundImage === "none" &&
          (style.backdropFilter === "none" || !style.backdropFilter) &&
          parseFloat(style.borderBottomWidth) === 0);
      if (!textOnly) {
        obstacles.push(rect);
        return;
      }
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      let node: Node | null;
      while ((node = walker.nextNode())) {
        if (!node.textContent?.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const line of Array.from(range.getClientRects())) {
          if (line.width > 0 && line.height > 0) obstacles.push(line);
        }
      }
    });
  const restObstacles = [
    ...flightObstacles,
    ...restingTextRects(flightObstacles),
  ];
  const perches: Perch[] = [];
  for (const element of elements) {
    const rect = element.getBoundingClientRect();
    if (
      rect.top < CLOUDY_HEIGHT + CLOUDY_GAP + 18 ||
      rect.top > innerHeight - 20
    )
      continue;
    const seat = element.hasAttribute(CLOUDY_SEAT);
    for (const fraction of seat ? [0.5] : [0, 0.25, 0.5, 0.75, 1]) {
      const x = rect.left + 16 + (rect.width - CLOUDY_WIDTH - 32) * fraction;
      const point = { x, y: rect.top - CLOUDY_HEIGHT - CLOUDY_GAP };
      if (!safePoint(point, obstacles) || !restSafePoint(point, restObstacles))
        continue;
      // A covered or clipped card must not become a landing surface.
      const hit = document
        .elementsFromPoint(x + CLOUDY_WIDTH / 2, rect.top + 3)
        .find((node) => !node.closest("[data-cloudy-layer]"));
      if (!hit || !(element.contains(hit) || hit === element)) continue;
      perches[seat ? "unshift" : "push"]({ element, fraction, point });
    }
  }
  return { perches, obstacles, flightObstacles, restObstacles };
}
export function perchPoint(perch: Perch): Point | null {
  const { width: CLOUDY_WIDTH, height: CLOUDY_HEIGHT } = cloudyDimensions();
  const rect = visibleBox(perch.element);
  if (!rect || !perch.element.isConnected) return null;
  return {
    x: rect.left + 16 + (rect.width - CLOUDY_WIDTH - 32) * perch.fraction,
    y: rect.top - CLOUDY_HEIGHT - CLOUDY_GAP,
  };
}
/** Free air gives Cloudy room to wander even when only one card is visible. */
export function wanderPoints(
  start: Point,
  obstacles: Box[],
  restObstacles: Box[] = obstacles,
): Point[] {
  const {
    width: CLOUDY_WIDTH,
    height: CLOUDY_HEIGHT,
    compact,
  } = cloudyDimensions();
  const points: Point[] = [];
  for (const dy of [0, -28, -56, -110, -180, 28, 56, 110, 180])
    for (const dx of [-320, -220, -140, -90, -45, 45, 90, 140, 220, 320]) {
      const point = { x: start.x + dx, y: start.y + dy };
      if (
        flightSafePoint(point, obstacles) &&
        restSafePoint(point, restObstacles)
      )
        points.push(point);
    }
  // A local search alone repeatedly chooses the same tiny gap. Offer air
  // throughout the viewport as well, so the pet can visit the whole page.
  for (
    let y = 80;
    y < innerHeight - CLOUDY_HEIGHT - CLOUDY_MARGIN;
    y += compact ? 70 : 130
  )
    for (
      let x = CLOUDY_MARGIN;
      x < innerWidth - CLOUDY_WIDTH - CLOUDY_MARGIN;
      x += compact ? 80 : 160
    ) {
      const point = { x, y };
      if (
        flightSafePoint(point, obstacles) &&
        restSafePoint(point, restObstacles)
      )
        points.push(point);
    }
  return points;
}
function clearFlight(route: Point[], obstacles: Box[]): boolean {
  const viewport = cloudyViewport();
  if (!route.length) return false;
  const origin = route[0];
  const initial = cloudBounds(origin);
  const escaping = new Set(obstacles.filter((box) => overlaps(initial, box)));
  let leftLimit = Math.min(viewport.left + 8, initial.left),
    topLimit = Math.min(viewport.top + 8, initial.top),
    rightLimit = Math.max(viewport.right - 8, initial.right),
    bottomLimit = Math.max(viewport.bottom - 8, initial.bottom);
  for (let index = 1; index < route.length; index++) {
    const a = route[index - 1],
      b = route[index];
    const samples = Math.max(
      1,
      Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 10),
    );
    for (let i = 0; i <= samples; i++) {
      const point = {
        x: a.x + ((b.x - a.x) * i) / samples,
        y: a.y + ((b.y - a.y) * i) / samples,
      };
      const bounds = cloudBounds(point);
      if (
        bounds.left < leftLimit - 0.01 ||
        bounds.top < topLimit - 0.01 ||
        bounds.right > rightLimit + 0.01 ||
        bounds.bottom > bottomLimit + 0.01
      )
        return false;
      leftLimit = Math.min(viewport.left + 8, Math.max(leftLimit, bounds.left));
      topLimit = Math.min(viewport.top + 8, Math.max(topLimit, bounds.top));
      rightLimit = Math.max(
        viewport.right - 8,
        Math.min(rightLimit, bounds.right),
      );
      bottomLimit = Math.max(
        viewport.bottom - 8,
        Math.min(bottomLimit, bounds.bottom),
      );
      for (const obstacle of obstacles) {
        if (!overlaps(bounds, obstacle)) escaping.delete(obstacle);
        else if (!escaping.has(obstacle)) return false;
      }
    }
  }
  return true;
}
/** Round corners or use a gentle arch, retaining the safe route if space is tight. */
function softenFlight(route: Point[], obstacles: Box[]): Point[] {
  const curve: Point[] = [];
  const quadratic = (a: Point, control: Point, b: Point, count: number) => {
    for (let index = 0; index <= count; index++) {
      const t = index / count,
        rest = 1 - t;
      curve.push({
        x: rest * rest * a.x + 2 * rest * t * control.x + t * t * b.x,
        y: rest * rest * a.y + 2 * rest * t * control.y + t * t * b.y,
      });
    }
  };
  if (route.length === 2) {
    const [a, b] = route;
    const distance = Math.hypot(b.x - a.x, b.y - a.y);
    quadratic(
      a,
      {
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2 - Math.min(42, distance * 0.08),
      },
      b,
      Math.max(12, Math.ceil(distance / 10)),
    );
  } else {
    curve.push(route[0]);
    for (let index = 1; index < route.length - 1; index++) {
      const before = route[index - 1],
        corner = route[index],
        after = route[index + 1];
      const incoming = Math.hypot(corner.x - before.x, corner.y - before.y);
      const outgoing = Math.hypot(after.x - corner.x, after.y - corner.y);
      const cut = Math.min(38, incoming * 0.3, outgoing * 0.3);
      if (!cut) {
        curve.push(corner);
        continue;
      }
      quadratic(
        {
          x: corner.x - ((corner.x - before.x) * cut) / incoming,
          y: corner.y - ((corner.y - before.y) * cut) / incoming,
        },
        corner,
        {
          x: corner.x + ((after.x - corner.x) * cut) / outgoing,
          y: corner.y + ((after.y - corner.y) * cut) / outgoing,
        },
        10,
      );
    }
    curve.push(route[route.length - 1]);
  }
  return clearFlight(curve, obstacles) ? curve : route;
}
export function fallbackPoint(obstacles: Box[]): Point | null {
  const {
    width: CLOUDY_WIDTH,
    height: CLOUDY_HEIGHT,
    compact,
  } = cloudyDimensions();
  const xs = [CLOUDY_MARGIN, innerWidth - CLOUDY_WIDTH - CLOUDY_MARGIN];
  // Wide pages often have usable air beside a title rather than at an edge.
  for (
    let x = innerWidth - CLOUDY_WIDTH - CLOUDY_MARGIN - (compact ? 60 : 120);
    x > CLOUDY_MARGIN;
    x -= compact ? 60 : 120
  )
    xs.push(x);
  for (const x of xs)
    for (
      let y = 80;
      y <= innerHeight - CLOUDY_HEIGHT - CLOUDY_MARGIN;
      y += 48
    ) {
      const point = { x, y };
      if (safePoint(point, obstacles)) return point;
    }
  return null;
}
type FlightGrid = {
  columns: number;
  rows: number;
  spacing: number;
  points: Point[];
  free: Uint8Array;
};
let gridCache: {
  obstacles: Box[];
  width: number;
  height: number;
  cloudWidth: number;
  grid: FlightGrid;
} | null = null;

/** Reuse the obstacle raster when trying several destinations in one visit. */
function flightGrid(obstacles: Box[]): FlightGrid {
  const { width: CLOUDY_WIDTH, height: CLOUDY_HEIGHT } = cloudyDimensions();
  if (
    gridCache?.obstacles === obstacles &&
    gridCache.width === innerWidth &&
    gridCache.height === innerHeight &&
    gridCache.cloudWidth === CLOUDY_WIDTH
  )
    return gridCache.grid;
  const minX = CLOUDY_MARGIN,
    minY = CLOUDY_MARGIN,
    width = Math.max(1, innerWidth - CLOUDY_WIDTH - CLOUDY_MARGIN * 2),
    height = Math.max(1, innerHeight - CLOUDY_HEIGHT - CLOUDY_MARGIN * 2);
  const spacing = Math.max(36, Math.ceil(Math.sqrt((width * height) / 1500)));
  const columns = Math.ceil(width / spacing) + 1,
    rows = Math.ceil(height / spacing) + 1;
  const points: Point[] = [],
    free = new Uint8Array(columns * rows);
  for (let row = 0; row < rows; row++)
    for (let column = 0; column < columns; column++) {
      const point = {
        x: minX + (column * width) / (columns - 1),
        y: minY + (row * height) / (rows - 1),
      };
      points.push(point);
      free[row * columns + column] = flightSafePoint(point, obstacles) ? 1 : 0;
    }
  const grid = { columns, rows, spacing, points, free };
  gridCache = {
    obstacles,
    width: innerWidth,
    height: innerHeight,
    cloudWidth: CLOUDY_WIDTH,
    grid,
  };
  return grid;
}

/** Small binary heap keeps fallback routing bounded on large displays. */
class FlightQueue {
  private items: { index: number; score: number }[] = [];
  push(index: number, score: number) {
    const item = { index, score };
    let slot = this.items.length;
    this.items.push(item);
    while (slot > 0) {
      const parent = Math.floor((slot - 1) / 2);
      if (this.items[parent].score <= score) break;
      this.items[slot] = this.items[parent];
      slot = parent;
    }
    this.items[slot] = item;
  }
  pop() {
    if (!this.items.length) return null;
    const first = this.items[0],
      last = this.items.pop()!;
    if (!this.items.length) return first.index;
    let slot = 0;
    while (slot * 2 + 1 < this.items.length) {
      const left = slot * 2 + 1,
        right = left + 1;
      const child =
        right < this.items.length &&
        this.items[right].score < this.items[left].score
          ? right
          : left;
      if (this.items[child].score >= last.score) break;
      this.items[slot] = this.items[child];
      slot = child;
    }
    this.items[slot] = last;
    return first.index;
  }
}

function compactFlight(route: Point[], obstacles: Box[]): Point[] {
  const compact = [route[0]];
  let anchor = 0;
  while (anchor < route.length - 1) {
    let next = route.length - 1;
    while (
      next > anchor + 1 &&
      !clearFlight([route[anchor], route[next]], obstacles)
    )
      next--;
    compact.push(route[next]);
    anchor = next;
  }
  return compact;
}

/** A* joins multiple clear corridors when a single horizontal/vertical lane fails. */
function rasterFlight(
  start: Point,
  end: Point,
  obstacles: Box[],
): Point[] | null {
  const grid = flightGrid(obstacles);
  const { points, free, columns, rows, spacing } = grid;
  const closest = (point: Point) =>
    points
      .map((candidate, index) => ({
        index,
        distance: Math.hypot(candidate.x - point.x, candidate.y - point.y),
      }))
      .filter(({ index }) => free[index])
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 28);
  const starts = closest(start).filter(({ index }) =>
    clearFlight([start, points[index]], obstacles),
  );
  const goals = new Set(
    closest(end)
      .filter(({ index }) => clearFlight([points[index], end], obstacles))
      .map(({ index }) => index),
  );
  if (!starts.length || !goals.size) return null;
  const queue = new FlightQueue(),
    distance = new Float64Array(points.length),
    previous = new Int32Array(points.length),
    closed = new Uint8Array(points.length);
  distance.fill(Infinity);
  previous.fill(-1);
  const estimate = (index: number) =>
    Math.hypot(points[index].x - end.x, points[index].y - end.y);
  for (const candidate of starts) {
    distance[candidate.index] = candidate.distance;
    queue.push(candidate.index, candidate.distance + estimate(candidate.index));
  }
  const offsets = [-1, 0, 1];
  let expanded = 0;
  while (expanded < 2200) {
    const current = queue.pop();
    if (current === null) break;
    if (closed[current]) continue;
    closed[current] = 1;
    expanded++;
    if (
      goals.has(current) ||
      (estimate(current) < spacing * 2.5 &&
        clearFlight([points[current], end], obstacles))
    ) {
      const route = [end];
      let index = current;
      while (index !== -1) {
        route.push(points[index]);
        index = previous[index];
      }
      route.push(start);
      route.reverse();
      const compact = compactFlight(route, obstacles);
      return clearFlight(compact, obstacles)
        ? softenFlight(compact, obstacles)
        : null;
    }
    const row = Math.floor(current / columns),
      column = current % columns;
    for (const dy of offsets)
      for (const dx of offsets) {
        if (!dx && !dy) continue;
        const nextRow = row + dy,
          nextColumn = column + dx;
        if (
          nextRow < 0 ||
          nextRow >= rows ||
          nextColumn < 0 ||
          nextColumn >= columns
        )
          continue;
        const next = nextRow * columns + nextColumn;
        if (!free[next] || closed[next]) continue;
        const cost =
          distance[current] +
          Math.hypot(
            points[next].x - points[current].x,
            points[next].y - points[current].y,
          );
        if (
          cost >= distance[next] ||
          !clearFlight([points[current], points[next]], obstacles)
        )
          continue;
        distance[next] = cost;
        previous[next] = current;
        queue.push(next, cost + estimate(next));
      }
  }
  return null;
}

/** Travel through the foreground while protecting navigation and controls. */
export function flightPath(
  start: Point,
  end: Point,
  obstacles: Box[],
): Point[] | null {
  const { width: CLOUDY_WIDTH, height: CLOUDY_HEIGHT } = cloudyDimensions();
  if (!flightSafePoint(end, obstacles)) return null;
  const sky = Math.max(CLOUDY_MARGIN, Math.min(start.y, end.y) - 70);
  const mid = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
  const lanes = (values: number[], center: number, min: number, max: number) =>
    Array.from(new Set(values))
      .filter((value) => value >= min && value <= max)
      .sort((a, b) => Math.abs(a - center) - Math.abs(b - center))
      .slice(0, 12);
  const rows = lanes(
    [
      start.y,
      end.y,
      sky,
      ...obstacles.flatMap((box) => [
        box.top - CLOUDY_HEIGHT - 10,
        box.bottom + 10,
      ]),
    ],
    mid.y,
    CLOUDY_MARGIN,
    innerHeight - CLOUDY_HEIGHT - CLOUDY_MARGIN,
  );
  const columns = lanes(
    [
      start.x,
      end.x,
      CLOUDY_MARGIN,
      innerWidth - CLOUDY_WIDTH - CLOUDY_MARGIN,
      ...obstacles.flatMap((box) => [
        box.left - CLOUDY_WIDTH - 10,
        box.right + 10,
      ]),
    ],
    mid.x,
    CLOUDY_MARGIN,
    innerWidth - CLOUDY_WIDTH - CLOUDY_MARGIN,
  );
  const routes = [
    [start, end],
    [start, { x: start.x, y: sky }, { x: end.x, y: sky }, end],
    ...[CLOUDY_MARGIN, innerWidth - CLOUDY_WIDTH - CLOUDY_MARGIN].map((x) => [
      start,
      { x, y: start.y },
      { x, y: end.y },
      end,
    ]),
    ...rows.map((y) => [start, { x: start.x, y }, { x: end.x, y }, end]),
    ...columns.map((x) => [start, { x, y: start.y }, { x, y: end.y }, end]),
  ];
  for (const route of routes) {
    const compact = route.filter(
      (point, index) =>
        !index ||
        Math.hypot(point.x - route[index - 1].x, point.y - route[index - 1].y) >
          0.5,
    );
    if (compact.length >= 2 && clearFlight(compact, obstacles))
      return softenFlight(compact, obstacles);
  }
  return rasterFlight(start, end, obstacles);
}

/** A small circle is offered only when the whole trick fits in safe air. */
export function circleFlight(start: Point, obstacles: Box[]): Point[] | null {
  if (!flightSafePoint(start, obstacles)) return null;
  for (const radius of cloudyDimensions().compact
    ? [42, 54, 65, 75]
    : [70, 90, 60, 100])
    for (let direction = 0; direction < 8; direction++) {
      const angle = (direction * Math.PI) / 4,
        center = {
          x: start.x - Math.cos(angle) * radius,
          y: start.y - Math.sin(angle) * radius,
        };
      const route = [start];
      for (let index = 1; index < 64; index++) {
        const phase = angle + (index * Math.PI * 2) / 64;
        route.push({
          x: center.x + Math.cos(phase) * radius,
          y: center.y + Math.sin(phase) * radius,
        });
      }
      route.push(start);
      if (clearFlight(route, obstacles)) return route;
    }
  return null;
}
export function alongPath(route: Point[], progress: number): Point {
  const lengths = route
    .slice(1)
    .map((point, index) =>
      Math.hypot(point.x - route[index].x, point.y - route[index].y),
    );
  let distance = lengths.reduce((sum, length) => sum + length, 0) * progress;
  for (let i = 0; i < lengths.length; i++) {
    if (distance <= lengths[i] || i === lengths.length - 1) {
      const t = lengths[i] ? Math.min(1, distance / lengths[i]) : 1;
      return {
        x: route[i].x + (route[i + 1].x - route[i].x) * t,
        y: route[i].y + (route[i + 1].y - route[i].y) * t,
      };
    }
    distance -= lengths[i];
  }
  return route[0];
}
