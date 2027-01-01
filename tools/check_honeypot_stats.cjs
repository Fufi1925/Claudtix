/** /honeypot/stats in a real browser, against the production build and invented numbers.
 *    (cd dashboard && npm run build) && node tools/check_honeypot_stats.cjs [screenshot folder]
 *  Only the numbers of the bot are replaced. Nothing is stored. */
const assert = require('node:assert/strict'), path = require('node:path'), { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const dashboard = path.resolve(__dirname, '../dashboard'), PORT = 3141, origin = `http://127.0.0.1:${PORT}`, shots = process.argv[2];
const day = (back) => new Date(Date.now() - back * 86400000).toISOString().slice(0, 10);
const numbers = { total_moderations: 46, total_servers: 142, active_honeypots: 31, total_detections: 12, total_messages: 40, moderations_7d: 7, triggered_servers_7d: 4, tracking_since: '2026-10-07T15:44:50Z', details_since: '2026-12-30T10:00:00Z', updated_at: new Date().toISOString(),
  history: Array.from({ length: 90 }, (_, i) => ({ day: day(89 - i), moderations: i < 4 ? null : [0, 0, 1, 0, 3, 0, 1][i % 7], servers: i < 4 ? null : [0, 0, 1, 0, 2, 0, 1][i % 7], detections: i < 87 ? null : 4, messages: i < 87 ? null : 9 })) };
/** What the bot sent before its update: 14 days, no details. */
const former = { total_moderations: 46, total_servers: 142, moderations_7d: 7, triggered_servers_7d: 4, tracking_since: numbers.tracking_since, updated_at: numbers.updated_at, history: numbers.history.slice(-14).map(({ day, moderations, servers }) => ({ day, moderations, servers })) };
const problems = [];
let browser;

async function open({ width = 1440, height = 900, theme = 'dark', language = 'de', reduced = false, answer = numbers, status = 200, wait = null, clock = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, isMobile: width < 900, hasTouch: width < 900, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  await context.addCookies([{ name: 'website-language', value: language, url: origin }]);
  await context.addInitScript(([language, theme]) => {
    localStorage.setItem('language', language); localStorage.setItem('dashboard-theme', theme); window.__shift = 0;
    new PerformanceObserver((list) => { for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.__shift += entry.value; }).observe({ type: 'layout-shift', buffered: true });
  }, [language, theme]);
  const page = await context.newPage();
  page.setDefaultTimeout(10000); if (clock) await page.clock.install(); page.answer = { body: answer, status };
  page.on('pageerror', (error) => problems.push(`${width} ${language} ${theme}: ${error.message.slice(0, 240)}`));
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/honeypot-stats') { if (wait) await wait; return route.fulfill({ status: page.answer.status, json: page.answer.body }); }
    if (url.pathname.startsWith('/api/bot/')) return route.fulfill({ status: 404, json: { detail: 'fixture' } });
    return url.origin === origin ? route.continue() : route.abort();
  });
  await page.goto(`${origin}/honeypot/stats`, { waitUntil: 'load' });
  const notice = page.locator('[aria-labelledby="cookie-hinweis-titel"]');
  if (!clock) await notice.waitFor({ timeout: 2500 }).then(() => page.keyboard.press('Escape')).catch(() => {});
  return page;
}
const main = (page) => page.locator('main[data-page-layout="honeypot"]');
const photo = async (page, name, full = false) => { if (shots) { await page.waitForTimeout(1700); if (full) { await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { scrollTo(0, y); await new Promise((done) => setTimeout(done, 90)); } scrollTo(0, 0); }); await page.waitForTimeout(900); } await page.screenshot({ path: path.join(shots, name + '.png'), fullPage: full }); } };

async function complete() {
  const page = await open(), root = main(page);
  await root.getByRole('heading', { level: 1 }).getByText('46', { exact: true }).first().waitFor();
  await page.waitForFunction(() => document.querySelector('h1 [aria-hidden]')?.textContent === '46');
  assert.match(await root.locator('h1').innerText(), /Mal hat die Falle zugeschnappt\./);
  assert.equal(await page.locator('.cloudy-pet').count(), 0, 'one Cloudy, and he belongs to the page');
  await page.locator('[data-team-cloudy] [data-hat="beekeeper"]').waitFor();
  await root.getByText('von 142 Servern haben einen Honeypot aktiv').waitFor();
  const text = await root.innerText();
  assert.match(text, /kein Beweis für einen Angriff/); assert.doesNotMatch(text, /undefined|NaN|Invalid/);

  // Chart: period, measure, pointer, keyboard, table.
  const plot = root.locator('[role="img"][tabindex="0"]'), readout = root.locator('[class*="readout"]');
  assert.match(await readout.innerText(), /\d+ Maßnahmen in 30 Tagen/);
  assert.equal(await plot.locator('> span').count(), 30);
  await root.getByRole('button', { name: '12 Wochen', exact: true }).click(); assert.equal(await plot.locator('> span').count(), 12);
  await root.getByRole('button', { name: 'Erkannte Verstöße', exact: true }).click(); assert.match(await readout.innerText(), /12 erkannte Verstöße in 12 Wochen/);
  await root.getByRole('button', { name: '14 Tage', exact: true }).click();
  await plot.focus(); await page.keyboard.press('Home'); assert.match(await readout.innerText(), /^Nicht erfasst/);
  await page.keyboard.press('End'); assert.match(await readout.innerText(), /^4 erkannte Verstöße/);
  await page.keyboard.press('Escape'); await root.getByRole('button', { name: 'Maßnahmen', exact: true }).click();
  await plot.hover({ position: { x: 4, y: 40 } }); assert.match(await readout.innerText(), /^(\d+ Maßnahmen?)/);
  await root.getByText('Werte als Tabelle', { exact: true }).click(); assert.equal(await root.locator('tbody tr').count(), 14);

  await page.context().close();
}
async function states() {
  let release; const wait = new Promise((done) => { release = done; });
  const loading = await open({ wait });
  await loading.getByRole('status').getByText('Statistik wird geladen').waitFor({ state: 'attached' });
  assert.equal(await loading.locator('[data-team-cloudy]').getAttribute('data-action'), 'curious');
  assert(!/\d/.test(await main(loading).locator('h1').innerText()), 'no number is shown before it is known');
  release(); await main(loading).getByRole('heading', { level: 1 }).getByText('46', { exact: true }).first().waitFor(); await loading.context().close();

  const down = await open({ status: 503, answer: {} });
  await down.getByText('Die Zahlen machen Pause.').waitFor(); await photo(down, 'down');
  assert.equal(await down.locator('[data-team-cloudy]').getAttribute('data-action'), 'sad');
  assert.equal(await main(down).locator('[role="img"]').count(), 0, 'no empty chart pretending to be data');
  down.answer = { status: 200, body: { ...numbers, total_moderations: 0, moderations_7d: 0, triggered_servers_7d: 0, total_detections: 0, total_messages: 0, history: numbers.history.map((point) => ({ ...point, moderations: 0, servers: 0, detections: 0, messages: 0 })) } };
  await down.getByRole('button', { name: 'Erneut versuchen' }).click();
  await main(down).getByText('0 Maßnahmen', { exact: false }).first().waitFor(); await photo(down, 'empty', true);
  await down.context().close();
}
/** The page reads again every 30 seconds. A failure keeps the last numbers and says so. */
async function updates() {
  const page = await open({ clock: true }), root = main(page), shown = () => root.locator('h1 [class*="hidden"]').innerText();
  await root.locator('h1 [class*="hidden"]').waitFor({ state: 'attached' });
  page.answer = { status: 200, body: { ...numbers, total_moderations: 47 } };
  await page.clock.runFor(31000); await page.waitForFunction(() => document.querySelector('h1 [class*="hidden"]')?.textContent === '47');
  await page.clock.runFor(3000); assert.equal(await root.locator('h1 [aria-hidden]').innerText(), '47');
  await page.getByText('Gerade ist wieder jemand hineingetappt.').waitFor({ state: 'attached' });
  page.answer = { status: 503, body: {} };
  await page.clock.runFor(31000); await root.getByText('Du siehst den letzten Stand.', { exact: false }).waitFor();
  assert.equal(await shown(), '47');
  await page.context().close();
}
async function formerBot() {
  const page = await open({ answer: former }), root = main(page);
  await root.getByText('in 14 Tagen').waitFor();
  assert.equal(await root.getByRole('group', { name: 'Zeitraum' }).count(), 0);
  assert.equal(await root.getByText(/haben einen Honeypot aktiv|erkannte Verstöße mit/).count(), 0, 'missing numbers are left out, not shown as zero');
  await page.context().close();
}
async function looks(options, name) {
  const page = await open(options), root = main(page);
  await root.locator('h1').getByText('46', { exact: true }).first().waitFor();
  await page.locator('[data-team-cloudy] button').waitFor();
  const report = await page.evaluate(() => {
    const out = [], root = document.querySelector('main[data-page-layout]');
    if (document.documentElement.scrollWidth > innerWidth + 1) out.push('sideways scrolling');
    for (const node of root.querySelectorAll('a,button,summary')) { const box = node.getBoundingClientRect(); if (box.width && box.height < 43.5) out.push(`small target: ${node.textContent}`); }
    const box = (node) => node.getBoundingClientRect(), cloudy = box(document.querySelector('[data-team-cloudy] button'));
    for (const node of root.querySelectorAll('h1,section p,section section a')) { const range = document.createRange(); range.selectNodeContents(node); for (const line of range.getClientRects()) if (!node.closest('[data-team-cloudy]') && line.right > cloudy.left + 12 && line.left < cloudy.right && line.bottom > cloudy.top + 8 && line.top < cloudy.bottom) { out.push(`Cloudy covers: ${node.textContent.slice(0, 30)}`); break; } }
    const say = box(document.querySelector('[data-team-cloudy] p')); if (say.left < 0 || say.right > innerWidth) out.push('words of Cloudy are cut off');
    if (window.__shift > .1) out.push(`layout shift ${window.__shift.toFixed(3)}`);
    return out;
  });
  assert.deepEqual(report, [], name);
  if (options.language === 'en') assert.equal((await root.innerText()).match(/\b(?:der|die|das|und|nicht|Server haben|Maßnahme|Tage)\b/g), null, 'English page without German text');
  const moving = await page.evaluate(() => document.getAnimations().filter((item) => item.animationName?.includes('drift') && item.effect.target.closest('main')).length);
  assert.equal(moving, options.reduced ? 0 : 2, 'clouds follow the setting of the device');
  await photo(page, name, true); await photo(page, name + '-top');
  await page.context().close();
}

(async () => {
  const server = spawn(process.execPath, [path.join(dashboard, 'node_modules/next/dist/bin/next'), 'start', '-H', '127.0.0.1', '-p', String(PORT)], { cwd: dashboard, stdio: 'ignore', env: { ...process.env, NEXTAUTH_URL: origin, NEXTAUTH_SECRET: 'honeypot-fixture-secret-only-for-this-check-0123456789', DASHBOARD_API_KEY: 'fixture-key-only-for-this-check-0123456789', INTERNAL_ACTOR_SECRET: 'fixture-actor-only-for-this-check-0123456789', API_BASE_URL: 'http://127.0.0.1:9/api/v1' } });
  try {
    for (let i = 0; ; i++) { try { if ((await fetch(origin + '/honeypot/stats')).ok) break; } catch {} assert(i < 80, 'server did not start'); await new Promise((done) => setTimeout(done, 250)); }
    browser = await chromium.launch({ args: ['--no-sandbox'] });
    if (shots) require('node:fs').mkdirSync(shots, { recursive: true });
    await Promise.all([complete(), states(), formerBot(), updates()]);
    await Promise.all([looks({}, 'desktop-dark'), looks({ theme: 'light', language: 'en' }, 'desktop-light-en'), looks({ width: 820, height: 1180, reduced: true }, 'tablet')]);
    await Promise.all([looks({ width: 390, height: 844 }, 'phone-dark'), looks({ width: 390, height: 844, theme: 'light', language: 'en' }, 'phone-light-en'), looks({ width: 320, height: 640 }, 'phone-small')]);
    assert.deepEqual(problems, []);
    console.log(JSON.stringify({ honeypot_stats: true }));
  } finally { await browser?.close(); server.kill(); }
})().catch((error) => { console.error(error); if (problems.length) console.error(problems); process.exitCode = 1; });
