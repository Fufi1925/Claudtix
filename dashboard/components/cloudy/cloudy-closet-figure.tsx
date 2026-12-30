"use client";
import { useEffect, useRef, useState } from "react";
import type { CloudyLook } from "@/lib/cloudy-accessories";
import { closetImage, closetLayers } from "@/lib/cloudy-closet";
import { WEBSITE_REDUCED_MOTION_QUERY } from "@/lib/website-motion";

/* eslint-disable @next/next/no-img-element -- transparent layers with one fixed frame */
const Layer = ({ name, slot }: { name: string; slot: string }) => (
  <img src={closetImage(name)} alt="" width={1000} height={920} data-slot={slot} draggable={false} />
);

/** Cloudy as stacked renders: every look works, nothing has to be computed in 3D. */
export function CloudyClosetFigure({ look, cheer }: { look: CloudyLook; cheer: number }) {
  const root = useRef<HTMLDivElement>(null);
  const [blink, setBlink] = useState(false);
  const [happy, setHappy] = useState(false);
  useEffect(() => {
    if (!cheer) return;
    setHappy(true);
    const timer = setTimeout(() => setHappy(false), 1300);
    return () => clearTimeout(timer);
  }, [cheer]);
  useEffect(() => {
    if (matchMedia(WEBSITE_REDUCED_MOTION_QUERY).matches) return;
    let timer: ReturnType<typeof setTimeout>;
    const next = (closed: boolean) => {
      timer = setTimeout(() => {
        setBlink(closed && !document.hidden);
        next(!closed);
      }, closed ? 2600 + Math.random() * 3200 : 140);
    };
    next(true);
    const look = (event: PointerEvent) => {
      const box = root.current?.getBoundingClientRect();
      if (!box?.width || event.pointerType === "touch") return;
      const x = (event.clientX - box.left) / box.width - 0.5, y = (event.clientY - box.top) / box.height - 0.55;
      const length = Math.max(1, Math.hypot(x, y) * 2.4);
      root.current?.style.setProperty("--look-x", (x / length).toFixed(3));
      root.current?.style.setProperty("--look-y", (y / length).toFixed(3));
    };
    window.addEventListener("pointermove", look, { passive: true });
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointermove", look);
    };
  }, []);
  const face = happy ? "happy" : blink ? "closed" : "open";
  return (
    <div ref={root} className="cw-doll" data-face={face} data-night={look.skin === "night" || undefined} aria-hidden="true">
      <div className="cw-sway" key={cheer} data-cheer={cheer > 0 || undefined}>
        {closetLayers(look).map(({ slot, name }) => slot === "face" ? (
          // All expressions stay mounted, so a blink never waits for an image.
          <span key="face" className="cw-face">
            <Layer slot="eyes" name="face-eyes" />
            <Layer slot="pupils" name="face-pupils" />
            <Layer slot="closed" name="face-closed" />
            <Layer slot="happy" name="face-happy" />
            <Layer slot="mouth" name="face-mouth" />
          </span>
        ) : <Layer key={slot === "skin" || slot === "hands" ? slot : name} slot={slot} name={name} />)}
      </div>
    </div>
  );
}
