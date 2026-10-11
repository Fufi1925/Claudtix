import { pageComponentEmbed } from "@/lib/discord-component-embed";
import { previewBySlug } from "@/lib/link-previews";

/** Retain the Premium JSON URL for external tools and saved links. */
export async function premiumComponentEmbed(): Promise<string> {
  return pageComponentEmbed(previewBySlug("premium")!);
}
