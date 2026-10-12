import { linkPreviewMetadata } from "@/lib/link-preview-metadata";
import { previewBySlug } from "@/lib/link-previews";
import { GrowthPage } from "@/components/growth/growth-page";
export const metadata = linkPreviewMetadata(previewBySlug("growth")!);
export default function Page() {
  return <GrowthPage />;
}
