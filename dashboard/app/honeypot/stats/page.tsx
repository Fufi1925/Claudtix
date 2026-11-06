import { HoneypotLiveStats } from "@/components/honeypot-live-stats";
import { publicPageMetadata } from "@/lib/public-page-metadata";
import { previewBySlug } from "@/lib/link-previews";

export async function generateMetadata() { return publicPageMetadata(previewBySlug("honeypot")!); }

export default function Page() {
  return <HoneypotLiveStats />;
}
