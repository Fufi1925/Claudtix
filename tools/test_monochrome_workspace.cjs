/** Full real dashboard layout: exact server isolation, navigation and editable features. */
const fs = require("fs"),
  path = require("path"),
  os = require("os"),
  http = require("http"),
  assert = require("node:assert/strict"),
  { execFileSync } = require("node:child_process");
const root = path.resolve(__dirname, "../dashboard"),
  out = fs.mkdtempSync(path.join(os.tmpdir(), "cloudtix-monochrome-")),
  target = "/dashboard/guild/1558791919444697191",
  other = "/dashboard/guild/1530378233579704370";
function tooling(name) {
  try {
    return require(name);
  } catch (e) {
    return require(
      require.resolve(name, {
        paths: [
          process.env.CLOUDTIX_BROWSER_TOOLS || "/tmp/claudtix-emoji-browser",
        ],
      }),
    );
  }
}
const server = http.createServer((req, res) => {
  const file = ["/app.js", "/app.css", "/tailwind.css"].includes(req.url)
    ? out + req.url
    : /^\/(emojis|fonts)\//.test(req.url)
      ? root + "/public" + req.url.split("?")[0]
      : req.url.split("?")[0] === "/support-footer.gif"
        ? root + "/public/support-footer.gif"
        : null;
  if (file && fs.existsSync(file)) {
    res.setHeader(
      "content-type",
      file.endsWith(".js")
        ? "application/javascript"
        : file.endsWith(".css")
          ? "text/css"
          : file.endsWith(".gif")
            ? "image/gif"
            : file.endsWith(".woff")
              ? "font/woff"
              : file.endsWith(".woff2")
                ? "font/woff2"
                : "image/png",
    );
    return res.end(fs.readFileSync(file));
  }
  if (req.url.startsWith("/api/")) {
    res.setHeader("content-type", "application/json");
    return res.end('{"emojis":[]}');
  }
  res.setHeader("content-type", "text/html");
  res.end(
    '<html lang="en"><head><link rel="stylesheet" href="/tailwind.css"><link rel="stylesheet" href="/app.css"><style>body{margin:0;background:#0b0b0b;color:#eee;font-family:Inter,Arial,sans-serif}button{cursor:pointer}button:disabled{cursor:default}input,button,textarea{font:inherit}</style></head><body><div id="root"></div><script src="/app.js"></script></body></html>',
  );
});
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
      root +
        "/components/**/*.tsx," +
        root +
        "/app/dashboard/**/*.tsx," +
        root +
        "/tests/fixtures/monochrome-workspace.tsx",
    ],
    { stdio: "pipe" },
  );
  const runtime = root + "/tests/fixtures/monochrome-runtime.tsx";
  await tooling("esbuild").build({
    entryPoints: [root + "/tests/fixtures/monochrome-workspace.tsx"],
    bundle: true,
    external: ["/fonts/*"],
    outfile: out + "/app.js",
    jsx: "automatic",
    nodePaths: [root + "/node_modules"],
    alias: { "@": root },
    define: { "process.env": "{}", "process.env.NODE_ENV": '"development"' },
    plugins: [
      {
        name: "services",
        setup(build) {
          build.onResolve(
            {
              filter:
                /^(next\/link|next\/navigation|next-auth\/react|@\/lib\/api|@\/components\/(?:cloudy\/cloudy-dashboard-motion|dashboard\/(?:role-impact-review|discord-id-inspector)|ui\/details-motion|coins\/coin-panel|theme-toggle|global-search))$/,
            },
            () => ({ path: runtime }),
          );
          build.onResolve({ filter: /^next\/image$/ }, () => ({
            path: "next-image",
            namespace: "fixture",
          }));
          build.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({
            contents:
              'import React from "react";export default function Image({unoptimized,fill,priority,...props}){return <img {...props}/>}',
            loader: "jsx",
            resolveDir: root,
          }));
        },
      },
    ],
  });
  const postcss = require(root + "/node_modules/postcss");
  for (const file of ["app.css", "tailwind.css"]) {
    const result = await postcss([
      require(root + "/postcss/desktop-motion.cjs")(),
      require(root + "/postcss/light-theme.cjs")(),
    ]).process(fs.readFileSync(out + "/" + file, "utf8"), {
      from: out + "/" + file,
    });
    fs.writeFileSync(out + "/" + file, result.css);
  }
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const browser = await tooling("playwright").chromium.launch({
    headless: true,
    executablePath: "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1100 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  const origin = "http://127.0.0.1:" + server.address().port;
  const go = async (href) => {
    await page.evaluate((value) => window.monoNavigate(value), href);
  };
  const legacyStyle = () =>
    page.evaluate(() => {
      const shell = document.querySelector(".cloudtix-workspace-shell"),
        nav = document.querySelector("#cloudtix-workspace-navigation"),
        main = document.querySelector(".cloudtix-workspace-main");
      return [shell, nav, main].map((el) => {
        const s = getComputedStyle(el);
        return {
          background: s.backgroundColor,
          color: s.color,
          width: Math.round(el.getBoundingClientRect().width),
          padding: s.padding,
          border: s.borderColor,
        };
      });
    });
  try {
    await page.goto(origin + other);
    await page.locator("#cloudtix-workspace-navigation").waitFor();
    await page
      .getByRole("button", { name: /Module verwalten|Manage modules/ })
      .waitFor();
    const original = await legacyStyle();
    await page.screenshot({
      path: out + "/other-before.png",
      animations: "disabled",
    });
    await go(target);
    await page.locator(".mono-hero h1").waitFor();
    await page.waitForFunction(
      () =>
        document.querySelector(".mono-status-pill")?.textContent === "Online",
    );
    await page.waitForFunction(() =>
      document.querySelector(".mono-chart-line"),
    );
    assert.equal(await page.locator(".mono-sidebar").count(), 1);
    assert.equal(
      await page.locator("#cloudtix-workspace-navigation").count(),
      0,
    );
    assert.equal(
      await page.locator('[data-mono-dashboard="1558791919444697191"]').count(),
      1,
    );
    await page.evaluate(
      () => (document.documentElement.dataset.theme = "light"),
    );
    assert.equal(
      await page
        .locator(".mono-workspace")
        .evaluate((el) => getComputedStyle(el).backgroundColor),
      "rgb(10, 10, 10)",
    );
    await page.evaluate(
      () => (document.documentElement.dataset.theme = "dark"),
    );
    await page.waitForTimeout(1000);
    await page.screenshot({
      path: out + "/overview-desktop.png",
      fullPage: true,
    });
    assert.equal(
      await page.locator(".mono-nav-link[aria-current=page]").count(),
      1,
    );
    await page
      .getByRole("button", { name: "Configuration", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Download configuration", exact: true })
      .waitFor();
    const memberData = page.getByRole("checkbox").first();
    await memberData.check();
    assert(await memberData.isChecked());
    await page
      .locator(".mono-overview-tabs")
      .getByRole("button", { name: "Overview", exact: true })
      .click();
    await page.waitForFunction(() =>
      document.querySelector(".mono-chart-line"),
    );
    const camera = page.locator(".mono-sculpture-camera");
    const before = await camera.evaluate(
      (el) => getComputedStyle(el).transform,
    );
    const sculpture = await page.locator(".mono-sculpture").boundingBox();
    await page.mouse.move(
      sculpture.x + sculpture.width * 0.9,
      sculpture.y + sculpture.height * 0.2,
    );
    await page.waitForTimeout(400);
    assert.notEqual(
      await camera.evaluate((el) => getComputedStyle(el).transform),
      before,
    );
    await page.mouse.move(5, 5);
    await page.getByRole("button", { name: "7D", exact: true }).click();
    await page.waitForFunction(() => window.activityRequests?.at(-1) === 7);
    await page.waitForFunction(() =>
      document.querySelector(".mono-chart-line"),
    );
    await page.getByRole("button", { name: "90D", exact: true }).click();
    await page.waitForFunction(() => window.activityRequests?.at(-1) === 90);
    await page.evaluate(() => {
      window.failActivity = true;
    });
    await page.getByRole("button", { name: "30D", exact: true }).click();
    await page
      .getByRole("button", { name: "Try again", exact: true })
      .waitFor();
    assert.equal(await page.locator(".mono-chart-line").count(), 0);
    assert(
      (await page.locator(".mono-chart-total").innerText()).startsWith("—"),
    );
    await page.evaluate(() => {
      window.failActivity = false;
    });
    await page.getByRole("button", { name: "Try again", exact: true }).click();
    await page.waitForFunction(() =>
      document.querySelector(".mono-chart-line"),
    );
    await page.locator(".mono-collapse").click();
    assert(
      await page
        .locator(".mono-workspace")
        .evaluate((el) => el.classList.contains("mono-collapsed")),
    );
    await page
      .getByRole("button", { name: "Explore modules", exact: true })
      .click();
    await page.waitForFunction(
      () =>
        document.activeElement?.getAttribute("aria-label") === "Search modules",
    );
    await page
      .getByRole("textbox", { name: "Search modules", exact: true })
      .fill("tickets");
    await page
      .locator(".mono-nav")
      .getByRole("link", { name: "Tickets", exact: true })
      .click();
    await page.locator("[data-fixture-form]").waitFor();
    await page
      .getByRole("textbox", { name: "Message", exact: true })
      .fill("Our saved message");
    await page.keyboard.press("/");
    assert.equal(
      await page
        .getByRole("textbox", { name: "Message", exact: true })
        .inputValue(),
      "Our saved message/",
    );
    assert(
      await page
        .getByRole("textbox", { name: "Message", exact: true })
        .evaluate((el) => document.activeElement === el),
    );
    await page
      .getByRole("textbox", { name: "Message", exact: true })
      .fill("Our saved message");
    await page
      .getByRole("button", { name: "Save changes", exact: true })
      .click();
    assert.equal(
      await page.evaluate(() => window.monoSavedMessage),
      "Our saved message",
    );
    await page.getByRole("button", { name: /^Message colour:/ }).click();
    const popup = page.locator("[data-popover-layer]");
    assert.equal(
      await popup.getAttribute("data-mono-dashboard"),
      "1558791919444697191",
    );
    assert.equal(await popup.getAttribute("data-theme-fixed"), "monochrome");
    await page.getByRole("button", { name: "No color", exact: true }).click();
    assert.equal(
      await page
        .locator("[data-discord-preview]")
        .evaluate((el) => getComputedStyle(el).color),
      "rgb(255, 66, 189)",
    );
    await go(target + "/teamupdate");
    await page.locator("[data-team-update-card]").first().waitFor();
    await page.screenshot({ path: out + "/team-editor.png", fullPage: true });
    await page
      .getByRole("textbox", { name: "Channel message", exact: true })
      .fill("**Our updated team message**");
    await page
      .getByRole("button", { name: "Save template", exact: true })
      .click();
    await page.waitForFunction(
      () => window.savedTeamTemplate?.body === "**Our updated team message**",
    );
    await go(other);
    await page.locator("#cloudtix-workspace-navigation").waitFor();
    await page
      .getByRole("button", { name: /Module verwalten|Manage modules/ })
      .waitFor();
    assert.equal(await page.locator("[data-mono-dashboard]").count(), 0);
    assert.deepEqual(await legacyStyle(), original);
    await page.screenshot({
      path: out + "/other-after.png",
      animations: "disabled",
    });
    await go("/dashboard/guild/15587919194446971910/tickets");
    await page.locator("#cloudtix-workspace-navigation").waitFor();
    assert.equal(await page.locator("[data-mono-dashboard]").count(), 0);
    await go(target);
    await page.locator(".mono-hero h1").waitFor();
    await page.evaluate(() => window.monoLanguage("de"));
    await page
      .getByRole("button", { name: "Module entdecken", exact: true })
      .waitFor();
    await page
      .getByRole("button", { name: "Konfiguration", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Konfiguration herunterladen", exact: true })
      .waitFor();
    await page.evaluate(() => window.monoLanguage("en"));
    await page
      .getByRole("button", { name: "Download configuration", exact: true })
      .waitFor();
    await page.evaluate(() => window.monoLanguage("de"));
    await page
      .getByRole("button", { name: "Konfiguration herunterladen", exact: true })
      .waitFor();
    await page
      .locator(".mono-overview-tabs")
      .getByRole("button", { name: "Übersicht", exact: true })
      .click();
    await page.emulateMedia({ reducedMotion: "reduce" });
    const desktopAnimation = await page
      .locator(".mono-sculpture-assembly")
      .evaluate((el) => getComputedStyle(el).animationDuration);
    assert.notEqual(desktopAnimation, "1e-05s");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(500);
    await page.screenshot({
      path: out + "/overview-mobile.png",
      fullPage: true,
    });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    );
    await page
      .getByRole("button", { name: "Module entdecken", exact: true })
      .click();
    await page.waitForFunction(
      () =>
        document.activeElement?.getAttribute("aria-label") ===
        "Module durchsuchen",
      null,
      { timeout: 5000 },
    );
    await page
      .getByRole("dialog", { name: "Dashboard-Navigation", exact: true })
      .waitFor();
    assert(await page.locator(".mono-frame").evaluate((el) => el.inert));
    await page
      .getByRole("textbox", { name: "Module durchsuchen", exact: true })
      .fill("welcome");
    await page.locator(".mono-nav").getByRole("link").first().click();
    await page.locator("[data-fixture-form]").waitFor();
    assert.equal(
      await page.locator(".mono-sidebar[aria-modal=true]").count(),
      0,
    );
    assert(!(await page.locator(".mono-frame").evaluate((el) => el.inert)));
    await page
      .getByRole("button", { name: "Navigation öffnen", exact: true })
      .click();
    await page.locator(".mono-brand>a").focus();
    await page.keyboard.press("Shift+Tab");
    assert.equal(
      await page.evaluate(() => document.activeElement?.getAttribute("href")),
      "/konto",
    );
    await page.keyboard.press("Tab");
    assert(
      await page
        .locator(".mono-brand>a")
        .evaluate((el) => el === document.activeElement),
    );
    await page.keyboard.press("Escape");
    await page.waitForFunction(
      () => !document.querySelector(".mono-sidebar[aria-modal=true]"),
    );
    assert(
      await page
        .getByRole("button", { name: "Navigation öffnen", exact: true })
        .evaluate((el) => document.activeElement === el),
    );
    await go(other + "/tickets");
    await page
      .locator("#cloudtix-workspace-navigation")
      .waitFor({ state: "attached" });
    assert.equal(await page.evaluate(() => document.body.style.overflow), "");
    assert.equal(await page.locator("[data-mono-dashboard]").count(), 0);
    const touchContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      reducedMotion: "reduce",
    });
    try {
      const touch = await touchContext.newPage();
      touch.on("pageerror", (e) => errors.push(String(e)));
      await touch.goto(origin + target);
      await touch.locator(".mono-sculpture-assembly").waitFor();
      assert(
        await touch
          .locator(".mono-sculpture-assembly")
          .evaluate(
            (el) => parseFloat(getComputedStyle(el).animationDuration) <= 0.001,
          ),
      );
      assert(
        await touch.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      );
    } finally {
      await touchContext.close();
    }
    assert.deepEqual(errors, []);
    console.log(
      JSON.stringify({
        checks: "passed",
        output: out,
        exactGuildIsolation: true,
        legacyStylesUnchanged: true,
        realLayout: true,
        realEditorSave: true,
        portalScope: true,
        mobile: true,
        touchMotionPolicy: true,
        language: true,
        backupLanguageSwitch: true,
        pageErrors: errors,
      }),
    );
  } catch (e) {
    await page.screenshot({ path: out + "/failure.png", fullPage: true });
    console.error(
      "Browser state",
      JSON.stringify(
        await page.evaluate(() => ({
          inputs: [...document.querySelectorAll("input")].map((el) => ({
            aria: el.getAttribute("aria-label"),
            rect: el.getBoundingClientRect().toJSON(),
          })),
          sidebar: document
            .querySelector(".mono-sidebar")
            ?.outerHTML.slice(0, 1500),
        })),
      ),
    );
    throw e;
  } finally {
    await browser.close();
    server.close();
  }
})().catch((e) => {
  console.error(e);
  server.close();
  process.exitCode = 1;
});
