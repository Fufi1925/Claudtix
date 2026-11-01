import { NewHomepage } from "@/components/home/new-homepage";
import { linkPreviewMetadata } from "@/lib/link-preview-metadata";
import { previewBySlug } from "@/lib/link-previews";

export const metadata = linkPreviewMetadata(previewBySlug("home")!);

export default function Home() {
  return <NewHomepage />;
}
