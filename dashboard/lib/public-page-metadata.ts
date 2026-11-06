import "server-only";
import { websiteLanguage } from "@/lib/i18n/server-language";
import { linkPreviewMetadata } from "@/lib/link-preview-metadata";
import type { LinkPreviewPage } from "@/lib/link-previews";
export async function publicPageMetadata(page: LinkPreviewPage) {
  return linkPreviewMetadata(page, await websiteLanguage());
}
