/** Real setup/provider regression with a local fake persistence API. */
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), assert = require("assert/strict");
function tooling(name) { try { return require(name); } catch (error) { if (!process.env.CLOUDTIX_BROWSER_TOOLS) throw error; return require(require.resolve(name, { paths: [process.env.CLOUDTIX_BROWSER_TOOLS] })); } }
const root = path.resolve(__dirname, "../dashboard");
const output = fs.mkdtempSync(path.join(os.tmpdir(), "cloudtix-setup-browser-"));
const server = http.createServer((request, response) => {
  if (request.url.startsWith("/app.js")) { response.setHeader("content-type", "application/javascript"); response.end(fs.readFileSync(output + "/app.js")); }
  else if (request.url.startsWith("/app.css")) { response.setHeader("content-type", "text/css"); response.end(fs.readFileSync(output + "/app.css")); }
  else { response.setHeader("content-type", "text/html"); response.end('<html lang="en"><head><link rel="stylesheet" href="/app.css"><style>body{font:16px sans-serif;max-width:750px;margin:30px auto;background:#151515;color:white}button,input{padding:10px;margin:8px}section{padding:20px}label{display:block;margin:12px}p{line-height:1.6}</style></head><body><div id="root"></div><script src="/app.js"></script></body></html>'); }
});
(async () => {
  const runtime = root + "/tests/fixtures/guild-setup-runtime.ts";
  await tooling("esbuild").build({ entryPoints: [root + "/tests/fixtures/guild-setup.tsx"], bundle: true, outfile: output + "/app.js", loader: { ".css": "local-css" }, jsx: "automatic", nodePaths: [root + "/node_modules"], alias: { "@": root }, define: { "process.env": "{}", "process.env.NODE_ENV": '"development"' }, plugins: [{ name: "setup-services", setup(build) { build.onResolve({ filter: /^(?:@\/lib\/api|next\/navigation)$/ }, () => ({ path: runtime })); } }] });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const browser = await tooling("playwright").chromium.launch({ headless: true, executablePath: process.env.CLOUDTIX_BROWSER_BINARY || "/usr/bin/chromium", args: ["--no-sandbox"] });
  const page = await browser.newPage({ viewport: { width: 1000, height: 1000 } });
  const errors = []; page.on("pageerror", error => errors.push(String(error)));
  const base = "http://127.0.0.1:" + server.address().port;
  try {
    await page.goto(base + "/dashboard/guild/123?user=10");
    await page.waitForURL("**/dashboard/guild/123/setup?user=10");
    await page.getByRole("dialog").getByRole("button", { name: "Skip for now" }).click();
    await page.getByRole("heading", { name: "Your server setup" }).waitFor();
    assert.equal(await page.locator("#active-language").textContent(), "en");
    await page.waitForFunction(() => document.getElementById("translated-copy").textContent === "Settings");
    assert.equal(await page.locator("#custom-copy").textContent(), "Unsere eigenen Servertexte");
    const prefix = page.getByRole("textbox", { name: "Command prefix" });
    assert.equal(await prefix.inputValue(), ">");
    await prefix.fill("!");
    await page.getByRole("radio", { name: "German" }).check();
    await page.getByRole("button", { name: "Save setup", exact: true }).click();
    await page.getByRole("heading", { name: "Dein Server-Setup" }).waitFor();
    assert.equal(await page.locator("#active-language").textContent(), "de");
    await page.waitForFunction(() => document.getElementById("translated-copy").textContent === "Einstellungen");
    await page.getByRole("button", { name: "Zur Übersicht", exact: true }).click();
    await page.getByRole("heading", { name: "Übersicht", exact: true }).waitFor();
    await page.reload();
    await page.getByRole("heading", { name: "Übersicht", exact: true }).waitFor();
    assert(!page.url().includes("/setup"));
    // Another actual user sees setup for this server; chosen language/prefix
    // belong to the server and survive that user's first visit.
    await page.goto(base + "/dashboard/guild/123?user=11");
    await page.waitForURL("**/dashboard/guild/123/setup?user=11");
    await page.getByRole("dialog").getByRole("button", { name: "Vorerst überspringen" }).click();
    await page.getByRole("heading", { name: "Dein Server-Setup" }).waitFor();
    assert.equal(await page.getByRole("textbox", { name: "Befehlspräfix" }).inputValue(), "!");
    await page.getByRole("radio", { name: "Englisch", exact: true }).check();
    await page.getByRole("button", { name: "Setup speichern", exact: true }).click();
    await page.getByRole("heading", { name: "Your server setup" }).waitFor();
    assert.equal(await page.getByRole("textbox", { name: "Command prefix" }).inputValue(), "!");
    // A new server starts in English even if this browser previously chose DE.
    await page.goto(base + "/dashboard/guild/456?user=10");
    await page.waitForURL("**/dashboard/guild/456/setup?user=10");
    await page.getByRole("dialog").getByRole("button", { name: "Skip for now" }).click();
    await page.getByRole("heading", { name: "Your server setup" }).waitFor();
    assert.equal(await page.getByRole("textbox", { name: "Command prefix" }).inputValue(), ">");
    await page.getByRole("textbox", { name: "Command prefix" }).fill("bad prefix");
    assert(await page.getByRole("button", { name: "Save setup", exact: true }).isDisabled());
    await page.getByRole("textbox", { name: "Command prefix" }).fill("?");
    await page.evaluate(() => { window.failSetupSave = true; });
    await page.getByRole("button", { name: "Save setup", exact: true }).click();
    await page.getByRole("alert").waitFor();
    assert.equal(await page.getByRole("textbox", { name: "Command prefix" }).inputValue(), "?");
    await page.evaluate(() => { window.failSetupSave = false; });
    await page.getByRole("button", { name: "Save setup", exact: true }).click();
    await page.getByRole("status").filter({ hasText: "Setup saved." }).waitFor();
    assert.deepEqual(errors, []);
    await page.screenshot({ path: output + "/setup.png", fullPage: true });
    console.log(JSON.stringify({ checks: "passed", output, pageErrors: errors, scenarios: ["first visit opens setup", "English default", "DE save and dashboard", "prefix save", "return visit keeps overview", "separate users", "change back to English", "separate servers", "invalid prefix", "failed save keeps draft", "retry save", "custom text preserved"] }));
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
