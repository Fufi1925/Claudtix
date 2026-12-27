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
        data-snow-shape="cloud"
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
        <ellipse cx="61" cy="53" rx="35" ry="23" fill={fill("belly")} />
        <rect x="4" y="58" width="114" height="24" fill={fill("floor")} />
        <path
          className="cloudy-bounce"
          d="M20 73C32 78.5 46 79 61 79S90 78 102 73"
          strokeWidth="1.6"
          strokeLinecap="round"
          fill="none"
        />
        <g className="cloudy-shine">
          <ellipse cx="54" cy="17" rx="12" ry="6.5" fill={fill("gloss")} transform="rotate(-22 54 17)" />
          <ellipse cx="32" cy="31" rx="8" ry="5" fill={fill("gloss")} transform="rotate(-34 32 31)" />
          <ellipse cx="16" cy="52" rx="5" ry="7" fill={fill("gloss")} opacity=".8" transform="rotate(18 16 52)" />
        </g>
        {skin === "night" && (
          <g className="cloudy-skin-stars" fill="#fff6c9">
            <path d="m24 47 1 2.6 2.6 1-2.6 1-1 2.6-1-2.6-2.6-1 2.6-1Z" />
            <path d="m95 47 .8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8Z" />
            <circle cx="42" cy="28" r="1" />
            <circle cx="87" cy="31" r="1.2" />
            <circle cx="104" cy="60" r=".9" />
            <circle cx="62" cy="13" r=".9" />
          </g>
        )}
        {skin === "candy" && (
          <g className="cloudy-skin-sprinkles" strokeWidth="2.2" strokeLinecap="round">
            <path d="m46 17 2.4 1.4" stroke="#fff" />
            <path d="m76 16-1.6 2.4" stroke="#8fd3ff" />
            <path d="m32 32 1 2.6" stroke="#fff2a6" />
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

/** Small mitts. Motion CSS moves each one from the shoulder. */
export function CloudyHands({ skin = "classic" }: { skin?: CloudySkin }) {
  const { id, fill } = useCloudyPaint();
  const mitt = (side: "left" | "right", x: number): ReactNode => (
    <g className={`cloudy-hand cloudy-hand-${side}`}>
      <ellipse cx={x} cy="67" rx="7.2" ry="6.4" fill={fill("hand")} className="cloudy-edge" strokeWidth=".9" />
      <ellipse cx={x - 2} cy="64.4" rx="3" ry="1.8" fill="#fff" opacity=".7" />
    </g>
  );
  return (
    <g className="cloudy-hands" data-skin={skin}>
      <defs>
        <radialGradient id={`${id}-hand`} cx=".4" cy=".3" r=".78">
          <stop offset="0" className="cloudy-tone-light" />
          <stop offset=".55" className="cloudy-tone-mid" />
          <stop offset="1" className="cloudy-tone-shade" />
        </radialGradient>
      </defs>
      {mitt("left", 12)}
      {mitt("right", 110)}
    </g>
  );
}
