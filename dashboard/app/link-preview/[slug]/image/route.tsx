import { LINK_PREVIEW_PAGES, previewBySlug } from "@/lib/link-previews";
import { linkPreviewImage } from "@/lib/link-preview-image";

export const runtime = "nodejs";
export const dynamic = "force-static";

export function generateStaticParams() {
  return LINK_PREVIEW_PAGES.map((page) => ({ slug: page.slug }));
}

export async function GET(_request: Request, props: { params: Promise<{ slug: string }> }) {
  const params = await props.params;
  const page = previewBySlug(params.slug);
  if (!page) return new Response("Not found", { status: 404 });
  return linkPreviewImage(page);
}
