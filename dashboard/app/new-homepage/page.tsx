import type { Metadata } from "next";
import { NewHomepage } from "@/components/home/new-homepage";

export const metadata: Metadata = {
  title: "Neue Homepage · Vorschau",
  description:
    "Entdecke die neue CloudTIX-Homepage: dein Discord-Server, dein Team und dein Support an einem Ort.",
  robots: { index: false, follow: false },
};

export default function NewHomepagePage() {
  return <NewHomepage />;
}
