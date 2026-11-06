import { publicPageMetadata } from "@/lib/public-page-metadata";
import { previewBySlug } from "@/lib/link-previews";

export async function generateMetadata() { return publicPageMetadata(previewBySlug("docs")!); }

export default function DocsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
