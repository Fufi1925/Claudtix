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
  const file = req.url.startsWith("/shots/")
    ? out + "/" + path.basename(req.url)
    : ["/app.js", "/app.css", "/tailwind.css"].includes(req.url)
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
        "/tests/fixtures/monochrome-audit.tsx",
    ],
    { stdio: "pipe" },
  );
  const runtime = root + "/tests/fixtures/monochrome-audit-runtime.tsx";
  await tooling("esbuild").build({
    entryPoints: [root + "/tests/fixtures/monochrome-audit.tsx"],
    bundle: true,
    external: ["/fonts/*", "/images/*", "/emojis/*"],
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
          build.onResolve({ filter: /^next\/dynamic$/ }, () => ({
            path: "next-dynamic",
            namespace: "audit-dynamic",
          }));
          build.onLoad({ filter: /.*/, namespace: "audit-dynamic" }, () => ({
            contents:
              "export {dynamic as default} from " + JSON.stringify(runtime),
            loader: "tsx",
            resolveDir: root,
          }));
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

  const origin = "http://127.0.0.1:" + server.address().port;
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  const report = [];
  let errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.route("**/*", (route) =>
    route.request().url().startsWith(origin) ? route.continue() : route.abort(),
  );
  try {
    await page.goto(origin + target + "/setup");
    await page.waitForFunction(() => window.auditRoutes);
    if (process.env.AUDIT_LANGUAGE === "de") {
      await page.evaluate(() => window.monoLanguage("de"));
      await page.waitForTimeout(250);
    }
    const routes = (await page.evaluate(() => window.auditRoutes)).filter(
      (route) =>
        !process.env.AUDIT_ROUTES ||
        JSON.parse(process.env.AUDIT_ROUTES).includes(route),
    );
    for (const route of routes) {
      errors = [];
      if (process.env.AUDIT_STATS_STYLES === "1")
        await page.evaluate(() => window.auditStatsPremium = true);
      await page.evaluate(
        (href) => window.monoNavigate(href),
        target + (route ? "/" + route : ""),
      );
      await page.waitForTimeout(900);
      await page
        .waitForFunction(
          () => !document.querySelector("[data-audit-loading]"),
          null,
          { timeout: 8000 },
        )
        .catch(() => {});
      if (process.env.AUDIT_LANGUAGE === "de") {
        await page.evaluate(() => window.monoLanguage("de"));
        await page.waitForTimeout(250);
      }
      const details = await page.evaluate(() => ({
        error: window.auditError,
        missing: window.auditMissing,
        calls: [...new Set(window.auditCalls)],
        redirect: window.auditRedirect,
        text:
          document.querySelector(".ct-tab-content")?.innerText.slice(0, 500) ||
          document.querySelector("[data-audit-route]")?.innerText.slice(0, 500),
        loading: !!document.querySelector("[data-audit-loading]"),
        overflow: document.documentElement.scrollWidth > innerWidth,
      }));
      const id = route.replaceAll("/", "-") || "overview";
      await page.screenshot({
        path: out + "/" + id + "-desktop.png",
        fullPage: true,
      });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(400);
      const mobile = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth > innerWidth,
        offenders: [...document.querySelectorAll(".mono-main *")]
          .filter((el) => {
            const r = el.getBoundingClientRect(),
              s = getComputedStyle(el);
            return (
              r.width &&
              r.right > innerWidth + 2 &&
              s.position !== "fixed" &&
              !el.closest('[hidden],[data-theme-fixed="dark"]')
            );
          })
          .slice(0, 8)
          .map((el) => ({
            tag: el.tagName,
            cls: String(el.className).slice(0, 150),
            width: Math.round(el.getBoundingClientRect().width),
            display: getComputedStyle(el).display,
            minWidth: getComputedStyle(el).minWidth,
            grid: getComputedStyle(el).gridTemplateColumns,
            text: el.textContent.slice(0, 90),
          })),
      }));
      await page.screenshot({
        path: out + "/" + id + "-mobile.png",
        fullPage: true,
      });
      await page.setViewportSize({ width: 1440, height: 1000 });
      const states = [];
      async function inspectState(name) {
        await page.waitForTimeout(200);
        const desktop = await page.evaluate(() => ({
          error: window.auditError,
          overflow: document.documentElement.scrollWidth > innerWidth,
        }));
        const capture = id + "-state-" + states.length;
        await page.screenshot({
          path: out + "/" + capture + "-desktop.png",
          fullPage: true,
        });
        await page.setViewportSize({ width: 390, height: 844 });
        // Let breakpoint transitions and the existing translation observer settle.
        await page.mouse.move(0, 0);
        await page.waitForTimeout(450);
        const mobileState = await page.evaluate(() => ({
          mobileOverflow: document.documentElement.scrollWidth > innerWidth,
          mobileWidth: document.documentElement.scrollWidth,
          ticketTitleWidth:
            document
              .querySelector(
                '[data-studio-route="tickets"] .cloudtix-workspace-card h2[data-no-translate]',
              )
              ?.getBoundingClientRect().width ?? null,
          offenders: (document.documentElement.scrollWidth > innerWidth
            ? [...document.body.querySelectorAll("*")]
            : []
          )
            .filter((el) => {
              const b = el.getBoundingClientRect();
              return (
                b.right > innerWidth + 2 &&
                b.width > 0 &&
                getComputedStyle(el).display !== "none"
              );
            })
            .slice(-25)
            .map((el) => ({
              tag: el.tagName,
              cls: String(el.className).slice(0, 150),
              right: Math.round(el.getBoundingClientRect().right),
              width: Math.round(el.getBoundingClientRect().width),
              position: getComputedStyle(el).position,
              text: el.textContent.slice(0, 80),
            })),
        }));
        const { mobileOverflow } = mobileState;
        await page.screenshot({
          path: out + "/" + capture + "-mobile.png",
          fullPage: true,
        });
        await page.setViewportSize({ width: 1440, height: 1000 });
        return {
          name,
          ...desktop,
          ...mobileState,
          overflow: desktop.overflow || mobileOverflow,
        };
      }
      if (route === "server-stats" && process.env.AUDIT_STATS_STYLES === "1") {
        const editor = page.locator('[data-counter-style="humans"]');
        const save = () => page.locator("#server-stats-save-bar").getByRole("button",{name:/^(Save|Speichern)$/}).click();
        const reload = async () => {
          await page.evaluate(target => window.monoNavigate(target),target);
          await page.waitForTimeout(100);
          await page.evaluate(target => window.monoNavigate(target+"/server-stats"),target);
          await page.locator("#counter-name-humans").waitFor();
          if (process.env.AUDIT_LANGUAGE === "de") {
            await page.evaluate(() => window.monoLanguage("de"));
            await page.waitForTimeout(150);
          }
        };
        await editor.locator("#counter-name-humans").fill("My gaming crew");
        await editor.getByRole("button",{name:"🎮",exact:true}).click();
        assert.match(await editor.innerText(),/🎮 My gaming crew: 2473/);
        states.push(await inspectState("Custom counter draft"));
        await save();
        await page.waitForFunction(() => window.auditSavedStats?.counter_styles?.humans?.emoji === "🎮");
        await reload();
        assert.equal(await editor.locator("#counter-name-humans").inputValue(),"My gaming crew");
        assert.equal(await editor.locator("#counter-emoji-humans").inputValue(),"🎮");
        states.push(await inspectState("Saved counter restored after navigation"));
        await editor.getByRole("button",{name:/^(No emoji|Ohne Emoji)$/}).click();
        await save();
        await page.waitForFunction(() => window.auditSavedStats.counter_styles.humans.emoji === "");
        await page.evaluate(() => window.auditStatsPremium = false);
        await reload();
        assert.equal(await editor.locator("#counter-name-humans").isDisabled(),true);
        assert.equal(await editor.locator("#counter-emoji-humans").isDisabled(),true);
        assert.doesNotMatch(await editor.locator('[class*="preview"]').innerText(),/My gaming crew/);
        states.push(await inspectState("Premium expired; customization locked"));
        await editor.getByRole("button",{name:/^(Restore default|Standard wiederherstellen)$/}).click();
        await save();
        await page.waitForFunction(() => !window.auditSavedStats.counter_styles.humans);
        await reload();
        assert.equal(await editor.locator("#counter-name-humans").inputValue(),"Members");
        states.push(await inspectState("Reset allowed without Premium"));
      }
      if (route === "shifts" && process.env.AUDIT_SHIFT_LOGS === "1") {
        const section = page.locator('section[aria-labelledby="shift-log-heading"]');
        const settings = page.locator("details").filter({has:section}).first();
        await settings.locator("summary").first().click();
        await section.waitFor({state:"visible"});
        assert.match(await section.locator("h3").innerText(),process.env.AUDIT_LANGUAGE==="de"?/Separates Schichtprotokoll/:/Separate shift log/);
        await section.getByRole("combobox").click();
        await page.getByRole("option",{name:"#shift-logs",exact:true}).click();
        await page.locator("#team-tool-save-shifts").getByRole("button",{name:/^(Save|Speichern)$/}).click();
        await page.waitForFunction(()=>window.auditSavedShiftConfig?.log_channel_id==="502");
        states.push(await inspectState("Separate shift log saved"));
        // Re-enter the real route to prove that loading restores the persisted config.
        await page.evaluate((target)=>window.monoNavigate(target),target);
        await page.waitForTimeout(200);
        await page.evaluate((target)=>window.monoNavigate(target+"/shifts"),target);
        await page.waitForTimeout(900);
        if (process.env.AUDIT_LANGUAGE === "de") {
          await page.evaluate(() => window.monoLanguage("de"));
          await page.waitForTimeout(250);
        }
        await page.locator("details").filter({has:section}).first().locator("summary").first().click();
        assert.match(await section.getByRole("combobox").innerText(),/shift-logs/);
        await section.getByRole("combobox").click();
        await page.getByRole("option",{name:/Disabled.*no log channel|Deaktiviert.*kein Log-Kanal/}).click();
        await page.locator("#team-tool-save-shifts").getByRole("button",{name:/^(Save|Speichern)$/}).click();
        await page.waitForFunction(()=>window.auditSavedShiftConfig?.log_channel_id===null);
        states.push(await inspectState("Separate shift log disabled"));
      }
      const tabNames = await page
        .locator('.ct-tab-content nav button,[role="tablist"] button')
        .allTextContents();
      for (const name of [
        ...new Set(tabNames.map((n) => n.trim()).filter(Boolean)),
      ]) {
        const button = page
          .locator('.ct-tab-content nav button,[role="tablist"] button')
          .filter({ hasText: name })
          .first();
        if (!(await button.isVisible()) || (await button.isDisabled()))
          continue;
        await button.click();
        await page.waitForTimeout(180);
        states.push(await inspectState(name));
      }
      const extraTabs =
        {
          "admin-dashboard": [
            "Übersicht",
            "Sicherheit",
            "Rollen",
            "Kanäle",
            "Einladungen",
            "Webhooks",
          ],
          anonchat: ["Kanäle", "Protokoll", "Gesperrt"],
          applications: ["Einrichten", "Eingegangen"],
          leveling: [
            "Einstellungen",
            "Belohnungen",
            "Multiplikatoren",
            "Mitglieder",
            "XP-Tabelle",
          ],
        }[route] || [];
      for (const label of extraTabs) {
        const translated = await page.evaluate(
          (text) => window.auditTranslate(text),
          label,
        );
        const button = page
          .locator(".ct-tab-content")
          .getByRole("button", { name: translated, exact: true })
          .first();
        if (!(await button.count()) || !(await button.isVisible())) continue;
        await button.click();
        await page.waitForTimeout(150);
        states.push(await inspectState(translated));
      }
      // Open the actual ticket editor and every settings accordion without publishing.
      if (route === "tickets") {
        const panel = page
          .locator(".ct-tab-content nav button")
          .filter({ hasText: "Community support" })
          .first();
        if (await panel.count()) {
          await panel.click();
          await page.waitForTimeout(150);
        }
        const groups = page.locator(
          'button[aria-controls^="ticket-settings-"]',
        );
        for (let i = 0; i < (await groups.count()); i++) {
          const button = groups.nth(i);
          if (!(await button.isVisible())) continue;
          const name = await button.innerText();
          const wasOpen =
            (await button.getAttribute("aria-expanded")) === "true";
          if (!wasOpen) await button.click();
          states.push(await inspectState(name));
          if (!wasOpen) await button.click();
        }
        await page.screenshot({
          path: out + "/tickets-editor-desktop.png",
          fullPage: true,
        });
      }
      const final = await page.evaluate(() => ({
        error: window.auditError,
        missing: window.auditMissing,
        calls: [...new Set(window.auditCalls)],
      }));
      report.push({
        route,
        ...details,
        ...final,
        mobile,
        states,
        pageErrors: errors,
      });
      fs.writeFileSync(out + "/report.json", JSON.stringify(report, null, 2));
      console.log(JSON.stringify(report.at(-1)));
    }
    // A review sheet links every full-size capture; no production data is used.
    for (let offset = 0; offset < report.length; offset += 9) {
      const batch = report.slice(offset, offset + 9);
      await page.setViewportSize({ width: 1500, height: 1800 });
      await page.setContent(
        '<html><body style="margin:0;background:#222;color:white;font:18px Arial;display:grid;grid-template-columns:repeat(3,1fr);gap:10px">' +
          batch
            .map(
              (r) =>
                '<article><h3 style="height:26px;margin:10px">' +
                (r.route || "overview") +
                '</h3><img src="' +
                origin +
                "/shots/" +
                (r.route.replaceAll("/", "-") || "overview") +
                '-desktop.png" style="width:490px;height:530px;object-fit:cover;object-position:top"></article>',
            )
            .join("") +
          "</body></html>",
      );
      await page.waitForFunction(() =>
        [...document.images].every((i) => i.complete),
      );
      await page.screenshot({
        path: out + "/review-" + Math.floor(offset / 9) + ".png",
        fullPage: true,
      });
    }
    const missing = [...new Set(report.flatMap((r) => r.missing || []))],
      failures = report.filter(
        (r) =>
          r.error ||
          r.pageErrors.length ||
          r.loading ||
          r.overflow ||
          r.mobile.overflow ||
          r.states.some(
            (s) =>
              s.error ||
              s.overflow ||
              (s.ticketTitleWidth !== null && s.ticketTitleWidth < 120),
          ),
      );
    console.log(
      JSON.stringify({
        output: out,
        routes: report.length,
        states: report.reduce((n, r) => n + r.states.length, 0),
        errors: failures.map((r) => r.route),
        missing,
      }),
    );
    if (process.env.AUDIT_STRICT === "1") {
      assert.deepEqual(missing, []);
      assert.deepEqual(
        failures.map((r) => r.route),
        [],
      );
      assert(
        report.every(
          (r) => r.redirect === null || r.route === "owner-operations",
        ),
      );
    }
  } finally {
    await browser.close();
    server.close();
  }
})().catch((e) => {
  console.error(e);
  server.close();
  process.exitCode = 1;
});
