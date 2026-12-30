/**
 * Server list with the real dashboard shell, Cloudy scene and coin card; synthetic
 * account and API. No images unless `--shots <folder>` is passed explicitly.
 */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const dashboard = path.resolve(__dirname, '../dashboard');
const shots = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : null;
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'cloudtix-server-home-'));
const uid = '222222222222222222', id = n => String(n).repeat(18);
const write = (name, text) => { fs.mkdirSync(path.dirname(path.join(work, name)), { recursive: true }); fs.writeFileSync(path.join(work, name), text); };
for (const name of ['node_modules', 'public']) fs.symlinkSync(path.join(dashboard, name), path.join(work, name), 'dir');
write('package.json', JSON.stringify({ private: true, name: 'server-home-check' }));
write('next.config.js', `module.exports={devIndicators:false,experimental:{externalDir:true},webpack(c){c.resolve.alias={'@/lib/api':${JSON.stringify(path.join(work, 'fake-api.ts'))},...c.resolve.alias,'@':${JSON.stringify(dashboard)}};return c;}}`);
write('tsconfig.json', JSON.stringify({ compilerOptions: { jsx: 'preserve', module: 'esnext', moduleResolution: 'bundler', esModuleInterop: true, resolveJsonModule: true, target: 'ES2017', paths: { '@/*': [dashboard + '/*'] } } }));
write('tailwind.config.ts', fs.readFileSync(path.join(dashboard, 'tailwind.config.ts'), 'utf8').replace(/"\.\/(pages|components|app)\//g, (_, dir) => `"${dashboard}/${dir}/`));
write('postcss.config.js', `module.exports={plugins:{tailwindcss:{config:${JSON.stringify(path.join(work, 'tailwind.config.ts'))}},[${JSON.stringify(path.join(dashboard, 'postcss/desktop-motion.cjs'))}]:{},[${JSON.stringify(path.join(dashboard, 'postcss/light-theme.cjs'))}]:{}}}`);
const styles = [...fs.readFileSync(path.join(dashboard, 'app/layout.tsx'), 'utf8').matchAll(/import "(@\/components\/cloudy\/[^"]+\.css)"/g)].map(match => `import '${match[1]}';`).join('');
write('app/layout.tsx', `import '@/app/globals.css';import '@/app/theme-palette.css';import '@/components/ui/interaction-motion.css';${styles}import {Providers} from './providers';export default function Layout({children}){return <html lang="de" data-theme="dark" suppressHydrationWarning><body><div id="cloudtix-cloudy-root" data-no-translate/><Providers>{children}</Providers></body></html>}`);
write('app/providers.tsx', `'use client';import {SessionProvider} from 'next-auth/react';import {CoinsProvider} from '@/components/coins/coins-provider';import {CoinPanel} from '@/components/coins/coin-panel';import {LanguageProvider} from '@/lib/i18n/LanguageContext';import {CloudyProvider} from '@/components/cloudy/cloudy-provider';
export function Providers({children}){return <SessionProvider session={{user:{id:'${uid}',name:'Alex Beispiel'},hasDiscordToken:true,expires:'2099-01-01'}} refetchOnWindowFocus={false} refetchInterval={0}><LanguageProvider initialLanguage="de"><CoinsProvider><CloudyProvider>{children}<CoinPanel/></CloudyProvider></CoinsProvider></LanguageProvider></SessionProvider>}`);
write('fake-api.ts', `
const members=[400,402,null,405,411,409,414,418,417,420,423,426,425,428];
const known={
 getGuildHistory:()=>{if(new URLSearchParams(location.search).has('nohistory'))throw Error('offline');return {members}},
 getCloudy:()=>({enabled:!new URLSearchParams(location.search).has('nocloudy'),movement_ms:80,intro_version:9,intro_step:null,intro_page:null,look_chosen:true,accessories:{skin:'gold',hat:'viking',outfit:'robe',bow:false,glasses:false,moustache:true,balloon:false}}),
 saveCloudy:()=>known.getCloudy(),
};
export const api=new Proxy(known,{get(target,key){if(key==='then')return undefined;return async(...args)=>key in target?target[key](...args):{};}});
`);
write('app/[[...route]]/page.tsx', `'use client';
import Layout from '@/app/dashboard/layout';import {ServerHomeHeader} from '@/components/dashboard/server-home';import {GuildGrid} from '@/components/dashboard/guild-grid';
const g=(id,name,memberCount,more={})=>({id,name,memberCount,icon:'https://cdn.discordapp.com/icons/'+id+'/a.png',owner:true,hasBot:true,...more});
const connected=[g('${id(1)}','Testgemeinschaft Nord',428,{premium:true}),g('${id(2)}','Ein sehr langer Servername, der über mehrere Zeilen laufen muss',90,{banner:'abcdef0123456789abcdef0123456789'}),g('${id(3)}','Dritter Server',30,{icon:null}),g('${id(4)}','Freigegebener Server',20,{delegated:true})];
const missing=[g('${id(5)}','Ohne CloudTIX',76,{hasBot:false})];
export default function Page(){return <Layout><div className="sh-home"><ServerHomeHeader inviteUrl="https://discord.com/oauth2/authorize?client_id=1" name="Alex Beispiel" connected={4}/><GuildGrid connected={connected} missing={missing} userId="${uid}" inviteUrl="https://discord.com/oauth2/authorize?client_id=1"/></div></Layout>}
`);

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const errors = [];
let server, browser, base, log = '';
const picture = hue => `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"><rect width="128" height="128" fill="hsl(${hue} 80% 45%)"/><circle cx="90" cy="38" r="40" fill="hsl(${hue + 60} 80% 60%)"/></svg>`;
async function open({ hour = 14, query = '', wallet = {}, ...options } = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'de-DE', ...options });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  const date = new Date(); date.setHours(hour, 5, 0, 0);
  await page.clock.setFixedTime(date);
  const now = Math.floor(date / 1000);
  let state = { balance: 3095950, earned: 60, days_collected: 6, streak: 6, longest_streak: 6, public: false, can_claim: true, last_claim_at: now - 90000, claimed_today: false, next_claim_at: now - 3600, daily_reward: 10, transactions: [], offers: [], ...wallet };
  page.claims = 0;
  await page.route('**/api/**', route => {
    const url = route.request().url();
    if (url.includes('/api/auth/session')) return route.fulfill({ json: { user: { id: uid, name: 'Alex Beispiel' }, hasDiscordToken: true, expires: '2099-01-01' } });
    if (url.endsWith('/coins/claim')) {
      page.claims++;
      state = { ...state, balance: state.balance + 10, streak: state.streak + 1, can_claim: false, last_claim_at: now, next_claim_at: now + 86400 };
      return route.fulfill({ json: { ...state, awarded: true } });
    }
    if (url.includes('/coins/')) return route.fulfill({ json: state });
    return route.fulfill({ json: { emojis: [] } });
  });
  await page.route('https://cdn.discordapp.com/**', route => route.fulfill({ contentType: 'image/svg+xml', body: picture(Number(route.request().url().match(/\/(\d)\d{17}\//)?.[1] || 1) * 67) }));
  await page.goto(`${base}/dashboard/guilds?${query}`, { timeout: 90000 });
  await page.locator('.ct-server-tile').first().waitFor();
  await page.locator('.sh-photo').waitFor();
  return page;
}
const seated = page => page.waitForSelector('.cloudy-pet[data-seated]', { timeout: 9000 });
const fits = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const shot = async (page, name, fullPage = true) => { if (shots) { fs.mkdirSync(shots, { recursive: true }); await page.screenshot({ path: path.join(shots, name + '.png'), fullPage }); } };

(async () => {
  const socket = require('node:net').createServer();
  await new Promise(resolve => socket.listen(0, '127.0.0.1', resolve));
  const port = socket.address().port; await new Promise(resolve => socket.close(resolve));
  server = spawn(process.execPath, [path.join(dashboard, 'node_modules/next/dist/bin/next'), 'dev', work, '--webpack', '-H', '127.0.0.1', '-p', String(port)], { cwd: work, env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stdout.on('data', value => log += value); server.stderr.on('data', value => log += value);
  base = 'http://127.0.0.1:' + port;
  let ready = false;
  for (let i = 0; i < 60 && !ready; i++) { try { ready = (await fetch(base + '/dashboard/guilds', { signal: AbortSignal.timeout(60000) })).ok; } catch {} if (!ready) await wait(400); }
  assert(ready, log.slice(-2500));
  browser = await chromium.launch(fs.existsSync('/usr/bin/chromium') ? { executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] } : {});

  // Every time of day has its own photograph and greeting.
  const times = [[5, 'morning', 'Guten Morgen, Alex Beispiel'], [11, 'day', 'Guten Tag, Alex Beispiel'], [17, 'evening', 'Guten Abend, Alex Beispiel'], [22, 'night', 'Noch wach, Alex Beispiel?'], [4, 'night', 'Noch wach, Alex Beispiel?']];
  await Promise.all(times.map(async ([hour, phase, title]) => {
    const page = await open({ hour });
    assert.equal(await page.locator('#dashboard-tab-title').textContent(), title);
    assert.match(await page.locator('.sh-photo').getAttribute('src'), new RegExp(`/${phase}\\.webp$`));
    await page.waitForFunction(() => document.querySelector('.sh-photo').naturalWidth === 2256);
    await seated(page); await wait(900);
    const pet = await page.evaluate(() => {
      const box = document.querySelector('.cloudy-pet .cloudy-body').getBoundingClientRect(), hero = document.querySelector('.sh-hero').getBoundingClientRect(), say = document.querySelector('.sh-say').getBoundingClientRect();
      return { inside: box.left > hero.left && box.right < hero.right && box.top > hero.top && box.bottom < hero.bottom, width: box.width, gap: box.left - say.right, said: getComputedStyle(document.querySelector('.sh-say')).opacity, cap: !!document.querySelector('.cloudy-pet .cloudy-face'), asleep: document.querySelector('.cloudy-pet').hasAttribute('data-asleep') };
    });
    assert(pet.inside, `${phase}: Cloudy stays inside the banner ${JSON.stringify(pet)}`);
    assert(pet.width > 150, JSON.stringify(pet));
    if (phase !== 'night') assert.equal(pet.asleep, false);
    const covered = await page.evaluate(() => { const a = document.querySelector('.sh-curve').getBoundingClientRect(), b = document.querySelector('.sh-favorite h2').getBoundingClientRect(); return a.bottom > b.top; });
    assert.equal(covered, false, 'the curve stays above the name');
    await shot(page, `${phase}-${hour}`);
    await page.context().close();
  }));

  let page = await open();
  // Cloudy keeps his seat instead of wandering over the cards.
  await seated(page); await wait(5000);
  assert.equal(await page.locator('.cloudy-pet[data-seated]').count(), 1, 'still seated');
  // Largest server first, a choice replaces it and survives a reload.
  assert.equal(await page.locator('.sh-favorite h2').textContent(), 'Testgemeinschaft Nord');
  assert.match(await page.locator('.sh-favorite p').textContent(), /428 Mitglieder · \+28 in 13 Tagen/);
  assert.equal((await page.locator('.sh-curve path').getAttribute('d')).match(/M/g).length, 2, 'a missing day stays a gap');
  assert.equal(await page.locator('.ct-server-tile').count(), 4);
  await page.getByRole('button', { name: 'Dritter Server als Lieblingsserver' }).click();
  assert.equal(await page.locator('.sh-favorite h2').textContent(), 'Dritter Server');
  await page.reload(); await page.locator('.sh-badge[aria-pressed="true"]').waitFor();
  assert.equal(await page.locator('.sh-favorite h2').textContent(), 'Dritter Server');
  assert.equal(await page.evaluate(() => localStorage.getItem('cloudtix.workspace.favorite-server.222222222222222222')), id(3));
  await page.locator('.sh-badge').click();
  assert.equal(await page.locator('.sh-favorite h2').textContent(), 'Testgemeinschaft Nord');
  // Granted access may cover single modules only, so no shortcuts are promised.
  await page.getByRole('button', { name: 'Freigegebener Server als Lieblingsserver' }).click();
  assert.equal(await page.locator('.sh-links a').count(), 1);
  await page.locator('.sh-badge').click();
  // Search still finds the featured server.
  const search = page.getByRole('textbox', { name: 'Server nach Name oder ID suchen' });
  await search.fill('Nord'); assert.equal(await page.locator('.ct-server-tile').count(), 1);
  assert.equal(await search.evaluate(node => getComputedStyle(node).backgroundColor), 'rgba(0, 0, 0, 0)');
  await search.press('Escape');
  await page.getByRole('button', { name: 'Verfügbar', exact: true }).click(); assert.equal(await page.locator('.ct-server-tile').count(), 1);
  await page.getByRole('button', { name: 'Alle', exact: true }).click();
  // Coins are collected here, once, and only an award lets them fly.
  assert.equal(await page.locator('.sh-coins li[data-state="done"]').count(), 6);
  assert.equal(await page.locator('.sh-burst').count(), 0);
  await page.getByRole('button', { name: '10 Coins abholen' }).click();
  await page.locator('.sh-burst').waitFor({ state: 'attached' }); await wait(330); await shot(page, 'coins', false);
  assert.equal(page.claims, 1);
  assert.equal(await page.locator('.sh-coins strong').textContent(), '3.095.960');
  assert.equal(await page.locator('.sh-coins li[data-state="done"]').count(), 7);
  assert(await page.getByRole('button', { name: 'Heute abgeholt' }).isDisabled());
  assert.match(await page.locator('.sh-coins p').textContent(), /7 Tage in Folge\. Weiter geht es in 24 Std\./);
  await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; }); await wait(300); await shot(page, 'light');
  for (const selector of ['.sh-hero h1', '.sh-favorite h2', '.ct-server-tile h3']) assert.match(await page.locator(selector).first().evaluate(node => getComputedStyle(node).color), /^rgb\(255, 255, 255\)|^rgb\(237, 237, 237\)/, selector);
  const small = await page.locator('.sh-home :is(button,a)').evaluateAll(nodes => nodes.filter(node => node.getBoundingClientRect().height < 43.5).map(node => node.outerHTML.slice(0, 90)));
  assert.deepEqual(small, []);
  await page.context().close();

  // Missing history, a broken streak and a hidden Cloudy leave a complete page.
  page = await open({ query: 'nohistory&nocloudy', wallet: { streak: 0 } });
  assert.equal(await page.locator('.sh-curve path').count(), 0);
  assert.match(await page.locator('.sh-coins p').textContent(), /Starte heute deine Serie/);
  await wait(1500); assert.equal(await page.locator('.cloudy-pet').count(), 0);
  assert.equal(await page.locator('.sh-say').evaluate(node => getComputedStyle(node).opacity), '0');
  await page.context().close();

  for (const width of [320, 390, 768, 1024]) {
    page = await open({ hour: 18, viewport: { width, height: 844 }, hasTouch: width < 800, isMobile: width < 800 });
    assert(await fits(page), `${width}px scrolls sideways`);
    await wait(1800);
    const overlap = await page.evaluate(() => {
      const body = document.querySelector('.cloudy-pet .cloudy-body')?.getBoundingClientRect(); if (!body || !document.querySelector('.cloudy-pet[data-seated]')) return [];
      return [...document.querySelectorAll('.sh-hero :is(h1,p,a)')].filter(node => { const range = document.createRange(); range.selectNodeContents(node); return [...(node.tagName === 'A' ? [node.getBoundingClientRect()] : range.getClientRects())].some(box => box.left < body.right && box.right > body.left && box.top < body.bottom && box.bottom > body.top); }).map(node => node.tagName);
    });
    assert.deepEqual(overlap, [], `${width}px: Cloudy covers text`);
    console.log(width, 'seated', await page.locator('.cloudy-pet[data-seated]').count());
    await shot(page, `w${width}`);
    await page.context().close();
  }
  assert.deepEqual(errors, []);
  console.log('Server list: times of day, Cloudy seat, favourite, coins, search and widths passed.');
})().catch(error => { console.error(error); console.error(log.slice(-1200)); process.exitCode = 1; }).finally(async () => {
  await browser?.close(); server?.kill(); await wait(300); fs.rmSync(work, { recursive: true, force: true });
});
