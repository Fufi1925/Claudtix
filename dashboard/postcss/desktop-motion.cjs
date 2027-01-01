const { list } = require("postcss");
const policy = require("../lib/website-motion-policy.json");
const reduced = /\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)/i;
const full = /\(\s*prefers-reduced-motion\s*:\s*no-preference\s*\)/i;

// Normalize both boolean spellings before scoping. "not" at the beginning
// of a media query must not negate the desktop additions.
function scopeMotion(query) {
  const normalized = query
    .replace(/\bnot\s*\(\s*prefers-reduced-motion\s*\)/gi, "(prefers-reduced-motion: no-preference)")
    .replace(/\(\s*prefers-reduced-motion\s*\)/gi, "(prefers-reduced-motion: reduce)");
  if (reduced.test(normalized)) {
    if (policy.mobileScopes.some(scope => normalized.includes(scope))) return [normalized];
    return policy.mobileScopes.map(scope => normalized + " and " + scope);
  }
  if (full.test(normalized)) {
    return [normalized, ...policy.desktopScopes.map(scope => normalized.replace(full, scope))];
  }
  return [query];
}

module.exports = () => ({
  postcssPlugin: "cloudtix-desktop-motion",
  OnceExit(root) {
    // Both glass homepages follow the system setting.
    if (/[\\/]app[\\/](?:homepage-glas|newhomepage\.back)[\\/]/.test(root.source?.input.file || "")) return;
    // Legal pages follow the system setting on every device.
    if (/[\\/]components[\\/]legal[\\/]/.test(root.source?.input.file || "")) return;
    // So do "Team" and "Join the team".
    if (/[\\/]components[\\/]team[\\/]/.test(root.source?.input.file || "")) return;
    // The admin dashboard respects the system setting on every device.
    if (/admin-workspace\.css$/.test(root.source?.input.file || "")) return;
    root.walkAtRules("media", rule => {
      if (!/prefers-reduced-motion/i.test(rule.params)) return;
      rule.params = [...new Set(list.comma(rule.params).flatMap(scopeMotion))].join(", ");
    });
  },
});
module.exports.postcss = true;
