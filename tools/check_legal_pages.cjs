/** Legal pages in a real browser: layout, contrast, navigation, search, print and motion.
 *  FIXTURE_ORIGIN=http://127.0.0.1:3000 node tools/check_legal_pages.cjs
 *  Runs against a local production build and creates no images. */
const { chromium } = require(process.env.FIXTURE_PLAYWRIGHT || "playwright");
const assert = require("node:assert/strict");
const origin = process.env.FIXTURE_ORIGIN || "http://127.0.0.1:3000";
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(origin)) throw new Error("Local origin required");
const PAGES = ["/legal", "/imprint", "/privacy", "/terms", "/cookies"];
const problems = [];

async function open(browser, { width, height = 900, theme = "dark", language = "de", ...options }) {
  const context = await browser.newContext({ viewport: { width, height }, isMobile: width < 1024, hasTouch: width < 1024, ...options });
  await context.addInitScript(([theme, language]) => {
    localStorage.setItem("dashboard-theme", theme); localStorage.setItem("language", language);
    window.__shift = 0;
    new PerformanceObserver(list => { for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.__shift += entry.value; }).observe({ type: "layout-shift", buffered: true });
  }, [theme, language]);
  const page = await context.newPage();
  page.on("pageerror", error => problems.push(`${page.url()}: ${error.message}`));
  page.on("console", message => { if (/hydrat|did not match|unique "key"/i.test(message.text())) problems.push(`${page.url()}: ${message.text().slice(0, 200)}`); });
  await page.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  return page;
}
const address = (path, language) => origin + path + (language === "de" ? "?lang=de" : "");

/** WCAG contrast of every visible text against the nearest opaque background. */
function contrastIssues() {
  const parse = value => { const n = (value.match(/[\d.]+/g) || []).map(Number); return n.length < 3 ? null : [n[0], n[1], n[2], n[3] ?? 1]; };
  const mix = (top, under) => [0, 1, 2].map(i => top[i] * top[3] + under[i] * (1 - top[3]));
  const light = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
  const issues = [];
  for (const element of document.querySelectorAll(".lg *")) {
    if (![...element.childNodes].some(n => n.nodeType === 3 && n.data.trim()) || element.closest(".lg-sr,svg,option")) continue;
    const box = element.getBoundingClientRect(), style = getComputedStyle(element);
    if (!box.width || !box.height || style.visibility === "hidden") continue;
    const layers = [];
    for (let node = element; node; node = node.parentElement) { const c = parse(getComputedStyle(node).backgroundColor); if (c && c[3]) { layers.push(c); if (c[3] === 1) break; } }
    let back = document.documentElement.dataset.theme === "light" ? [245, 247, 251] : [5, 5, 5];
    for (const layer of layers.reverse()) back = mix(layer, back);
    const front = mix(parse(style.color), back), [a, b] = [light(front), light(back)].sort((x, y) => y - x);
    const size = parseFloat(style.fontSize), large = size >= 24 || size >= 18.66 && Number(style.fontWeight) >= 700;
    const ratio = (a + .05) / (b + .05);
    if (ratio < (large ? 3 : 4.5)) issues.push(`${ratio.toFixed(2)} ${element.className || element.tagName} "${element.textContent.trim().slice(0, 40)}"`);
  }
  return [...new Set(issues)];
}

async function layout(browser, width, theme, language) {
  const page = await open(browser, { width, theme, language });
  for (const path of PAGES) {
    const response = await page.goto(address(path, language), { waitUntil: "load" });
    assert.equal(response.status(), 200, path);
    await page.locator("h1").waitFor();
    // Animations end first: contrast and positions describe the resting state.
    await page.evaluate(() => Promise.all(document.getAnimations().map(a => a.effect?.getComputedTiming().iterations === Infinity ? null : (a.finish(), null))));
    const label = `${path} ${width}px ${theme} ${language}`;
    const result = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - innerWidth, lang: document.documentElement.lang, theme: document.documentElement.dataset.theme,
      h1: document.querySelectorAll("h1").length, broken: (() => {
        const node = document.querySelector("h1").firstChild, words = [...node.data.matchAll(/\S+/g)];
        return words.filter(word => { const range = document.createRange(); range.setStart(node, word.index); range.setEnd(node, word.index + word[0].length); return !word[0].includes("-") && range.getClientRects().length > 1; }).map(word => word[0]);
      })(), dialog: document.querySelectorAll('[aria-labelledby="cookie-hinweis-titel"]').length,
      ids: [...document.querySelectorAll("[id]")].map(e => e.id).filter((id, i, all) => all.indexOf(id) !== i), shift: window.__shift,
      wide: [...document.querySelectorAll(".lg *")].filter(e => !e.closest("svg,.lg-sr,.lg-sheet,thead") && e.getBoundingClientRect().right > innerWidth + 1).map(e => e.className || e.tagName).slice(0, 5),
      small: [...document.querySelectorAll(".lg button, .lg-bar button, .lg-documents a, .lg-action, .lg-tasks a, .lg-index a, .lg-next")].filter(e => { const b = e.getBoundingClientRect(); return b.height && b.height < 43.5; }).map(e => e.className || e.textContent),
      unnamed: [...document.querySelectorAll(".lg :is(a,button)")].filter(e => !(e.getAttribute("aria-label") || e.textContent).trim()).length,
      canonical: document.querySelector('link[rel="canonical"]')?.href, alternates: document.querySelectorAll('link[rel="alternate"][hreflang]').length,
      robots: document.querySelector('meta[name="robots"]')?.content, footer: [...document.querySelectorAll("[data-public-footer] nav:last-of-type a")].map(a => a.getAttribute("href")),
    }));
    assert(result.overflow <= 1, `${label}: overflow ${result.overflow}`);
    assert.deepEqual([result.wide, result.small, result.ids, result.unnamed], [[], [], [], 0], label);
    assert.deepEqual([result.lang, result.theme, result.h1, result.dialog], [language, theme, 1, 0], label);
    assert.deepEqual(result.broken, [], `${label}: broken word in the title`);
    assert(result.shift < .1, `${label}: layout shift ${result.shift}`);
    assert(new URL(result.canonical).pathname === path && result.alternates === 3 && /^index, follow/.test(result.robots), `${label}: metadata`);
    for (const target of PAGES) assert(result.footer.includes(target), `${label}: footer ${target}`);
    assert.deepEqual(await page.evaluate(contrastIssues), [], label);
  }
  await page.context().close();
}

async function desktop(browser) {
  const page = await open(browser, { width: 1440, language: "de" });
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin });
  await page.goto(address("/privacy", "de"), { waitUntil: "load" });
  const current = page.locator('.lg-rail [aria-current="location"]');
  await page.locator('.lg-rail a[href="#rechte"]').click();
  await page.waitForFunction(() => document.querySelector('.lg-rail [aria-current="location"]')?.hash === "#rechte");
  await page.waitForTimeout(700);
  const top = await page.locator("#rechte").evaluate(e => e.getBoundingClientRect().top);
  assert(top > 80 && top < 260, `heading below the navigation: ${top}`);
  const visible = await current.evaluate(e => { const a = e.getBoundingClientRect(), b = e.closest(".lg-rail").getBoundingClientRect(); return a.top >= b.top && a.bottom <= b.bottom; });
  assert(visible, "the current entry stays visible in the rail");
  await page.getByRole("button", { name: "Link zu „Deine Rechte“ kopieren" }).click();
  await page.getByText("Link kopiert", { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), address("/privacy", "de") + "#rechte");
  // Search across documents, including keyboard use and the empty state.
  const search = page.locator(".lg-rail input");
  await search.fill("widerruf"); await page.locator('.lg-rail .lg-results a[href*="/terms"][href$="#widerruf"]').click();
  await page.waitForURL(address("/terms", "de") + "#widerruf"); await page.locator("h1", { hasText: "Nutzungsbedingungen" }).waitFor();
  await search.fill("zzzzz"); await page.getByText("Kein Treffer. Versuch es mit einem anderen Wort.").waitFor();
  await search.press("Escape"); assert.equal(await search.inputValue(), "");
  // Anchors from earlier versions and the short addresses.
  await page.goto(origin + "/privacy?lang=de#read-ip-adressen", { waitUntil: "load" }); await page.waitForTimeout(500);
  assert(await page.evaluate(() => scrollY > 200), "earlier anchor scrolls to its section");
  for (const [from, to] of [["/impressum", "/imprint?lang=de"], ["/datenschutz", "/privacy?lang=de"], ["/agb", "/terms?lang=de"], ["/tos", "/terms"], ["/cookie-policy", "/cookies"], ["/rechtliches", "/legal?lang=de"]]) {
    const response = await page.request.get(origin + from, { maxRedirects: 0 });
    assert.equal(response.status(), 308); assert.equal(new URL(response.headers().location, origin).href, origin + to);
  }
  // Print: only the document, black on white, with its version.
  await page.goto(address("/terms", "de"), { waitUntil: "load" }); await page.emulateMedia({ media: "print" });
  const print = await page.evaluate(() => {
    const shown = selector => [...document.querySelectorAll(selector)].filter(e => e.getClientRects().length).length;
    return { hidden: shown("header:not(.lg-hero), footer, .lg-rail, .lg-bar, .lg-cloudy, .lg-copy, .lg-next, .dashboard-theme-toggle"), sections: shown(".lg-section"), source: shown(".lg-print-source"),
      color: getComputedStyle(document.querySelector(".lg-content p")).color, page: getComputedStyle(document.body).backgroundColor };
  });
  assert.equal(print.hidden, 0, JSON.stringify(print)); assert(print.sections > 10 && print.source === 1); assert.equal(print.page, "rgb(255, 255, 255)"); assert.equal(print.color, "rgb(28, 28, 30)");
  await page.context().close();
}

async function phone(browser) {
  const page = await open(browser, { width: 390, height: 844, language: "en" });
  await page.goto(address("/privacy", "en"), { waitUntil: "load" });
  const bar = page.locator(".lg-bar button"), sheet = page.locator("dialog.lg-sheet");
  await bar.click(); await sheet.waitFor({ state: "visible" });
  assert.equal(await sheet.locator(".lg-contents li").count(), await page.locator(".lg-section:not(.lg-versions)").count());
  for (const height of await sheet.locator("a:visible").evaluateAll(all => all.map(e => e.getBoundingClientRect().height))) assert(height >= 43.5, `sheet entry ${height}px`);
  await page.keyboard.press("Escape"); await sheet.waitFor({ state: "hidden" });
  assert(await bar.evaluate(e => e === document.activeElement), "focus returns to the bar");
  await bar.click(); await sheet.locator('a[href="#speicherdauer"]').click(); await sheet.waitFor({ state: "hidden" });
  await page.waitForFunction(() => document.querySelector(".lg-bar-title").textContent.includes("How long we keep data"));
  await page.waitForTimeout(700);
  const gap = await page.evaluate(() => document.getElementById("speicherdauer").getBoundingClientRect().top - document.querySelector(".lg-bar").getBoundingClientRect().bottom);
  assert(gap >= 0 && gap < 80, `heading below the bar: ${gap}`);
  await bar.click(); await sheet.locator("input").fill("cookies"); await sheet.locator(".lg-results a").first().waitFor();
  await sheet.getByRole("button", { name: "Close" }).click(); await sheet.waitFor({ state: "hidden" });
  await page.context().close();
}

async function motion(browser) {
  const still = await open(browser, { width: 1440, reducedMotion: "reduce" }), moving = await open(browser, { width: 1440 });
  for (const path of PAGES) {
    await still.goto(address(path, "de"), { waitUntil: "load" });
    assert(await still.evaluate(() => document.querySelector(".lg").getAnimations({ subtree: true }).length) > 0, `${path}: moves although the system asks for less`);
    await moving.goto(address(path, "de"), { waitUntil: "load" });
    const ends = await moving.evaluate(() => document.querySelector(".lg").getAnimations({ subtree: true }).map(a => a.effect.getComputedTiming().endTime));
    assert(ends.length && Math.max(...ends) <= 5000, `${path}: gestures end after ${Math.max(...ends)} ms`);
  }
  await still.context().close(); await moving.context().close();
}

(async () => {
  const browser = await chromium.launch();
  try {
    const jobs = [[320, "dark", "de"], [390, "light", "en"], [820, "dark", "en"], [1024, "light", "de"], [1440, "dark", "de"], [1440, "light", "en"]].map(args => () => layout(browser, ...args));
    jobs.push(() => desktop(browser), () => phone(browser), () => motion(browser));
    const results = [];
    await Promise.all([0, 1, 2].map(async () => { for (let job; (job = jobs.shift());) await job().catch(error => results.push(error)); }));
    if (results.length) throw new AggregateError(results, results.map(e => e.message).join("\n\n"));
    assert.deepEqual(problems, []);
    console.log("Rechtliche Seiten: alle Prüfungen bestanden.");
  } finally { await browser.close(); }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
