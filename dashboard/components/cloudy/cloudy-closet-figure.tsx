"use client";
import { useEffect, useRef, useState } from "react";
import type { CloudyLook } from "@/lib/cloudy-accessories";
import { closetImage, closetLayers } from "@/lib/cloudy-closet";

/* eslint-disable @next/next/no-img-element -- transparent renders share one fixed frame */
const Layer = ({ name, slot, lazy }: { name: string; slot: string; lazy?: boolean }) => (
  <img src={closetImage(name)} alt="" width={1000} height={920} data-slot={slot} draggable={false}
    loading={lazy ? "lazy" : "eager"} />
);

/** Static gallery portraits use the same camera and clothing as the live fitting. */
export function OutfitLayers({ look, live = false }: { look: CloudyLook; live?: boolean }) {
  return closetLayers(look).map(({ slot, name }) => slot === "face" ? (
    <span key="face" className="cw-face">
      <Layer slot="eyes" name="face-eyes" />
      <Layer slot="pupils" name="face-pupils" />
      {live && <><Layer slot="closed" name="face-closed" /><Layer slot="happy" name="face-happy" /></>}
      <Layer slot="mouth" name="face-mouth" />
    </span>
  ) : <Layer key={slot === "skin" || slot === "hands" ? slot : name} slot={slot} name={name} lazy={!live} />);
}

export function CloudyClosetFigure({ look, cheer, animate }: { look: CloudyLook; cheer: number; animate: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const [blink, setBlink] = useState(false);
  const [finished, setFinished] = useState(0);
  useEffect(() => {
    if (!cheer) return;
    const timer = setTimeout(() => setFinished(cheer), 1050);
    return () => clearTimeout(timer);
  }, [cheer]);
  useEffect(() => {
    if (!animate) return;
    let timer: ReturnType<typeof setTimeout>;
    const next = (closed: boolean) => {
      timer = setTimeout(() => {
        setBlink(closed);
        next(!closed);
      }, closed ? 2600 + Math.random() * 3200 : 140);
    };
    next(true);
    const follow = (event: PointerEvent) => {
      const box = root.current?.getBoundingClientRect();
      if (!box?.width || event.pointerType === "touch") return;
      const x = (event.clientX - box.left) / box.width - 0.5, y = (event.clientY - box.top) / box.height - 0.55;
      const length = Math.max(1, Math.hypot(x, y) * 2.4);
      root.current?.style.setProperty("--look-x", (x / length).toFixed(3));
      root.current?.style.setProperty("--look-y", (y / length).toFixed(3));
    };
    window.addEventListener("pointermove", follow, { passive: true });
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointermove", follow);
    };
  }, [animate]);
  const face = !animate ? "open" : finished !== cheer ? "happy" : blink ? "closed" : "open";
  return (
    <div ref={root} className="cw-doll" data-face={face} data-night={look.skin === "night" || undefined} aria-hidden="true">
      <div className="cw-sway">
        <OutfitLayers look={look} live />
      </div>
    </div>
  );
}
