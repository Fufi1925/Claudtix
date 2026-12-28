"use client";

import { CloudyFace, type CloudyAction } from "@/components/cloudy/cloudy-face";
import type { LegalSlug } from "@/lib/legal-content/types";

type Mood = { action: CloudyAction; happy?: boolean };
const MOODS: Record<LegalSlug | "legal", Mood> = {
  legal: { action: "orbit" },
  imprint: { action: "waving", happy: true },
  privacy: { action: "idle" },
  terms: { action: "curious" },
  cookies: { action: "playful", happy: true },
};

/** What he holds. Drawn on Cloudy's own 120 x 90 grid, beside his right hand. */
function Prop({ kind }: { kind: LegalSlug | "legal" }) {
  if (kind === "privacy") return (
    <g className="lg-prop">
      <path d="M112 38c6 4 12 5.5 18 5.5v13c0 11-7.5 18.5-18 22.5-10.5-4-18-11.5-18-22.5v-13c6 0 12-1.5 18-5.5Z" fill="#5b7db1" stroke="#3a5684" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M112 42.5c4.7 2.8 9.3 4.1 14 4.5v9.5c0 8.6-5.6 14.4-14 18Z" fill="#7d9ccb" />
      <g className="lg-shackle"><path d="M107 58v-4.2a5 5 0 0 1 10 0V58" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" /></g>
      <rect x="104" y="57" width="16" height="12" rx="3" fill="#fff" />
      <path d="M112 61.5v3" stroke="#3a5684" strokeWidth="2.2" strokeLinecap="round" />
    </g>
  );
  if (kind === "terms" || kind === "legal") return (
    <g className="lg-prop">
      <path d="M96 40a3 3 0 0 1 3-3h20l9 9v31a3 3 0 0 1-3 3H99a3 3 0 0 1-3-3Z" fill="#fff" stroke="#8fa0ba" strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M119 37v6a3 3 0 0 0 3 3h6Z" fill="#d7dfeb" stroke="#8fa0ba" strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M110 53.5h12M110 62.5h12M110 71.5h8" stroke="#a9b6ca" strokeWidth="2" strokeLinecap="round" />
      {kind === "terms" && <g className="lg-ticks" fill="none" stroke="#2f7d55" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
        <path pathLength={1} d="m101 53.5 2 2 3.5-4" /><path pathLength={1} d="m101 62.5 2 2 3.5-4" /><path pathLength={1} d="m101 71.5 2 2 3.5-4" />
      </g>}
    </g>
  );
  if (kind === "cookies") return (
    <g className="lg-prop">
      {/* The bite is part of the outline, so it works on light and dark pages. */}
      <path d="M113 41c2 0 3.9.3 5.7.9a6 6 0 0 0 5 7.6 6 6 0 0 0 7 5.7A18.5 18.5 0 1 1 113 41Z" fill="#d9a35f" stroke="#a87336" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M113 44c-8.6 0-15.5 7-15.5 15.5 0 3 .8 5.7 2.3 8.1C99 56 105 47.5 115 44.2 114.3 44 113.7 44 113 44Z" fill="#eec085" opacity=".7" />
      <g fill="#5d3a1c"><circle cx="107" cy="53" r="2.3" /><circle cx="118" cy="58" r="2.5" /><circle cx="105" cy="64" r="2.1" /><circle cx="114.5" cy="69" r="2.3" /><circle cx="123" cy="65.5" r="1.8" /></g>
      <g className="lg-crumbs" fill="#d9a35f"><circle cx="128" cy="47" r="1.5" /><circle cx="131.5" cy="50.5" r="1.1" /><circle cx="126" cy="51.5" r="1" /></g>
    </g>
  );
  return null;
}

/**
 * The existing Cloudy with one small gesture per page. Each gesture plays once
 * within five seconds and again on hover; nothing loops beside the text.
 */
export function LegalCloudy({ kind, line }: { kind: LegalSlug | "legal"; line: string }) {
  const mood = MOODS[kind];
  return (
    <figure className="lg-cloudy" data-kind={kind}>
      <div className="lg-cloudy-figure" aria-hidden="true">
        <div className="lg-cloudy-body">
          <CloudyFace action={mood.action} happy={mood.happy} accessories={{ skin: "sky", hat: "sprout" }} />
          <svg className="lg-cloudy-prop" viewBox="0 0 120 90" fill="none"><Prop kind={kind} /></svg>
        </div>
      </div>
      <figcaption>{line}</figcaption>
    </figure>
  );
}
