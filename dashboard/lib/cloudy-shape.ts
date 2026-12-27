/**
 * One slim silhouette for every Cloudy: a tall lobe on the left, a lower one on
 * the right and a light, flat base. Hats use the seat, clothing the shared cut.
 */
export const CLOUDY_OUTLINE =
  "M29 77C15 77 6 68 6 57c0-10 7-19 18-21 2-13 12-22 25-22 11 0 20 6 25 15 3-2 7-3 11-3 12 0 22 10 22 22v1c6 2 10 7 10 13 0 9-8 15-19 15H29Z";
/** Back-to-front puffs which model the volume inside the outline. */
export const CLOUDY_PUFFS = [
  { x: 49, y: 39, r: 25 },
  { x: 85, y: 48, r: 22 },
  { x: 102, y: 62, r: 15 },
  { x: 26, y: 57, r: 21 },
] as const;
/** Centre of the hat brim on the tall lobe. */
export const CLOUDY_HAT_SEAT = { x: 49, y: 23 } as const;
/** Midpoint between the eyes as a fraction of the 120×90 artwork. */
export const CLOUDY_FACE_CENTER = { x: 61 / 120, y: 48 / 90 } as const;
/** The collar runs just under the smile from shoulder to shoulder. */
export const CLOUDY_COLLAR = "M7 61Q20 64.5 34 66.5Q61 73.5 88 66.5Q102 64.5 115 61";
/** One cut for every garment: it meets the shoulders and follows the base. */
export const CLOUDY_FABRIC =
  CLOUDY_COLLAR + "Q118.5 68 114 76Q107 88 87 89.5Q61 91.5 35 89.5Q15 88 8 76Q3.5 68 7 61Z";
/** Garments are drawn at full height and set flat, so nobody looks stout in them. */
export const CLOUDY_GARMENT_FIT = "translate(0 18.6) scale(1 .73)";
