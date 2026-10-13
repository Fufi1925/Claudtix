import { HoneypotLiveStats } from "@/components/honeypot-live-stats";
import { linkPreviewMetadata } from "@/lib/link-preview-metadata";
import { previewBySlug } from "@/lib/link-previews";

export const metadata = linkPreviewMetadata(previewBySlug("honeypot")!);

export default function Page() {
  return <HoneypotLiveStats />;
}
