import { publicPageMetadata } from "@/lib/public-page-metadata";
import { previewBySlug } from "@/lib/link-previews";
import { GrowthPage } from "@/components/growth/growth-page";
export async function generateMetadata() { return publicPageMetadata(previewBySlug("growth")!); }
export default function Page() {
  return <GrowthPage />;
}
