import type { Metadata } from "next";
import { DesignPreview } from "./design-preview";

export const metadata: Metadata = {
  title: "CloudTIX – Designvorschau",
  robots: { index: false, follow: false },
};

export default async function HomepagePreview({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { ansicht, server } = await searchParams;
  return <DesignPreview initialView={typeof ansicht === "string" ? ansicht : undefined} initialServer={typeof server === "string" ? server : undefined} />;
}
