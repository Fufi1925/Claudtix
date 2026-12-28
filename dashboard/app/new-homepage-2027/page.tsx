import type { Metadata } from "next";
import { Homepage2027 } from "@/components/home/homepage-2027";
import { HOME_2027_PATH } from "@/lib/home-2027";
import { NO_INDEX } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Neue Startseite",
  robots: NO_INDEX,
  alternates: { canonical: HOME_2027_PATH },
};

/** Test address. The public homepage stays at "/" until it is replaced on purpose. */
export default function NewHomepage2027Page() {
  return <Homepage2027 />;
}
