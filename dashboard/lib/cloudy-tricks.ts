import type { CloudyAction } from "@/components/cloudy/cloudy-face";
import { SIX_SEVEN_DURATION } from "@/lib/cloudy-six-seven";

/** Tricks Cloudy performs on the spot. Flights and flips need free space. */
export const CLOUDY_STAGE_TRICKS = {
  spin: 1700,
  bounce: 2000,
  dance: 3000,
  rainbow: 3400,
  sneeze: 1900,
  stretch: 2200,
  waving: 1800,
  /** Easter egg, deliberately missing from the menu and the idle tricks. */
  sixseven: SIX_SEVEN_DURATION,
} as const satisfies Partial<Record<CloudyAction, number>>;
export type CloudyStageTrick = keyof typeof CLOUDY_STAGE_TRICKS;
/** Everything the menu offers. */
export type CloudyTrick = Exclude<CloudyStageTrick, "sixseven"> | "backflip" | "orbit";
export const CLOUDY_TRICKS: { id: CloudyTrick; label: [string, string] }[] = [
  { id: "backflip", label: ["Salto", "Backflip"] },
  { id: "orbit", label: ["Rundflug", "Loop flight"] },
  { id: "spin", label: ["Pirouette", "Pirouette"] },
  { id: "bounce", label: ["Hüpfen", "Bounce"] },
  { id: "dance", label: ["Tanzen", "Dance"] },
  { id: "rainbow", label: ["Regenbogen", "Rainbow"] },
  { id: "stretch", label: ["Strecken", "Stretch"] },
  { id: "sneeze", label: ["Niesen", "Sneeze"] },
  { id: "waving", label: ["Winken", "Wave"] },
];
export function isStageTrick(value: string): value is CloudyStageTrick {
  return Object.hasOwn(CLOUDY_STAGE_TRICKS, value);
}
const AMBIENT: CloudyStageTrick[] = ["spin", "bounce", "stretch", "rainbow", "dance", "sneeze"];
/** Pick another trick than last time, so idle moments stay varied. */
export function nextAmbientTrick(previous: string | null, random = Math.random()): CloudyStageTrick {
  const choices = AMBIENT.filter((item) => item !== previous);
  return choices[Math.min(choices.length - 1, Math.floor(random * choices.length))];
}
