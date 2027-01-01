const test = require("node:test");
const assert = require("node:assert/strict");
const postcss = require("postcss");
const plugin = require("../postcss/desktop-motion.cjs");
const policy = require("../lib/website-motion-policy.json");
function queries(source) {
  return postcss.list.comma(postcss([plugin()]).process(
    `@media ${source} { a { transition:opacity .2s } }`, {from:undefined}
  ).root.first.params);
}
test("full desktop motion for both forms of the preference", () => {
  for (const q of ["not (prefers-reduced-motion)", "(prefers-reduced-motion:no-preference)"]) {
    assert.deepEqual(queries(q).slice(1), policy.desktopScopes);
  }
  for (const q of ["(prefers-reduced-motion)", "(prefers-reduced-motion: reduce)"]) {
    assert.deepEqual(queries(q), policy.mobileScopes.map(scope => "(prefers-reduced-motion: reduce) and "+scope));
  }
});
test("retains input constraints and leaves unrelated queries alone", () => {
  const combined = queries("(hover: hover) and (not (prefers-reduced-motion)), print");
  assert.ok(combined.includes("print"));
  assert.ok(combined.slice(0,-1).every(q=>q.startsWith("(hover: hover) and ") && !q.includes("not ")));
});
test("dashboard motion queries include desktop and restrict reduction to touch devices", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  function check(dir) {
    for (const entry of fs.readdirSync(dir, {withFileTypes:true})) {
      if (/voice/i.test(entry.name) || dir.endsWith("components") && ["legal", "team"].includes(entry.name)) continue;
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) { check(file); continue; }
      if (!file.endsWith(".css")) continue;
      const css = fs.readFileSync(file, "utf8");
      if (!css.includes("prefers-reduced-motion")) continue;
      if (["homepage-glas", "newhomepage.back"].some(route => file === path.join(__dirname, "../app", route, "glass.module.css"))) {
        const own = postcss([plugin()]).process(css, {from:file}).css;
        assert.equal(own, css, "the glass homepage keeps the system setting on desktop");
        assert.match(own, /@media \(prefers-reduced-motion: reduce\)/);
        assert.match(own, /@media \(prefers-reduced-motion: no-preference\)/);
        continue;
      }
      // Der Admin-Bereich achtet auf jedem Gerät auf reduzierte Bewegung.
      if (entry.name === "admin-workspace.css") {
        const own = postcss([plugin()]).process(css, {from:file}).css;
        assert.ok(own.includes("@media (prefers-reduced-motion: reduce)"), "admin keeps reduced motion on desktop");
        continue;
      }
      const root = postcss([plugin()]).process(css, {from:file}).root;
      root.walkAtRules("media", rule => {
        for (const q of postcss.list.comma(rule.params)) {
          if (!q.includes("prefers-reduced-motion")) continue;
          if (q.includes("no-preference")) {
            assert.ok(policy.desktopScopes.every(scope=>rule.params.includes(scope)),file+" "+q);
          } else {
            assert.ok(policy.mobileScopes.some(scope=>q.includes(scope)),file+" "+q);
          }
        }
      });
    }
  }
  for (const dir of ["app","components"]) check(path.join(__dirname,"..",dir));
});
test("legal pages keep the system setting for reduced motion on every device", () => {
  const fs = require("node:fs"), path = require("node:path");
  const file = path.join(__dirname, "../components/legal/legal.css"), css = fs.readFileSync(file, "utf8");
  assert.equal(postcss([plugin()]).process(css, {from:file}).css, css);
  const motion = [];
  postcss.parse(css).walkDecls(/^(animation|transition|scroll-behavior)$/, decl => {
    let node = decl.parent; while (node && !(node.type === "atrule" && /prefers-reduced-motion:no-preference/.test(node.params))) node = node.parent;
    if (!node) motion.push(decl.toString());
  });
  assert.deepEqual(motion, []);
});
