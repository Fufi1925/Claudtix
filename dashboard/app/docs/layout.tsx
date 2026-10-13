import { linkPreviewMetadata } from "@/lib/link-preview-metadata";
import { previewBySlug } from "@/lib/link-previews";

export const metadata = linkPreviewMetadata(previewBySlug("docs")!);

export default function DocsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
