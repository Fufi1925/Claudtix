import "server-only";

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { BRAND } from "@/lib/brand";
import type { LinkPreviewPage } from "@/lib/link-previews";
import { websiteOrigin } from "@/lib/website";

// Local vector artwork: no external fonts, private screenshots or API calls.
const motifs: Record<string, string> = {
  ticket: "M4 5h16v5a2 2 0 0 0 0 4v5H4v-5a2 2 0 0 0 0-4V5zm8 2v2m0 2v2m0 2v2",
  bulb: "M9 18h6m-6 3h6M8 14a6 6 0 1 1 8 0l-1 2H9l-1-2zm4-12v2M3 6l2 2m16-2-2 2",
  dashboard: "M3 3h7v8H3zm11 0h7v5h-7zm0 9h7v9h-7zM3 15h7v6H3z",
  terminal: "M3 4h18v16H3zM6 9l3 3-3 3m6 0h5",
  diamond: "M3 8l4-5h10l4 5-9 13L3 8zm0 0h18M7 3l5 18 5-18",
  book: "M12 5C8 2 4 3 2 4v16c3-2 7-2 10 0m0-15c4-3 8-2 10-1v16c-3-2-7-2-10 0V5z",
  pulse: "M2 12h5l3-8 4 16 3-8h5",
  people:
    "M9 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 11v-3a7 7 0 0 1 14 0v3H2zm15-11a4 4 0 0 0 0-8m2 12a7 7 0 0 1 3 7",
  application: "M5 3h14v18H5zM9 8h6m-6 4h6m-6 4 2 2 4-4",
  servers: "M3 3h18v7H3zm0 11h18v7H3zM7 6h1m-1 11h1m5-11h5m-5 11h5",
  slots: "M2 4h20v16H2zM8 4v16m8-16v16M5 8v1m6-1v1m8-1v1",
  flask: "M9 2h6m-5 0v7L4 20a1 1 0 0 0 1 2h14a1 1 0 0 0 1-2L14 9V2M7 15h10",
  user: "M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10zm-9 10v-2a9 9 0 0 1 18 0v2H3z",
  pencil: "M3 21l1-6L17 2l5 5L9 20l-6 1zm12-17 5 5M4 15l5 5",
  list: "M8 5h13M8 12h13M8 19h13M2 4l1 1 2-2m-3 8 1 1 2-2m-3 8 1 1 2-2",
  login: "M14 3h7v18h-7M2 12h14m-5-5 5 5-5 5",
  contact: "M3 3h18v18H3zM7 8h4m-4 4h10m-10 4h10m0-8h1",
  shield: "M12 2l9 4v6c0 6-9 10-9 10S3 18 3 12V6l9-4zm-4 9 3 3 5-5",
  scales: "M12 2v19m-6 0h12M3 6h18M6 6l-4 8h8L6 6zm12 0-4 8h8l-4-8",
  chart: "M3 2v19h19M7 17v-5m5 5V8m5 9V4",
};

// Opaque dark tints avoid alpha-gradient differences between image renderers.
function tint(accent: string, amount: number): string {
  const channels = [1, 3, 5].map((offset, index) => {
    const base = [9, 11, 16][index];
    return Math.round(
      base + (parseInt(accent.slice(offset, offset + 2), 16) - base) * amount,
    )
      .toString(16)
      .padStart(2, "0");
  });
  return `#${channels.join("")}`;
}

function Motif({ page, size = 104 }: { page: LinkPreviewPage; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={page.image.accent}
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={motifs[page.image.icon] || motifs.ticket} />
    </svg>
  );
}

function Illustration({ page }: { page: LinkPreviewPage }) {
  const accent = page.image.accent;
  const panel = {
    display: "flex",
    flexDirection: "column" as const,
    width: 342,
    height: 350,
    padding: 26,
    borderRadius: 24,
    border: `1px solid ${accent}55`,
    background: "#12151d",
    gap: 18,
  };

  if (page.image.layout === "terminal") {
    return (
      <div
        style={{
          ...panel,
          fontFamily: "monospace",
          transform: "rotate(-3deg)",
        }}
      >
        <div style={{ display: "flex", gap: 8 }}>
          {["#fb7185", "#fcd34d", "#6ee7b7"].map((color) => (
            <div
              key={color}
              style={{
                width: 12,
                height: 12,
                borderRadius: 6,
                background: color,
              }}
            />
          ))}
        </div>
        <Motif page={page} size={80} />
        <div style={{ display: "flex", color: accent, fontSize: 32 }}>
          / CloudTIX
        </div>
        {page.highlights.map((label) => (
          <div
            key={label}
            style={{ display: "flex", color: "#cbd5e1", fontSize: 18 }}
          >
            {`> ${label}`}
          </div>
        ))}
      </div>
    );
  }
  if (page.image.layout === "document") {
    return (
      <div
        style={{
          ...panel,
          background: "#1b2029",
          transform: "rotate(3deg)",
          borderRadius: "6px 28px 6px 6px",
        }}
      >
        <Motif page={page} size={76} />
        <div
          style={{
            display: "flex",
            width: "82%",
            height: 5,
            background: `${accent}88`,
            borderRadius: 4,
          }}
        />
        {page.highlights.map((label, index) => (
          <div
            key={label}
            style={{ display: "flex", flexDirection: "column", gap: 10 }}
          >
            <span style={{ fontSize: 19, color: "#e2e8f0" }}>{label}</span>
            <div
              style={{
                display: "flex",
                width: `${88 - index * 13}%`,
                height: 4,
                borderRadius: 4,
                background: "#374151",
              }}
            />
          </div>
        ))}
      </div>
    );
  }
  if (page.image.layout === "signal") {
    return (
      <div style={{ ...panel, justifyContent: "center" }}>
        <Motif page={page} size={94} />
        <span style={{ fontSize: 23, color: "#e2e8f0" }}>{page.label}</span>
        <svg width="280" height="68" viewBox="0 0 280 68" fill="none">
          {[16, 36, 56].map((y) => (
            <path key={y} d={`M0 ${y}h280`} stroke="#2c3341" />
          ))}
          <path
            d={
              page.slug === "status"
                ? "M0 36h55l18-22 23 44 24-32h70l22-18 18 28h50"
                : "M10 56V40h30v16m20 0V24h30v32m20 0V8h30v48m20 0V32h30v24m20 0V16h30v40"
            }
            stroke={accent}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span style={{ fontSize: 17, color: "#94a3b8" }}>
          {page.slug === "status"
            ? "Live-Status auf der Seite ansehen"
            : "Aktuelle Auswertung auf der Seite"}
        </span>
      </div>
    );
  }
  if (page.image.layout === "flow") {
    return (
      <div
        style={{
          ...panel,
          border: "none",
          background: "transparent",
          padding: "10px 0",
        }}
      >
        <Motif page={page} size={86} />
        {page.highlights.map((label, index) => (
          <div
            key={label}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 16,
              padding: "14px 18px",
              border: `1px solid ${accent}55`,
              borderRadius: 16,
              background: "#171b24",
              marginLeft: index * 10,
            }}
          >
            <span
              style={{ display: "flex", color: accent, fontSize: 22 }}
            >{`0${index + 1}`}</span>
            <span style={{ fontSize: 18, color: "#e2e8f0" }}>{label}</span>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div
      style={{
        ...panel,
        alignItems: "center",
        justifyContent: "center",
        background: `linear-gradient(140deg, ${tint(accent, 0.12)}, #131620)`,
      }}
    >
      <Motif page={page} />
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 12,
          width: "100%",
          marginTop: 12,
        }}
      >
        {page.highlights.map((label) => (
          <div
            key={label}
            style={{
              display: "flex",
              gap: 12,
              alignItems: "center",
              fontSize: 18,
              color: "#e2e8f0",
            }}
          >
            <div
              style={{
                width: 6,
                height: 6,
                borderRadius: 3,
                background: accent,
              }}
            />
            <span>{label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export async function linkPreviewImage(page: LinkPreviewPage) {
  const logo = await readFile(join(process.cwd(), "public", "icon-512.png"));
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          width: "100%",
          height: "100%",
          padding: "40px 54px",
          color: "#f8fafc",
          fontFamily: "sans-serif",
          background: `linear-gradient(125deg, #090b10 40%, ${tint(page.image.accent, 0.16)} 100%)`,
          borderTop: `5px solid ${page.image.accent}`,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`data:image/png;base64,${logo.toString("base64")}`}
              alt=""
              width={48}
              height={48}
              style={{ borderRadius: 12 }}
            />
            <span style={{ fontSize: 25, fontWeight: 700 }}>{BRAND}</span>
          </div>
          <span
            style={{
              fontSize: 18,
              color: page.image.accent,
              padding: "7px 14px",
              background: "#151923",
              borderRadius: 8,
            }}
          >
            {page.label}
          </span>
        </div>
        <div
          style={{
            display: "flex",
            flex: 1,
            alignItems: "center",
            justifyContent: "space-between",
            gap: 42,
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              width: 650,
              gap: 24,
            }}
          >
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                fontSize: page.slug === "beta" ? 55 : 62,
                lineHeight: 1.1,
                fontWeight: 700,
                letterSpacing: "-2px",
              }}
            >
              {page.image.heading.split("\n").map((line) => (
                <span key={line}>{line}</span>
              ))}
            </div>
            <span
              style={{
                display: "flex",
                fontSize: 25,
                lineHeight: 1.45,
                color: "#b7c1d0",
                maxWidth: 600,
              }}
            >
              {page.image.caption}
            </span>
          </div>
          <Illustration page={page} />
        </div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            borderTop: "1px solid #303745",
            paddingTop: 18,
            color: "#94a3b8",
            fontSize: 17,
          }}
        >
          <span>
            {new URL(websiteOrigin()).hostname}
            {page.path === "/" ? "" : page.path}
          </span>
          <span
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              color: page.image.accent,
            }}
          >
            {page.buttons[0].label}
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke={page.image.accent}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 12h16m-6-6 6 6-6 6" />
            </svg>
          </span>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      headers: { "Cache-Control": "public, max-age=86400, s-maxage=86400" },
    },
  );
}
