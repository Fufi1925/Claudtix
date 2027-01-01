"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { CloudyFace, type CloudyAction } from "@/components/cloudy/cloudy-face";
import { useCloudy } from "@/components/cloudy/cloudy-provider";
import type { CloudyDutyOutfit } from "@/lib/cloudy-duty";
import styles from "./team-cloudy.module.css";

export type CloudyGesture = "hop" | "nod" | "cheer" | "droop";
const SPRING = "cubic-bezier(.34, 1.4, .5, 1)";
/** Each gesture plays once and ends where it started. */
const GESTURES: Record<CloudyGesture, { frames: Keyframe[]; duration: number }> = {
  hop: {
    frames: [
      { transform: "none" },
      { transform: "scale(1.06, .9)", offset: 0.18 },
      { transform: "translateY(-16px) scale(.97, 1.05)", offset: 0.5 },
      { transform: "scale(1.04, .95)", offset: 0.82 },
      { transform: "none" },
    ],
    duration: 520,
  },
  nod: {
    frames: [{ transform: "none" }, { transform: "translateY(4px) rotate(3deg)", offset: 0.45 }, { transform: "none" }],
    duration: 380,
  },
  cheer: {
    frames: [
      { transform: "none" },
      { transform: "translateY(-26px) rotate(-7deg)", offset: 0.22 },
      { transform: "scale(1.05, .94)", offset: 0.42 },
      { transform: "translateY(-18px) rotate(7deg)", offset: 0.64 },
      { transform: "scale(1.03, .96)", offset: 0.84 },
      { transform: "none" },
    ],
    duration: 1050,
  },
  droop: {
    frames: [
      { transform: "none" },
      { transform: "translateX(-5px) rotate(-3deg)", offset: 0.25 },
      { transform: "translateX(5px) rotate(3deg)", offset: 0.6 },
      { transform: "none" },
    ],
    duration: 460,
  },
};

/**
 * Cloudy as part of a page. He wears the visitor's own look, stays away when the
 * visitor switched him off, and only moves when something happened.
 */
export function TeamCloudy({
  action = "idle",
  happy = false,
  gesture = "hop",
  beat,
  lookX = 0,
  lookY = 0,
  label,
  line,
  bubble = "right",
  greet = true,
  celebrate = false,
  onTap,
  duty,
  still = false,
  className = "",
  style,
}: {
  action?: CloudyAction;
  happy?: boolean;
  gesture?: CloudyGesture;
  /** A new value plays the gesture once. */
  beat?: string | number;
  /** Where he looks, from -1 to 1. */
  lookX?: number;
  lookY?: number;
  label: string;
  /** What he says at the moment. Empty hides the bubble. */
  line?: string;
  bubble?: "left" | "right";
  /** Wave once when he first comes into view. */
  greet?: boolean;
  /** Play the gesture on arrival instead of waiting for the next beat. */
  celebrate?: boolean;
  onTap?: () => void;
  /** Work clothes of this page instead of the saved hat and outfit. */
  duty?: CloudyDutyOutfit;
  /** The page follows the reduced motion setting of the device. */
  still?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const { ready, enabled, accessories, automation } = useCloudy();
  /** Cloudy → Settings → Animations: reduced or off. */
  const calm = still || automation.motion !== "full";
  const root = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLSpanElement>(null);
  const lastBeat = useRef(celebrate ? undefined : beat);
  const [waving, setWaving] = useState(false);
  const shown = ready && enabled;

  const play = useCallback((name: CloudyGesture) => {
    if (calm || document.hidden) return;
    const { frames, duration } = GESTURES[name];
    body.current?.animate(frames, { duration, easing: SPRING });
  }, [calm]);

  useEffect(() => {
    if (!shown || lastBeat.current === beat) return;
    lastBeat.current = beat;
    play(gesture);
  }, [beat, gesture, play, shown]);

  // One greeting, when he first comes into view.
  useEffect(() => {
    const element = root.current;
    if (!shown || !greet || calm || !element || !("IntersectionObserver" in window)) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      setWaving(true);
      timer = setTimeout(() => setWaving(false), 1700);
    }, { threshold: 0.6 });
    observer.observe(element);
    return () => { observer.disconnect(); clearTimeout(timer); };
  }, [shown, greet, calm]);

  if (!shown) return null;
  const look = { "--look-x": lookX, "--look-y": lookY } as CSSProperties;
  return (
    <div ref={root} className={`${styles.seat} ${className}`} style={{ ...look, ...style }} data-team-cloudy data-action={action}>
      <button type="button" className={styles.figure} aria-label={label} data-waving={waving || undefined}
        onClick={() => { play("cheer"); onTap?.(); }}>
        <span ref={body} className={styles.body}>
          <CloudyFace action={waving ? "waving" : action} happy={happy} accessories={accessories} duty={duty} />
        </span>
      </button>
      <p className={styles.bubble} data-side={bubble} data-open={line ? true : undefined} aria-live="polite">{line}</p>
    </div>
  );
}
