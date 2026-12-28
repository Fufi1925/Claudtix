/** Manual browser regression. Install playwright/esbuild in separate tooling,
 * then run with CLOUDTIX_BROWSER_TOOLS pointing at that directory.
 * Uses only mocked API responses and a temporary localhost server. */
const os = require("os");
function tooling(name) {
  try {
    return require(name);
  } catch (error) {
    if (!process.env.CLOUDTIX_BROWSER_TOOLS) throw error;
    return require(
      require.resolve(name, { paths: [process.env.CLOUDTIX_BROWSER_TOOLS] }),
    );
  }
}
const http = require("http"),
  fs = require("fs"),
  path = require("path"),
  assert = require("assert/strict");
const { chromium } = tooling("playwright");
const root = path.resolve(__dirname, "../dashboard");
const output = fs.mkdtempSync(
  path.join(os.tmpdir(), "cloudtix-emoji-browser-"),
);
let mode = "good",
  requests = 0;
const gif = fs.readFileSync(
  root + "/public/emojis/cloudtix/cloudy/cloudy_break.gif",
);
const catalog = [
  {
    key: "CT_FIXTURE_COLOR",
    name: "cloudy__test__emoji",
    id: "123456789012345678",
    animated: true,
    raw: "<a:cloudy__test__emoji:123456789012345678>",
    group: "Farbe · Nur Farbe",
    category: "Status",
    label: "Wichtig",
    keywords: ["Important", "achtung"],
    style: "color",
    url: "/fixture.gif",
  },
  {
    key: "CT_FIXTURE_GRAY",
    name: "gray_emoji",
    id: "123456789012345679",
    animated: false,
    raw: "<:gray_emoji:123456789012345679>",
    group: "Grau · Nur Grau",
    category: "Tickets",
    label: "Ticket",
    keywords: ["Support", "wichtig"],
    style: "gray",
    url: "/fixture.gif",
  },
];
const server = http.createServer((req, res) => {
  if (req.url === "/catalog") {
    requests++;
    res.setHeader("content-type", "application/json");
    if (mode === "error") {
      res.statusCode = 503;
      res.end("{}");
    } else res.end(JSON.stringify({ emojis: mode === "empty" ? [] : catalog }));
    return;
  }
  if (req.url === "/fixture.gif") {
    res.setHeader("content-type", "image/gif");
    res.end(gif);
    return;
  }
  if (req.url === "/") {
    res.setHeader("content-type", "text/html");
    res.end(
      '<html><head><link rel="stylesheet" href="/base.css"><link rel="stylesheet" href="/app.css"><style>section{margin:20px;padding:10px;max-width:700px}img{max-width:32px;max-height:32px}[data-popover-layer]{position:fixed;z-index:9999;background:white;display:flex;flex-direction:column}main{padding:10px}body{background:#ddd}dialog{max-height:90vh;overflow:auto}</style></head><body><div id="root"></div><script src="/app.js"></script></body></html>',
    );
    return;
  }
  let file;
  if (req.url === "/app.js" || req.url === "/app.css") file = output + req.url;
  else if (req.url === "/base.css") {
    res.setHeader("content-type", "text/css");
    res.end(
      "[role=textbox]{white-space:pre-wrap;border:1px solid #555;min-height:45px;padding:8px}.grid{display:grid;grid-template-columns:repeat(8,1fr)}.flex{display:flex}.flex-1{flex:1}.min-h-0{min-height:0}.overflow-y-auto{overflow-y:auto}.gap-2{gap:8px}button{padding:6px}",
    );
    return;
  } else if (req.url.startsWith("/emojis/"))
    file = root + "/public" + req.url.split("?")[0];
  if (file && fs.existsSync(file)) {
    res.setHeader(
      "content-type",
      file.endsWith(".js")
        ? "application/javascript"
        : file.endsWith(".css")
          ? "text/css"
          : file.endsWith(".json")
            ? "application/json"
            : file.endsWith(".gif")
              ? "image/gif"
              : "image/png",
    );
    res.end(fs.readFileSync(file));
    return;
  }
  res.statusCode = 404;
  res.end();
});
(async () => {
  await tooling("esbuild").build({
    entryPoints: [root + "/tests/fixtures/emoji-editor.tsx"],
    bundle: true,
    outfile: output + "/app.js",
    jsx: "automatic",
    nodePaths: [root + "/node_modules"],
    alias: { "@": root },
    define: { "process.env": "{}", "process.env.NODE_ENV": '"development"' },
    plugins: [
      {
        name: "test-api",
        setup(build) {
          build.onResolve({ filter: /^@\/lib\/api$/ }, () => ({
            path: "api",
            namespace: "fixture",
          }));
          build.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({
            contents: fs.readFileSync(root + "/tests/fixtures/emoji-api.ts", "utf8"),
            loader: "ts",
          }));
        },
      },
    ],
    loader: { ".css": "local-css" },
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const browser = await chromium.launch({
    executablePath:
      process.env.CLOUDTIX_BROWSER_BINARY ||
      (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
    headless: true,
    args: ["--no-sandbox"],
  });
  const page = await browser.newPage({
    viewport: { width: 1200, height: 1000 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.route("https://cdn.discordapp.com/emojis/**", (r) =>
    r.request().url().includes("999999999999999999")
      ? r.fulfill({ status: 404, body: "" })
      : r.fulfill({ contentType: "image/gif", body: gif }),
  );
  try {
    await page.goto("http://127.0.0.1:" + server.address().port);
    const editor = page.locator('#editor [role="textbox"]');
    await editor.waitFor();
    // Panel labels contain a rich editor and its emoji button. A click in
    // contenteditable must not activate that button through the label default.
    await editor.click();
    assert.equal(await page.locator("[data-popover-layer]").count(), 0);
    assert(await editor.evaluate((el) => el === document.activeElement));
    await editor.locator("img").click();
    assert.equal(await page.locator("[data-popover-layer]").count(), 0);
    assert.equal(requests, 0);
    assert.equal(await editor.locator("img").count(), 1);
    assert.equal(await editor.textContent(), "Start  Ende");
    assert.match(await editor.locator("img").getAttribute("src"), /\.gif/);
    assert.equal(
      await page.locator("#preview img[data-emoji-name]").count(),
      2,
    );
    assert.equal(await page.locator("#preview u").count(), 0);
    assert(
      !/cloudy__test|123456789/.test(
        await page.locator("#preview").textContent(),
      ),
    );
    assert.equal(await page.locator("#preview img[src=x]").count(), 0);
    await editor.fill("Hallo ");
    await editor.press("End");
    await page.keyboard.type("<a:cloudy__test__emoji:123456789012345678>");
    await page.keyboard.type(" danach");
    assert.equal(await editor.locator("img").count(), 1);
    assert.equal(
      (await editor.textContent()).replace(/\u00a0/g, " "),
      "Hallo  danach",
    );
    assert.equal(
      await page.locator("#editor output").textContent(),
      "Hallo <a:cloudy__test__emoji:123456789012345678> danach",
    );
    // Paste a complete code; normalize immediately and keep the caret after it.
    await editor.evaluate((el) => {
      const clip = new DataTransfer();
      clip.setData("text/plain", "<:gray_emoji:123456789012345679>");
      el.dispatchEvent(
        new ClipboardEvent("paste", {
          bubbles: true,
          cancelable: true,
          clipboardData: clip,
        }),
      );
    });
    assert.equal(await editor.locator("img").count(), 2);
    // A full field can replace its selected content within the limit.
    await page.locator('#limited [role="textbox"]').evaluate((el) => {
      el.focus();
      const r = document.createRange();
      r.selectNodeContents(el);
      const s = getSelection();
      s.removeAllRanges();
      s.addRange(r);
      el.dispatchEvent(new CustomEvent("rich-text-insert", { detail: "neu" }));
    });
    assert.equal(await page.evaluate(() => window.limited), "neu");
    await page.locator("#editor button").click();
    await page
      .locator('[data-popover-layer] button[aria-label="Wichtig"]')
      .waitFor();
    const popup = page.locator("[data-popover-layer]");
    // Returning to the text closes the open picker without reopening it or
    // stealing the caret; subsequent typing goes to this same editor.
    await editor.click();
    assert.equal(await popup.count(), 0);
    await editor.press("End");
    await page.keyboard.type(" weiter");
    assert((await page.locator("#editor output").textContent()).endsWith(" weiter"));
    assert.equal(await popup.count(), 0);
    await page.locator("#editor button").click();
    await popup.waitFor();
    const sections = popup.getByRole("navigation", { name: "Emoji-Bereiche" });
    const entry = (name) => popup.locator("section button, [role=status] ~ button").and(popup.locator(`[aria-label="${name}"]`));
    await sections.getByRole("button", { name: "Tickets" }).click();
    assert.equal(await sections.getByRole("button").count(), 2);
    assert.equal(await entry("Ticket").count(), 1);
    // Search crosses sections, puts the best match first; Enter inserts it at the caret.
    const before = await page.locator("#editor output").textContent();
    await popup.getByRole("textbox", { name: "Emoji suchen" }).fill("wichtig");
    assert.deepEqual(
      await popup.locator("[role=status] ~ button").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("aria-label"))),
      ["Wichtig", "Ticket"],
    );
    await popup.getByRole("textbox", { name: "Emoji suchen" }).press("Enter");
    assert.equal(
      await page.locator("#editor output").textContent(),
      before + "<a:cloudy__test__emoji:123456789012345678>",
    );
    await popup
      .getByRole("button", { name: "Emoji-Auswahl schließen" })
      .click();
    await page.locator("#editor button").click();
    assert.equal(await popup.locator("input").inputValue(), "");
    assert.equal(await popup.locator("section").count(), 2);
    assert.equal(requests, 1);
    // Cached icons remain usable while an empty API response retries/fails.
    mode = "empty";
    await popup
      .getByRole("button", { name: "Emoji-Auswahl aktualisieren" })
      .click();
    await page.waitForTimeout(700);
    assert.equal(await popup.locator('button[aria-label="Ticket"]').count(), 1);
    assert.equal(
      await popup.locator('button[aria-label="Ticket"]').isEnabled(),
      true,
    );
    mode = "good";
    await popup
      .getByRole("button", { name: "Emoji-Auswahl schließen" })
      .click();
    // The same real rich editor is used by the sticky message form.
    assert.equal(await page.locator('#sticky [role="textbox"] img').count(), 1);
    // Editing another field must not leave the first field's insertion callback stale.
    await page.evaluate(() =>
      window.setStickyValue({
        kind: "embed",
        embed: { title: "A", description: "B", fields: [] },
      }),
    );
    const stickyTitle = page
      .locator("#sticky")
      .getByRole("textbox", { name: "Titel", exact: true });
    await stickyTitle.fill("Neu");
    const stickyBody = page
      .locator("#sticky")
      .getByRole("textbox", { name: "Beschreibung", exact: true });
    await stickyBody.fill("Erhalten");
    await stickyTitle.evaluate((el) => {
      el.focus();
      el.dispatchEvent(new CustomEvent("rich-text-insert", { detail: "!" }));
    });
    assert.equal(
      JSON.parse(await page.locator("#sticky output").textContent()).embed
        .description,
      "Erhalten",
    );
    // Copy keeps the exact payload although no code/name is shown in the editor.
    const copied = await editor.evaluate((el) => {
      const r = document.createRange();
      r.selectNodeContents(el);
      getSelection().removeAllRanges();
      getSelection().addRange(r);
      const clip = new DataTransfer();
      el.dispatchEvent(
        new ClipboardEvent("copy", {
          bubbles: true,
          cancelable: true,
          clipboardData: clip,
        }),
      );
      return clip.getData("text/plain");
    });
    assert(copied.includes("<a:cloudy__test__emoji:123456789012345678>"));
    // A native modal must own the popup; a body portal would sit behind its top layer.
    await page.locator("#dialog-open").click();
    await page.locator("dialog[open]").waitFor();
    await page
      .locator("dialog[open] button")
      .filter({ hasText: /Emoji/ })
      .first()
      .click();
    await page.locator("dialog[open] [data-popover-layer]").waitFor();
    await page
      .locator('dialog[open] [data-popover-layer] button[aria-label="Ticket"]')
      .click();
    assert.equal(
      await page
        .locator('dialog[open] [role="textbox"]')
        .first()
        .locator("img")
        .count(),
      2,
    );
    // Resolve a deleted Discord ID to its exact bundled artwork, retaining animation.
    await page.keyboard.press("Escape");
    await page.evaluate(() => document.querySelector("dialog")?.close());
    const manifest = JSON.parse(
      fs.readFileSync(root + "/public/emojis/cloudtix/emojis.json", "utf8"),
    );
    const animated = manifest.emojis.find((entry) => entry.animated);
    await page.evaluate(
      (name) => window.setEmojiValue("<a:" + name + ":999999999999999999>"),
      animated.name,
    );
    await page.waitForFunction(
      (file) =>
        document
          .querySelector("#editor img")
          ?.getAttribute("src")
          ?.endsWith(file),
      animated.file,
    );
    assert(
      await editor
        .locator("img")
        .evaluate((img) => img.complete && img.naturalWidth > 0),
    );
    // The correct bundled animation also repairs older values saved with <:...>.
    await page.evaluate(
      (name) => window.setEmojiValue("<:" + name + ":123456789012345678>"),
      animated.name,
    );
    await page.waitForFunction(
      (file) =>
        document
          .querySelector("#editor img")
          ?.getAttribute("src")
          ?.endsWith(file),
      animated.file,
    );
    // No cached API catalog: bundled previews appear even during an empty response.
    const cold = await browser.newPage();
    mode = "empty";
    await cold.goto("http://127.0.0.1:" + server.address().port);
    await cold.locator("#editor button").click();
    await cold.waitForFunction(
      () => document.querySelectorAll("[data-popover-layer] img").length > 20,
    );
    assert((await cold.locator("[data-popover-layer] img").count()) > 20);
    assert.equal(
      await cold
        .locator("[data-popover-layer] section button:has(img):enabled")
        .count(),
      0,
    );
    await cold.waitForTimeout(800);
    mode = "good";
    await cold
      .getByRole("button", { name: "Emoji-Auswahl aktualisieren" })
      .click();
    await cold
      .locator('[data-popover-layer] button[aria-label="Wichtig"]')
      .waitFor();
    assert(
      await cold
        .locator('[data-popover-layer] button[aria-label="Wichtig"]')
        .isEnabled(),
    );
    await cold.close();
    // Real application panel: category icons and question text keep animated
    // Discord values through the existing save callbacks; titles render images.
    const applications = page.locator("#applications");
    assert.equal(await applications.locator('[role="textbox"] img').count(), 2);
    const categoryButton = applications.getByRole("button", { name: /Moderator.*3 Fragen/ });
    const category = categoryButton.locator("..");
    await categoryButton.click();
    const question = category.getByRole("textbox", { name: "Frage 1", exact: true });
    await question.fill("Warum <a:cloudy__test__emoji:123456789012345678>?");
    assert.equal(await question.locator("img").count(), 1);
    await category.getByTitle("Emoji wählen").click();
    await popup.waitFor();
    await popup.locator('button[aria-label="Wichtig"]').click();
    await popup.getByRole("button", { name: "Emoji-Auswahl schließen" }).click();
    await category.getByRole("button", { name: /Speichern/ }).click();
    await page.waitForFunction(() => window.applicationCategorySaved);
    const saved = await page.evaluate(() => window.applicationCategorySaved);
    assert.equal(saved.emoji, "<a:cloudy__test__emoji:123456789012345678>");
    assert.equal(saved.questions[0], "Warum <a:cloudy__test__emoji:123456789012345678>?");
    assert.deepEqual(errors, []);
    await page.screenshot({ path: output + "/screenshot.png", fullPage: true });
    console.log(
      JSON.stringify({
        checks: "passed",
        output,
        catalogRequests: requests,
        pageErrors: errors,
        scenarios: [
          "animated editor",
          "markdown safety",
          "typing and caret",
          "paste",
          "replace at limit",
          "sections, ranked search and Enter",
          "cached outage",
          "sticky editor",
          "modal picker",
          "deleted ID artwork fallback",
          "cold empty API recovery",
          "cross-field edits",
          "copy payload",
          "legacy animation flag",
          "label-wrapped editor clicks",
          "return to typing from picker",
          "application category and question emoji save",
        ],
      }),
    );
  } finally {
    console.log("Browser errors:", JSON.stringify(errors));
    await browser.close();
    server.close();
  }
})().catch((e) => {
  console.error(e);
  server.close();
  process.exitCode = 1;
});
