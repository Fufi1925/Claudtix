import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { BRAND } from "@/lib/brand";
import { LINK_PREVIEW_PAGES, previewBySlug } from "@/lib/link-previews";
import { websiteOrigin } from "@/lib/website";

export const runtime = "nodejs";
export const dynamic = "force-static";

export function generateStaticParams() {
  return LINK_PREVIEW_PAGES.map((page) => ({ slug: page.slug }));
}

export async function GET(
  _request: Request,
  { params }: { params: { slug: string } },
) {
  const page = previewBySlug(params.slug);
  if (!page) return new Response("Not found", { status: 404 });
  const logo = await readFile(join(process.cwd(), "public", "icon-512.png"));
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          width: "100%",
          height: "100%",
          padding: "48px 64px",
          color: "#f5f5f5",
          fontFamily: "sans-serif",
          background: "linear-gradient(125deg, #09090b 30%, #242428 100%)",
          borderLeft: "8px solid #b8b8b8",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`data:image/png;base64,${logo.toString("base64")}`}
            alt=""
            width={60}
            height={60}
            style={{ borderRadius: 16 }}
          />
          <span style={{ fontSize: 26, fontWeight: 700 }}>{BRAND}</span>
          <span
            style={{
              fontSize: 17,
              padding: "7px 15px",
              border: "1px solid #71717a",
              borderRadius: 8,
              color: "#d4d4d8",
            }}
          >
            {page.label}
          </span>
        </div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            marginTop: 40,
            fontSize: 58,
            lineHeight: 1.12,
            fontWeight: 700,
          }}
        >
          <span>{BRAND}</span>
          <span>{page.label}</span>
        </div>
        <div
          style={{
            display: "flex",
            marginTop: 22,
            fontSize: 24,
            lineHeight: 1.35,
            color: "#b8b8c0",
          }}
        >
          {page.description}
        </div>
        <div style={{ display: "flex", gap: 12, marginTop: 25 }}>
          {page.highlights.map((label) => (
            <span
              key={label}
              style={{
                padding: "10px 16px",
                fontSize: 20,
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
            marginTop: "auto",
            paddingTop: 22,
            borderTop: "1px solid #414148",
            fontSize: 18,
            color: "#a1a1aa",
          }}
        >
          {new URL(websiteOrigin()).hostname}
          {page.path === "/" ? "" : page.path}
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
