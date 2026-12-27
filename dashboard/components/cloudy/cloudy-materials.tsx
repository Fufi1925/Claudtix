"use client";
import { useId } from "react";

/** Light from the upper left: highlight, body colour, shaded side. */
export const CLOUDY_MATERIALS = {
  red: ["#ff9a9e", "#e4495c", "#9c1f39"],
  coral: ["#ffc2ad", "#f4826b", "#b9483f"],
  pink: ["#ffd9e6", "#ff9dbd", "#cf5b87"],
  gold: ["#fff3bd", "#f9c548", "#b9771c"],
  orange: ["#ffd9a0", "#f79a3e", "#b85a17"],
  sky: ["#d3eaff", "#7fb4f2", "#3d6fb5"],
  navy: ["#6f8bc0", "#33497a", "#18233f"],
  denim: ["#a9cbec", "#5b8dc4", "#30598c"],
  mint: ["#d9f7e4", "#8ed0ac", "#4a8f71"],
  forest: ["#a9d99a", "#5aa765", "#2c6a43"],
  violet: ["#d9ccff", "#9279e0", "#51399c"],
  lilac: ["#f0e2ff", "#c9a5ec", "#8961b8"],
  cream: ["#fffdf6", "#f5e8d2", "#c9b190"],
  white: ["#ffffff", "#eef2f9", "#b3c0d6"],
  tan: ["#f3dcb4", "#cfa670", "#8a653a"],
  brown: ["#c99a70", "#8b5a3a", "#4d2e1e"],
  steel: ["#f1f5fb", "#a9b6ca", "#5f6f89"],
  black: ["#6a7288", "#2c3245", "#11141f"],
} as const;
export type CloudyMaterial = keyof typeof CLOUDY_MATERIALS;

/** SVG ids are document-wide, so every drawing gets its own prefix. */
export function useCloudyPaint() {
  const id = "cl" + useId().replace(/[^a-zA-Z0-9]/g, "");
  return { id, fill: (name: string) => `url(#${id}-${name})` };
}
export function CloudyMaterialDefs({
  id,
  use,
}: {
  id: string;
  use: readonly CloudyMaterial[];
}) {
  return (
    <>
      {use.map((name) => {
        const [light, base, dark] = CLOUDY_MATERIALS[name];
        return (
          <radialGradient
            key={name}
            id={`${id}-${name}`}
            cx=".34"
            cy=".2"
            r="1.02"
            fx=".3"
            fy=".14"
          >
            <stop offset="0" stopColor={light} />
            <stop offset=".46" stopColor={base} />
            <stop offset="1" stopColor={dark} />
          </radialGradient>
        );
      })}
    </>
  );
}
