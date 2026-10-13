import { CloudtixHomepage } from "@/components/home/cloudtix-homepage";
import { linkPreviewMetadata } from "@/lib/link-preview-metadata";
import { previewBySlug } from "@/lib/link-previews";

export const metadata = linkPreviewMetadata(previewBySlug("home")!);

export default function Home() {
  return <CloudtixHomepage />;
}
