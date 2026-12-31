import type { Metadata } from "next";
import { HOME_GLASS_BACKUP_PATH } from "@/lib/home-sky";
import { NO_INDEX } from "@/lib/seo";
import { GlassHome } from "./glass-home";

export const metadata: Metadata = {
  title: "CloudTIX für Discord",
  robots: NO_INDEX,
  alternates: { canonical: HOME_GLASS_BACKUP_PATH },
};

export default function Page() {
  return <GlassHome />;
}
