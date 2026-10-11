import { linkPreviewImage } from "@/lib/link-preview-image";
import { previewBySlug } from "@/lib/link-previews";
import { PREMIUM_PREVIEW_ALT } from "@/lib/premium-preview";

export const runtime = "nodejs";
export const dynamic = "force-static";
export const alt = PREMIUM_PREVIEW_ALT;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function PremiumPreviewImage() {
  return linkPreviewImage(previewBySlug("premium")!);
}
