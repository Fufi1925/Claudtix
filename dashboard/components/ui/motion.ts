import { WEBSITE_REDUCED_MOTION_QUERY } from "@/lib/website-motion";
/** Shared timings work on mouse and touch, without hover-dependent rules. */
export const MOTION_DURATION = 320;
export const MOTION_RETENTION = 360;
export const MOTION_EASING = "cubic-bezier(.22,.75,.25,1)";

export function reducedMotion() {
  return window.matchMedia(WEBSITE_REDUCED_MOTION_QUERY).matches;
}

export function animateHeight(element: HTMLElement, from: number, to: number, done: () => void) {
  const duration = reducedMotion() ? 120 : MOTION_DURATION;
  if (Math.abs(from - to) < .5 || typeof element.animate !== "function") {
    done();
    return () => {};
  }
  const animation = element.animate([{ height: `${from}px` }, { height: `${to}px` }], {
    duration, easing: MOTION_EASING,
  });
  animation.onfinish = done;
  return () => { animation.onfinish = null; animation.cancel(); };
}
