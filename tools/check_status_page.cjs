/** Status page in a real browser with synthetic measurements.
 *  FIXTURE_ORIGIN=http://127.0.0.1:3000 node tools/check_status_page.cjs [screenshot folder] */
const { chromium } = require(process.env.FIXTURE_PLAYWRIGHT || "playwright");
const assert = require("node:assert/strict");
const origin = process.env.FIXTURE_ORIGIN || "http://127.0.0.1:3000";
const shots = process.argv[2];
const DAY = 86400, ids = ["server", "website", "api", "bot"];

function answer(url, scenario) {
  const now = Date.now() / 1000, monitor = scenario !== "direct";
  if (scenario === "broken") return { ok: false };
  if (url.searchParams.get("was") === "history") {
    if (!monitor) return { ok: true, data: { source: "direct", components: {} } };
    const today = Math.floor(now / DAY) * DAY;
    const days = id => Array.from({ length: 90 }, (_, i) => {
      const start = today - (89 - i) * DAY, end = Math.min(start + DAY, now), span = end - start;
      const old = scenario !== "new", down = old && id === "bot" && i === 71 ? 4500 : 0, degraded = old && id === "api" && [30, 71, 86].includes(i) ? 1500 : 0;
      const plan = old && id === "server" && i === 60 ? 2400 : 0, known = i < (scenario === "new" ? 89 : 8) ? 0 : span;
      return { start, end, known_seconds: known, down_seconds: down, degraded_seconds: degraded, maintenance_seconds: plan, operational_seconds: known - down - degraded - plan, latency_ms: 90 };
    });
    return { ok: true, data: { source: "monitor", persistent: true, components: Object.fromEntries(ids.map(id => [id, days(id)])) } };
  }
  const components = Object.fromEntries(ids.map(id => [id, { state: "operational", checked_at: now, latency_ms: id === "server" || id === "api" ? 112 : null }]));
  if (scenario === "outage") { components.bot.state = "down"; components.api.state = "degraded"; }
  return { ok: true, data: { source: monitor ? "monitor" : "direct", maintenance: false, maintenance_note: "", components } };
}

async function run(browser, { width, height = 844, scenario, language = "de", theme = "dark", reduced = false }) {
  const label = [scenario, width, language, theme, reduced && "reduced"].filter(Boolean).join("-");
  const phone = width < 760;
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: phone, isMobile: phone, reducedMotion: reduced ? "reduce" : "no-preference" });
  await context.addCookies([{ name: "website-language", value: language, url: origin }]);
  await context.addInitScript(([language, theme]) => { localStorage.setItem("language", language); localStorage.setItem("dashboard-theme", theme); }, [language, theme]);
  const page = await context.newPage(), errors = [];
  page.setDefaultTimeout(15000);
  page.on("pageerror", error => errors.push(String(error)));
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/api/status") return route.fulfill({ json: answer(url, scenario) });
    if (url.pathname === "/api/status/metrics") return scenario === "broken" ? route.fulfill({ status: 503, json: { metrics: null } }) : route.fulfill({ json: { metrics: { servers: 137, users: 9697, discord_latency_ms: 118.4 } } });
    return route.continue();
  });
  await page.goto(origin + "/status", { waitUntil: "domcontentloaded" });
  // The site-wide cookie notice is not part of this page.
  const notice = page.locator('[aria-labelledby="cookie-hinweis-titel"]');
  await notice.waitFor({ timeout: 6000 }).then(() => page.keyboard.press("Escape")).catch(() => {});
  const main = page.locator("[data-status-page]");
  const expected = { healthy: "operational", direct: "operational", outage: "down", broken: "unknown", new: "operational" }[scenario];
  await main.locator(`[data-status-overall="${expected}"]`).waitFor();
  await page.waitForTimeout(900);

  assert.equal(await page.locator("main h1").count(), 1, label);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), label + ": horizontal overflow");
  const small = await main.evaluate(root => [...root.querySelectorAll("button, a, summary")].filter(el => !el.closest("p, [role=group]")).map(el => [el.textContent || el.ariaLabel, el.getBoundingClientRect()]).filter(([, box]) => box.width && (box.height < 43.5 || box.width < 43.5)).map(([name]) => name));
  assert.deepEqual(small, [], label + ": small targets");
  if (shots) await page.screenshot({ path: `${shots}/${label}.png`, fullPage: true });

  const history = ["healthy", "outage", "new"].includes(scenario);
  assert.equal(await main.locator("[data-history-missing]").count(), history ? 0 : 1, label);
  if (scenario === "new") {
    assert.match(await main.locator('[aria-labelledby="status-history"]').innerText(), /Gemessen wird seit/, label);
    await context.close();
    return label;
  }
  if (!phone) {
    const bot = main.locator('[data-service="bot"]'), toggle = bot.locator("button[aria-expanded]");
    assert.equal(await toggle.getAttribute("aria-expanded"), "false");
    await toggle.click();
    assert.equal(await toggle.getAttribute("aria-expanded"), "true");
    const details = bot.locator('[id="status-details-bot"]');
    await page.waitForFunction(() => document.getElementById("status-details-bot").getBoundingClientRect().height > 80, null, { timeout: 5000 });
    // Counts belong to a confirmed, running bot only.
    assert.equal((await details.innerText()).includes("137"), scenario !== "outage", label);
    if (shots) await page.screenshot({ path: `${shots}/${label}-details.png` });
    await toggle.focus(); await page.keyboard.press("Enter");
    assert.equal(await toggle.getAttribute("aria-expanded"), "false", label);
    await page.waitForFunction(() => document.getElementById("status-details-bot").getBoundingClientRect().height < 2, null, { timeout: 5000 });
    assert.equal(await main.locator('[data-day^="api-"]').count(), history ? 90 : 0, label);
    if (history) {
      await main.locator('[data-day="api-89"]').focus();
      for (const key of ["ArrowLeft", "ArrowLeft", "ArrowLeft"]) await page.keyboard.press(key);
      const row = main.locator('[data-service="api"]');
      assert.match(await row.innerText(), language === "de" ? /Eingeschränkt 25 Min\./ : /Degraded 25 min/);
      await main.getByRole("button", { name: language === "de" ? "30 Tage" : "30 days" }).click();
      assert.equal(await main.locator('[data-day^="api-"]').count(), 30, label);
      assert.equal(await main.locator("time").count(), 4, label + ": entries follow the range");
    }
  } else {
    const opener = main.locator('[data-service="api"] button[aria-haspopup="dialog"]');
    await opener.click();
    const sheet = page.locator("main dialog[open]");
    await sheet.waitFor(); await page.waitForTimeout(700);
    if (shots) await page.screenshot({ path: `${shots}/${label}-sheet.png` });
    if (history) {
      const cell = sheet.locator('[data-day="api-26"]');
      await cell.scrollIntoViewIfNeeded(); await cell.click();
      assert.equal(await cell.getAttribute("aria-pressed"), "true");
      const box = await cell.boundingBox(); assert.ok(box.height >= 44 && box.width >= 38, `${label}: cell ${box.width}x${box.height}`);
    }
    await page.keyboard.press("Escape"); await sheet.waitFor({ state: "detached" });
    assert.ok(await opener.evaluate(el => el === document.activeElement), label + ": focus returns");
    // Drag down to dismiss.
    await opener.click(); await sheet.waitFor(); await page.waitForTimeout(600);
    const head = await sheet.locator("h2").boundingBox();
    await page.mouse.move(120, head.y + 8); await page.mouse.down(); await page.mouse.move(120, head.y + 90); await page.mouse.move(120, head.y + 200); await page.mouse.up();
    await sheet.waitFor({ state: "detached" });
    assert.equal(await page.evaluate(() => document.documentElement.style.overflow), "", label + ": scroll lock removed");
  }
  assert.deepEqual(errors, [], label);
  await context.close();
  return label;
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const cases = [
      { width: 1366, scenario: "healthy" }, { width: 1366, scenario: "outage", theme: "light" },
      { width: 1366, scenario: "direct" }, { width: 820, scenario: "outage", language: "en" },
      { width: 390, scenario: "healthy" }, { width: 390, scenario: "outage", theme: "light" },
      { width: 390, scenario: "direct", language: "en" }, { width: 320, scenario: "outage", reduced: true },
      { width: 390, scenario: "broken" }, { width: 1366, scenario: "new" },
    ];
    const done = [];
    // Three pages at a time keep the check short without starving the server.
    for (let i = 0; i < cases.length; i += 3) done.push(...await Promise.all(cases.slice(i, i + 3).map(item => run(browser, item))));
    console.log(JSON.stringify({ passed: done }, null, 1));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
