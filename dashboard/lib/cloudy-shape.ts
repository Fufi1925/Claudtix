/**
 * One silhouette for every Cloudy. Hats sit on the centre lobe (62, 18) and
 * clothing shares one cut below, so each look fits without its own offsets.
 */
export const CLOUDY_OUTLINE =
  "M25 76A18 18 0 0 1 21.8 40.3A17.5 17.5 0 0 1 42.5 19.8A22 22 0 0 1 82.4 21.9A16.5 16.5 0 0 1 102.1 41.5A17.5 17.5 0 0 1 98 76C89 79 78 80.5 61 80.5S34 79 25 76Z";
/** Back-to-front puffs which model the volume inside the outline. */
export const CLOUDY_PUFFS = [
  { x: 62, y: 30, r: 22 },
  { x: 86, y: 38, r: 16.5 },
  { x: 39, y: 37, r: 17.5 },
  { x: 98, y: 58.5, r: 17.5 },
  { x: 25, y: 58, r: 18 },
] as const;
/** Midpoint between the eyes as a fraction of the 120×90 artwork. */
export const CLOUDY_FACE_CENTER = { x: 61 / 120, y: 47 / 90 } as const;
/** The collar runs just under the smile from shoulder to shoulder. */
export const CLOUDY_COLLAR = "M7 61Q20 64.5 34 66.5Q61 73.5 88 66.5Q102 64.5 115 61";
/** One cut for every garment: it meets the shoulders and hangs a little lower. */
export const CLOUDY_FABRIC =
  CLOUDY_COLLAR + "Q118.5 68 113 77Q105 90 85 91.5Q61 93.5 37 91.5Q17 90 9 77Q3.5 68 7 61Z";
