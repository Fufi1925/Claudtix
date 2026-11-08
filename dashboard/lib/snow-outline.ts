export type SnowPoint = { x: number; y: number };
/** Upper envelope of the actual transformed SVG outline, not its bounding box. */
export function cloudSnowEnvelope(points: SnowPoint[], bins = 33) {
  if (points.length < 3) return null;
  const left = Math.min(...points.map(p => p.x)), right = Math.max(...points.map(p => p.x)), top = Math.min(...points.map(p => p.y));
  if (right - left < 2) return null;
  const contour = Array(bins).fill(Infinity);
  for (const point of points) {
    const bin = Math.max(0, Math.min(bins - 1, Math.round((point.x - left) / (right - left) * (bins - 1))));
    contour[bin] = Math.min(contour[bin], point.y - top);
  }
  for (let i = 0; i < bins; i++) if (!Number.isFinite(contour[i])) {
    let a = i - 1, b = i + 1;
    while (a >= 0 && !Number.isFinite(contour[a])) a--;
    while (b < bins && !Number.isFinite(contour[b])) b++;
    contour[i] = a < 0 ? contour[b] : b >= bins ? contour[a] : contour[a] + (contour[b] - contour[a]) * (i - a) / (b - a);
  }
  return { x: left, y: top, width: right - left, contour };
}
