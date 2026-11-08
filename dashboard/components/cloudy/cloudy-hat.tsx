import type { CloudyHat } from "@/lib/cloudy-accessories";
import { christmasHatLocked } from "@/lib/christmas-hat";

/** Accessory art only. Previews never mount another Cloudy figure. */
export function CloudyHatArt({ hat, preview = false }: { hat: CloudyHat; preview?: boolean }) {
  const santa = !preview && christmasHatLocked();
  if (hat === "none" && !santa) return null;
  // The top cloud lobe is centred at (50, 14). Attach every old drawing to
  // that lobe, rather than placing a differently sized brim over the eyes.
  return (
    <g
      className="cloudy-hat-art"
      data-christmas-hat={santa ? "true" : undefined}
      transform="translate(50 23) scale(0.82) translate(-53 -26)"
    >
      {santa ? <SantaHatDrawing /> : <CloudyHatDrawing hat={hat} />}
    </g>
  );
}

export function SantaHatDrawing() {
  return <g>
    <path data-snow-shape="hat" d="M29 23Q29 2 46-4q19-8 31 5 9 9 5 19l-9-3q2-9-7-11l4 18Z" fill="#c53747" stroke="#8f2431" strokeWidth="1.2" />
    <path d="M36 19Q37 3 49 1" fill="none" stroke="#ed7a83" strokeWidth="3" strokeLinecap="round" opacity=".7" />
    <path d="M61 2q10 1 12 12l-7 6" fill="none" stroke="#9f2838" strokeWidth="3" strokeLinecap="round" />
    <path d="M29 21q3-4 7-1 4-3 8-1 4-3 8-1 4-2 8 0 5-2 8 1 5-1 6 3l-1 6q-5 2-8 0-4 3-8 1-5 2-8 0-5 3-8 0-6 2-8-1-6 1-5-7Z" fill="#faf7f2" stroke="#ded9d4" strokeWidth="1" />
    <circle cx="81" cy="21" r="6.2" fill="#faf7f2" stroke="#ded9d4" strokeWidth="1" />
    <circle cx="79.5" cy="19.5" r="2.4" fill="white" />
  </g>;
}

function CloudyHatDrawing({ hat }: { hat: CloudyHat }) {
  switch (hat) {
    case "cap":
      return (
        <g>
          <path d="M32 22q3-22 26-15 13 3 14 16Z" fill="#76aff1" />
          <path d="M31 22h49q3 7-9 7H33Z" fill="#a3ccff" />
        </g>
      );
    case "party":
      return (
        <g>
          <path d="M33 25 51 1l18 24Z" fill="#c9b3ff" />
          <path d="m40 16 18 2m-12-9 9 1" stroke="#ffcf72" strokeWidth="3" />
          <circle cx="51" cy="3" r="3" fill="#ffbecf" />
        </g>
      );
    case "top":
      return (
        <g>
          <path d="M34 5h33l-2 20H36Z" fill="#283449" />
          <path d="M35 19h31v5H35Z" fill="#a9cfff" />
          <path
            d="M28 25h47"
            stroke="#283449"
            strokeWidth="5"
            strokeLinecap="round"
          />
        </g>
      );
    case "beanie":
      return (
        <g>
          <path d="M30 25q1-20 23-20t22 20Z" fill="#f5b8b2" />
          <path
            d="M38 10v13m10-16v16m10-16v16m10-13v13"
            stroke="#d88789"
            strokeWidth="2"
          />
          <rect x="28" y="22" width="49" height="8" rx="4" fill="#f9d3c9" />
          <circle cx="53" cy="5" r="5" fill="#f9d3c9" />
        </g>
      );
    case "beret":
      return (
        <g>
          <path d="M27 21q3-17 28-17t22 17q-26 10-50 0Z" fill="#bc89dc" />
          <path
            d="m55 5 3-4"
            stroke="#885bad"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path d="M34 24h34" stroke="#885bad" strokeWidth="5" />
        </g>
      );
    case "crown":
      return (
        <g>
          <path
            d="m31 26-3-18 13 9 11-15 10 15 14-9-4 18Z"
            fill="#ffcf72"
            stroke="#d59b38"
            strokeWidth="1.5"
          />
          <path d="m51 15 2 4 4 1-3 3v4l-3-2-4 2 1-4-3-3 4-1Z" fill="#fff6c5" />
        </g>
      );
    case "flower":
      return (
        <g>
          <path d="M28 26q24-18 49 0" stroke="#7eae85" strokeWidth="4" />
          {[32, 45, 59, 73].map((x, i) => (
            <g
              key={x}
              transform={`translate(${x} ${i === 0 || i === 3 ? 23 : 18})`}
              fill={i % 2 ? "#d1b5f7" : "#ffc1d6"}
            >
              <circle cy="-4" r="4" />
              <circle cx="4" r="4" />
              <circle cy="4" r="4" />
              <circle cx="-4" r="4" />
              <circle r="2.5" fill="#ffdb79" />
            </g>
          ))}
        </g>
      );
    case "wizard":
      return (
        <g>
          <path d="M30 27 50 0q3 8 16 11L63 27Z" fill="#7986ca" />
          <path
            d="M26 27q24-8 48 0"
            stroke="#aab6f1"
            strokeWidth="7"
            strokeLinecap="round"
          />
          <path d="m47 13 2 3 4 1-3 2v4l-3-2-4 1 1-4-2-2 4-1Z" fill="#ffe8a2" />
        </g>
      );
    case "pirate":
      return (
        <g>
          <path
            d="M26 27q-10-14 5-13 18 2 22-12 5 14 21 12 14-1 4 13Z"
            fill="#34465d"
            stroke="#aab6ce"
            strokeWidth="1.5"
          />
          <circle cx="53" cy="16" r="5" fill="#f2f6ff" />
          <path d="m47 23 12-6m-12 0 12 6" stroke="#f2f6ff" strokeWidth="2" />
          <circle cx="51" cy="15" r="1" fill="#34465d" />
          <circle cx="55" cy="15" r="1" fill="#34465d" />
        </g>
      );
    case "headphones":
      return (
        <g>
          <path
            d="M22 46V32q0-25 39-25t38 25v11"
            stroke="#849ada"
            strokeWidth="6"
          />
          <path d="M26 32q0-18 35-18t33 18" stroke="#c9d5ff" strokeWidth="3" />
          <rect x="17" y="32" width="12" height="22" rx="6" fill="#aebde9" />
          <rect x="96" y="32" width="12" height="22" rx="6" fill="#aebde9" />
        </g>
      );
    case "halo":
      return (
        <g>
          <ellipse
            cx="53"
            cy="8"
            rx="25"
            ry="6"
            stroke="#ffdc83"
            strokeWidth="4"
          />
          <ellipse
            cx="53"
            cy="8"
            rx="25"
            ry="6"
            stroke="#fff4ce"
            strokeWidth="1.5"
          />
          <path d="m84 2 2 3 3 1-3 1-2 3-1-3-3-1 3-1Z" fill="#ffe69c" />
        </g>
      );
    case "bunny":
      return (
        <g>
          <path
            d="M35 27Q22-3 35 1q13 1 12 26M58 25Q60-4 72 2q10 5-3 25"
            fill="#f6f1f4"
            stroke="#d8cddd"
            strokeWidth="1.5"
          />
          <path
            d="M36 7q5 8 5 15M69 8q-4 6-5 13"
            stroke="#ffc1d6"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path d="M29 28q21-10 46 0" stroke="#d8cddd" strokeWidth="4" />
        </g>
      );
    case "cat":
      return (
        <g>
          <path
            d="m29 29 1-26 23 20L71 3l7 27"
            fill="#a4b3c9"
            stroke="#758aa7"
            strokeWidth="2"
          />
          <path d="m35 21 1-11 10 10m15 0 9-10 3 13" fill="#ffc1d6" />
        </g>
      );
    case "chef":
      return (
        <g>
          <path
            d="M32 23q-16-3-11-15 4-9 16-4 10-9 21 0 13-6 19 4 6 12-8 15v7H33Z"
            fill="#fff8eb"
            stroke="#d6c8ad"
            strokeWidth="1.5"
          />
          <path d="M33 22h36v8H33Z" fill="#f2e5ce" />
          <path d="M43 8v9m13-9v9m9-8v8" stroke="#e5d7bc" strokeWidth="2" />
        </g>
      );
    case "explorer":
      return (
        <g>
          <path
            d="M32 23 37 6h30l5 17Z"
            fill="#d7b88a"
            stroke="#a4865e"
            strokeWidth="1.5"
          />
          <path d="M34 18h36v6H34Z" fill="#9eb69b" />
          <path
            d="M23 26q29-9 59 0"
            stroke="#d7b88a"
            strokeWidth="8"
            strokeLinecap="round"
          />
          <path d="M66 18q2-13 10-14-1 10-10 14Z" fill="#93afa0" />
        </g>
      );
    default:
      return null;
  }
}
