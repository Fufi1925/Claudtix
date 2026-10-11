"use client";

/** Weather stays in the existing face SVG: no extra pet, filters or shared IDs. */
export function CloudyWeather({ storm }: { storm: boolean }) {
  if (!storm) return null;

  return (
    <g className="cloudy-weather" pointerEvents="none" aria-hidden="true">
      <g
        className="cloudy-storm-contours"
        stroke="#344960"
        strokeWidth="2"
        strokeLinecap="round"
        opacity=".42"
      >
        <path d="M11 57q0 10 10 14M99 37q7 6 7 15M91 74h8q8 0 12-5" />
      </g>
      <g
        className="cloudy-storm-brows"
        stroke="#d6e3f4"
        strokeWidth="2.5"
        strokeLinecap="round"
      >
        <path d="M38 39q5-1 11 3M72 42q6-4 11-3" />
      </g>
      <path
        className="cloudy-storm-mouth"
        d="M55 65q6-2 12 0"
        stroke="#22344a"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <g
        className="cloudy-storm-rain"
        stroke="#9dc9ef"
        strokeWidth="2.5"
        strokeLinecap="round"
      >
        <path className="cloudy-raindrop cloudy-raindrop-one" d="m23 79-2 6" />
        <path className="cloudy-raindrop cloudy-raindrop-two" d="m38 79-2 6" />
        <path
          className="cloudy-raindrop cloudy-raindrop-three"
          d="m73 79-2 6"
        />
      </g>
      <g className="cloudy-storm-bolt">
        <path
          d="m93 71-8 10h8l-3 8 14-13h-9l4-5Z"
          fill="#ffe3a3"
          stroke="#d1a254"
          strokeWidth=".9"
          strokeLinejoin="round"
        />
        <path
          d="m94 74-5 5h7l-2 5"
          stroke="#fff3cf"
          strokeWidth="1.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </g>
  );
}
