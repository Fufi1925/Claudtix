import { backendApiBaseUrl, backendFetch } from "@/lib/backend-url";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  const base = (backendApiBaseUrl()).replace(/\/$/, "");
  try {
    const response = await backendFetch(`${base}/honeypot/live-stats`, {
      headers: { Authorization: `Bearer ${process.env.DASHBOARD_API_KEY || ""}` },
      cache: "no-store", signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error("Statistics unavailable");
    const data = await response.json();
    // Publish only aggregate counters, dates and chart points.
    return NextResponse.json({
      total_moderations: data.total_moderations, total_servers: data.total_servers, active_honeypots: data.active_honeypots,
      total_detections: data.total_detections, total_messages: data.total_messages,
      moderations_7d: data.moderations_7d, triggered_servers_7d: data.triggered_servers_7d,
      history: data.history.map((point: any) => ({ day: point.day, moderations: point.moderations, servers: point.servers, detections: point.detections, messages: point.messages })),
      tracking_since: data.tracking_since, details_since: data.details_since, updated_at: data.updated_at,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Live statistics are currently unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
