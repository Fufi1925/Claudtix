import { statusMetrics } from "@/lib/status-metrics";

export const dynamic = "force-dynamic";
export async function GET() {
  try {
    return Response.json({ metrics: await statusMetrics() }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ metrics: null }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
