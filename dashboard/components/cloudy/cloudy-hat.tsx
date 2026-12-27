"use client";
import type { ReactNode } from "react";
import type { CloudyHat } from "@/lib/cloudy-accessories";
import { christmasHatLocked } from "@/lib/christmas-hat";
import {
  CloudyMaterialDefs,
  useCloudyPaint,
  type CloudyMaterial,
} from "./cloudy-materials";

type Paint = (name: string) => string;
/** Drawn around (0, 0), the seat on the centre lobe. Up is negative. */
const HATS: Record<
  Exclude<CloudyHat, "none">,
  { use: CloudyMaterial[]; seat?: boolean; art: (paint: Paint) => ReactNode }
> = {
  cap: {
    use: ["sky", "navy", "white"],
    art: (p) => (
      <>
        <path d="M-21 2C-22-16-12-23 1-23S23-15 21 2Q0 8-21 2Z" fill={p("sky")} />
        <path d="M0-23Q-9-14-8 4M2-23Q11-14 10 4" stroke="#2f5f9f" strokeWidth="1" opacity=".45" />
        <path d="M-9 4Q8 1 22 3Q37 5 35 9.5Q20 14-4 8.5Q-11 7-9 4Z" fill={p("navy")} />
        <path d="M-4 5Q14 3 30 7" stroke="#a9c4ee" strokeWidth="1.3" strokeLinecap="round" opacity=".6" />
        <ellipse cx="1" cy="-23" rx="3" ry="1.8" fill={p("navy")} />
        <path d="M-15-9Q-12-17-5-19" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" opacity=".6" />
      </>
    ),
  },
  party: {
    use: ["violet", "gold", "pink"],
    art: (p) => (
      <>
        <path d="M-16 2 0-33 16 2Q0 9-16 2Z" fill={p("violet")} />
        <path d="M-12.5-6Q0 0 12-7l2.5 5.6Q0 6-15-1ZM-7-18Q0-14 6.5-19l2.6 5.7Q0-8-9.5-13Z" fill={p("gold")} />
        <path d="M-7-6-1.5-25" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".45" />
        <g fill={p("pink")}>
          <circle cx="0" cy="-34" r="4.6" />
          <circle cx="-3.6" cy="-32" r="2.8" />
          <circle cx="3.6" cy="-32" r="2.8" />
        </g>
      </>
    ),
  },
  top: {
    use: ["black", "red"],
    art: (p) => (
      <>
        <ellipse cy="2" rx="27" ry="6.5" fill={p("black")} />
        <path d="M-15 0-17-28H17L15 0Q0 6-15 0Z" fill={p("black")} />
        <path d="M-15.7-9Q0-4 15.7-9L15 0Q0 6-15 0Z" fill={p("red")} />
        <ellipse cy="-28" rx="17" ry="4.2" fill="#3d455c" />
        <ellipse cy="-28" rx="13" ry="2.7" fill="#22283a" />
        <path d="M-11-22-9.5-10" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" opacity=".28" />
        <path d="M-23 2Q-16 5-9 6" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" opacity=".3" />
      </>
    ),
  },
  beanie: {
    use: ["coral", "cream"],
    art: (p) => (
      <>
        <path d="M-21 0C-22-17-12-24 0-24S22-17 21 0Q0 6-21 0Z" fill={p("coral")} />
        <path d="M-13-1Q-13-15-6-22M-5 1Q-5-13-1.5-23M5 1Q5-13 1.5-23M13-1Q13-15 6-22" stroke="#a83c39" strokeWidth="1.4" opacity=".5" />
        <path d="M-24-1Q0 5 24-1Q26 1 24.5 6Q0 12-24.5 6Q-26 1-24-1Z" fill={p("cream")} />
        <path d="M-18 2v5m6-3.5v5M-6 3.5v5M0 4v5m6-5.5v5m6-6v5m6-6.5v5" stroke="#b39a76" strokeWidth="1.1" opacity=".55" />
        <circle cy="-27" r="6.5" fill={p("cream")} />
        <path d="M-4-29q2-3 5-2" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
      </>
    ),
  },
  beret: {
    use: ["lilac", "violet"],
    art: (p) => (
      <>
        <path d="M-20 2C-34-6-24-19-4-20S31-12 24-1Q18 6 0 6T-20 2Z" fill={p("violet")} />
        <path d="M-19 1Q0 8 21 0L20 5Q0 12-18 6Z" fill={p("lilac")} />
        <path d="M-2-20Q-2-25 2-27" stroke="#6b50b8" strokeWidth="3" strokeLinecap="round" />
        <path d="M-20-8Q-14-15-5-15" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" opacity=".5" />
      </>
    ),
  },
  crown: {
    use: ["gold", "red", "sky"],
    art: (p) => (
      <>
        <ellipse cy="-1" rx="19" ry="4.5" fill="#a7691b" />
        <path d="M-21 3-23-17-12-8 0-24 12-8 23-17 21 3Q0 10-21 3Z" fill={p("gold")} />
        <path d="M-20-1Q0 6 20-1" stroke="#fff4c4" strokeWidth="1.5" opacity=".8" />
        <circle cx="-23" cy="-18" r="2.8" fill={p("gold")} />
        <circle cx="0" cy="-25" r="3.2" fill={p("gold")} />
        <circle cx="23" cy="-18" r="2.8" fill={p("gold")} />
        <path d="m0-12 3.6 5L0-2l-3.6-5Z" fill={p("red")} />
        <circle cx="-12" cy="-2.5" r="2.3" fill={p("sky")} />
        <circle cx="12" cy="-2.5" r="2.3" fill={p("sky")} />
        <path d="M-17-9-15.5-2" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".65" />
      </>
    ),
  },
  flower: {
    use: ["pink", "lilac", "gold", "forest", "white"],
    seat: false,
    art: (p) => (
      <>
        <path d="M-25 3Q0-13 25 3" stroke="#4d8f5b" strokeWidth="4" strokeLinecap="round" />
        <path d="M-19-3q-7-4-9 1 6 4 9-1ZM19-3q7-4 9 1-6 4-9-1ZM-7-7q-2-7-7-5 1 6 7 5ZM8-7q2-7 7-5-1 6-7 5Z" fill={p("forest")} />
        {[-21, -11, 0, 11, 21].map((x, i) => (
          <g key={x} transform={`translate(${x} ${[2, -4, -6.5, -4, 2][i]}) rotate(${x})`}>
            {[0, 72, 144, 216, 288].map((angle) => (
              <circle key={angle} cy="-3.6" r="3.3" transform={`rotate(${angle})`} fill={p(["pink", "white", "lilac", "white", "pink"][i])} />
            ))}
            <circle r="2.4" fill={p("gold")} />
          </g>
        ))}
      </>
    ),
  },
  wizard: {
    use: ["violet", "navy", "gold"],
    art: (p) => (
      <>
        <ellipse cy="3" rx="30" ry="6.5" fill={p("violet")} />
        <path d="M-17 2Q-10-20 2-34Q12-41 22-33Q12-32 12-24Q13-10 17 2Q0 8-17 2Z" fill={p("violet")} />
        <path d="M-15.7-4Q0 3 15.7-4L17 2Q0 8-17 2Z" fill={p("gold")} />
        <path d="m-1-16 1.7 4 4.3.4-3.3 2.7 1.1 4.2L-1-7l-3.8 2.3 1.1-4.2-3.3-2.7 4.3-.4Z" fill="#fff0a8" />
        <circle cx="7" cy="-25" r="1.3" fill="#fff0a8" />
        <path d="M-9-8Q-4-21 3-29" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" opacity=".35" />
      </>
    ),
  },
  pirate: {
    use: ["black", "gold", "white"],
    art: (p) => (
      <>
        <path d="M-30 3Q-34-9-21-8Q-12-10-8-20Q0-28 8-20Q12-10 21-8Q34-9 30 3Q0 13-30 3Z" fill={p("black")} />
        <path d="M-28 1Q-30-6-20-5Q-10-7-6-17Q0-24 6-17Q10-7 20-5Q30-6 28 1" stroke="#f0be52" strokeWidth="1.6" fill="none" />
        <path d="m-8-1 16-7M-8-8 8-1" stroke="#eef2f9" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M-5.5-9Q-5.5-15 0-15t5.5 6Q5.5-6 3-5v2.5h-6V-5Q-5.5-6-5.5-9Z" fill={p("white")} />
        <circle cx="-2" cy="-8.8" r="1.5" fill="#20263a" />
        <circle cx="2" cy="-8.8" r="1.5" fill="#20263a" />
      </>
    ),
  },
  headphones: {
    use: ["navy", "sky", "steel"],
    seat: false,
    art: (p) => (
      <>
        <path d="M-47 33C-50-2-30-14 0-14S50-2 47 33" stroke="#24345c" strokeWidth="6.5" strokeLinecap="round" />
        <path d="M-46 22C-44-2-26-12 0-12" stroke="#8fb0e6" strokeWidth="2" strokeLinecap="round" opacity=".8" />
        <rect x="-17" y="-18" width="34" height="7.5" rx="3.7" fill={p("sky")} />
        {[-1, 1].map((side) => (
          <g key={side} transform={`translate(${side * 47} 34)`}>
            <ellipse rx="8" ry="12" fill={p("navy")} />
            <ellipse cx={side * 2.2} rx="5.6" ry="9" fill={p("sky")} />
            <ellipse cx={side * 2.7} cy="-3.5" rx="2" ry="3" fill="#fff" opacity=".6" />
          </g>
        ))}
      </>
    ),
  },
  halo: {
    use: ["gold"],
    seat: false,
    art: () => (
      <g className="cloudy-halo">
        <ellipse cy="-19" rx="22" ry="6.5" stroke="#b9771c" strokeWidth="5" opacity=".9" />
        <ellipse cy="-19.8" rx="22" ry="6.5" stroke="#ffd766" strokeWidth="4.2" />
        <path d="M-20-22Q-12-26.5 0-26.5" stroke="#fffbe0" strokeWidth="1.8" strokeLinecap="round" />
        <path d="m27-28 1.3 3.2 3.2 1.3-3.2 1.3L27-19l-1.3-3.2-3.2-1.3 3.2-1.3Z" fill="#fff0a8" />
      </g>
    ),
  },
  bunny: {
    use: ["white", "pink"],
    seat: false,
    art: (p) => (
      <>
        {[-1, 1].map((side) => (
          <g key={side} transform={`translate(${side * 11} 0) rotate(${side * 11})`}>
            <path d="M-7.5 2C-11-14-8-36 0-36S11-14 7.5 2Z" fill={p("white")} />
            <path d="M-3.6-2C-5.5-14-4-29 0-29S5.5-14 3.6-2Z" fill={p("pink")} />
          </g>
        ))}
        <path d="M-21 3Q0-5 21 3" stroke="#dbe3f0" strokeWidth="5" strokeLinecap="round" />
        <path d="M-19 1.5Q0-6 12-1" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
      </>
    ),
  },
  cat: {
    use: ["steel", "pink"],
    seat: false,
    art: (p) => (
      <>
        {[-1, 1].map((side) => (
          <g key={side} transform={`translate(${side * 17} 2) scale(${side} 1) rotate(12)`}>
            <path d="M-10 4Q-6-14 3-23Q8-25 9-19Q13-6 10 7Z" fill={p("steel")} />
            <path d="M-4 1Q-2-10 4-16Q8-6 6 3Z" fill={p("pink")} />
          </g>
        ))}
        <path d="M-20 3Q0-6 20 3" stroke="#7f8da6" strokeWidth="4" strokeLinecap="round" />
        <path d="M-17 1Q0-6 10-2" stroke="#e4eaf4" strokeWidth="1.5" strokeLinecap="round" />
      </>
    ),
  },
  chef: {
    use: ["white", "cream"],
    art: (p) => (
      <>
        <path d="M-17-4C-32-6-29-25-15-23C-13-34 8-37 12-25C27-29 32-8 17-4Q0 2-17-4Z" fill={p("white")} />
        <path d="M-8-7Q-10-15-7-20M1-5Q0-14 2-19M9-7Q12-14 10-19" stroke="#a9b7cf" strokeWidth="1.5" strokeLinecap="round" opacity=".7" />
        <path d="M-18-7Q0-1 18-7L19 2Q0 9-19 2Z" fill={p("cream")} />
        <path d="M-21-15Q-18-20-13-19" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" />
      </>
    ),
  },
  explorer: {
    use: ["tan", "brown", "forest"],
    art: (p) => (
      <>
        <ellipse cy="3" rx="31" ry="6.5" fill={p("tan")} />
        <path d="M-17 1Q-18-20-9-21Q-4-22 0-18Q4-22 9-21Q18-20 17 1Q0 7-17 1Z" fill={p("tan")} />
        <path d="M-17.3-6Q0 0 17.3-6L17 1Q0 7-17 1Z" fill={p("brown")} />
        <path d="M11-4Q9-20 20-25Q23-13 14-3Z" fill={p("forest")} />
        <path d="M13-4Q13-15 18.5-21" stroke="#e2f3d6" strokeWidth="1" opacity=".7" />
        <path d="M-11-9Q-12-16-8-17" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" opacity=".5" />
      </>
    ),
  },
  sprout: {
    use: ["forest", "brown"],
    seat: false,
    art: (p) => (
      <g className="cloudy-sprout">
        <path d="M-1-8Q-3-17 1-24" stroke="#3f8450" strokeWidth="3.2" strokeLinecap="round" />
        <path d="M1-22C-5-36-20-35-22-29C-19-20-7-17 1-22Z" fill={p("forest")} />
        <path d="M1-23C4-38 20-40 25-33C23-24 11-18 1-23Z" fill={p("forest")} />
        <path d="M-2-23Q-10-28-18-29M4-24Q12-31 21-33" stroke="#e5f7d9" strokeWidth="1.3" strokeLinecap="round" opacity=".75" />
      </g>
    ),
  },
  graduate: {
    use: ["navy", "gold"],
    art: (p) => (
      <>
        <path d="M-17-9V2Q0 11 17 2V-9Z" fill={p("navy")} />
        <path d="M0-24 32-12 0 0-32-12Z" fill={p("navy")} />
        <path d="M-32-12 0 0 32-12v2.5L0 2.5-32-9.5Z" fill="#141d36" />
        <path d="M-24-12 0-21 10-17.5" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" opacity=".35" />
        <path d="M0-12 24-9V4" stroke="#f0be52" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M21 3h6l1.5 9q-4.5 2.2-9 0Z" fill={p("gold")} />
        <ellipse cy="-12" rx="2.6" ry="1.5" fill={p("gold")} />
      </>
    ),
  },
  cowboy: {
    use: ["brown", "tan", "gold"],
    art: (p) => (
      <>
        <path d="M-35-6Q-30 8 0 8T35-6Q37 4 25 8Q0 16-25 8Q-37 4-35-6Z" fill={p("brown")} />
        <path d="M-18 4Q-20-22-10-23Q-4-24 0-18Q4-24 10-23Q20-22 18 4Q0 11-18 4Z" fill={p("brown")} />
        <path d="M-18.5-4Q0 3 18.5-4L18 3Q0 10-18 3Z" fill={p("tan")} />
        <path d="m0-3.5 1.3 2.8 3 .4-2.2 2.1.6 3L0 3.3-2.7 4.8l.6-3-2.2-2.1 3-.4Z" fill={p("gold")} />
        <path d="M-12-10Q-13-17-8-18" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" opacity=".32" />
      </>
    ),
  },
  viking: {
    use: ["steel", "gold", "cream"],
    art: (p) => (
      <>
        {[-1, 1].map((side) => (
          <g key={side} transform={`scale(${side} 1)`}>
            <path d="M17-7C31-6 34-17 30-29C42-20 41 2 19 2Z" fill={p("cream")} />
            <path d="M17-8.5 22-8 23 1.5 18 3Z" fill={p("gold")} />
          </g>
        ))}
        <path d="M-21 1C-21-18-11-24 0-24S21-18 21 1Q0 7-21 1Z" fill={p("steel")} />
        <path d="M-3.5-23.7h7V4h-7Z" fill={p("gold")} />
        <path d="M-22-3Q0 4 22-3V3.5Q0 10-22 3.5Z" fill={p("gold")} />
        <g fill="#fff2b8"><circle cx="-14" cy="2" r="1.3" /><circle cx="14" cy="2" r="1.3" /><circle cy="4.3" r="1.3" /></g>
        <path d="M-14-9Q-13-16-8-18" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" opacity=".75" />
      </>
    ),
  },
  mushroom: {
    use: ["red", "cream", "white"],
    art: (p) => (
      <>
        <path d="M-25 1Q0 12 25 1Q20 9 0 9T-25 1Z" fill={p("cream")} />
        <path d="M-29 1C-31-18-14-27 0-27S31-18 29 1Q0 11-29 1Z" fill={p("red")} />
        <g fill={p("white")}>
          <ellipse cx="0" cy="-15" rx="6" ry="5" />
          <ellipse cx="-17" cy="-7" rx="4.5" ry="5" transform="rotate(20 -17 -7)" />
          <ellipse cx="17" cy="-7" rx="4.5" ry="5" transform="rotate(-20 17 -7)" />
          <ellipse cx="-6" cy="1" rx="3" ry="2.2" />
          <ellipse cx="9" cy="1" rx="2.4" ry="1.8" />
        </g>
        <path d="M-19-14Q-15-21-8-23" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" opacity=".55" />
      </>
    ),
  },
};

/** Accessory art only. The seat keeps every hat on the same lobe. */
export function CloudyHatArt({
  hat,
  preview = false,
}: {
  hat: CloudyHat;
  preview?: boolean;
}) {
  const { id, fill } = useCloudyPaint();
  const santa = !preview && christmasHatLocked();
  if (santa)
    return (
      <g className="cloudy-hat-art" data-christmas-hat="true" transform="translate(62 19) scale(.9) translate(-53 -25)">
        <SantaHatDrawing />
      </g>
    );
  if (hat === "none") return null;
  const drawing = HATS[hat];
  return (
    <g className="cloudy-hat-art" data-hat={hat} transform="translate(62 18)" fill="none">
      <defs>
        <CloudyMaterialDefs id={id} use={drawing.use} />
      </defs>
      {drawing.seat !== false && (
        <ellipse className="cloudy-contact" cy="6.5" rx="18" ry="4" fill="#45618c" opacity=".2" />
      )}
      {drawing.art(fill)}
    </g>
  );
}

/** Coordinates also match the Christmas switch and the locked wardrobe tile. */
export function SantaHatDrawing() {
  const { id, fill } = useCloudyPaint();
  return (
    <g fill="none">
      <defs>
        <CloudyMaterialDefs id={id} use={["red", "white"]} />
      </defs>
      <path data-snow-shape="hat" d="M29 23Q29 2 46-4q19-8 31 5 9 9 5 19l-9-3q2-9-7-11l4 18Z" fill={fill("red")} />
      <path d="M36 17Q38 4 49 0" stroke="#ffb3b6" strokeWidth="3" strokeLinecap="round" opacity=".7" />
      <path d="M61 2q10 1 12 12l-7 6" stroke="#8c1c33" strokeWidth="2.6" strokeLinecap="round" opacity=".7" />
      <path d="M29 21q3-4 7-1 4-3 8-1 4-3 8-1 4-2 8 0 5-2 8 1 5-1 6 3l-1 6q-5 2-8 0-4 3-8 1-5 2-8 0-5 3-8 0-6 2-8-1-6 1-5-7Z" fill={fill("white")} />
      <circle cx="81" cy="21" r="6.2" fill={fill("white")} />
      <circle cx="79.5" cy="19" r="2" fill="#fff" />
    </g>
  );
}

export function CloudyNightcap() {
  const { id, fill } = useCloudyPaint();
  return (
    <g className="cloudy-nightcap" transform="translate(62 18)" fill="none">
      <defs>
        <CloudyMaterialDefs id={id} use={["sky", "white", "gold"]} />
      </defs>
      <path d="M-20 1Q-18-22 0-23Q22-24 31-7L18-9 20 1Q0 7-20 1Z" fill={fill("sky")} />
      <path d="m-6-15 1.2 2.8 2.8 1.2-2.8 1.2L-6-7l-1.2-2.8L-10-11l2.8-1.2ZM8-14l.9 2 2 .9-2 .9-.9 2-.9-2-2-.9 2-.9Z" fill="#fff6cf" />
      <path d="M-22 0Q0 6 22 0Q24 2 22 6Q0 12-22 6Q-24 2-22 0Z" fill={fill("white")} />
      <circle cx="31" cy="-5" r="5" fill={fill("gold")} />
    </g>
  );
}
