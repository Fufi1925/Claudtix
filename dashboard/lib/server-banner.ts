import type { BannerImage, BannerMode } from "@/lib/community-events";

/** The one banner setting of a server. The rule is in bot/utils/banner_policy.py. */
export type ServerBanner = Readonly<{ mode: BannerMode; url: string; image: BannerImage | null; shown: BannerMode; ownAllowed: boolean }>;

const mode = (value: unknown): BannerMode => (value === "custom" || value === "none" ? value : "cloudtix");

export function readServerBanner(data: any): ServerBanner {
  const image = data?.image;
  return {
    mode: mode(data?.mode), url: typeof data?.url === "string" ? data.url : "", shown: mode(data?.effective), ownAllowed: data?.own_allowed === true,
    image: image?.digest ? { digest: String(image.digest), name: String(image.name || ""), width: Number(image.width) || 0, height: Number(image.height) || 0 } : null,
  };
}
