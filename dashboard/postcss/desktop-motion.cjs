const { list } = require("postcss");
const PREFERENCE = /prefers-reduced-motion/i;
const REDUCED = "(prefers-reduced-motion: reduce)", FULL = "(prefers-reduced-motion: no-preference)";

/** null: never applies. "": always applies. Otherwise the remaining conditions. */
function withoutPreference(query) {
  if (!PREFERENCE.test(query)) return query;
  const normalized = query
    .replace(/\bnot\s*\(\s*prefers-reduced-motion\s*(?::\s*reduce\s*)?\)/gi, FULL)
    .replace(/\(\s*not\s*(\(\s*prefers-reduced-motion[^)]*\))\s*\)/gi, "$1")
    .replace(/\(\s*prefers-reduced-motion\s*(?::\s*reduce\s*)?\)/gi, REDUCED)
    .replace(/\(\s*prefers-reduced-motion\s*:\s*no-preference\s*\)/gi, FULL);
  const parts = normalized.split(/\s+and\s+/i).map(part => part.trim().replace(/^\(\s*(\(prefers-reduced-motion[^()]*\))\s*\)$/i, "$1"));
  if (parts.includes(REDUCED)) return null;
  const rest = parts.filter(part => part !== FULL);
  if (rest.some(part => PREFERENCE.test(part))) throw new Error(`Unsupported motion query: ${query}`);
  return rest.join(" and ");
}

/**
 * Every animation of the website runs on every device, whatever the system prefers.
 * The honeypot pages are the one exception: a comment right before the media query
 * that says "system-motion" keeps it.
 */
const keeps = rule => rule.prev()?.type === "comment" && /\bsystem-motion\b/.test(rule.prev().text);

module.exports = () => ({
  postcssPlugin: "cloudtix-desktop-motion",
  OnceExit(root) {
    root.walkAtRules("media", rule => {
      if (!PREFERENCE.test(rule.params) || keeps(rule)) return;
      const queries = list.comma(rule.params).map(withoutPreference).filter(query => query !== null);
      if (!queries.length) rule.remove();
      else if (queries.includes("")) rule.replaceWith(rule.nodes);
      else rule.params = [...new Set(queries)].join(", ");
    });
  },
});
module.exports.postcss = true;
