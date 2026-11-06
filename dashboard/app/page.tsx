import { NewHomepage } from "@/components/home/new-homepage";
import { publicPageMetadata } from "@/lib/public-page-metadata";
import { previewBySlug } from "@/lib/link-previews";

export async function generateMetadata() { return publicPageMetadata(previewBySlug("home")!); }

export default function Home() {
  return <NewHomepage />;
}
