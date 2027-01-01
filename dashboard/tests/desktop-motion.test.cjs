const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const postcss = require("postcss");
const plugin = require("../postcss/desktop-motion.cjs");
const run = (css, from) => postcss([plugin()]).process(css, { from }).css.replace(/\/\*[^]*?\*\//g, "").replace(/\s+/g, " ").trim();
const media = (query) => run(`@media ${query} { a { opacity:0 } }`);
const walk = (dir, type, found = []) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(file, type, found); else if (type.test(file)) found.push(file);
  }
  return found;
};

test("rules for reduced motion never apply", () => {
  for (const query of ["(prefers-reduced-motion)", "(prefers-reduced-motion: reduce)", "(prefers-reduced-motion:reduce) and (max-width: 767px)", "(hover: none) and (prefers-reduced-motion: reduce)"])
    assert.equal(media(query), "", query);
  assert.equal(media("(prefers-reduced-motion: reduce), print"), "@media print { a { opacity:0 } }");
});
test("rules for full motion always apply and keep their other conditions", () => {
  for (const query of ["not (prefers-reduced-motion)", "not (prefers-reduced-motion: reduce)", "(prefers-reduced-motion:no-preference)", "print, (prefers-reduced-motion: no-preference)"])
    assert.equal(media(query), "a { opacity:0 }", query);
  for (const query of ["(hover: hover) and (not (prefers-reduced-motion))", "(hover: hover) and (prefers-reduced-motion: no-preference)", "(prefers-reduced-motion: no-preference) and (hover: hover)"])
    assert.equal(media(query), "@media (hover: hover) { a { opacity:0 } }", query);
  assert.equal(media("(max-width: 767px)"), "@media (max-width: 767px) { a { opacity:0 } }");
});
test("no stylesheet of the website keeps a motion preference", () => {
  let checked = 0;
  for (const dir of ["app", "components"]) for (const file of walk(path.join(__dirname, "..", dir), /\.css$/)) {
    const css = fs.readFileSync(file, "utf8");
    if (!css.includes("prefers-reduced-motion")) continue;
    assert.doesNotMatch(run(css, file), /prefers-reduced-motion/, file); checked++;
  }
  assert.ok(checked > 40);
});
test("no component asks the system past the shared rule", () => {
  for (const dir of ["app", "components", "lib", "public/emojis"]) for (const file of walk(path.join(__dirname, "..", dir), /\.(tsx?|js)$/))
    // Booster and invite log follow the system on the owner's request.
    if (!file.endsWith(path.join("lib", "calm-motion.ts"))) assert.doesNotMatch(fs.readFileSync(file, "utf8"), /prefers-reduced-motion/, file);
  assert.match(fs.readFileSync(path.join(__dirname, "../lib/website-motion.ts"), "utf8"), /WEBSITE_REDUCED_MOTION_QUERY = "\(max-width: 0px\)"/);
});
