import { IdeasList } from "@/components/ideas-system";
import { linkPreviewMetadata } from "@/lib/link-preview-metadata";
import { previewBySlug } from "@/lib/link-previews";
export const metadata = linkPreviewMetadata(previewBySlug("ideas")!);
export const dynamic = "force-dynamic";
export default function Page() {
  return <IdeasList />;
}
