import { IdeasList } from "@/components/ideas-system";
import { publicPageMetadata } from "@/lib/public-page-metadata";
import { previewBySlug } from "@/lib/link-previews";
export async function generateMetadata() { return publicPageMetadata(previewBySlug("ideas")!); }
export const dynamic = "force-dynamic";
export default function Page() {
  return <IdeasList />;
}
