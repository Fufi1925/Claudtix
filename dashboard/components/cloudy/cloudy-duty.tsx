"use client";
import { CLOUDY_COLLAR, CLOUDY_FABRIC, CLOUDY_GARMENT_FIT, CLOUDY_HAT_SEAT } from "@/lib/cloudy-shape";
import { CloudyMaterialDefs, useCloudyPaint } from "./cloudy-materials";

/**
 * The beekeeper: a straw hat with a veil thrown back over the shoulders and a
 * light jacket with the CloudTIX shield as a honeycomb. The face stays free and
 * the jacket follows the shared cut, so Cloudy keeps his slim shape.
 */
export function CloudyBeekeeperVeil() {
  const { id } = useCloudyPaint();
  return (
    <g className="cloudy-duty-veil" fill="none">
      <defs>
        <pattern id={`${id}-net`} width="4.6" height="4.6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <path d="M0 0H4.6M0 0V4.6" stroke="#55648a" strokeWidth=".7" opacity=".75" />
        </pattern>
      </defs>
      <path d="M21 21Q3 36-2 66Q12 73 28 70L49 24 72 70Q84 72 93 68Q92 38 78 21Z" fill="#dfe8f8" opacity=".5" />
      <path d="M21 21Q3 36-2 66Q12 73 28 70L49 24 72 70Q84 72 93 68Q92 38 78 21Z" fill={`url(#${id}-net)`} />
      <path d="M21 21Q3 36-2 66M78 21Q92 38 93 68" stroke="#8fa0c2" strokeWidth="1.1" strokeLinecap="round" opacity=".8" />
    </g>
  );
}

export function CloudyBeekeeperJacket() {
  const { id, fill } = useCloudyPaint();
  return (
    <g className="cloudy-outfit-front" data-outfit="beekeeper" fill="none" transform={CLOUDY_GARMENT_FIT}>
      <defs>
        <CloudyMaterialDefs id={id} use={["cream", "gold", "steel"]} />
        <clipPath id={`${id}-cut`}><path d={CLOUDY_FABRIC} /></clipPath>
        <linearGradient id={`${id}-fold`} x1="0" y1="0" x2="1" y2=".35">
          <stop offset="0" stopColor="#fff" stopOpacity=".35" />
          <stop offset=".4" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#5b4a25" stopOpacity=".24" />
        </linearGradient>
      </defs>
      <g clipPath={fill("cut")}>
        <path d={CLOUDY_FABRIC} fill={fill("cream")} />
        <path d="M61 71V94" stroke="#9c8a63" strokeWidth="1.5" />
        <path d="M61 73V94" stroke={fill("steel")} strokeWidth="2.4" strokeDasharray="1.4 1.5" />
        <path d="M80 78.5 97 76.5 98.5 86Q90 88.5 81 88Z" fill="#fffaf0" stroke="#bfae86" strokeWidth=".9" />
        <path d="M80.4 81.2 97.6 79" stroke="#bfae86" strokeWidth="1.2" />
        <path d="M14 85.5Q61 95.5 108 85.5" stroke="#bfae86" strokeWidth="1.2" opacity=".8" />
        <path d={CLOUDY_FABRIC} fill={fill("fold")} />
        <path d={CLOUDY_COLLAR} stroke="#fffdf6" strokeWidth="2.6" />
      </g>
      <g transform="translate(35 79.5)">
        <path d="M0-7.6 6.6-3.8V3.8L0 7.6-6.6 3.8V-3.8Z" fill={fill("gold")} stroke="#a7691b" strokeWidth=".9" strokeLinejoin="round" />
        <path d="M-2.9.2-.8 2.5 3.1-2.3" stroke="#6d4210" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </g>
  );
}

export function CloudyBeekeeperHat() {
  const { id, fill } = useCloudyPaint();
  return (
    <g className="cloudy-hat-art" data-hat="beekeeper" fill="none"
      transform={`translate(${CLOUDY_HAT_SEAT.x} ${CLOUDY_HAT_SEAT.y}) scale(.96)`}>
      <defs><CloudyMaterialDefs id={id} use={["tan", "gold", "brown"]} /></defs>
      <ellipse className="cloudy-contact" cy="6" rx="22" ry="3.6" fill="#45618c" opacity=".16" />
      <path d="M-35 2.5Q-31-4-16-4.5H16Q31-4 35 2.5 24 9.5 0 9.5T-35 2.5Z" fill={fill("tan")} />
      <path d="M-29 2.6Q-14 7 0 7T29 2.6M-24-.4Q-12 3.4 0 3.4T24-.4" stroke="#8a653a" strokeWidth=".8" opacity=".55" />
      <path d="M-16.5-.5C-17.5-15-10.5-21 0-21S17.5-15 16.5-.5Q0 4.5-16.5-.5Z" fill={fill("tan")} />
      <path d="M-15-12Q0-7.5 15-12M-11.5-17Q0-13.5 11.5-17" stroke="#8a653a" strokeWidth=".8" opacity=".5" />
      <path d="M-16.9-6.4Q0-1 16.9-6.4L16.5-.4Q0 4.6-16.5-.4Z" fill={fill("brown")} />
      <path d="M0-5.9 3.9-3.6V.9L0 3.2-3.9.9V-3.6Z" fill={fill("gold")} stroke="#8c5410" strokeWidth=".6" strokeLinejoin="round" />
      <path d="M-11.5-10.5Q-10-16-5-18" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" opacity=".5" />
    </g>
  );
}
