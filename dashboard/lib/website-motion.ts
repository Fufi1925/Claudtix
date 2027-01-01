/**
 * Animations run on every device and in every browser, also when the system asks
 * for reduced motion. This query therefore never matches; components keep one
 * place to ask. Stylesheets get the same rule from postcss/desktop-motion.cjs.
 * Paused features, hidden tabs and Cloudy's own setting are decided elsewhere.
 */
export const WEBSITE_REDUCED_MOTION_QUERY = "(max-width: 0px)";

/**
 * Only for the honeypot pages, Booster and the invite log, which follow the setting of the device on request.
 * Their stylesheets mark the matching rules with a "system-motion" comment.
 */
export const SYSTEM_REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
