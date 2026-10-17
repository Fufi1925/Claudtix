const { list } = require("postcss");
const policy = require("../lib/website-motion-policy.json");
const reduced = /\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)/i;
const full = /\(\s*prefers-reduced-motion\s*:\s*no-preference\s*\)/i;

/** Keep existing animations; only scope their reduced-motion alternatives. */
module.exports = () => ({
  postcssPlugin: "cloudtix-desktop-motion",
  OnceExit(root) {
    root.walkAtRules("media", rule => {
      if (!reduced.test(rule.params) && !full.test(rule.params)) return;
      rule.params = list.comma(rule.params).flatMap(query => {
        if (reduced.test(query)) return policy.mobileScopes.some(scope => query.includes(scope))
          ? [query] : policy.mobileScopes.map(scope => `${query} and ${scope}`);
        if (full.test(query)) return [query, ...policy.desktopScopes.map(scope => query.replace(full, scope))];
        return [query];
      }).join(", ");
    });
  },
});
module.exports.postcss = true;
