import { publicPageMetadata } from "@/lib/public-page-metadata";
import { previewBySlug } from "@/lib/link-previews";

export async function generateMetadata() { return publicPageMetadata(previewBySlug("commands")!); }

export default function CommandsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
