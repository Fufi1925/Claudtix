/** Geometry shared by Cloudy's motion and its accessible dashboard tour. */
export const CLOUDY_INTRO_VERSION = 1;
export const CLOUDY_WIDTH = 96;
export const CLOUDY_HEIGHT = 72;
export const CLOUDY_GAP = 10;
export const CLOUDY_MARGIN = 18;
export const CLOUDY_DESKTOP_QUERY =
  "(min-width: 1024px) and (hover: hover) and (pointer: fine)";
export type CloudySettings = { enabled: boolean; intro_version: number };
export type Point = { x: number; y: number };
export type Box = { left: number; top: number; right: number; bottom: number };
export type Perch = {
  element: HTMLElement;
  fraction: number;
  point: Point;
};
const CANDIDATES =
  '[data-cloudy-perch], article, main section, [class*="rounded-2xl"], [class*="rounded-3xl"], [class*="Card"], [class*="card"], .cloudtix-workspace-stat, .cloudtix-workspace-home-servers, .cloudtix-workspace-shortcuts';
export const cloudBlocked = () =>
  Array.from(
    document.querySelectorAll(
      'dialog[open], [aria-modal="true"], [data-cloudy-blocking="true"], [data-dashboard-surface="true"]',
    ),
  ).some(
    (element) =>
      element instanceof HTMLElement &&
      !element.closest("[data-cloudy-layer]") &&
      Boolean(visibleBox(element)),
  );
export function visibleBox(element: HTMLElement): DOMRect | null {
  const rect = element.getBoundingClientRect();
  const style = getComputedStyle(element);
  return rect.width > 0 &&
    rect.height > 0 &&
    rect.right > 0 &&
    rect.bottom > 0 &&
    rect.left < innerWidth &&
    rect.top < innerHeight &&
    style.visibility !== "hidden" &&
    style.display !== "none"
    ? rect
    : null;
}
function surface(element: HTMLElement): boolean {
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
  return (
    bounds.left >= 8 &&
    bounds.top >= 8 &&
    bounds.right <= innerWidth - 8 &&
    bounds.bottom <= innerHeight - 8 &&
    !obstacles.some((box) => overlaps(bounds, box))
  );
}
export function measureWorld(): { perches: Perch[]; obstacles: Box[] } {
  const elements = Array.from(
    document.querySelectorAll<HTMLElement>(CANDIDATES),
  )
    .slice(0, 650)
    .filter(surface);
  const obstacles: Box[] = elements.map((element) =>
    element.getBoundingClientRect(),
  );
  // Opaque navigation and controls block flight. A transparent page heading
  // only blocks its actual text, leaving the empty space beside it available.
  document
    .querySelectorAll<HTMLElement>(
      'header, nav, [role="menu"], button, a, input, textarea, select, h1, h2, [data-dashboard-surface]',
    )
    .forEach((element) => {
      if (element.closest("[data-cloudy-layer]")) return;
      const rect = visibleBox(element);
      if (!rect) return;
      const style = getComputedStyle(element);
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
  const perches: Perch[] = [];
  for (const element of elements) {
    const rect = element.getBoundingClientRect();
    if (
      rect.top < CLOUDY_HEIGHT + CLOUDY_GAP + 18 ||
      rect.top > innerHeight - 20
    )
      continue;
    for (const fraction of [0, 0.25, 0.5, 0.75, 1]) {
      const x = rect.left + 16 + (rect.width - CLOUDY_WIDTH - 32) * fraction;
      const point = { x, y: rect.top - CLOUDY_HEIGHT - CLOUDY_GAP };
      if (!safePoint(point, obstacles)) continue;
      // A covered or clipped card must not become a landing surface.
      const hit = document
        .elementsFromPoint(x + CLOUDY_WIDTH / 2, rect.top + 3)
        .find((node) => !node.closest("[data-cloudy-layer]"));
      if (!hit || !(element.contains(hit) || hit === element)) continue;
      perches.push({ element, fraction, point });
    }
  }
  return { perches, obstacles };
}
export function perchPoint(perch: Perch): Point | null {
  const rect = visibleBox(perch.element);
  if (!rect || !perch.element.isConnected) return null;
  return {
    x: rect.left + 16 + (rect.width - CLOUDY_WIDTH - 32) * perch.fraction,
    y: rect.top - CLOUDY_HEIGHT - CLOUDY_GAP,
  };
}
/** Free air gives Cloudy room to wander even when only one card is visible. */
export function wanderPoints(start: Point, obstacles: Box[]): Point[] {
  const points: Point[] = [];
  for (const dy of [0, -28, -56, -110, -180, 28, 56, 110, 180])
    for (const dx of [-320, -220, -140, -90, -45, 45, 90, 140, 220, 320]) {
      const point = { x: start.x + dx, y: start.y + dy };
      if (safePoint(point, obstacles)) points.push(point);
    }
  return points;
}
function clearFlight(route: Point[], obstacles: Box[]): boolean {
  for (let index = 1; index < route.length; index++) {
    const a = route[index - 1],
      b = route[index];
    const samples = Math.max(
      1,
      Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 10),
    );
    for (let i = 0; i <= samples; i++) {
      if (
        !safePoint(
          {
            x: a.x + ((b.x - a.x) * i) / samples,
            y: a.y + ((b.y - a.y) * i) / samples,
          },
          obstacles,
        )
      )
        return false;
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
  const xs = [CLOUDY_MARGIN, innerWidth - CLOUDY_WIDTH - CLOUDY_MARGIN];
  // Wide pages often have usable air beside a title rather than at an edge.
  for (
    let x = innerWidth - CLOUDY_WIDTH - CLOUDY_MARGIN - 120;
    x > CLOUDY_MARGIN;
    x -= 120
  )
    xs.push(x);
  for (const x of xs)
    for (
      let y = 100;
      y <= innerHeight - CLOUDY_HEIGHT - CLOUDY_MARGIN;
      y += 48
    ) {
      const point = { x, y };
      if (safePoint(point, obstacles)) return point;
    }
  return null;
}
/** Only travel along a clear path. When no path fits, stay on the current perch. */
export function flightPath(
  start: Point,
  end: Point,
  obstacles: Box[],
): Point[] | null {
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
