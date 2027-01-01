/** "Team" and "Join the team" in a real browser, against the production build and invented data.
 *    (cd dashboard && npm run build) && node tools/check_team_pages.cjs [screenshot folder]
 *  Real middleware, session and proxy; only the bot is replaced. Nothing is stored. */
const assert = require('node:assert/strict'), path = require('node:path'), { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const dashboard = path.resolve(__dirname, '../dashboard'), fromDashboard = (name) => require(require.resolve(name, { paths: [dashboard] }));
const { encode } = fromDashboard('next-auth/jwt');
const { teamBackend, avatar } = require(path.join(dashboard, 'tests/fixtures/team-backend.cjs'));
const PORT = 3137, origin = `http://127.0.0.1:${PORT}`, shots = process.argv[2], secret = 'team-fixture-secret-that-is-only-used-in-this-check-0123456789';
const version = /DASHBOARD_AUTH_VERSION = "([^"]+)"/.exec(require('node:fs').readFileSync(path.join(dashboard, 'lib/discord-oauth.ts'), 'utf8'))[1];
const backend = teamBackend(), problems = [];
let browser, accounts = 10;
/** Endings 01 to 04 already have an application; everybody else starts empty. */
const account = (ending) => `9000000000000${String(accounts++).padStart(3, '0')}${ending || '50'}`;

async function open({ width = 1280, height = 860, language = 'de', theme = 'dark', reduced = false, user = null, expectFailures = false } = {}) {
  const touch = width < 900;
  const context = await browser.newContext({ viewport: { width, height }, isMobile: touch, hasTouch: touch, deviceScaleFactor: shots ? 1 : undefined, reducedMotion: reduced ? 'reduce' : 'no-preference', permissions: ['clipboard-read', 'clipboard-write'] });
  const cookies = [{ name: 'website-language', value: language, url: origin }];
  if (user) cookies.push({ name: 'next-auth.session-token', url: origin, httpOnly: true, value: await encode({ secret, token: { sub: user, name: 'Prüfkonto', authVersion: version, sessionIssuedAtMs: Date.now() - 1000, sessionRevoked: false } }) });
  await context.addCookies(cookies);
  await context.addInitScript(([language, theme]) => {
    localStorage.setItem('language', language); localStorage.setItem('dashboard-theme', theme);
    window.__shift = [];
    new PerformanceObserver((list) => { for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.__shift.push([entry.value, ...entry.sources.map((s) => s.node?.className || s.node?.nodeName)]); }).observe({ type: 'layout-shift', buffered: true });
  }, [language, theme]);
  const page = await context.newPage(), label = [width, language, theme, reduced && 'reduced'].filter(Boolean).join('-');
  page.setDefaultTimeout(12000);
  page.on('pageerror', (error) => problems.push(`${label} ${page.url()}: ${error.message.slice(0, 260)}`));
  page.on('console', (message) => { if (message.type() === 'error' && !expectFailures && !/ERR_FAILED|cloudy|Failed to load resource|API (HTTP|Network).*(bot\/account|coins|cookie|preferences)/i.test(message.text())) problems.push(`${label} ${page.url()}: ${message.text().slice(0, 260)}`); });
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === 'cdn.discordapp.com') return route.fulfill({ contentType: 'image/png', body: avatar });
    // Site-wide notices and personal extras are not part of this check.
    if (url.origin === origin && /\/api\/bot\/(?!webapply)/.test(url.pathname)) return route.fulfill({ status: 404, json: { detail: 'fixture' } });
    return url.origin === origin ? route.continue() : route.abort();
  });
  page.label = label;
  return page;
}
async function visit(page, address) {
  await page.goto(origin + address, { waitUntil: 'load' });
  const notice = page.locator('[aria-labelledby="cookie-hinweis-titel"]');
  await notice.waitFor({ timeout: 4000 }).then(() => page.keyboard.press('Escape')).then(() => notice.waitFor({ state: 'hidden' })).catch(() => {});
}
const settle = (page) => page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))));

/** What has to hold in every state: no overflow, large targets, readable text, unique ids. */
function audit() {
  const out = [], root = document.querySelector('main[data-page-layout]');
  const shown = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.opacity !== '0' && !e.closest('[aria-hidden="true"]'); };
  const name = (e) => `${e.tagName.toLowerCase()} „${(e.getAttribute('aria-label') || e.textContent).trim().slice(0, 40)}“`;
  if (document.documentElement.scrollWidth > innerWidth + 1) out.push(`overflow ${document.documentElement.scrollWidth}`);
  for (const e of root.querySelectorAll('h1,h2,h3,p,a,button,textarea,dd')) { const r = e.getBoundingClientRect(); if (shown(e) && !e.closest('[data-team-cloudy]') && (r.left < -1 || r.right > innerWidth + 1)) out.push(`cut off: ${name(e)}`); }
  for (const e of root.querySelectorAll('a,button,summary')) { const r = e.getBoundingClientRect(); if (shown(e) && !e.closest('p') && (r.height < 43.5 || r.width < 43.5)) out.push(`target ${Math.round(r.width)}x${Math.round(r.height)}: ${name(e)}`); }
  const ids = [...document.querySelectorAll('[id]')].map((e) => e.id); if (new Set(ids).size !== ids.length) out.push('duplicate id');
  if ([...root.querySelectorAll('h1')].filter(shown).length !== 1) out.push('needs one h1');
  if (/undefined|NaN|\[object|Invalid Date/.test(root.innerText)) out.push('placeholder value');
  const rgb = (v) => { const n = (v.match(/[\d.]+/g) || []).map(Number); return /^color\(srgb/.test(v) ? [n[0] * 255, n[1] * 255, n[2] * 255, n[3] ?? 1] : [n[0], n[1], n[2], n[3] ?? 1]; };
  const light = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
  for (const e of root.querySelectorAll('*')) {
    if (!shown(e) || e.closest('svg,[data-sky],[data-team-cloudy]') || ![...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim())) continue;
    const layers = []; let opacity = 1;
    for (let n = e; n; n = n.parentElement) { const s = getComputedStyle(n), c = rgb(s.backgroundColor); opacity *= Number(s.opacity); if (c[3]) { layers.push(c); if (c[3] === 1) break; } }
    let back = document.documentElement.dataset.theme === 'light' ? [245, 247, 251] : [5, 5, 5];
    for (const c of layers.reverse()) back = [0, 1, 2].map((i) => c[i] * c[3] + back[i] * (1 - c[3]));
    const s = getComputedStyle(e), c = rgb(s.color), alpha = c[3] * opacity, front = [0, 1, 2].map((i) => c[i] * alpha + back[i] * (1 - alpha)), [a, b] = [light(front), light(back)].sort((x, y) => y - x);
    const size = parseFloat(s.fontSize), need = size >= 24 || (size >= 18.66 && s.fontWeight >= 700) ? 3 : 4.5;
    if ((a + .05) / (b + .05) < need) out.push(`contrast ${((a + .05) / (b + .05)).toFixed(2)}: ${name(e)}`);
  }
  return [...new Set(out)];
}
/** German leftovers in the English view. */
const GERMAN = /[äöüß]|\b(und|der|die|das|dein|deine|nicht|mit|für|von|auf|ist|wird|Frage|Zurück|Weiter|Rolle|Bewerbung)\b/;
async function inspect(page, state) {
  await settle(page);
  for (const issue of await page.evaluate(audit)) problems.push(`${page.label} ${state}: ${issue}`);
  if (page.label.includes('-en-')) {
    const text = await page.locator('main[data-page-layout]').evaluate((root) => { const copy = root.cloneNode(true); copy.querySelectorAll('textarea,[data-sent] p,blockquote p').forEach((e) => e.remove()); return copy.innerText; });
    const left = text.split('\n').find((row) => GERMAN.test(row) && !/Testkonto|Beispiele|^Antwort/.test(row));
    if (left) problems.push(`${page.label} ${state}: German text "${left}"`);
  }
  if (shots) await page.screenshot({ path: path.join(shots, `${state}-${page.label}.png`), fullPage: true });
}
const noShift = async (page, state) => { const moves = await page.evaluate(() => window.__shift); const sum = moves.reduce((total, [value]) => total + value, 0); if (sum > 0.05) problems.push(`${page.label} ${state}: layout shift ${sum.toFixed(3)} ${JSON.stringify(moves).slice(0, 300)}`); };

async function team(options) {
  const page = await open(options), wide = (options.width || 1280) >= 900, de = (options.language || 'de') === 'de';
  await visit(page, '/team' + (de ? '?lang=de' : ''));
  const main = page.locator('main[data-page-layout="team"]');
  await main.getByText(de ? '1.234' : '1,234').first().waitFor();
  await main.locator('[data-team-cloudy]').waitFor();
  assert.equal(await page.locator('#cloudtix-cloudy-root [data-cloudy-layer]').count(), 0, 'the roaming Cloudy stays away');
  await noShift(page, 'team'); await inspect(page, 'team');
  const names = main.locator('ul button[aria-pressed]');
  assert.ok((await main.innerText()).includes('Vexo') && !(await main.innerText()).includes('𝙻'), 'the names kept in the team list are shown');
  if (wide) {
    assert.equal(await names.count(), 3);
    const before = (await main.locator('[data-team-cloudy]').boundingBox()).x;
    await names.nth(1).focus(); await page.keyboard.press('Enter'); await settle(page);
    assert.equal(await names.nth(1).getAttribute('aria-pressed'), 'true');
    assert.ok(await main.locator('#team-1033826242270609449').isVisible()); assert.ok(!await main.locator('#team-1303627964734246944').isVisible());
    assert.ok((await main.locator('[data-team-cloudy]').boundingBox()).x > before + 20, 'Cloudy follows the person');
    await inspect(page, 'team-second');
    await names.nth(2).click(); await inspect(page, 'team-join');
  } else {
    assert.equal(await names.filter({ visible: true }).count(), 0);
    for (const id of ['team-1303627964734246944', 'team-1033826242270609449', 'team-join']) assert.ok(await main.locator('#' + id).isVisible(), id);
  }
  const cloudy = main.locator('[data-team-cloudy]');
  await cloudy.locator('button').click(); assert.ok((await cloudy.locator('p').innerText()).length > 5, 'Cloudy answers');
  await inspect(page, 'team-cloudy');
  assert.match(await main.locator('#team-join a').first().getAttribute('href'), /^\/team\/apply\?rolle=content$/);
  await visit(page, '/team/1303627964734246944' + (de ? '?lang=de' : '')); await page.locator('main[data-page-layout="profile"] img').waitFor();
  await inspect(page, 'profile');
  await page.context().close();
}

async function apply(options) {
  const user = account(), page = await open({ ...options, user }), wide = (options.width || 1280) >= 960, de = (options.language || 'de') === 'de', t = (a, b) => (de ? a : b);
  await visit(page, '/team/apply');
  const main = page.locator('main[data-page-layout="application"]'), role = (name) => main.locator('article', { has: page.locator('h2 button', { hasText: name }) });
  await role('Tester').waitFor(); await main.locator('[data-team-cloudy]').waitFor();
  await noShift(page, 'apply-roles'); await inspect(page, 'apply-roles');
  await role('Tester').locator('h2 button').click(); await settle(page);
  assert.equal(await role('Tester').locator('h2 button').getAttribute('aria-expanded'), 'true');
  assert.equal(await role('Tester').locator('li').count(), 6);
  await inspect(page, 'apply-tester');
  await role('Tester').getByRole('button', { name: t('Bewerbung beginnen', 'Start application') }).click();
  const field = main.locator('#application-answer'), next = main.getByRole('button', { name: t(/^(Weiter|Antworten prüfen)$/, /^(Next|Review answers)$/) });
  await field.waitFor(); await page.waitForTimeout(500); await inspect(page, 'apply-question');
  assert.match(page.url(), /rolle=tester&frage=1/);
  // Five emojis are ten UTF-16 units but only five characters for the bot.
  await field.fill('😀😀😀😀😀'); await next.click();
  assert.equal(await field.getAttribute('aria-invalid'), 'true'); await inspect(page, 'apply-missing');
  for (let index = 0; index < 6; index += 1) {
    await field.fill(`Testantwort Nummer ${index + 1}, lang genug.`); await next.click();
    if (index < 5) await page.waitForFunction((number) => location.search.includes(`frage=${number}`), index + 2);
    if (index === 1) {
      await page.goBack(); await page.waitForFunction(() => location.search.includes('frage=2'));
      assert.match(await field.inputValue(), /Nummer 2/);
      await field.press('Control+End'); await field.pressSequentially('!!');
      assert.equal(await main.locator('[data-direction]').getAttribute('data-direction'), 'back', 'writing does not replay the transition');
      await page.waitForTimeout(500); await page.reload(); await field.waitFor();
      assert.match(await field.inputValue(), /Nummer 2/, 'reload keeps question and draft'); await next.click();
    }
    if (index === 3) { await settle(page); await inspect(page, 'apply-progress'); }
  }
  await main.getByRole('heading', { name: t('Passt alles?', 'All good?') }).waitFor(); await inspect(page, 'apply-review');
  const submit = main.getByRole('button', { name: t('Bewerbung abschicken', 'Submit application') });
  await submit.dblclick();
  await main.getByRole('heading', { name: t('Deine Bewerbung ist da', 'We’ve got your application') }).waitFor();
  assert.equal(backend.control.submits[user], 1, 'a double click sends once');
  assert.deepEqual(backend.applications.get(user).answers[1], 'Testantwort Nummer 2, lang genug.!!');
  assert.equal(await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('cloudtix-application:')).length), 0, 'drafts are gone');
  await page.waitForTimeout(400); await inspect(page, 'apply-sent');
  await main.locator('summary').click(); await inspect(page, 'apply-answers');
  await main.getByRole('button', { name: t('Bewerbung zurückziehen', 'Withdraw application') }).click();
  const dialog = page.locator('dialog[open]'); await dialog.waitFor(); await inspect(page, 'apply-withdraw');
  assert.equal(await page.evaluate(() => document.activeElement.textContent), t('Abbrechen', 'Cancel'));
  await page.keyboard.press('Escape'); await dialog.waitFor({ state: 'hidden' });
  assert.equal(backend.applications.get(user).status, 'open');
  await main.getByRole('button', { name: t('Bewerbung zurückziehen', 'Withdraw application') }).click();
  await dialog.getByRole('button', { name: t('Zurückziehen', 'Withdraw') }).click();
  await main.getByRole('heading', { name: t('Zurückgezogen', 'Withdrawn') }).waitFor();
  await page.context().close();
}

async function decisions(options) {
  for (const [ending, german, english] of [['01', 'Willkommen im Team', 'Welcome to the team'], ['02', 'Diesmal nicht', 'Not this time'], ['03', 'Zurückgezogen', 'Withdrawn'], ['04', 'In Prüfung', 'Under review']]) {
    const user = account(ending), page = await open({ ...options, user });
    await visit(page, '/team/apply?rolle=designer');
    await page.getByRole('heading', { level: 1, name: options.language === 'en' ? english : german }).waitFor();
    await inspect(page, `status-${ending}`);
    if (ending === '01') {
      const own = await page.evaluate(async (id) => (await fetch(`/api/bot/webapply/me/${id}`)).json(), user);
      for (const key of ['decided_by', 'decided_by_name', 'granted_role_id']) assert.ok(!(key in own.application), `${key} stays internal`);
      const foreign = await page.evaluate(async (id) => (await fetch(`/api/bot/webapply/me/${id}`)).status, account('04')); assert.equal(foreign, 403);
      assert.equal(await page.evaluate(async () => (await fetch('/api/bot/webapply/list')).status), 403);
      assert.equal(await page.evaluate(async (id) => (await fetch(`/api/bot/webapply/withdraw/${id}`, { method: 'POST' })).status, account('04')), 403);
    }
    await page.context().close();
  }
}

/** Runs alone, because it changes what the bot answers. */
async function failures() {
  const main = (page) => page.locator('main[data-page-layout="application"]');
  const anonymous = await open();
  const answer = await anonymous.request.get(origin + '/team/apply?rolle=designer', { maxRedirects: 0 });
  assert.equal(answer.status(), 307); assert.match(decodeURIComponent(answer.headers().location), /\/auth\/login\?next=\/team\/apply\?rolle=designer/);
  for (const [address, method] of [['me/900000000000001050', 'GET'], ['submit', 'POST'], ['list', 'GET']]) assert.equal((await anonymous.request.fetch(`${origin}/api/bot/webapply/${address}`, { method })).status(), 401, address);
  await anonymous.context().close();

  // The answer gets lost after the bot has stored the application.
  const lost = await open({ user: account(), expectFailures: true });
  await visit(lost, '/team/apply?rolle=content&frage=1');
  for (let index = 1; index <= 6; index += 1) { await lost.locator('#application-answer').fill('Lang genug für diese Frage.'); await main(lost).getByRole('button', { name: /^(Weiter|Antworten prüfen)$/ }).click(); await lost.waitForFunction((n) => location.search.includes(n < 6 ? `frage=${n + 1}` : 'pruefen'), index); }
  backend.control.loseAnswer = true;
  await main(lost).getByRole('button', { name: 'Bewerbung abschicken' }).click();
  await lost.getByRole('heading', { level: 1, name: 'In Prüfung' }).waitFor();
  await lost.context().close();

  // The sign-in expires while somebody is writing.
  const expired = await open({ user: account(), expectFailures: true });
  await visit(expired, '/team/apply?rolle=content&frage=pruefen');
  const change = main(expired).getByRole('button', { name: 'Bewerbung abschicken' });
  await change.click(); await expired.waitForFunction(() => location.search.includes('frage=1')); // an empty application never leaves the browser
  for (let index = 1; index <= 6; index += 1) { await expired.locator('#application-answer').fill('Lang genug für diese Frage.'); await main(expired).getByRole('button', { name: /^(Weiter|Antworten prüfen)$/ }).click(); await expired.waitForFunction((n) => location.search.includes(n < 6 ? `frage=${n + 1}` : 'pruefen'), index); }
  await expired.context().clearCookies({ name: 'next-auth.session-token' });
  await change.click(); await main(expired).getByText('Deine Anmeldung ist abgelaufen.').waitFor(); await inspect(expired, 'apply-expired');
  assert.ok(await main(expired).getByRole('button', { name: 'Neu anmelden' }).isVisible());
  await expired.context().close();

  // Closed roles cannot be started, not even by address.
  const all = backend.control.roles;
  backend.control.roles = all.map((role) => ({ ...role, open: role.key === 'designer' }));
  const closed = await open({ user: account() });
  await visit(closed, '/team/apply?rolle=tester&frage=2');
  await main(closed).getByText('Für diese Rolle nehmen wir gerade niemanden auf.').filter({ visible: true }).waitFor();
  assert.equal(await closed.locator('#application-answer').count(), 0); await inspect(closed, 'apply-closed');
  await closed.context().close();
  backend.control.roles = all;

  backend.control.down = true;
  const offline = await open({ user: account(), expectFailures: true });
  await visit(offline, '/team/apply'); await main(offline).getByRole('button', { name: 'Erneut versuchen' }).waitFor(); await inspect(offline, 'apply-offline');
  await visit(offline, '/team?lang=de'); await offline.locator('[data-initials]').first().waitFor();
  assert.equal(await offline.getByText('Und du?').count(), 0, 'no invented roles'); await inspect(offline, 'team-offline');
  await visit(offline, '/team/apply'); await main(offline).getByRole('button', { name: 'Erneut versuchen' }).waitFor();
  backend.control.down = false;
  await main(offline).getByRole('button', { name: 'Erneut versuchen' }).click(); await main(offline).locator('article').first().waitFor();
  await offline.context().close();
}

async function calm() {
  const page = await open({ user: account(), reduced: true });
  for (const address of ['/team?lang=de', '/team/apply']) {
    await visit(page, address); await page.locator('main [data-team-cloudy]').waitFor();
    await page.locator('main button[aria-pressed="false"], main button[aria-expanded="false"]').first().click();
    const moving = await page.evaluate(() => document.getAnimations().filter((a) => a.effect?.target?.closest?.('main[data-page-layout]')).map((a) => `${a.animationName || a.transitionProperty} ${a.effect.target.outerHTML.slice(0, 120)}`));
    assert.ok(moving.length, `${address} moves although the system asks for less`);
  }
  await page.context().close();
  const off = await open({ user: null });
  await off.addInitScript(() => localStorage.setItem('cloudtix.cloudy.guest', JSON.stringify({ enabled: false, intro_version: 1 })));
  await visit(off, '/team?lang=de'); await off.getByText('1.234').first().waitFor();
  assert.equal(await off.locator('[data-team-cloudy]').count(), 0, 'a hidden Cloudy stays hidden');
  await off.context().close();
}

(async () => {
  await new Promise((resolve) => backend.server.listen(0, '127.0.0.1', resolve));
  const keys = Object.fromEntries(['DASHBOARD_API_KEY', 'INTERNAL_ACTOR_SECRET', 'OAUTH_TOKEN_SECRET', 'CUSTOM_BOT_ENCRYPTION_KEY', 'LOUCKUP_SECRET_KEY', 'BACKUP_SIGNING_KEY', 'MAINTENANCE_CONFIRM_SECRET', 'VERIFICATION_OAUTH_SECRET'].map((name) => [name, `${name}-fixture-0123456789-abcdefghijklmnopqrstuvwxyz`]));
  const server = spawn(process.execPath, [path.join(dashboard, 'node_modules/next/dist/bin/next'), 'start', '-p', String(PORT), '-H', '127.0.0.1'], {
    cwd: dashboard, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, ...keys, NEXTAUTH_SECRET: secret, NEXTAUTH_URL: origin, API_BASE_URL: `http://127.0.0.1:${backend.server.address().port}/api/v1`, OWNER_IDS: '', NEXT_TELEMETRY_DISABLED: '1' },
  });
  let log = ''; for (const stream of [server.stdout, server.stderr]) stream.on('data', (chunk) => { log = (log + chunk).slice(-4000); });
  try {
    for (let tries = 0; ; tries += 1) { if (await fetch(origin + '/api/health').then(() => true, () => false)) break; if (tries > 80) throw new Error('Server did not start: ' + log); await new Promise((resolve) => setTimeout(resolve, 250)); }
    browser = await chromium.launch();
    const only = process.env.ONLY, runs = [
      ['team', () => team({ width: 1440 })], ['team', () => team({ width: 1024, language: 'en', theme: 'light' })], ['team', () => team({ width: 768, theme: 'light' })], ['team', () => team({ width: 390, height: 844 })], ['team', () => team({ width: 320, height: 640, language: 'en', theme: 'light' })],
      ['apply', () => apply({ width: 1440 })], ['apply', () => apply({ width: 1024, language: 'en', theme: 'light' })], ['apply', () => apply({ width: 768, theme: 'light' })], ['apply', () => apply({ width: 390, height: 844 })], ['apply', () => apply({ width: 320, height: 640, language: 'en', theme: 'light' })],
      ['status', () => decisions({ width: 1280, theme: 'light' })], ['status', () => decisions({ width: 390, height: 844, language: 'en' })], ['calm', calm],
    ].filter(([name]) => !only || only === name);
    const queue = [...runs], failed = [];
    await Promise.all(Array.from({ length: 4 }, async () => { for (let run; (run = queue.shift());) await run[1]().catch((error) => failed.push(`${run[0]} ${run[1]}: ${error.stack.split('\n').slice(0, 9).join('\n')}`)); }));
    if (!only || only === 'failures') await failures().catch((error) => failed.push(error.stack));
    for (const problem of new Set([...failed, ...problems])) console.error('✗', problem);
    if (failed.length || problems.length) { if (failed.length) console.error(log.slice(-1200)); process.exitCode = 1; } else console.log(`✓ ${runs.length + 1} passes without findings`);
  } finally { await browser?.close(); server.kill(); backend.server.close(); backend.server.closeAllConnections(); }
})();
