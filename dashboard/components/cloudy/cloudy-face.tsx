"use client";
import type { CloudyAccessories } from "@/lib/cloudy";
import type { CloudyDutyOutfit } from "@/lib/cloudy-duty";
import { CloudyBody, CloudyHands, CloudyOpenHands } from "./cloudy-body";
import { CloudyClothingArt } from "./cloudy-clothing";
import { CloudyBeekeeperHat, CloudyBeekeeperJacket, CloudyBeekeeperVeil } from "./cloudy-duty";
import { CloudyHatArt, CloudyNightcap } from "./cloudy-hat";
import { CloudyMaterialDefs, useCloudyPaint } from "./cloudy-materials";
import { CloudyWeather } from "./cloudy-weather";

export type CloudyAction =
  | "idle"
  | "curious"
  | "sleepy"
  | "asleep"
  | "sad"
  | "yawning"
  | "waving"
  | "proud"
  | "playful"
  | "backflip"
  | "orbit"
  | "spin"
  | "bounce"
  | "dance"
  | "rainbow"
  | "sneeze"
  | "stretch"
  | "sixseven";

type Eyes = "open" | "happy" | "closed" | "wink" | "none";
type Mouth = "smile" | "laugh" | "sad" | "oh" | "none";
type Brows = "none" | "curious" | "sad";
type Expression = { eyes: Eyes; mouth: Mouth; brows: Brows };

/** One table decides the whole expression, so no two mouths can ever overlap. */
const EXPRESSIONS: Partial<Record<CloudyAction, Expression>> = {
  curious: { eyes: "open", mouth: "smile", brows: "curious" },
  sleepy: { eyes: "open", mouth: "smile", brows: "none" },
  asleep: { eyes: "closed", mouth: "smile", brows: "none" },
  sad: { eyes: "open", mouth: "sad", brows: "sad" },
  yawning: { eyes: "closed", mouth: "oh", brows: "none" },
  waving: { eyes: "happy", mouth: "laugh", brows: "none" },
  proud: { eyes: "happy", mouth: "laugh", brows: "none" },
  playful: { eyes: "wink", mouth: "laugh", brows: "none" },
  backflip: { eyes: "happy", mouth: "laugh", brows: "none" },
  orbit: { eyes: "open", mouth: "laugh", brows: "none" },
  spin: { eyes: "happy", mouth: "laugh", brows: "none" },
  bounce: { eyes: "happy", mouth: "laugh", brows: "none" },
  dance: { eyes: "wink", mouth: "laugh", brows: "none" },
  rainbow: { eyes: "happy", mouth: "laugh", brows: "none" },
  sneeze: { eyes: "closed", mouth: "oh", brows: "none" },
  stretch: { eyes: "closed", mouth: "smile", brows: "none" },
  sixseven: { eyes: "open", mouth: "laugh", brows: "none" },
};
export function cloudyExpression(
  action: CloudyAction,
  happy: boolean,
  storm: boolean,
): Expression {
  if (storm) return { eyes: "open", mouth: "none", brows: "none" };
  return (
    EXPRESSIONS[action] ||
    (happy
      ? { eyes: "happy", mouth: "laugh", brows: "none" }
      : { eyes: "open", mouth: "smile", brows: "none" })
  );
}

/** Keep the same vector and pupils mounted throughout every expression. */
export function CloudyFace({
  happy = false,
  action = "idle",
  accessories,
  evening = false,
  storm = false,
  still = false,
  hands = true,
  eyes,
  duty,
}: {
  happy?: boolean;
  action?: CloudyAction;
  accessories?: Partial<CloudyAccessories>;
  evening?: boolean;
  storm?: boolean;
  /** Portrait for menus and previews: same drawing, no animation. */
  still?: boolean;
  hands?: boolean;
  /** Lets a page draw its own eyes over the shared body. */
  eyes?: "none";
  /** Work clothes of a page, worn over the saved look. */
  duty?: CloudyDutyOutfit;
}) {
  const { id, fill } = useCloudyPaint();
  const face = cloudyExpression(action, happy, storm);
  const skin = accessories?.skin || "classic";
  const outfit = duty ? "none" : accessories?.outfit || "none";
  const hat = duty ? "none" : accessories?.hat || "none";
  return (
    <svg
      width="96"
      height="72"
      viewBox="0 0 120 90"
      fill="none"
      aria-hidden="true"
      className={still ? "cloudy-portrait" : "cloudy-face"}
      data-happy={happy ? "true" : "false"}
      data-action={action}
      data-storm={storm ? "true" : "false"}
      data-skin={skin}
      data-eyes={eyes || face.eyes}
      data-mouth={eyes === "none" ? "none" : face.mouth}
      data-brows={face.brows}
    >
      <defs>
        <radialGradient id={`${id}-eye`} cx=".45" cy=".3" r=".75">
          <stop offset="0" stopColor="#fff" />
          <stop offset=".7" stopColor="#f1f5fb" />
          <stop offset="1" stopColor="#bccbe0" />
        </radialGradient>
        <radialGradient id={`${id}-pupil`} cx=".5" cy=".85" r=".9">
          <stop offset="0" stopColor="#5a7cb8" />
          <stop offset=".45" stopColor="#27365a" />
          <stop offset="1" stopColor="#111a31" />
        </radialGradient>
        <radialGradient id={`${id}-blush`}>
          <stop offset="0" stopColor="#ff8fb0" stopOpacity=".9" />
          <stop offset="1" stopColor="#ff8fb0" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-mouth`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1c2540" />
          <stop offset="1" stopColor="#5a2440" />
        </linearGradient>
      </defs>
      {action === "rainbow" && <CloudyRainbow />}
      <CloudyClothingArt outfit={outfit} layer="back" />
      {duty === "beekeeper" && <CloudyBeekeeperVeil />}
      {hands && action === "sixseven" && <CloudyOpenHands skin={skin} />}
      <CloudyBody skin={skin} />
      <CloudyClothingArt outfit={outfit} />
      {duty === "beekeeper" && <CloudyBeekeeperJacket />}
      {!duty && accessories?.balloon && <CloudyBalloonArt />}
      {hands && action !== "sixseven" && <CloudyHands skin={skin} />}
      <g className="cloudy-features">
      <g transform="translate(0 1)">
        <ellipse className="cloudy-cheek" cx="31" cy="58" rx="8.5" ry="5" fill={fill("blush")} />
        <ellipse className="cloudy-cheek" cx="91" cy="58" rx="8.5" ry="5" fill={fill("blush")} />
        <g className="cloudy-blink">
          <g className="cloudy-open-eyes">
            <ellipse className="cloudy-eyeball" cx="45" cy="47" rx="8.6" ry="9.6" fill={fill("eye")} />
            <ellipse className="cloudy-eyeball" cx="77" cy="47" rx="8.6" ry="9.6" fill={fill("eye")} />
            <g className="cloudy-pupils" transform="translate(0 0)">
              <ellipse cx="45" cy="47.4" rx="4.9" ry="6.6" fill={fill("pupil")} />
              <ellipse cx="77" cy="47.4" rx="4.9" ry="6.6" fill={fill("pupil")} />
              <g fill="#fff">
                <circle cx="46.8" cy="44.7" r="1.9" />
                <circle cx="78.8" cy="44.7" r="1.9" />
                <circle cx="43.3" cy="50.2" r=".95" opacity=".85" />
                <circle cx="75.3" cy="50.2" r=".95" opacity=".85" />
              </g>
            </g>
          </g>
          <g className="cloudy-happy-eyes cloudy-ink" strokeWidth="3.4" strokeLinecap="round">
            <path d="M38.5 50Q45 40.5 51.5 50M70.5 50Q77 40.5 83.5 50" />
          </g>
          <g className="cloudy-closed-eyes cloudy-ink" strokeWidth="3.2" strokeLinecap="round">
            <path d="M38.5 47Q45 52.5 51.5 47M70.5 47Q77 52.5 83.5 47" />
          </g>
          <g className="cloudy-wink-eyes">
            <path className="cloudy-ink" d="M38.5 49.5Q45 41 51.5 49.5" strokeWidth="3.4" strokeLinecap="round" />
            <ellipse cx="77" cy="47" rx="8.6" ry="9.6" fill={fill("eye")} />
            <ellipse cx="77" cy="47.4" rx="4.9" ry="6.6" fill={fill("pupil")} />
            <circle cx="78.8" cy="44.7" r="1.9" fill="#fff" />
          </g>
        </g>
        <g className="cloudy-curious-brows cloudy-ink" strokeWidth="2.2" strokeLinecap="round">
          <path d="M39 33.5Q45 29.5 50 32.5M72 30.5Q78 28 83.5 32" />
        </g>
        <g className="cloudy-sad-brows cloudy-ink" strokeWidth="2.2" strokeLinecap="round">
          <path d="M38.5 36.5Q45 35 50 31.5M72 31.5Q77 35 83.5 36.5" />
        </g>
        <g className="cloudy-happy-mouth">
          <path d="M52.5 57.5Q61 60.5 69.5 57.5Q69 68 61 68T52.5 57.5Z" fill={fill("mouth")} />
          <path d="M56 64.7Q61 60.8 66 64.7Q64 67.4 61 67.4T56 64.7Z" fill="#ff8fae" />
          <path d="M54.3 58.5Q61 60.7 67.7 58.5L67.3 60.3Q61 61.8 54.7 60.3Z" fill="#fff" />
        </g>
        <path className="cloudy-idle-mouth cloudy-ink" d="M55 59.5Q61 65.5 67 59.5" strokeWidth="2.7" strokeLinecap="round" />
        <g className="cloudy-yawn-mouth">
          <ellipse cx="61" cy="61.5" rx="5" ry="6" fill={fill("mouth")} />
          <ellipse cx="61" cy="65" rx="3" ry="1.9" fill="#ff8fae" />
        </g>
        <path className="cloudy-sad-mouth cloudy-ink" d="M55.5 63.5Q61 58 66.5 63.5" strokeWidth="2.7" strokeLinecap="round" />
        {accessories?.glasses && <CloudyGlassesArt />}
        {accessories?.moustache && <CloudyMoustacheArt />}
        <CloudyWeatherFace storm={storm} />
      </g>
      </g>
      <g className="cloudy-accessories">
        <CloudyHatArt hat={hat} />
        {duty === "beekeeper" && <CloudyBeekeeperHat />}
        {!duty && hat === "none" && evening && <CloudyNightcap />}
        {!duty && accessories?.bow && <CloudyBowArt />}
      </g>
      <CloudyWeather storm={storm} />
      {action === "dance" && <CloudyNotes />}
      {action === "sneeze" && <CloudySneeze />}
    </svg>
  );
}

function CloudyWeatherFace({ storm }: { storm: boolean }) {
  if (!storm) return null;
  return (
    <g strokeLinecap="round" stroke="#e3ecf8" strokeWidth="2.7">
      <path className="cloudy-storm-brows" d="M37.5 33Q45 33 51 37.5M84.5 33Q77 33 71 37.5" />
      <path className="cloudy-storm-mouth" d="M55 62.5Q58 59.5 61 61.5T67 60.5" />
    </g>
  );
}

export function CloudyGlassesArt() {
  const { id, fill } = useCloudyPaint();
  return (
    <g className="cloudy-glasses">
      <defs>
        <linearGradient id={`${id}-lens`} x1="0" y1="0" x2=".6" y2="1">
          <stop offset="0" stopColor="#5d78ad" />
          <stop offset=".45" stopColor="#26345a" />
          <stop offset="1" stopColor="#0f1629" />
        </linearGradient>
      </defs>
      <path d="M31 43 21 41M91 43l10-2" stroke="#1a2340" strokeWidth="2.8" strokeLinecap="round" />
      <path d="M55.5 43Q61 39 66.5 43" stroke="#1a2340" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M31 39.5Q44 36.5 57 39.5 58 57 44.5 57.5 31.5 57.5 31 39.5ZM65 39.5Q78 36.5 91 39.5 90.5 57.5 77.5 57.5 64 57 65 39.5Z" fill={fill("lens")} stroke="#1a2340" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M35 50 42 41M39 53 48 41.5M69 50 76 41M73 53 82 41.5" stroke="#fff" strokeWidth="1.9" strokeLinecap="round" opacity=".42" />
    </g>
  );
}

export function CloudyBowArt() {
  const { id, fill } = useCloudyPaint();
  return (
    <g className="cloudy-bow" transform="translate(94 30) rotate(20) scale(.92)">
      <defs>
        <CloudyMaterialDefs id={id} use={["pink"]} />
      </defs>
      <path d="M-2 2-8 12-4 11-2 14 2 4ZM2 2 8 12 4 11 2 14-1 4Z" fill={fill("pink")} />
      <path d="M0 0C-5-9-14-10-14-6V5C-14 9-5 7 0 0ZM0 0C5-9 14-10 14-6V5C14 9 5 7 0 0Z" fill={fill("pink")} />
      <path d="M-4-1-10-3M4-1l6-2" stroke="#b34a75" strokeWidth="1.3" strokeLinecap="round" opacity=".7" />
      <rect x="-3.5" y="-4" width="7" height="8" rx="3" fill={fill("pink")} stroke="#cf5b87" strokeWidth=".6" />
    </g>
  );
}

export function CloudyMoustacheArt() {
  const { id, fill } = useCloudyPaint();
  return (
    <g className="cloudy-moustache">
      <defs>
        <CloudyMaterialDefs id={id} use={["brown"]} />
      </defs>
      <path d="M61 57.5C57 52.5 50 53.5 47 58 45 60.5 42.5 60 41.5 57.5 40 63 47 65.5 52.5 63.5 56.5 62.3 59.5 61.5 61 58.8 62.5 61.5 65.5 62.3 69.5 63.5 75 65.5 82 63 80.5 57.5 79.5 60 77 60.5 75 58 72 53.5 65 52.5 61 57.5Z" fill={fill("brown")} stroke="#4d2e1e" strokeWidth=".6" />
      <path d="M50 57.5Q54 55.5 58 58M72 57.5Q68 55.5 64 58" stroke="#e3b78c" strokeWidth="1.2" strokeLinecap="round" opacity=".7" />
    </g>
  );
}

/** Tied to the shoulder, so it stays attached while the hands move. */
export function CloudyBalloonArt() {
  const { id, fill } = useCloudyPaint();
  return (
    <g className="cloudy-balloon">
      <defs>
        <CloudyMaterialDefs id={id} use={["red"]} />
      </defs>
      <path d="M12 64Q3 48 6 38T0 21" stroke="#aebbd0" strokeWidth="1.3" strokeLinecap="round" />
      <path d="M-3 20.5 0 16.5 3 20.5Z" fill={fill("red")} />
      <path d="M0 17.5C-9 14-13 6-13-2-13-11-7-17 0-17S13-11 13-2C13 6 9 14 0 17.5Z" fill={fill("red")} />
      <path d="M-7.5-3Q-7.5-10-2.5-12" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" opacity=".75" />
    </g>
  );
}

function CloudyRainbow() {
  return (
    <g className="cloudy-rainbow" strokeWidth="4.2" strokeLinecap="butt">
      {["#f2788b", "#f9b45e", "#f7dc6f", "#79cb95", "#74aef0", "#a98be8"].map(
        (color, index) => {
          const r = 68 - index * 4;
          return (
            <path
              key={color}
              pathLength={1}
              d={`M${61 - r} 62A${r} ${r} 0 0 1 ${61 + r} 62`}
              stroke={color}
              style={{ animationDelay: `${index * 45}ms` }}
            />
          );
        },
      )}
    </g>
  );
}
function CloudyNotes() {
  return (
    <g className="cloudy-notes" fill="#8fb8f5">
      {[
        [-2, 26],
        [112, 20],
        [104, 2],
      ].map(([x, y], index) => (
        <g key={index} transform={`translate(${x} ${y})`}>
          <g className="cloudy-note" style={{ animationDelay: `${index * 380}ms` }}>
            <path d="M0 10V-2L9-4.5V8H7V0L2 1.5V10Z" />
            <ellipse cx="-.5" cy="10" rx="2.8" ry="2" />
            <ellipse cx="6.5" cy="8" rx="2.8" ry="2" />
          </g>
        </g>
      ))}
    </g>
  );
}
function CloudySneeze() {
  return (
    <g className="cloudy-sneeze" fill="#eef5ff" stroke="#b9cbe3" strokeWidth=".8">
      {[
        [-9, 8, 4],
        [-3, 13, 5.5],
        [5, 13, 5],
        [11, 8, 3.6],
        [1, 18, 4],
      ].map(([x, y, r], index) => (
        <circle
          key={index}
          className="cloudy-sneeze-puff"
          cx="61"
          cy="66"
          r={r}
          style={{ "--puff-x": `${x * 2.6}px`, "--puff-y": `${y}px` } as React.CSSProperties}
        />
      ))}
    </g>
  );
}
