import { publicPageMetadata } from "@/lib/public-page-metadata";
import { previewBySlug } from "@/lib/link-previews";
import { SUPPORT_INVITE } from "@/lib/legal";
import { StatusPage } from "@/components/status/status-page";

export async function generateMetadata() { return publicPageMetadata(previewBySlug("status")!); }
export const dynamic = "force-dynamic";
export const revalidate = 0;

export default function Page() {
  return <StatusPage supportInvite={SUPPORT_INVITE} />;
}
