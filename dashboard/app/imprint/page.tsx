import { LegalPage } from "@/components/legal/legal-page";
import { websiteLanguage } from "@/lib/i18n/server-language";
import { legalDocument } from "@/lib/legal-content";
import { previewBySlug } from "@/lib/link-previews";
import { publicPageMetadata } from "@/lib/public-page-metadata";

export async function generateMetadata() { return publicPageMetadata(previewBySlug("imprint")!); }

/** The text lives in lib/legal-content/imprint.ts. */
export default async function Page() {
  return <LegalPage document={legalDocument("imprint")} language={await websiteLanguage()} />;
}
