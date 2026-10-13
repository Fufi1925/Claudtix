import { linkPreviewMetadata } from "@/lib/link-preview-metadata";
import { previewBySlug } from "@/lib/link-previews";

export const metadata = linkPreviewMetadata(previewBySlug("commands")!);

export default function CommandsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
