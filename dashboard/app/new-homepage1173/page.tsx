import type { Metadata } from "next";
import { NewHomepage } from "@/components/home/new-homepage";

export const metadata: Metadata = {
  title: "CloudTIX – Designvorschau",
  robots: { index: false, follow: false },
};

export default function HomepagePreview() {
  return <NewHomepage graphite />;
}
