"use client";
import "./cloudy-art.css";
import type { ReactNode } from "react";
import { CLOUDY_OUTLINE, CLOUDY_PUFFS } from "@/lib/cloudy-shape";
import type { CloudySkin } from "@/lib/cloudy-accessories";
import { useCloudyPaint } from "./cloudy-materials";

/**
 * The cloud's volume uses gradients only. SVG filters are deliberately avoided:
 * animated filter layers kept old frames visible in some browsers.
 */
export function CloudyBody({ skin = "classic" }: { skin?: CloudySkin }) {
  const { id, fill } = useCloudyPaint();
  return (
    <g className="cloudy-volume" data-skin={skin}>
      <defs>
        <clipPath id={`${id}-clip`}>
          <path d={CLOUDY_OUTLINE} />
        </clipPath>
        <linearGradient id={`${id}-base`} x1=".3" y1="0" x2=".62" y2="1">
          <stop offset="0" className="cloudy-tone-light" />
          <stop offset=".55" className="cloudy-tone-mid" />
          <stop offset="1" className="cloudy-tone-shade" />
        </linearGradient>
        <radialGradient id={`${id}-puff`} cx=".42" cy=".38" r=".62" fx=".34" fy=".26">
          <stop offset="0" className="cloudy-tone-light" />
          <stop offset=".52" className="cloudy-tone-light" stopOpacity=".8" />
          <stop offset=".8" className="cloudy-tone-mid" stopOpacity=".75" />
          <stop offset="1" className="cloudy-tone-shade" stopOpacity=".78" />
        </radialGradient>
        <radialGradient id={`${id}-belly`} cx=".48" cy=".36" r=".62">
          <stop offset="0" className="cloudy-tone-light" />
          <stop offset=".6" className="cloudy-tone-light" stopOpacity=".85" />
          <stop offset="1" className="cloudy-tone-light" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-floor`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className="cloudy-tone-deep" stopOpacity="0" />
          <stop offset="1" className="cloudy-tone-deep" stopOpacity=".62" />
        </linearGradient>
        <radialGradient id={`${id}-gloss`}>
          <stop offset="0" stopColor="#fff" stopOpacity=".95" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path
        className="cloudy-outline"
        d={CLOUDY_OUTLINE}
        fill={fill("base")}
      />
      <g clipPath={fill("clip")}>
        <g className="cloudy-puffs">
          {CLOUDY_PUFFS.map((puff, index) => (
            <circle
              key={index}
              className="cloudy-puff"
              cx={puff.x}
              cy={puff.y}
              r={puff.r}
              fill={fill("puff")}
            />
          ))}
        </g>
        <ellipse cx="60" cy="55" rx="37" ry="19" fill={fill("belly")} />
        <rect x="4" y="58" width="114" height="24" fill={fill("floor")} />
        <path
          className="cloudy-bounce"
          d="M18 70C22 74.5 27 75.2 33 75.2H97C104 75.2 109 73.5 112 69.5"
          strokeWidth="1.6"
          strokeLinecap="round"
          fill="none"
        />
        <g className="cloudy-shine">
          <ellipse cx="42" cy="22" rx="11" ry="6" fill={fill("gloss")} transform="rotate(-30 42 22)" />
          <ellipse cx="84" cy="32" rx="9" ry="4.5" fill={fill("gloss")} transform="rotate(-12 84 32)" />
          <ellipse cx="14" cy="51" rx="4.5" ry="7" fill={fill("gloss")} opacity=".8" transform="rotate(18 16 52)" />
        </g>
        {skin === "night" && (
          <g className="cloudy-skin-stars" fill="#fff6c9">
            <path d="m24 47 1 2.6 2.6 1-2.6 1-1 2.6-1-2.6-2.6-1 2.6-1Z" />
            <path d="m95 47 .8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8Z" />
            <circle cx="42" cy="28" r="1" />
            <circle cx="92" cy="36" r="1.2" />
            <circle cx="104" cy="60" r=".9" />
            <circle cx="55" cy="20" r=".9" />
          </g>
        )}
        {skin === "candy" && (
          <g className="cloudy-skin-sprinkles" strokeWidth="2.2" strokeLinecap="round">
            <path d="m44 24 2.4 1.4" stroke="#fff" />
            <path d="m64 23-1.6 2.4" stroke="#8fd3ff" />
            <path d="m30 38 1 2.6" stroke="#fff2a6" />
            <path d="m92 34 2.4-1.2" stroke="#fff" />
            <path d="m17 55 2 1.6" stroke="#8fd3ff" />
            <path d="m104 55-1.4 2.2" stroke="#fff2a6" />
          </g>
        )}
        {skin === "gold" && (
          <g fill="#fffbe0">
            <path d="m35 25 1 3 3 1-3 1-1 3-1-3-3-1 3-1Z" />
            <path d="m97 48 .8 2.4 2.4.8-2.4.8-.8 2.4-.8-2.4-2.4-.8 2.4-.8Z" />
          </g>
        )}
      </g>
      <path className="cloudy-edge" d={CLOUDY_OUTLINE} fill="none" strokeWidth="1" />
    </g>
  );
}

function HandShade({ id }: { id: string }) {
  return (
    <defs>
      <radialGradient id={`${id}-hand`} cx=".4" cy=".3" r=".78">
        <stop offset="0" className="cloudy-tone-light" />
        <stop offset=".55" className="cloudy-tone-mid" />
        <stop offset="1" className="cloudy-tone-shade" />
      </radialGradient>
    </defs>
  );
}

/** Small mitts. Motion CSS moves each one from the shoulder. */
export function CloudyHands({ skin = "classic" }: { skin?: CloudySkin }) {
  const { id, fill } = useCloudyPaint();
  const mitt = (side: "left" | "right", x: number): ReactNode => (
    <g className={`cloudy-hand cloudy-hand-${side}`}>
      <ellipse cx={x} cy="66" rx="6" ry="5.2" fill={fill("hand")} className="cloudy-edge" strokeWidth=".9" />
      <ellipse cx={x - 1.6} cy="63.8" rx="2.4" ry="1.4" fill="#fff" opacity=".7" />
    </g>
  );
  return (
    <g className="cloudy-hands" data-skin={skin}>
      <HandShade id={id} />
      {mitt("left", 11)}
      {mitt("right", 112)}
    </g>
  );
}

/** 6-7: both arms reach out from behind, open palms carrying the numbers. */
export function CloudyOpenHands({ skin = "classic" }: { skin?: CloudySkin }) {
  const { id, fill } = useCloudyPaint();
  // Drawn once for the right side; the left one is its mirror image.
  const palm = (
    <g fill={fill("hand")} className="cloudy-edge" strokeWidth=".9" strokeLinejoin="round">
      <path d="M-34-1Q-14 5 1 3.2L2 9.4Q-14 12-34 7Z" />
      <path d="M0 2.6C2 1.4 5 2.8 9 2.4 13 2 17-1.4 19.6-3.2 22.4-5 24.4-1.8 22 .6 18.6 5.6 13.6 11 7 11 2 11-1.4 7.4 0 2.6Z" />
      <path d="M4.2 3.4C2.6 0 2.4-3.4 4.4-4.6 6.6-5.6 7.8-2.6 8.6 2.6" />
      <path d="M13.6 1.4Q15.6 2.6 17.4 1.6M10.8 3.4Q13 5 15.2 4" fill="none" strokeLinecap="round" />
    </g>
  );
  return (
    <g className="cloudy-hands cloudy-six-seven" data-skin={skin}>
      <HandShade id={id} />
      <g className="cloudy-hand cloudy-hand-left">
        <g transform="translate(4 59) scale(-1.12 1.12)">{palm}</g>
        <text className="cloudy-digit" x="-12" y="48">6</text>
      </g>
      <g className="cloudy-hand cloudy-hand-right">
        <g transform="translate(118 59) scale(1.12)">{palm}</g>
        <text className="cloudy-digit" x="134" y="48">7</text>
      </g>
    </g>
  );
}
