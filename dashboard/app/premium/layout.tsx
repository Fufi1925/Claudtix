import type { Viewport } from "next";
import { publicPageMetadata } from "@/lib/public-page-metadata";
import { previewBySlug } from "@/lib/link-previews";

export async function generateMetadata() { return publicPageMetadata(previewBySlug("premium")!); }
export const viewport: Viewport = { themeColor: "#b8b8b8" };
export default function PremiumLayout({ children }: { children: React.ReactNode }) { return children; }
