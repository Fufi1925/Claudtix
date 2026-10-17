import policy from "./website-motion-policy.json";

/** Desktop uses full existing motion even when the OS requests less motion. */
export const WEBSITE_DESKTOP_MOTION_QUERY = policy.desktopScopes.join(", ");
export const WEBSITE_REDUCED_MOTION_QUERY = policy.mobileScopes
  .map(scope => `(prefers-reduced-motion: reduce) and ${scope}`).join(", ");
