import { publicPageMetadata } from "@/lib/public-page-metadata";
import { previewBySlug } from "@/lib/link-previews";
import { StatusLive } from "@/components/status-live";

export async function generateMetadata() { return publicPageMetadata(previewBySlug("status")!); }
export const dynamic = "force-dynamic";
export const revalidate = 0;

export default function StatusPage() {
  return <StatusLive />;
}
