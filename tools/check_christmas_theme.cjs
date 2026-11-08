/** Functional browser check of the real seasonal components. Synthetic sessions/APIs; no images. */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..'), dashboard = path.join(root, 'dashboard');
const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'cloudtix-christmas-'));
const output = process.argv[2] || path.join(fixture, 'proof.json');
fs.mkdirSync(path.join(fixture, 'app/[[...route]]'), { recursive: true });
for (const name of ['node_modules', 'public']) fs.symlinkSync(path.join(dashboard, name), path.join(fixture, name), 'dir');
fs.writeFileSync(path.join(fixture, 'package.json'), JSON.stringify({ name: 'christmas-functional-check', private: true }));
fs.writeFileSync(path.join(fixture, 'next.config.js'), `module.exports={devIndicators:false,experimental:{externalDir:true},webpack(c){c.resolve.alias['@']=${JSON.stringify(dashboard)};return c;}}`);
fs.writeFileSync(path.join(fixture, 'tsconfig.json'), JSON.stringify({ compilerOptions: { jsx: 'preserve', module: 'esnext', moduleResolution: 'bundler', esModuleInterop: true, resolveJsonModule: true, target: 'ES2017', paths: { '@/*': [dashboard + '/*'] } } }));
fs.writeFileSync(path.join(fixture, 'tailwind.config.ts'), fs.readFileSync(path.join(dashboard, 'tailwind.config.ts'), 'utf8').replace(/"\.\/(pages|components|app)\//g, (_, dir) => `"${dashboard}/${dir}/`));
fs.writeFileSync(path.join(fixture, 'postcss.config.js'), `module.exports={plugins:{tailwindcss:{config:${JSON.stringify(path.join(fixture, 'tailwind.config.ts'))}},[${JSON.stringify(path.join(dashboard, 'postcss/desktop-motion.cjs'))}]:{},[${JSON.stringify(path.join(dashboard, 'postcss/light-theme.cjs'))}]:{}}}`);
fs.writeFileSync(path.join(fixture, 'app/layout.tsx'), `import '@/app/globals.css';import '@/app/theme-palette.css';import '@/components/dashboard/admin-workspace.css';import '@/components/dashboard/workspace.css';import '@/components/dashboard/admin-accent.css';import '@/components/dashboard/admin-palette.css';import '@/components/dashboard/monochrome-workspace.css';import '@/components/cloudy/cloudy.css';import '@/components/season/christmas.css';import './fixture.css';import {Providers} from './providers';export default function Layout({children}){return <html data-theme="dark" data-admin-accent="white"><body><Providers>{children}</Providers></body></html>}`);
fs.writeFileSync(path.join(fixture, 'app/fixture.css'), `body{margin:0}.fixture-toolbar{position:relative;z-index:90;display:flex;flex-wrap:wrap;gap:16px;padding:18px;background:#111}.fixture-toolbar button,.fixture-toolbar a{font-size:12px;padding:8px;color:#eee;border:1px solid #555;border-radius:8px}.fixture-main{max-width:1160px;margin:auto;padding:24px;min-height:1300px}.fixture-settings{margin-top:20px;border:1px solid #555;border-radius:20px}.fixture-weather{position:relative;padding-top:190px}.fixture-cloudy{position:absolute;display:block;top:10px;left:45%;width:180px;height:135px}.fixture-cloudy svg{width:100%;height:100%}.fixture-counter{margin:24px 0;min-height:44px}.fixture-card{min-height:180px;padding:32px;margin-top:24px}`);
fs.writeFileSync(path.join(fixture, 'app/providers.tsx'), `'use client';import {useState} from 'react';import Link from 'next/link';import {SessionProvider} from 'next-auth/react';import {WebsiteSeasonProvider} from '@/components/season/website-season-provider';import {LanguageProvider} from '@/lib/i18n/LanguageContext';export function Providers({children}){const [owner,setOwner]=useState('900000000000000001');return <><div className="fixture-toolbar" data-no-translate><Link href="/settings">Settings</Link><Link href="/">Homepage</Link><Link href="/docs">Docs</Link><Link href="/dashboard/user">User dashboard</Link><Link href="/dashboard/admin">Admin dashboard</Link><Link href="/dashboard/mono">Mono dashboard</Link><button onClick={()=>setOwner('900000000000000001')}>Account A</button><button onClick={()=>setOwner('900000000000000002')}>Account B</button><button onClick={()=>setOwner('')}>Log out</button></div><SessionProvider key={owner||'guest'} session={owner?{user:{id:owner,name:'Synthetic account'},expires:'2099-01-01'}:null} refetchOnWindowFocus={false} refetchInterval={0}><WebsiteSeasonProvider><LanguageProvider initialLanguage="de">{children}</LanguageProvider></WebsiteSeasonProvider></SessionProvider></>}`);
fs.writeFileSync(path.join(fixture, 'app/[[...route]]/page.tsx'), `'use client';import {useState} from 'react';import {usePathname} from 'next/navigation';import {WebsiteSeasonSettings} from '@/components/season/website-season-settings';import {NewHomepage} from '@/components/home/new-homepage';import Docs from '@/app/docs/page';import {PublicWebsiteSurface} from '@/components/public-website-surface';import {Card,CardTitle} from '@/components/ui/card';import {CloudyFace} from '@/components/cloudy/cloudy-face';export default function Page(){const route=usePathname(),[count,setCount]=useState(0);if(route==='/settings')return <main className="fixture-main"><h1>Preferences</h1><div className="fixture-settings"><WebsiteSeasonSettings/></div></main>;if(!route.startsWith('/dashboard'))return <PublicWebsiteSurface>{route==='/docs'?<Docs/>:<NewHomepage/>}</PublicWebsiteSurface>;return <div className={route.endsWith('mono')?'mono-workspace':route.endsWith('admin')?'cloudtix-admin-shell':'cloudtix-workspace-shell'} data-mono-dashboard={route.endsWith('mono')?'1558791919444697191':undefined} data-theme-fixed={route.endsWith('mono')?'monochrome':undefined}><main className="fixture-main"><h1>Server dashboard</h1><div className="fixture-weather"><span className="fixture-cloudy cloudy-body" data-snow-cloudy=""><CloudyFace/></span><Card className="fixture-card"><CardTitle>Snow landing card</CardTitle><p>All controls stay usable.</p><button className="fixture-counter" onClick={()=>setCount(value=>value+1)}>Counter {count}</button></Card><Card className="fixture-card"><CardTitle>Second card</CardTitle><p>Quiet accumulation.</p></Card></div></main></div>}`);

let browser, server, log = '';
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
(async () => {
  const socket = require('node:net').createServer();
  await new Promise(resolve => socket.listen(0, '127.0.0.1', resolve));
  const port = socket.address().port; await new Promise(resolve => socket.close(resolve));
  server = spawn(process.execPath, [path.join(dashboard, 'node_modules/next/dist/bin/next'), 'dev', fixture, '--webpack', '-H', '127.0.0.1', '-p', String(port)], { cwd: fixture, env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stdout.on('data', data => log += data); server.stderr.on('data', data => log += data);
  const base = `http://127.0.0.1:${port}`;
  let ready = false;
  for (let i = 0; i < 120; i++) { try { if ((await fetch(base + '/settings', { signal: AbortSignal.timeout(1500) })).ok) { ready = true; break; } } catch {} await delay(500); }
  if (!ready) throw Error(log.slice(-3000));
  browser = await chromium.launch({ headless: true, executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, hasTouch: true });
  const errors = [], checks = [];
  page.on('pageerror', error => { errors.push(error.message); console.error(error.stack); });
  let activeOwner = '900000000000000001';
  await page.route('**/api/**', route => route.fulfill({ json: route.request().url().includes('/api/auth/session') ? (activeOwner ? {user:{id:activeOwner,name:'Synthetic account'},expires:'2099-01-01'} : null) : { guilds: 130, users: 7975, modules: 70, commands: 307, countries: [] } }));
  await page.goto(base + '/settings');
  const normal = page.locator('[data-season-option="normal"]'), christmas = page.locator('[data-season-option="christmas"]');
  await normal.waitFor(); assert.equal(await normal.getAttribute('aria-pressed'), 'true'); assert.equal(await page.locator('[data-snowfall]').count(), 0);
  await page.waitForFunction(() => document.documentElement.dataset.websiteSeason === 'normal' && document.querySelector('[data-season-option="christmas"]')?.disabled === false);
  await christmas.focus(); await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.documentElement.dataset.websiteSeason === 'christmas');
  await page.locator('[data-snowfall][data-snow-running="true"]').waitFor();
  assert.equal(await page.locator('[data-snowfall]').evaluate(el => getComputedStyle(el).pointerEvents), 'none');
  assert.equal(await page.locator('[data-snowfall]').getAttribute('aria-hidden'), 'true');
  await page.reload(); await page.locator('[data-season-option="christmas"][aria-pressed="true"]').waitFor();
  console.log('Season selection and reload passed'); checks.push({ normal_default: true, keyboard_selection: true, persisted_after_reload: true, decorative_pointer_free_canvas: true });

  activeOwner = '900000000000000002'; await page.getByRole('button', { name: 'Account B', exact: true }).click();
  await page.locator('[data-season-option="normal"][aria-pressed="true"]').waitFor();
  activeOwner = '900000000000000001'; await page.getByRole('button', { name: 'Account A', exact: true }).click();
  await page.locator('[data-season-option="christmas"][aria-pressed="true"]').waitFor();
  activeOwner = null; await page.getByRole('button', { name: 'Log out', exact: true }).click();
  await page.waitForFunction(() => document.documentElement.dataset.websiteSeason === 'normal');
  assert.equal(await page.locator('[data-snowfall]').count(), 0);
  activeOwner = '900000000000000001'; await page.getByRole('button', { name: 'Account A', exact: true }).click();
  await page.locator('[data-season-option="christmas"][aria-pressed="true"]').waitFor();
  console.log('Account isolation passed'); checks.push({ account_isolation: true, logout_restores_normal: true });

  for (const theme of ['dark', 'light']) {
    await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
    for (const href of ['Homepage', 'Docs', 'User dashboard', 'Admin dashboard', 'Mono dashboard']) {
      await page.getByRole('link', { name: href, exact: true }).click();
      await page.locator('h1').first().waitFor();
      assert.equal(await page.locator('html').getAttribute('data-website-season'), 'christmas');
      if(href==='Homepage') assert.equal(await page.locator('[data-new-homepage]').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(8, 23, 19)');
      if(href.endsWith('dashboard')) {const expected=theme==='light'&&href!=='Mono dashboard'?'rgb(250, 255, 251)':'rgb(16, 35, 30)';assert.equal(await page.locator('[data-snow-surface]').first().evaluate(el=>getComputedStyle(el).backgroundColor),expected,href+' '+theme);}
      await page.getByRole('link', { name: 'Settings', exact: true }).click();
      await page.locator('[data-season-option="christmas"]').waitFor();
    }
    console.log('Website and dashboard styles: '+theme); checks.push({ theme, public_and_all_dashboard_shells: true });
  }
  await page.goto(base + '/settings?lang=en');
  await page.getByRole('heading', { name: 'Website design', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Pause snowfall', exact: true }).click();
  await page.locator('[data-snowfall][data-snow-running="false"]').waitFor();
  await page.reload(); await page.getByRole('button', { name: 'Resume snowfall', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Resume snowfall', exact: true }).click();
  await page.locator('[data-snowfall][data-snow-running="true"]').waitFor();
  checks.push({ english_and_german: true, pause_persists: true, resumes: true });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator('[data-snowfall][data-snow-running="false"]').waitFor();
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.locator('[data-snowfall][data-snow-running="true"]').waitFor();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  checks.push({ narrow_layout: true, reduced_motion_on_mobile: true, existing_desktop_motion_policy: true });

  await page.getByRole('link', { name: 'User dashboard', exact: true }).click();
  await page.getByRole('button', { name: 'Counter 0', exact: true }).click();
  await page.getByRole('button', { name: 'Counter 1', exact: true }).waitFor();
  await page.evaluate(() => {
    window.seasonTestShakes = 0;
    new MutationObserver(events => { for (const event of events) if (event.attributeName === 'data-snow-shaking' && event.target.getAttribute('data-snow-shaking') === 'true') window.seasonTestShakes++; }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['data-snow-shaking'] });
  });
  console.log('Starting accelerated snowfall'); await page.clock.install();
  await page.clock.runFor(240000);
  const pile = await page.locator('.fixture-card').first().evaluate(element => {
    const rect = element.getBoundingClientRect(), canvas = document.querySelector('[data-snowfall]');
    const scale = canvas.width / innerWidth, context = canvas.getContext('2d');
    const bytes = context.getImageData(Math.round((rect.left + 30) * scale), Math.round((rect.top - 8) * scale), Math.floor((rect.width - 60) * scale), Math.ceil(9 * scale)).data;
    let ink = 0; for (let i = 3; i < bytes.length; i += 4) if (bytes[i] > 0) ink++;
    return ink;
  });
  assert(pile > 20, `real falling flakes must leave a visible pile: ${pile}`);
  assert(await page.evaluate(() => window.seasonTestShakes > 0), 'Cloudy must shake after landed snow');
  await page.getByRole('button', { name: 'Counter 1', exact: true }).click();
  await page.getByRole('button', { name: 'Counter 2', exact: true }).waitFor();
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); });
  assert.equal(await page.locator('[data-snowfall]').getAttribute('data-snow-running'), 'false');
  await page.clock.runFor(120000);
  await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
  assert.equal(await page.locator('[data-snowfall]').getAttribute('data-snow-running'), 'true');
  checks.push({ actual_card_accumulation: true, cloudy_shakes_from_actual_snow: true, controls_work_under_snow: true, hidden_tab_pauses: true });
  await page.clock.resume();
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await page.locator('[data-season-option="normal"]').click();
  await page.waitForFunction(() => document.documentElement.dataset.websiteSeason === 'normal');
  assert.equal(await page.locator('[data-snowfall]').count(), 0);
  assert.equal(await page.locator('[data-snow-shaking]').count(), 0);
  assert.deepEqual(errors, []);
  const proof = { checks, normal_cleanup: true, unexpected_browser_errors: errors, synthetic_sessions_only: true, screenshots_created: false, html_exports_created: false };
  fs.mkdirSync(path.dirname(output), { recursive: true }); fs.writeFileSync(output, JSON.stringify(proof, null, 2) + '\n'); console.log(JSON.stringify(proof));
})().catch(error => { console.error(error); console.error(log.slice(-4000)); process.exitCode = 1; }).finally(async () => { await browser?.close(); server?.kill('SIGTERM'); });
