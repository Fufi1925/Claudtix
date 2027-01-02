"use client";

import { useEffect, useRef } from "react";
import { CloudyFace } from "@/components/cloudy/cloudy-face";
import { useCloudy } from "@/components/cloudy/cloudy-provider";
import type { SetupLanguage } from "@/lib/guild-setup";
import { FLAG_HEIGHT, FLAG_WIDTH } from "./flag";
import styles from "./language-dialog.module.css";

const STRIPS = 18, STRIP = FLAG_WIDTH / STRIPS, SIDES = ["de", "en"] as const;
type Spring = { at: number; speed: number };
const spring = (at = 0): Spring => ({ at, speed: 0 });
/** Damped spring in small steps, so a slow frame never overshoots. */
function pull(value: Spring, target: number, stiffness: number, damping: number, seconds: number) {
  for (let left = seconds; left > 0; left -= 1 / 120) {
    const step = Math.min(left, 1 / 120);
    value.speed += ((target - value.at) * stiffness - value.speed * damping) * step;
    value.at += value.speed * step;
  }
}

/**
 * Cloudy holds both flags. The chosen one goes up into the wind, the other one
 * rests. The cloth is a travelling wave that grows from the pole to the free
 * edge; every strip is sheared to meet its neighbour, so there are no steps.
 * The cloth is a picture on purpose: drawn paths would show their lower colours
 * along every strip.
 */
export function FlagCloudy({ choice, hint, confirmed, calm }: {
  choice: SetupLanguage; hint: SetupLanguage | null; confirmed: boolean; calm: boolean;
}) {
  const { accessories, automation, ready, enabled } = useCloudy();
  const still = calm || automation.motion !== "full";
  const root = useRef<HTMLDivElement>(null);
  const state = useRef({ choice, hint, confirmed });
  const redraw = useRef<(() => void) | null>(null);
  const kick = useRef<((side: number, power: number) => void) | null>(null);

  useEffect(() => {
    const before = state.current;
    state.current = { choice, hint, confirmed };
    if (confirmed && !before.confirmed) kick.current?.(SIDES.indexOf(choice), 1);
    else if (choice !== before.choice) kick.current?.(SIDES.indexOf(choice), .62);
    redraw.current?.();
  }, [choice, hint, confirmed]);

  useEffect(() => {
    const scene = root.current;
    if (!scene) return;
    const body = scene.querySelector<HTMLElement>("[data-part=body]")!, shadow = scene.querySelector<HTMLElement>("[data-part=shadow]")!;
    const pupils = scene.querySelector<SVGElement>(".cloudy-pupils");
    const arms = SIDES.map((side) => {
      const group = scene.querySelector<SVGGElement>(`[data-arm=${side}]`)!;
      return { sleeves: group.querySelectorAll<SVGPathElement>("[data-part=sleeve]"), pole: group.querySelector<SVGGElement>("[data-part=pole]")!,
        hand: group.querySelector<SVGGElement>("[data-part=hand]")!, strips: [...group.querySelectorAll<SVGGElement>("[data-part=strip]")],
        shades: [...group.querySelectorAll<SVGRectElement>("[data-part=shade]")] };
    });
    const raise = [spring(), spring()], wind = [spring(.3), spring(.3)], lean = spring(), look = spring(), hop = spring();
    const gust = [0, 0];

    const draw = (time: number) => {
      const float = still ? 0 : Math.sin(time * 1.25) * 2.6 + Math.sin(time * .73 + 1) * 1.4;
      const lift = float - Math.max(0, hop.at) * 20, squash = still ? 0 : Math.max(-.07, Math.min(.07, hop.speed * .012));
      const tilt = lean.at * 5 + (still ? 0 : Math.sin(time * .9) * .9);
      body.style.transform = `translate(${lean.at * 2}%, ${lift}px) rotate(${tilt}deg) scale(${1 - squash}, ${1 + squash})`;
      shadow.style.transform = `scaleX(${1 + Math.min(0, lift) * .012})`;
      shadow.style.opacity = String(Math.max(.25, .8 + Math.min(0, lift) * .018));
      if (pupils) pupils.style.transform = `translate(${look.at * 3.4}px, ${1.9 - Math.max(0, hop.at) * 3}px)`;
      arms.forEach((arm, index) => {
        const out = index === 0 ? -1 : 1, up = raise[index].at, power = wind[index].at;
        // Shoulder and hand follow the body; the hand swings a little later than the arm.
        const sx = 180 + out * 58 + lean.at * 5, sy = 150 + lift + out * tilt * .9;
        const sway = still ? 0 : Math.sin(time * (1.7 + index * .23) + index * 2) * (.6 + power * 1.7);
        const hx = sx + out * (29 - up * 8) + sway * .5, hy = sy + 8 - up * 46 + Math.abs(sway) * .3;
        const bend = `M${sx} ${sy}Q${sx + out * (20 + up * 9)} ${sy + 14 - up * 12} ${hx} ${hy}`;
        arm.sleeves.forEach((sleeve) => sleeve.setAttribute("d", bend));
        arm.hand.setAttribute("transform", `translate(${hx} ${hy})`);
        const angle = out * (19 - up * 11) + sway * 1.9 + lean.at * 2;
        arm.pole.setAttribute("transform", `translate(${hx} ${hy}) rotate(${angle}) scale(${out} 1)`);
        const wave = (x: number) => {
          const free = x / FLAG_WIDTH, rise = Math.pow(free, .82);
          const phase = time * (3.1 + power * 2.3) + index * 1.9;
          return rise * (power * 5.4 + 1) * (Math.sin(free * 6.1 - phase) + .34 * Math.sin(free * 10.7 - phase * 1.37 + 1)) + free * free * (7.5 - power * 6);
        };
        let y = wave(0);
        arm.strips.forEach((strip, position) => {
          const x = position * STRIP, next = wave(x + STRIP), slope = (next - y) / STRIP;
          strip.setAttribute("transform", `matrix(1 ${slope.toFixed(4)} 0 1 0 ${(y - slope * x).toFixed(3)})`);
          const shade = arm.shades[position];
          shade.setAttribute("fill", slope > 0 ? "#000" : "#fff");
          shade.setAttribute("opacity", Math.min(.3, Math.abs(slope) * .42).toFixed(3));
          y = next;
        });
      });
    };
    const targets = (time: number) => {
      const { choice: chosen, hint: near, confirmed: sure } = state.current;
      const side = SIDES.indexOf(chosen), glance = near ? SIDES.indexOf(near) : side;
      // Hello first: both flags go up one after the other, then he shows the choice.
      const hello = !still && time < 1.5;
      return {
        raise: [0, 1].map((index) => sure ? (index === side ? 1.22 : 0) : hello ? (time > .25 + index * .3 && time < 1.1 + index * .3 ? .85 : .1) : index === side ? 1 : near && index === glance ? .34 : 0),
        side: glance === 0 ? -1 : 1, hello,
      };
    };
    if (still) {
      const settle = () => {
        const aim = targets(9);
        aim.raise.forEach((value, index) => { raise[index].at = value; wind[index].at = .25 + value * .5; });
        lean.at = aim.side * .7; look.at = aim.side * .8;
        draw(2);
      };
      redraw.current = settle; settle();
      return () => { redraw.current = null; };
    }
    let frame = 0, last = 0, time = 0;
    kick.current = (side, power) => { hop.speed += power * 8; gust[side] = 1; };
    const tick = (now: number) => {
      const seconds = Math.min(.05, last ? (now - last) / 1000 : 0);
      last = now; time += seconds;
      const aim = targets(time);
      aim.raise.forEach((value, index) => {
        pull(raise[index], value, 62, 10.5, seconds);
        gust[index] *= Math.exp(-seconds * 1.15);
        pull(wind[index], .2 + value * .42 + gust[index] * .55, 30, 9, seconds);
      });
      pull(lean, aim.hello ? 0 : aim.side * .7, 40, 9, seconds);
      pull(look, aim.hello ? 0 : aim.side * .85, 90, 16, seconds);
      pull(hop, 0, 95, 8.5, seconds);
      draw(time);
      frame = requestAnimationFrame(tick);
    };
    const visibility = () => {
      cancelAnimationFrame(frame); last = 0;
      scene.dataset.paused = String(document.hidden);
      if (!document.hidden) frame = requestAnimationFrame(tick);
    };
    visibility();
    document.addEventListener("visibilitychange", visibility);
    return () => { cancelAnimationFrame(frame); document.removeEventListener("visibilitychange", visibility); kick.current = null; };
  }, [still]);

  const skin = accessories.skin;
  // Somebody who switched Cloudy off sees the sky and the two choices.
  return <div ref={root} hidden={ready && !enabled} className={styles.scene} data-flag-cloudy data-choice={choice} aria-hidden="true">
    <span className={styles.shadow} data-part="shadow" />
    <svg viewBox="0 0 360 214" className={styles.flags} fill="none">
      {/* Each strip reaches a little under the next one, so no gap shines through. */}
      <defs>{Array.from({ length: STRIPS }, (_, index) => <clipPath key={index} id={`ct-flag-strip-${index}`}>
        <rect x={index * STRIP} y="-1" width={STRIP + (index < STRIPS - 1 ? .9 : 0)} height={FLAG_HEIGHT + 2} /></clipPath>)}</defs>
      {SIDES.map((side) => <g key={side} data-arm={side} className="cloudy-hands" data-skin={skin}>
        <path data-part="sleeve" className={styles.sleeveEdge} /><path data-part="sleeve" className={styles.sleeve} />
        <g data-part="pole">
          <path d="M0 15V-91" className={styles.pole} /><circle cy="-93" r="3.4" className={styles.knob} />
          <g transform="translate(1.6 -88)">{Array.from({ length: STRIPS }, (_, index) => <g key={index} data-part="strip"><g clipPath={`url(#ct-flag-strip-${index})`}>
            <image href={`/images/setup/flag-${side}.webp`} width={FLAG_WIDTH} height={FLAG_HEIGHT} preserveAspectRatio="none" /><rect data-part="shade" width={FLAG_WIDTH} height={FLAG_HEIGHT} opacity="0" /></g></g>)}</g>
        </g>
        <g data-part="hand"><ellipse rx="8.6" ry="7.8" className={styles.hand} /><path d="M-3.4-1.8h6.8M-3.4 1.6h6.8" className={styles.fingers} /></g>
      </g>)}
    </svg>
    <div className={styles.body} data-part="body"><CloudyFace action={confirmed ? "proud" : "idle"} happy={confirmed} hands={false} accessories={{ ...accessories, balloon: false }} /></div>
  </div>;
}
