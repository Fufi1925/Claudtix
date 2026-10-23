import banner from "./advertising-banner.json";

// The content revision prevents browsers from keeping an old opaque footer.
export const ADVERTISING_BANNER_URL = `/${banner.filename}?v=${banner.revision}`;
