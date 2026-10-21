const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os"),
  http = require("node:http"),
  assert = require("node:assert/strict"),
  { execFileSync } = require("node:child_process");
const root = path.resolve(__dirname, "../dashboard"),
  out = fs.mkdtempSync(path.join(os.tmpdir(), "cloudtix-lookup-"));
const esbuild = require("/tmp/claudtix-emoji-browser/node_modules/esbuild"),
  { chromium } = require("playwright");
const runtime = root + "/tests/fixtures/lookup-activity-browser.tsx";
(async () => {
  fs.writeFileSync(
    out + "/input.css",
    "@tailwind base;@tailwind components;@tailwind utilities;",
  );
  execFileSync(
    process.execPath,
    [
      root + "/node_modules/tailwindcss/lib/cli.js",
      "-i",
      out + "/input.css",
      "-o",
      out + "/tailwind.css",
      "--content",
      root + "/components/**/*.tsx," + runtime,
    ],
    { stdio: "pipe" },
  );
  await esbuild.build({
    entryPoints: [runtime],
    bundle: true,
    outfile: out + "/app.js",
    jsx: "automatic",
    nodePaths: [root + "/node_modules"],
    alias: { "@": root },
    external: ["/fonts/*", "/images/*", "/emojis/*"],
    define: { "process.env.NODE_ENV": '"development"' },
    plugins: [
      {
        name: "image",
        setup(build) {
          build.onResolve({ filter: /^next\/image$/ }, () => ({
            path: runtime,
          }));
        },
      },
    ],
  });
  const server = http.createServer((req, res) => {
    if (["/app.js", "/app.css", "/tailwind.css"].includes(req.url)) {
      res.setHeader(
        "content-type",
        req.url.endsWith("js") ? "application/javascript" : "text/css",
      );
      return res.end(fs.readFileSync(out + req.url));
    }
    res.setHeader("content-type", "text/html");
    res.end(
      '<html lang="en"><head><link rel="stylesheet" href="/app.css"><link rel="stylesheet" href="/tailwind.css"><style>body{margin:0;background:#090b10;font-family:Arial}button:disabled{opacity:.4}</style></head><body><div id="root"></div><script src="/app.js"></script></body></html>',
    );
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const origin = "http://127.0.0.1:" + server.address().port,
    browser = await chromium.launch({
      executablePath: "/usr/bin/chromium",
      headless: true,
      args: ["--no-sandbox"],
    });
  const errors = [],
    states = [];
  try {
    for (const language of ["en", "de"]) {
      const page = await browser.newPage({
        viewport: { width: 1440, height: 1000 },
      });
      page.on("pageerror", (e) => {
        errors.push(String(e));
        console.error(String(e));
      });
      await page.route("**/*", (route) =>
        route.request().url().startsWith(origin)
          ? route.continue()
          : route.abort(),
      );
      await page.goto(origin);
      await page.locator(`[data-language=${language}]`).click();
      const open = () =>
        page
          .getByRole("button", {
            name: /Activity & provenance|Verlauf & Herkunft/,
            exact: true,
          })
          .click();
      await open();
      const panel = page.locator("[data-lookup-activity]");
      await panel.getByText("person@example.test", { exact: true }).waitFor();
      assert.match(
        await panel.innerText(),
        /Verification roles incomplete|Verifizierungsrollen unvollständig/,
      );
      assert.match(await panel.innerText(), /verification_logs/);
      assert.equal(await panel.locator("ol > li").count(), 20);
      await panel
        .getByRole("button", { name: /Next|Weiter/, exact: true })
        .click();
      assert.match(await panel.locator("nav").innerText(), /2 \/ 3/);
      await panel
        .getByRole("combobox", { name: /Event type|Ereignistyp/, exact: true })
        .click();
      await page
        .getByRole("option", {
          name: /^(Dashboard sign-in|Dashboard-Anmeldung)$/,
          exact: true,
        })
        .click();
      assert.equal(await panel.locator("ol > li").count(), 20);
      assert.match(await panel.locator("nav").innerText(), /1 \/ 2/);
      await panel
        .getByRole("combobox", {
          name: /Server filter|Serverfilter/,
          exact: true,
        })
        .click();
      await page
        .getByRole("option", { name: "Synthetic Server", exact: true })
        .click();
      assert.equal(await panel.locator("ol > li").count(), 0);
      await panel
        .getByRole("combobox", { name: /Event type|Ereignistyp/, exact: true })
        .click();
      await page
        .getByRole("option", {
          name: /Verification succeeded|Verifizierung erfolgreich/,
          exact: true,
        })
        .click();
      assert.equal(await panel.locator("ol > li").count(), 20);
      await page.screenshot({
        path: out + "/" + language + "-desktop.png",
        fullPage: true,
      });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(100);
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
      );
      await page.screenshot({
        path: out + "/" + language + "-mobile.png",
        fullPage: true,
      });
      await page.locator("[data-no-email]").click();
      await open();
      assert.equal(
        await panel.getByText("person@example.test", { exact: true }).count(),
        0,
      );
      assert.match(
        await panel.innerText(),
        /No authorized email|Keine freigegebene E-Mail/,
      );
      states.push(
        language +
          ": actual Lookup tab, sources, role distinction, pagination, filters, email states, desktop/mobile",
      );
      await page.close();
    }
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ out, states, errors }));
  } finally {
    await browser.close();
    server.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
