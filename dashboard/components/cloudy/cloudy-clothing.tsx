"use client";
import type { ReactNode } from "react";
import type { CloudyOutfit } from "@/lib/cloudy-accessories";
import { CLOUDY_COLLAR, CLOUDY_FABRIC, CLOUDY_OUTLINE } from "@/lib/cloudy-shape";
import {
  CloudyMaterialDefs,
  useCloudyPaint,
  type CloudyMaterial,
} from "./cloudy-materials";

type Paint = (name: string) => string;
type Garment = {
  use: CloudyMaterial[];
  /** Base cloth in the shared cut. */
  fabric?: CloudyMaterial;
  collar?: string;
  /** Details on the cloth, trimmed to the same cut. */
  detail?: (paint: Paint) => ReactNode;
  /** Parts which may hang over the edge. */
  over?: (paint: Paint) => ReactNode;
  back?: (paint: Paint) => ReactNode;
};
const feather = "M0 0C-8-16-25-22-36-17C-33-13-30-11-27-10C-32-8-35-5-36-1C-31 0-28 0-25-1C-28 2-29 5-28 9C-18 11-6 8 0 0Z";

const GARMENTS: Record<Exclude<CloudyOutfit, "none">, Garment> = {
  scarf: {
    use: ["red", "cream"],
    over: (p) => (
      <>
        <path d="M33 71 47 73 45 92Q38 94 31 91Z" fill={p("red")} />
        <path d="M32.5 79 46 81M31.7 86 45.5 87.5" stroke="#fff3e2" strokeWidth="2.4" />
        <path d="m32 91-.6 3.5M36 92.4l-.3 3.5M40.5 92.6l.1 3.5M44.5 92l.4 3.4" stroke="#d5455a" strokeWidth="1.7" strokeLinecap="round" />
        <path d="M9 61Q24 67 35 68.5Q61 74 87 68.5Q99 67 113 61Q117 66 113 71Q90 80 61 80.5T9 71Q5 66 9 61Z" fill={p("red")} />
        <path d="M17 64.5 15 73M27 67.5 25 76M39 69.5 37.5 78.5M52 71l-.7 9M66 71.2l.5 9M79 70l1.3 9M91 68l2.2 8.5M102 65.5 105 74" stroke="#fff3e2" strokeWidth="2.6" opacity=".9" />
        <ellipse cx="39.5" cy="74" rx="8" ry="6.5" fill={p("red")} />
        <path d="M34 71.5q4-2.5 9-.5" stroke="#ffd0cf" strokeWidth="1.6" strokeLinecap="round" />
      </>
    ),
  },
  sweater: {
    use: ["mint", "gold"],
    fabric: "mint",
    collar: "#e9fbf0",
    detail: () => (
      <>
        <path d="m0 80 6-5 6 5 6-5 6 5 6-5 6 5 6-4M122 80l-6-5-6 5-6-5-6 5-6-5-6 5-6-4" stroke="#f3fff7" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M10 84Q61 93 112 84" stroke="#3f8468" strokeWidth="1.3" opacity=".6" />
        <path d="M22 87v5M31 88.5v5M40 89.5v5M49 90v5M58 90v5M67 90v5M76 90v5M85 89.5v5M94 88.5v5M102 87v5" stroke="#3f8468" strokeWidth="1.2" opacity=".45" />
      </>
    ),
    over: (p) => <path d="m61 71.5 2.8 5.7 6.3.9-4.5 4.4 1 6.3-5.6-3-5.6 3 1-6.3-4.5-4.4 6.3-.9Z" fill={p("gold")} />,
  },
  hoodie: {
    use: ["sky", "navy"],
    fabric: "sky",
    collar: "#dcecff",
    back: (p) => (
      <>
        <path d={CLOUDY_OUTLINE} fill={p("sky")} stroke="#5c8fd0" strokeWidth="10" strokeLinejoin="round" />
        <path d="M17 38Q21 17 40 14.5Q48 3 63 3.5" stroke="#c6e0ff" strokeWidth="2" strokeLinecap="round" opacity=".8" />
      </>
    ),
    detail: () => (
      <>
        <path d="M43 91.5 48 81H74L79 91.5Q61 93.5 43 91.5Z" fill="#3d6fb5" opacity=".38" />
        <path d="M43 91.5 48 81H74L79 91.5" stroke="#dcecff" strokeWidth="1.2" opacity=".7" />
      </>
    ),
    over: () => (
      <>
        <path d="M51.5 70v8.5M70.5 70v8.5" stroke="#f4f9ff" strokeWidth="2.1" strokeLinecap="round" />
        <path d="M51.5 77.5v2.6M70.5 77.5v2.6" stroke="#33497a" strokeWidth="2.6" strokeLinecap="round" />
      </>
    ),
  },
  raincoat: {
    use: ["gold", "orange"],
    fabric: "gold",
    collar: "#fff2bd",
    detail: () => (
      <>
        <path d="M61 71V94" stroke="#a96b17" strokeWidth="1.5" opacity=".7" />
        <path d="M24 80.5 40 83M98 80.5 82 83" stroke="#a96b17" strokeWidth="2" strokeLinecap="round" opacity=".6" />
        <path d="M14 85Q61 95 108 85" stroke="#fff2bd" strokeWidth="1.5" opacity=".75" />
      </>
    ),
    over: (p) => (
      <>
        <path d="M61 71.3Q48 70.5 36 67L41 78 56 75.5ZM61 71.3Q74 70.5 86 67L81 78 66 75.5Z" fill={p("gold")} stroke="#c58a25" strokeWidth=".8" />
        <circle cx="66" cy="80" r="1.9" fill="#8c5410" />
        <circle cx="66" cy="86.5" r="1.9" fill="#8c5410" />
      </>
    ),
  },
  cape: {
    use: ["red", "gold"],
    back: (p) => (
      <g className="cloudy-outfit-cape">
        <path d="M17 50Q2 66-2 88Q9 84 17 89Q28 84 39 90Q50 85 61 90Q72 85 83 90Q94 84 105 89Q113 84 124 88Q120 66 105 50Z" fill={p("red")} />
        <path d="M13 62Q6 74 5 84M109 62Q116 74 117 84M30 78 28 85M92 78l2 7" stroke="#7d1730" strokeWidth="1.8" strokeLinecap="round" opacity=".5" />
      </g>
    ),
    over: (p) => (
      <>
        <path d="M10 61Q28 68 61 73Q94 68 112 61L111 66Q92 74 61 79Q30 74 11 66Z" fill={p("red")} />
        <circle cx="61" cy="76" r="5.4" fill={p("gold")} />
        <path d="m62.5 72-4 4.3h3l-1.6 3.6 4.2-4.7h-3Z" fill="#a4591c" />
      </>
    ),
  },
  overalls: {
    use: ["denim", "gold", "coral", "white"],
    fabric: "white",
    detail: (p) => (
      <>
        <path d="M0 66 122 68M0 72 122 74M0 78 122 80" stroke="#f4826b" strokeWidth="2.4" opacity=".75" />
        <path d="M0 80Q32 82 41 81V73Q61 76.5 81 73V81Q90 82 122 80V96H0Z" fill={p("denim")} />
        <path d="M52 79H70V86Q61 90 52 86Z" fill="#30598c" opacity=".5" />
        <path d="M44 76Q61 79 78 76M52 81H70" stroke="#e9f3ff" strokeWidth="1.1" strokeDasharray="2 1.6" />
      </>
    ),
    over: (p) => (
      <>
        <path d="M29 65.8 37 67.3 47 74.5 43 79ZM93 65.8 85 67.3 75 74.5 79 79Z" fill={p("denim")} />
        <circle cx="44.5" cy="76" r="2.3" fill={p("gold")} />
        <circle cx="77.5" cy="76" r="2.3" fill={p("gold")} />
      </>
    ),
  },
  sailor: {
    use: ["white", "navy", "red"],
    fabric: "white",
    detail: () => (
      <path d="M8 82Q61 92 114 82M10 85.5Q61 95.5 112 85.5" stroke="#33497a" strokeWidth="1.7" />
    ),
    over: (p) => (
      <>
        <path d="M7 61Q34 69 61 71.5 88 69 115 61Q117 70 108 76 92 80.5 79 79L61 74 43 79Q30 80.5 14 76 5 70 7 61Z" fill={p("navy")} />
        <path d="M12 67Q16 73.5 42 75.7L60 71.7M110 67Q106 73.5 80 75.7L62 71.7" stroke="#f6faff" strokeWidth="1.5" />
        <path d="M61 74.5 47 70.5Q43.5 77 48 82.5L61 78 74 82.5Q78.5 77 75 70.5Z" fill={p("red")} />
        <path d="M58.5 78 54 90 60 87.5 61 80 62 87.5 68 90 63.5 78Z" fill={p("red")} />
        <rect x="57.3" y="71.3" width="7.4" height="7.8" rx="2.8" fill={p("red")} stroke="#8d1c36" strokeWidth=".7" />
      </>
    ),
  },
  vest: {
    use: ["tan", "brown", "gold", "cream"],
    fabric: "cream",
    detail: (p) => (
      <>
        <path d="M0 58 40 67.5 56 96H0ZM122 58 82 67.5 66 96H122Z" fill={p("tan")} />
        <path d="M40 67.5 56 96M82 67.5 66 96" stroke="#7a5630" strokeWidth="2.6" />
        <path d="M20 77H37V86H20ZM85 77h17v9H85Z" fill={p("brown")} opacity=".8" />
        <path d="M20 79.5H37M85 79.5h17" stroke="#f3dcb4" strokeWidth="1.5" />
        <path d="M61 75v15" stroke="#b99a68" strokeWidth="1.2" />
      </>
    ),
    over: (p) => (
      <>
        <circle cx="28.5" cy="82" r="1.5" fill={p("gold")} />
        <circle cx="93.5" cy="82" r="1.5" fill={p("gold")} />
        <path d="m92 68.5 1.3 2.8 3 .4-2.2 2.1.6 3-2.7-1.5-2.7 1.5.6-3-2.2-2.1 3-.4Z" fill={p("gold")} />
      </>
    ),
  },
  poncho: {
    use: ["lilac", "gold"],
    over: (p) => (
      <>
        <path d="M9 59Q30 68 61 71.5 92 68 113 59Q119 70 118 82Q90 88 61 88T4 82Q3 70 9 59Z" fill={p("lilac")} />
        <path d="m6 74 7 3 7-4 8 5.5 8-4 8.5 5 8-4 8.5 4.5 8.5-4.5 8 4 8.5-5 8 4 8-5.5 7 4 7-3" stroke="#6b44a4" strokeWidth="2" strokeLinejoin="round" />
        <path d="M7 69Q30 77 61 79.5 92 77 115 69" stroke="#ffe4a0" strokeWidth="1.7" />
        <path d="M6 82.5v4M15 84.5v4M25 86v4M36 87.2v4M48 88v4M61 88.2v4M74 88v4M86 87.2v4M97 86v4M107 84.5v4M116 82.5v4" stroke="#a884d6" strokeWidth="1.9" strokeLinecap="round" />
      </>
    ),
  },
  astronaut: {
    use: ["white", "steel", "red", "sky"],
    fabric: "white",
    back: (p) => (
      <>
        <rect x="-3" y="35" width="21" height="42" rx="8" fill={p("steel")} />
        <rect x="104" y="35" width="21" height="42" rx="8" fill={p("steel")} />
        <path d="M3 43h8M111 43h8" stroke="#ff8a72" strokeWidth="2.8" strokeLinecap="round" />
      </>
    ),
    detail: () => (
      <>
        <path d="M24 74 30 94M98 74 92 94" stroke="#e4495c" strokeWidth="3.4" />
        <path d="M10 85Q61 95 112 85" stroke="#8b9ab3" strokeWidth="1.3" opacity=".7" />
      </>
    ),
    over: (p) => (
      <>
        <path d="M7 60Q30 68 61 71 92 68 115 60L115.5 66Q92 74.5 61 77.5 30 74.5 6.5 66Z" fill={p("steel")} />
        <path d="M13 64.5Q34 71.5 61 74" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" opacity=".85" />
        <rect x="44" y="79" width="34" height="10.5" rx="3.5" fill={p("steel")} stroke="#5f6f89" strokeWidth=".8" />
        <rect x="47.5" y="81.4" width="13" height="5.7" rx="1.7" fill={p("sky")} />
        <circle cx="66.5" cy="84.3" r="2.2" fill={p("red")} />
        <circle cx="72.5" cy="84.3" r="1.9" fill="#6fd3a0" />
      </>
    ),
  },
  apron: {
    use: ["cream", "coral"],
    over: (p) => (
      <>
        <path d="M12 73Q28 78 38 78.5M110 73Q94 78 84 78.5" stroke="#e2c79c" strokeWidth="3" strokeLinecap="round" />
        <path d="M33 66.3 43 70.5M89 66.3 79 70.5" stroke="#e2c79c" strokeWidth="3.2" strokeLinecap="round" />
        <path d="M42 69.3Q61 74.5 80 69.3L82 77Q92 79 91 86 90 92.5 61 93 32 92.5 31 86 30 79 40 77Z" fill={p("cream")} stroke="#cdb287" strokeWidth=".8" />
        <path d="M34 87Q61 92 88 87" stroke="#f4826b" strokeWidth="1.5" strokeDasharray="3 2" />
        <path d="M61 87C48.5 80 53 74.5 57.5 75.5Q60.3 76.2 61 78.5 61.7 76.2 64.5 75.5C69 74.5 73.5 80 61 87Z" fill={p("coral")} />
      </>
    ),
  },
  rainbow: {
    use: ["gold", "violet"],
    fabric: "violet",
    detail: () => (
      <g fill="none" strokeWidth="4.6">
        {["#f2788b", "#f9b45e", "#f7dc6f", "#79cb95", "#74aef0", "#a98be8"].map((color, index) => (
          <path key={color} d={`M0 ${60.5 + index * 4}Q30 ${69 + index * 4} 61 ${71.5 + index * 4}T122 ${60.5 + index * 4}`} stroke={color} />
        ))}
      </g>
    ),
    over: (p) => <path d="m91 68 2.3 4.7 5.2.7-3.8 3.6.9 5.2-4.6-2.5-4.6 2.5.9-5.2-3.8-3.6 5.2-.7Z" fill={p("gold")} />,
  },
  wings: {
    use: ["white", "sky"],
    back: (p) => (
      <>
        <g className="cloudy-wing cloudy-wing-left"><g transform="translate(18 52)"><path d={feather} fill={p("white")} /><path d="M-8-7Q-18-13-27-13M-9-3Q-18-5-28-3M-9 1Q-16 3-22 5" stroke="#9fb6d8" strokeWidth="1.4" strokeLinecap="round" /></g></g>
        <g className="cloudy-wing cloudy-wing-right"><g transform="translate(104 52) scale(-1 1)"><path d={feather} fill={p("white")} /><path d="M-8-7Q-18-13-27-13M-9-3Q-18-5-28-3M-9 1Q-16 3-22 5" stroke="#9fb6d8" strokeWidth="1.4" strokeLinecap="round" /></g></g>
      </>
    ),
  },
  robe: {
    use: ["violet", "gold", "navy"],
    fabric: "violet",
    detail: (p) => (
      <>
        <path d="M52 71 56 96H66L70 71Q61 73.5 52 71Z" fill={p("navy")} />
        <path d="M52 71 56 96M70 71 66 96" stroke="#f6cb5b" strokeWidth="1.7" />
        <path d="M8 83Q61 94 114 83" stroke="#f6cb5b" strokeWidth="2" />
        <path d="m27 72 1.3 3.2 3.2 1.3-3.2 1.3L27 81l-1.3-3.2-3.2-1.3 3.2-1.3ZM96 73l1.1 2.7 2.7 1.1-2.7 1.1L96 80.6l-1.1-2.7-2.7-1.1 2.7-1.1Z" fill="#ffe9a3" />
        <path d="M85 73.5a4 4 0 1 0 3 6.5 4.8 4.8 0 0 1-3-6.5Z" fill="#ffe9a3" />
        <circle cx="41" cy="75.5" r="1.3" fill="#ffe9a3" /><circle cx="37" cy="82" r="1" fill="#ffe9a3" />
      </>
    ),
    over: (p) => (
      <>
        <path d="M7 60.5Q28 67.5 61 72 94 67.5 115 60.5L115.5 65.5Q94 72.5 61 77 28 72.5 6.5 65.5Z" fill={p("gold")} />
        <path d="m61 70 4.3 4.7L61 80.5l-4.3-5.8Z" fill="#8fe0ff" stroke="#8d5a13" strokeWidth=".9" />
        <path d="m61 71.8 2.4 2.6h-4.8Z" fill="#fff" opacity=".7" />
      </>
    ),
  },
  tuxedo: {
    use: ["black", "white", "red"],
    fabric: "black",
    detail: (p) => (
      <>
        <path d="M41 66 61 96 81 66Q61 74 41 66Z" fill={p("white")} />
        <path d="M41 66 32 73.5 42 78 39 80.5 60 97M81 66 90 73.5 80 78 83 80.5 62 97" fill="#363e55" stroke="#707b97" strokeWidth="1.2" strokeLinejoin="round" />
        <path d="M41 66 61 96 81 66" stroke="#707b97" strokeWidth="1.2" />
        <circle cx="61" cy="83.5" r="1.2" fill="#2c3245" /><circle cx="61" cy="88" r="1.2" fill="#2c3245" />
      </>
    ),
    over: (p) => (
      <>
        <path d="M61 74.5 47.5 69Q44 75 47.5 81.5ZM61 74.5 74.5 69Q78 75 74.5 81.5Z" fill={p("red")} />
        <rect x="57.5" y="71" width="7" height="7.3" rx="2.6" fill={p("red")} stroke="#8d1c36" strokeWidth=".6" />
        <path d="m92 73.5 5.5 2.2-1.6 5-5.2-2Z" fill="#f6f8fc" />
      </>
    ),
  },
  dino: {
    use: ["forest", "gold", "cream"],
    fabric: "forest",
    collar: "#c8ecb9",
    back: (p) => (
      <>
        <path d="M102 74Q122 78 129 60Q135 77 123 87 111 95 96 88Z" fill={p("forest")} />
        <g fill={p("gold")} stroke="#b9771c" strokeWidth=".7" strokeLinejoin="round">
          <path d="M126 66 134 60 132 71Z" />
          {/* Each spike grows out of its puff; the middle stays free for hats. */}
          {[
            [25, 58, 18, -82],
            [25, 58, 18, -42],
            [39, 37, 17.5, -58],
            [39, 37, 17.5, -14],
            [86, 38, 16.5, 16],
            [86, 38, 16.5, 58],
            [98, 58.5, 17.5, 46],
            [98, 58.5, 17.5, 84],
          ].map(([x, y, r, angle]) => (
            <path key={`${x}${angle}`} transform={`translate(${x} ${y}) rotate(${angle}) translate(0 ${-r - 2})`} d="M-6 1Q-2-6 0-11Q2-6 6 1Z" />
          ))}
        </g>
        <path d={CLOUDY_OUTLINE} fill={p("forest")} stroke="#5aa765" strokeWidth="8" strokeLinejoin="round" />
        <path d="M17 39Q21 18 40 15.5Q48 4.5 62 4.5" stroke="#c8ecb9" strokeWidth="1.8" strokeLinecap="round" opacity=".75" />
      </>
    ),
    detail: (p) => (
      <>
        <ellipse cx="61" cy="88" rx="24" ry="15" fill={p("cream")} />
        <path d="M42 81q19 4 38 0M39 87q22 4 44 0" stroke="#b99a68" strokeWidth="1.3" opacity=".7" />
        <circle cx="22" cy="74" r="2.6" fill="#2c6a43" opacity=".45" /><circle cx="29" cy="82" r="1.8" fill="#2c6a43" opacity=".45" /><circle cx="99" cy="75" r="2.6" fill="#2c6a43" opacity=".45" />
      </>
    ),
  },
  swimring: {
    use: ["white", "coral", "gold"],
    over: (p) => (
      <>
        <path d="M3 64Q61 86 119 64Q125 75 113 82 90 93 61 93T9 82Q-3 75 3 64Z" fill={p("coral")} />
        <path d="M18 69.3 30 72.5 25 88.3 12 83.5ZM51 76.3Q61 77.2 71 76.3L73 92.5Q61 93.3 49 92.5ZM92 72.5 104 69.3 110 83.5 97 88.3Z" fill={p("white")} />
        <path d="M9 71Q32 81 61 82" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" opacity=".5" />
        <path d="M112 66Q111 53 119 50T129 57L135 59 129 62Q128 70 119 73Z" fill={p("gold")} />
        <path d="m128 57 8 2-8 3Z" fill="#f0823c" />
        <circle cx="123" cy="56" r="1.4" fill="#33405c" />
      </>
    ),
  },
};

/** The eye line stays clear: every garment begins below the mouth. */
export function CloudyClothingArt({
  outfit,
  layer = "front",
}: {
  outfit: CloudyOutfit;
  layer?: "front" | "back";
}) {
  const { id, fill } = useCloudyPaint();
  if (outfit === "none") return null;
  const garment = GARMENTS[outfit];
  if (layer === "back")
    return garment.back ? (
      <g className="cloudy-outfit-back" data-outfit={outfit} fill="none">
        <defs>
          <CloudyMaterialDefs id={id} use={garment.use} />
        </defs>
        {garment.back(fill)}
      </g>
    ) : null;
  if (!garment.fabric && !garment.detail && !garment.over) return null;
  return (
    <g className="cloudy-outfit-front" data-outfit={outfit} fill="none">
      <defs>
        <CloudyMaterialDefs id={id} use={garment.use} />
        <clipPath id={`${id}-cut`}>
          <path d={CLOUDY_FABRIC} />
        </clipPath>
        <linearGradient id={`${id}-fold`} x1="0" y1="0" x2="1" y2=".35">
          <stop offset="0" stopColor="#fff" stopOpacity=".3" />
          <stop offset=".4" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#101a33" stopOpacity=".28" />
        </linearGradient>
      </defs>
      {(garment.fabric || garment.detail) && (
        <g clipPath={fill("cut")}>
          {garment.fabric && <path d={CLOUDY_FABRIC} fill={fill(garment.fabric)} />}
          {garment.detail?.(fill)}
          {garment.fabric && (
            <>
              <path d={CLOUDY_FABRIC} fill={fill("fold")} />
              <path d={CLOUDY_COLLAR} stroke={garment.collar || "#fff"} strokeOpacity={garment.collar ? 0.95 : 0.35} strokeWidth="2.2" />
            </>
          )}
        </g>
      )}
      {garment.over?.(fill)}
    </g>
  );
}
