/** Animations run on every device, also when the system asks for reduced motion.
 *    (cd dashboard && npm run build) && node tools/check_motion.cjs
 *  The honeypot pages are the one exception and follow the device.
 *  Scans every built stylesheet and compares public pages with and without the system setting. */
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const dashboard = path.resolve(__dirname, '../dashboard'), { teamBackend } = require(path.join(dashboard, 'tests/fixtures/team-backend.cjs'));
const PORT = 3139, origin = `http://127.0.0.1:${PORT}`, backend = teamBackend(), problems = [];
const PAGES = ['/', '/team', '/premium', '/docs', '/commands', '/status', '/legal', '/cookies', '/imprint', '/auth/login', '/homepage-glas', '/newhomepage.back', '/neue-homepage', '/new-homepage-2027'];
const DEVICES = { phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, tablet: { viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true }, desktop: { viewport: { width: 1440, height: 900 } } };

const css = path.join(dashboard, '.next/static'), sheets = fs.readdirSync(css, { recursive: true }).filter((file) => file.endsWith('.css'));
assert.ok(sheets.length, 'build first');
const own = /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{(?:[^{}]*(?:ct-hp-|ct-honeypot|honeypot-stats)[^{}]*\{[^{}]*\})+\}/g;
for (const file of sheets) if (/prefers-reduced-motion/.test(fs.readFileSync(path.join(css, file), 'utf8').replace(own, ''))) problems.push(`stylesheet ${file} still asks for the system setting`);

/** What may move: names of running styles, not their momentary state. */
const collect = () => {
  const animations = new Set(), elements = [...document.querySelectorAll('body *')]; let transitions = 0;
  for (const element of elements) { const style = getComputedStyle(element); if (style.animationName !== 'none' && parseFloat(style.animationDuration) > .001) animations.add(style.animationName); if (/[1-9]/.test(style.transitionDuration)) transitions++; }
  return { animations: [...animations].sort(), transitions: transitions / elements.length };
};
async function look(browser, device, page, reducedMotion) {
  const context = await browser.newContext({ ...DEVICES[device], reducedMotion }), tab = await context.newPage();
  tab.on('pageerror', (error) => problems.push(`${device} ${page}: ${error.message.slice(0, 200)}`));
  await tab.route('**/*', (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await tab.goto(origin + page, { waitUntil: 'load' }); await tab.waitForTimeout(900);
  assert.equal(await tab.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), reducedMotion === 'reduce');
  const result = await tab.evaluate(collect); await context.close(); return result;
}
(async () => {
  let browser, server;
  try {
    await new Promise((resolve) => backend.server.listen(0, '127.0.0.1', resolve));
    const keys = Object.fromEntries(['NEXTAUTH_SECRET', 'DASHBOARD_API_KEY', 'INTERNAL_ACTOR_SECRET', 'OAUTH_TOKEN_SECRET', 'CUSTOM_BOT_ENCRYPTION_KEY', 'LOUCKUP_SECRET_KEY', 'BACKUP_SIGNING_KEY', 'MAINTENANCE_CONFIRM_SECRET', 'VERIFICATION_OAUTH_SECRET'].map((name) => [name, `${name}-fixture-0123456789-abcdefghijklmnopqrstuvwxyz`]));
    server = spawn(process.execPath, [path.join(dashboard, 'node_modules/next/dist/bin/next'), 'start', '-p', String(PORT), '-H', '127.0.0.1'], { cwd: dashboard, stdio: 'ignore', env: { ...process.env, ...keys, NEXTAUTH_URL: origin, API_BASE_URL: `http://127.0.0.1:${backend.server.address().port}/api/v1`, NEXT_TELEMETRY_DISABLED: '1' } });
    for (let tries = 0; !(await fetch(origin + '/api/health').then(() => true, () => false)); tries++) { assert.ok(tries < 80, 'server did not start'); await new Promise((resolve) => setTimeout(resolve, 250)); }
    browser = await chromium.launch();
    const queue = Object.keys(DEVICES).flatMap((device) => PAGES.map((page) => [device, page])), total = queue.length; let moving = 0;
    await Promise.all(Array.from({ length: 4 }, async () => { for (let job; (job = queue.shift());) {
      const [device, page] = job;
      try {
        const full = await look(browser, device, page, 'no-preference'), less = await look(browser, device, page, 'reduce');
        const missing = full.animations.filter((name) => !less.animations.includes(name));
        if (missing.length || less.transitions < full.transitions * .9) problems.push(`${device} ${page}: missing ${missing.join(', ') || 'transitions'}`);
        moving += less.animations.length;
      } catch (error) { problems.push(`${device} ${page}: ${error.message.slice(0, 200)}`); }
    } }));
    if (!moving) problems.push('nothing moves at all');
    for (const problem of new Set(problems)) console.error('✗', problem);
    if (problems.length) process.exitCode = 1; else console.log(`✓ ${sheets.length} stylesheets, ${total} page views: same animations with and without the system setting (${moving} running styles)`);
  } finally { await browser?.close(); server?.kill(); backend.server.close(); backend.server.closeAllConnections(); }
})();
