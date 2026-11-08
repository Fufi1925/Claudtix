export type DockBox = { left: number; top: number; right: number; bottom: number };
export function dockIntersects(a: DockBox, b: DockBox, gap = 8) {
  return a.left < b.right + gap && a.right + gap > b.left && a.top < b.bottom + gap && a.bottom + gap > b.top;
}

/** Stay nearest the bottom-left; move up/right around real occupied rectangles.
 * A crowded screen hides the dock instead of covering an essential control. */
export function placeSeasonDock(width: number, height: number, obstacles: DockBox[], margin = 16) {
  const w = 100, h = 52, bottom = height - margin - h;
  const base = { left: margin, top: bottom, right: margin + w, bottom: bottom + h };
  if (bottom >= margin && base.right <= width - margin && !obstacles.some(obstacle => dockIntersects(base, obstacle))) return base;
  const xs = new Set([margin]), ys = new Set([bottom]);
  for (const box of obstacles) {
    if (box.right + 10 + w <= width - margin) xs.add(Math.ceil(box.right + 10));
    if (box.top - h - 10 >= margin) ys.add(Math.floor(box.top - h - 10));
  }
  const candidates = [...xs].sort((a, b) => a - b).slice(0, 32).flatMap(left => [...ys].sort((a, b) => b - a).slice(0, 32).map(top => ({ left, top, right: left + w, bottom: top + h })))
    .filter(box => box.left >= margin && box.top >= margin && box.right <= width - margin && box.bottom <= height - margin)
    .sort((a, b) => ((bottom - a.top) + (a.left - margin) * .9) - ((bottom - b.top) + (b.left - margin) * .9));
  return candidates.find(box => !obstacles.some(obstacle => dockIntersects(box, obstacle))) || null;
}
