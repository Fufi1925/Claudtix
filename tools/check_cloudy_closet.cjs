/**
 * Cloudy's wardrobe page with the real dashboard shell; synthetic account and API.
 * No images unless `--shots <folder>` is passed explicitly.
 */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const dashboard = path.resolve(__dirname, '../dashboard');
const shots = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : null;
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'cloudtix-closet-'));
const uid = '222222222222222222';
const write = (name, text) => { fs.mkdirSync(path.dirname(path.join(work, name)), { recursive: true }); fs.writeFileSync(path.join(work, name), text); };
for (const name of ['node_modules', 'public']) fs.symlinkSync(path.join(dashboard, name), path.join(work, name), 'dir');
write('package.json', JSON.stringify({ private: true, name: 'closet-check' }));
write('next.config.js', `module.exports={devIndicators:false,experimental:{externalDir:true},webpack(c){c.resolve.alias={'@/lib/api':${JSON.stringify(path.join(work, 'fake-api.ts'))},...c.resolve.alias,'@':${JSON.stringify(dashboard)}};return c;}}`);
write('tsconfig.json', JSON.stringify({ compilerOptions: { jsx: 'preserve', module: 'esnext', moduleResolution: 'bundler', esModuleInterop: true, resolveJsonModule: true, target: 'ES2017', paths: { '@/*': [dashboard + '/*'] } } }));
write('tailwind.config.ts', fs.readFileSync(path.join(dashboard, 'tailwind.config.ts'), 'utf8').replace(/"\.\/(pages|components|app)\//g, (_, dir) => `"${dashboard}/${dir}/`));
write('postcss.config.js', `module.exports={plugins:{tailwindcss:{config:${JSON.stringify(path.join(work, 'tailwind.config.ts'))}},[${JSON.stringify(path.join(dashboard, 'postcss/desktop-motion.cjs'))}]:{},[${JSON.stringify(path.join(dashboard, 'postcss/light-theme.cjs'))}]:{}}}`);
const styles = [...fs.readFileSync(path.join(dashboard, 'app/layout.tsx'), 'utf8').matchAll(/import "(@\/components\/cloudy\/[^"]+\.css)"/g)].map(match => `import '${match[1]}';`).join('');
write('app/layout.tsx', `import '@/app/globals.css';import '@/app/theme-palette.css';import '@/components/ui/interaction-motion.css';${styles}import {Providers} from './providers';export default function Layout({children}){return <html lang="de" data-theme="dark" suppressHydrationWarning><body><div id="cloudtix-cloudy-root" data-no-translate/><Providers>{children}</Providers></body></html>}`);
write('app/providers.tsx', `'use client';import {Toaster} from 'sonner';import {SessionProvider} from 'next-auth/react';import {CoinsProvider} from '@/components/coins/coins-provider';import {CoinPanel} from '@/components/coins/coin-panel';import {LanguageProvider} from '@/lib/i18n/LanguageContext';import {CloudyProvider} from '@/components/cloudy/cloudy-provider';
export function Providers({children}){return <SessionProvider session={{user:{id:'${uid}',name:'Alex Beispiel'},hasDiscordToken:true,expires:'2099-01-01'}} refetchOnWindowFocus={false} refetchInterval={0}><LanguageProvider initialLanguage="de"><CoinsProvider><CloudyProvider>{children}<CoinPanel/><Toaster/></CloudyProvider></CoinsProvider></LanguageProvider></SessionProvider>}`);
write('fake-api.ts', `
const w=globalThis as any;w.saved=[];
const read=()=>JSON.parse(sessionStorage.getItem('bot')||'{"skin":"gold","hat":"viking","outfit":"robe","bow":false,"glasses":false,"moustache":true,"balloon":false}');
const known={
 getCloudy:async()=>({enabled:true,movement_ms:80,intro_version:9,intro_step:null,intro_page:null,look_chosen:true,accessories:read()}),
 saveCloudy:async(_id,patch)=>{if(w.failSave)throw Error('offline');w.saved.push(patch);if(patch.accessories)sessionStorage.setItem('bot',JSON.stringify({...read(),...patch.accessories}));return known.getCloudy()},
};
export const api=new Proxy(known,{get(target,key){if(key==='then')return undefined;return async(...args)=>key in target?target[key](...args):{};}});
`);
write('app/[[...route]]/page.tsx', `'use client';
import Layout from '@/app/dashboard/layout';import Page from '@/app/dashboard/cloudy/page';
export default function Check(){return <Layout><Page/></Layout>}
`);
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const errors = [], missing = [];
let server, browser, base, log = '';
async function open(options = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'de-DE', ...options });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => { if (response.url().includes('/cloudy-wardrobe/') && !response.ok()) missing.push(response.url()); });
  await page.route('**/api/**', route => route.fulfill({ json: route.request().url().includes('/api/auth/session') ? { user: { id: uid, name: 'Alex Beispiel' }, hasDiscordToken: true, expires: '2099-01-01' } : route.request().url().includes('/coins/') ? { balance: 40, earned: 40, days_collected: 4, streak: 4, longest_streak: 4, public: false, can_claim: false, last_claim_at: 0, next_claim_at: 0, daily_reward: 10, transactions: [], offers: [] } : { emojis: [] } }));
  await page.goto(base + '/dashboard/cloudy', { timeout: 90000 });
  await page.locator('.cw-doll img[data-slot="skin"]').waitFor();
  await page.waitForFunction(() => [...document.querySelectorAll('.cw-stage img')].every(image => image.complete && image.naturalWidth));
  return page;
}
const box = (page, selector) => page.locator(selector).first().evaluate(node => { const a = node.getBoundingClientRect(), b = document.querySelector('.cw-stage').getBoundingClientRect(); return { left: (a.left - b.left) / b.width, right: (a.right - b.left) / b.width, middle: ((a.left + a.right) / 2 - b.left) / b.width }; });
const layer = (page, slot) => page.locator(`.cw-doll img[data-slot="${slot}"]`);
const shot = async (page, name) => { assert.equal(await page.locator('.cw-stage').evaluate(node => node.scrollLeft + node.scrollTop), 0, name + ': the stage must not scroll'); if (shots) { fs.mkdirSync(shots, { recursive: true }); await page.screenshot({ path: path.join(shots, name + '.png'), fullPage: true }); } };
const part = (page, name) => page.locator('.cw-small').getByRole('button', { name });

(async () => {
  const socket = require('node:net').createServer();
  await new Promise(resolve => socket.listen(0, '127.0.0.1', resolve));
  const port = socket.address().port; await new Promise(resolve => socket.close(resolve));
  server = spawn(process.execPath, [path.join(dashboard, 'node_modules/next/dist/bin/next'), 'dev', work, '--webpack', '-H', '127.0.0.1', '-p', String(port)], { cwd: work, env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stdout.on('data', value => log += value); server.stderr.on('data', value => log += value);
  base = 'http://127.0.0.1:' + port;
  let ready = false;
  for (let i = 0; i < 60 && !ready; i++) { try { ready = (await fetch(base + '/dashboard/cloudy', { signal: AbortSignal.timeout(60000) })).ok; } catch {} if (!ready) await wait(400); }
  assert(ready, log.slice(-2500));
  browser = await chromium.launch(fs.existsSync('/usr/bin/chromium') ? { executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] } : {});

  let page = await open();
  await wait(1300); await shot(page, 'overview');
  // Cloudy stands in the middle and is the only Cloudy on this page.
  const middle = await box(page, '.cw-doll'); assert(Math.abs(middle.middle - .47) < .03, JSON.stringify(middle));
  assert.equal(await page.locator('.cloudy-pet').count(), 0);
  assert.match(await layer(page, 'hat').getAttribute('src'), /hat-viking/);
  assert.equal(await page.locator('#cloudtix-workspace-navigation a[href="/dashboard/cloudy"]').count(), 1);
  // Opening an area moves Cloudy to the left and the wardrobe in.
  await part(page, /Kopf/).click(); await wait(1100);
  const left = await box(page, '.cw-doll'), closet = await box(page, '.cw-large');
  assert(left.middle < .25 && left.left > -.12, JSON.stringify(left)); assert(closet.left > .4 && closet.right < 1, JSON.stringify(closet));
  assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Kopf');
  // The shelf opens where the worn hat is. Trying on does not save.
  assert.match(await page.locator('.cw-item[aria-pressed="true"]').textContent(), /Wikingerhelm/);
  const seen = new Set(); const previous = page.getByRole('button', { name: 'Vorheriges Regal' }), next = page.getByRole('button', { name: 'Nächstes Regal' });
  while (await previous.isEnabled()) await previous.click();
  for (;;) { for (const name of await page.locator('.cw-item').allTextContents()) seen.add(name); if (!await next.isEnabled()) break; await next.click(); }
  assert.equal(seen.size, 21, 'every hat has a place');
  while (await previous.isEnabled()) await previous.click();
  await next.click(); await page.getByRole('button', { name: 'Zauberhut' }).click(); await wait(700); await shot(page, 'hats');
  assert.match(await layer(page, 'hat').getAttribute('src'), /hat-wizard/); assert.equal(await page.evaluate(() => window.saved.length), 0);
  assert.equal(await page.locator('.cw-doll').getAttribute('data-face'), 'happy');
  await page.getByRole('button', { name: 'Zurück', exact: true }).click(); await wait(900);
  assert.match(await layer(page, 'hat').getAttribute('src'), /hat-viking/, 'going back keeps the saved look');
  assert.match(await page.evaluate(() => document.activeElement.textContent), /^Kopf/);
  // Choices of several areas are saved together.
  await part(page, /Körper/).click(); await wait(500);
  while (await previous.isEnabled()) await previous.click();
  await next.click(); await next.click(); await page.getByRole('button', { name: 'Dino-Kostüm' }).click(); await wait(900); await shot(page, 'outfits');
  await page.getByRole('button', { name: 'Farben', exact: true }).click(); await wait(600); await shot(page, 'colours');
  while (await previous.isEnabled()) await previous.click();
  await page.getByRole('button', { name: 'Minze' }).click();
  await page.locator('.cw-inside > .cw-parts').getByRole('button', { name: 'Extras' }).click(); await page.getByRole('button', { name: 'Luftballon' }).click(); await wait(900); await shot(page, 'extras');
  assert.equal(await page.locator('.cw-item[aria-pressed="true"]').count(), 2, 'extras combine');
  await page.getByRole('button', { name: 'Anziehen' }).click(); await wait(1200);
  assert.deepEqual(await page.evaluate(() => window.saved.at(-1).accessories), { skin: 'mint', hat: 'viking', outfit: 'dino', bow: false, glasses: false, moustache: true, balloon: true });
  await page.reload(); await layer(page, 'outfit').waitFor(); assert.match(await layer(page, 'outfit').getAttribute('src'), /outfit-dino/);
  // Escape closes, a failed save keeps the look on this device.
  await part(page, /Extras/).click(); await wait(200); await page.keyboard.press('Escape'); await wait(300);
  assert.equal(await page.locator('.cw-stage').getAttribute('data-open'), 'false');
  await page.evaluate(() => { window.failSave = true; }); const before = await layer(page, 'hat').getAttribute('src');
  await page.getByRole('button', { name: 'Zufälliger Look' }).click(); await wait(500);
  assert.notEqual(await layer(page, 'hat').getAttribute('src'), before);
  await page.getByText('Dein Look ist hier gespeichert', { exact: false }).waitFor();
  await page.context().close();

  for (const width of [320, 390, 768, 1024]) {
    page = await open({ viewport: { width, height: 844 }, hasTouch: width < 800, isMobile: width < 800 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}px scrolls sideways`);
    await wait(700); await shot(page, `w${width}`);
    await part(page, /Kopf/).click(); await wait(1000); await shot(page, `w${width}-open`);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}px open scrolls sideways`);
    const small = await page.locator('.cw-stage button').evaluateAll(nodes => nodes.filter(node => node.offsetParent && !node.closest('[inert]')).filter(node => { const box = node.getBoundingClientRect(); return box.height < 43.5 || box.width < 43.5; }).map(node => node.textContent));
    assert.deepEqual(small, [], `${width}px: small targets`);
    await page.context().close();
  }
  assert.deepEqual(missing, []); assert.deepEqual(errors, []);
  console.log('Wardrobe: places, every shelf, trying on, saving, keyboard, failed save and widths passed.');
})().catch(error => { console.error(error); console.error(log.slice(-900)); process.exitCode = 1; }).finally(async () => {
  await browser?.close(); server?.kill(); await wait(300); fs.rmSync(work, { recursive: true, force: true });
});
