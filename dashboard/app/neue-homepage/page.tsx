import type { Metadata } from "next";
import { HomepageSky } from "@/components/home/homepage-sky";
import { HOME_SKY_PATH } from "@/lib/home-sky";
import { NO_INDEX } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Neue Homepage",
  robots: NO_INDEX,
  alternates: { canonical: HOME_SKY_PATH },
};

/** Test address. The public homepage stays at "/" until it is replaced on purpose. */
export default function NewHomepageSkyPage() {
  return <HomepageSky />;
}
