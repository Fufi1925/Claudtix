import { linkPreviewMetadata } from "@/lib/link-preview-metadata";
import { previewBySlug } from "@/lib/link-previews";
import { StatusLive } from "@/components/status-live";

export const metadata = linkPreviewMetadata(previewBySlug("status")!);
export const dynamic = "force-dynamic";
export const revalidate = 0;

export default function StatusPage() {
  return <StatusLive />;
}
