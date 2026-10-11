import { LINK_PREVIEW_VERSION, previewBySlug } from "@/lib/link-previews";

const premium = previewBySlug("premium")!;
export const PREMIUM_PREVIEW_TITLE = premium.title;
export const PREMIUM_PREVIEW_DESCRIPTION = premium.description;
export const PREMIUM_PREVIEW_ALT =
  "CloudTIX Premium: drei Serverplätze, Ticket-KI, Backups und eigenes Bot-Design. 30 Tage, ein Jahr oder Lifetime.";
export const PREMIUM_PREVIEW_VERSION = LINK_PREVIEW_VERSION;
