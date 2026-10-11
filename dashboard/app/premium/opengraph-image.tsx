import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { BRAND } from "@/lib/brand";
import { PREMIUM_PREVIEW_ALT } from "@/lib/premium-preview";
import { websiteOrigin } from "@/lib/website";

export const runtime = "nodejs";
export const dynamic = "force-static";
export const alt = PREMIUM_PREVIEW_ALT;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function PremiumPreviewImage() {
  // Bundled logo and fonts keep the public preview independent of Discord,
  // the bot API and remote image services.
  const logo = await readFile(join(process.cwd(), "public", "icon-512.png"));
  const logoUrl = `data:image/png;base64,${logo.toString("base64")}`;
  const host = new URL(websiteOrigin()).hostname;

  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          width: "100%",
          height: "100%",
          padding: "52px 64px",
          color: "#f5f5f5",
          background: "linear-gradient(125deg, #09090b 30%, #242428 100%)",
          fontFamily: "sans-serif",
          borderLeft: "8px solid #b8b8b8",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={logoUrl}
            alt=""
            width={60}
            height={60}
            style={{ borderRadius: 16 }}
          />
          <span style={{ fontSize: 26, fontWeight: 700 }}>{BRAND}</span>
          <span
            style={{
              fontSize: 16,
              padding: "7px 15px",
              border: "1px solid #71717a",
              borderRadius: 8,
              color: "#d4d4d8",
            }}
          >
            Premium
          </span>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            marginTop: 52,
            fontSize: 62,
            lineHeight: 1.12,
            fontWeight: 700,
          }}
        >
          <span>{BRAND} Premium</span>
          <span>für deine Server</span>
        </div>
        <div
          style={{
            display: "flex",
            marginTop: 24,
            fontSize: 26,
            color: "#b8b8c0",
          }}
        >
          Mehr Funktionen und höhere Limits für drei Discord-Server.
        </div>
        <div style={{ display: "flex", gap: 14, marginTop: 28 }}>
          {["3 Serverplätze", "30 Tage · 1 Jahr · Lifetime"].map((label) => (
            <span
              key={label}
              style={{
                padding: "11px 18px",
                fontSize: 21,
                borderRadius: 10,
                border: "1px solid #414148",
                background: "#18181b",
              }}
            >
              {label}
            </span>
          ))}
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginTop: "auto",
            paddingTop: 24,
            borderTop: "1px solid #414148",
            fontSize: 18,
            color: "#a1a1aa",
          }}
        >
          <span>{host}/premium</span>
          <span>Ticket-KI · Backups · Eigenes Bot-Design</span>
        </div>
      </div>
    ),
    size,
  );
}
