/**
 * Animations run on every device and in every browser, also when the system asks
 * for reduced motion. This query therefore never matches; components keep one
 * place to ask. Stylesheets get the same rule from postcss/desktop-motion.cjs.
 * Paused features, hidden tabs and Cloudy's own setting are decided elsewhere.
 */
export const WEBSITE_REDUCED_MOTION_QUERY = "(max-width: 0px)";
