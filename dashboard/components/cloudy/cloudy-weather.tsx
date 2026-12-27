"use client";
import { useCloudyPaint } from "./cloudy-materials";

/** Rain and lightning only. The expression belongs to the face itself. */
export function CloudyWeather({ storm }: { storm: boolean }) {
  const { id, fill } = useCloudyPaint();
  if (!storm) return null;
  return (
    <g className="cloudy-weather" pointerEvents="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-bolt`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff6c4" />
          <stop offset="1" stopColor="#f5b433" />
        </linearGradient>
      </defs>
      <g fill="#8fc4f2">
        {[24, 38, 52, 70].map((x, index) => (
          <path
            key={x}
            className="cloudy-raindrop"
            style={{ animationDelay: `${index * -0.42}s` }}
            d={`M${x} 82q3.200 4.200 0 6.500-3.200-2.300 0-6.500Z`}
          />
        ))}
      </g>
      <path
        className="cloudy-storm-bolt"
        d="M92 70 82 83h7.500l-3.500 12L101 79h-8.500l5-9Z"
        fill={fill("bolt")}
        stroke="#b9771c"
        strokeWidth=".8"
        strokeLinejoin="round"
      />
    </g>
  );
}
