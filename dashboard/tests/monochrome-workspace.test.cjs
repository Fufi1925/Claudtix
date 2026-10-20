const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");
const postcss = require("postcss");
const lightTheme = require("../postcss/light-theme.cjs");
const moduleObject = { exports: {} };
vm.runInNewContext(
  ts.transpileModule(
    fs.readFileSync(
      path.join(__dirname, "../lib/monochrome-workspace.ts"),
      "utf8",
    ),
    {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
      },
    },
  ).outputText,
  { module: moduleObject, exports: moduleObject.exports },
);
const { isMonochromeGuild, isMonochromeGuildPath, MONOCHROME_GUILD_ID } =
  moduleObject.exports;
const base = `/dashboard/guild/${MONOCHROME_GUILD_ID}`;
const cssPath = path.join(
  __dirname,
  "../components/dashboard/monochrome-workspace.css",
);
const css = fs.readFileSync(cssPath, "utf8");

test("Monochrome workspace selects exactly one server and only its dashboard subtree", () => {
  assert.equal(isMonochromeGuild(MONOCHROME_GUILD_ID), true);
  for (const value of [
    null,
    undefined,
    1558791919444697191n,
    Number(MONOCHROME_GUILD_ID),
    "",
    ` ${MONOCHROME_GUILD_ID}`,
    MONOCHROME_GUILD_ID + "0",
    "1530378233579704370",
  ])
    assert.equal(isMonochromeGuild(value), false, String(value));
  for (const suffix of [
    "",
    "/",
    "/setup",
    "/tickets",
    "/verification/pull",
    "/teamupdate",
    "/design",
    "/premium",
  ])
    assert.equal(isMonochromeGuildPath(base + suffix), true, suffix);
  for (const route of [
    "/",
    "/konto",
    "/account",
    "/dashboard",
    "/dashboard/guilds",
    "/dashboard/admin",
    "/dashboard/premium",
    `/verify/${MONOCHROME_GUILD_ID}`,
    `/dashboard/guild/${MONOCHROME_GUILD_ID}0`,
    `/dashboard/guild/${MONOCHROME_GUILD_ID}0/tickets`,
    base + "?preview=true",
    base + "-preview",
    "/dashboard/guild/1530378233579704370/tickets",
    "/elsewhere" + base,
  ])
    assert.equal(isMonochromeGuildPath(route), false, route);
});

test("Every visual rule retains the server shell boundary, including responsive rules", () => {
  let checked = 0;
  const tree = postcss.parse(css);
  tree.walkRules((rule) => {
    let parent = rule.parent;
    while (parent) {
      if (parent.type === "atrule" && /keyframes$/i.test(parent.name)) return;
      parent = parent.parent;
    }
    for (const selector of rule.selectors) {
      assert(selector.includes("[data-mono-dashboard"), selector);
      checked++;
    }
  });
  assert(checked > 200);
  tree.walkAtRules(/keyframes$/, (rule) =>
    assert(rule.params.startsWith("mono-"), rule.params),
  );
});

test("The monochrome palette stays fixed while ordinary pages still receive light variants", async () => {
  const special = await postcss([lightTheme()]).process(css, { from: cssPath });
  assert.equal(special.css, css);
  const ordinary = await postcss([lightTheme()]).process(
    ".ordinary-card {background:#09090b;color:#ffffff}",
    { from: "/tmp/ordinary-card.css" },
  );
  assert(ordinary.css.includes('html[data-theme="light"]'));
  assert(ordinary.css.includes(".ordinary-card"));
});
