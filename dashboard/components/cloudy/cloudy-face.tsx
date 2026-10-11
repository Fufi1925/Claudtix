"use client";
import type { CloudyAccessories } from "@/lib/cloudy";

export type CloudyAction =
  | "idle"
  | "curious"
  | "sleepy"
  | "sad"
  | "yawning"
  | "waving"
  | "proud"
  | "playful"
  | "backflip"
  | "orbit";

/** Keep the same vector and pupils mounted throughout every expression. */
export function CloudyFace({
  happy = false,
  action = "idle",
  accessories,
  evening = false,
}: {
  happy?: boolean;
  action?: CloudyAction;
  accessories?: CloudyAccessories;
  evening?: boolean;
}) {
  return (
    <svg
      width="96"
      height="72"
      viewBox="0 0 120 90"
      fill="none"
      aria-hidden="true"
      className="cloudy-face"
      data-happy={happy ? "true" : "false"}
      data-action={action}
    >
      <path
        className="cloudy-outline"
        d="M29 77C15 77 6 68 6 57c0-10 7-19 18-21 2-13 12-22 25-22 11 0 20 6 25 15 3-2 7-3 11-3 12 0 22 10 22 22v1c6 2 10 7 10 13 0 9-8 15-19 15H29Z"
        fill="#fff"
        stroke="#dce6ef"
        strokeWidth="1.6"
      />
      <path
        d="M29 39c1-10 9-17 18-17"
        stroke="#fff"
        strokeWidth="4"
        strokeLinecap="round"
        opacity=".85"
      />
      <path
        d="M18 64c3 6 7 8 14 8h65c7 0 12-2 15-6"
        stroke="#eef3f9"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <g className="cloudy-blink">
        <g className="cloudy-sleepy-eyes">
          <path
            d="M39 52q5 4 10 0M72 52q5 4 10 0"
            stroke="#283449"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </g>
        <g className="cloudy-playful-eyes">
          <path
            d="M39 51q5 5 10 0"
            stroke="#283449"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <ellipse cx="77" cy="51" rx="3.8" ry="5.7" fill="#283449" />
          <circle cx="78.3" cy="49.8" r="1.4" fill="white" />
        </g>
        <g className="cloudy-happy-eyes">
          <path
            d="M39 53q5-8 10 0M72 53q5-8 10 0"
            stroke="#283449"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
        </g>
        <g className="cloudy-open-eyes">
          <ellipse cx="44" cy="51" rx="8.2" ry="9" fill="#edf3f9" />
          <ellipse cx="77" cy="51" rx="8.2" ry="9" fill="#edf3f9" />
          <g className="cloudy-pupils" transform="translate(0 0)">
            <ellipse cx="44" cy="51" rx="3.8" ry="5.7" fill="#283449" />
            <ellipse cx="77" cy="51" rx="3.8" ry="5.7" fill="#283449" />
            <circle cx="45.3" cy="49.8" r="1.4" fill="white" />
            <circle cx="78.3" cy="49.8" r="1.4" fill="white" />
          </g>
        </g>
      </g>
      <g className="cloudy-curious-brows" stroke="#70849b" strokeWidth="2">
        <path d="M38 37q5-5 10-2M72 37q5-2 10 1" strokeLinecap="round" />
      </g>
      <g className="cloudy-sad-brows" stroke="#70849b" strokeWidth="2">
        <path d="M38 40q5 0 10-3M72 37q5 3 10 3" strokeLinecap="round" />
      </g>
      <ellipse
        className="cloudy-cheek"
        cx="32"
        cy="62"
        rx="7"
        ry="3.2"
        fill="#ffbecf"
        opacity={happy ? ".85" : ".45"}
      />
      <ellipse
        className="cloudy-cheek"
        cx="89"
        cy="62"
        rx="7"
        ry="3.2"
        fill="#ffbecf"
        opacity={happy ? ".85" : ".45"}
      />
      <path
        className="cloudy-happy-mouth"
        d="M53 61q8 14 16 0Z"
        fill="#283449"
      />
      <path
        className="cloudy-happy-mouth"
        d="M57 66q4-3 8 0-4 5-8 0Z"
        fill="#ff9cba"
      />
      <path
        d="M56 63q5 5 10 0"
        className="cloudy-idle-mouth"
        stroke="#283449"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <ellipse
        className="cloudy-yawn-mouth"
        cx="61"
        cy="64"
        rx="4.8"
        ry="6.3"
        fill="#283449"
      />
      <path
        className="cloudy-sad-mouth"
        d="M56 65q5-5 10 0"
        stroke="#283449"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <g className="cloudy-accessories">
        {accessories?.hat === "cap" && (
          <g>
            <path
              d="M32 22q3-22 26-15 13 3 14 16Z"
              fill="#76aff1"
              stroke="#4779b9"
              strokeWidth="1.5"
            />
            <path d="M31 22h49q3 7-9 7H33Z" fill="#a3ccff" />
          </g>
        )}
        {accessories?.hat === "party" && (
          <g>
            <path
              d="M33 25 51 0l18 25Z"
              fill="#c9b3ff"
              stroke="#9881ce"
              strokeWidth="1.5"
            />
            <path d="m40 16 18 2m-12-9 9 1" stroke="#ffcf72" strokeWidth="3" />
            <circle cx="51" cy="2" r="3" fill="#ffbecf" />
          </g>
        )}
        {accessories?.hat === "top" && (
          <g>
            <path
              d="M34 5h33l-2 20H36Z"
              fill="#283449"
              stroke="#728baa"
              strokeWidth="1.5"
            />
            <path d="M35 19h31v5H35Z" fill="#a9cfff" />
            <path
              d="M28 25h47"
              stroke="#283449"
              strokeWidth="5"
              strokeLinecap="round"
            />
          </g>
        )}
        {(!accessories || accessories.hat === "none") && evening && (
          <g className="cloudy-nightcap">
            <path
              d="M32 25Q36 3 53 4q22-2 28 12L66 13l-1 13Z"
              fill="#a9cfff"
              stroke="#80a9dc"
              strokeWidth="1.4"
            />
            <path
              d="M32 25q16-6 33 1"
              stroke="#f5f8ff"
              strokeWidth="6"
              strokeLinecap="round"
            />
            <circle cx="81" cy="17" r="5" fill="#f5f8ff" />
          </g>
        )}
        {accessories?.bow && (
          <g>
            <path
              d="M48 67 35 61v18l13-7 13 7V61Z"
              fill="#ff9cba"
              stroke="#d56b91"
              strokeWidth="1.2"
            />
            <circle cx="48" cy="69" r="4" fill="#ffc8da" />
          </g>
        )}
        {accessories?.glasses && (
          <g stroke="#283449" strokeWidth="2.4">
            <path
              d="M32 44h21v13q-10 8-20-1Zm35 0h22v12q-11 9-21 1Z"
              fill="#34465d"
            />
            <path d="M54 47q6-4 13 0M27 45h6m56 0h5" />
            <path d="m37 48 8-1m28 1 8-1" stroke="#a9cfff" opacity=".7" />
          </g>
        )}
      </g>
    </svg>
  );
}
