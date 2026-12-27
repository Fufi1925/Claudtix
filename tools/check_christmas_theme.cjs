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
fs.writeFileSync(path.join(fixture, 'app/layout.tsx'), `import '@/app/globals.css';import '@/app/theme-palette.css';import '@/components/dashboard/admin-workspace.css';import '@/components/dashboard/workspace.css';import '@/components/dashboard/admin-accent.css';import '@/components/dashboard/admin-palette.css';import '@/components/dashboard/monochrome-workspace.css';import '@/components/cloudy/cloudy.css';import '@/components/cloudy/cloudy-wardrobe.css';import '@/components/season/christmas.css';import './fixture.css';import {Providers} from './providers';export default function Layout({children}){return <html data-theme="dark" data-admin-accent="white"><body><Providers>{children}</Providers></body></html>}`);
fs.writeFileSync(path.join(fixture, 'app/fixture.css'), `body{margin:0}.fixture-toolbar{position:relative;z-index:90;display:flex;flex-wrap:wrap;gap:16px;padding:18px;background:#111}.fixture-toolbar button,.fixture-toolbar a{font-size:12px;padding:8px;color:#eee;border:1px solid #555;border-radius:8px}.fixture-navbar{position:fixed;top:110px;left:200px;right:200px;height:52px;z-index:100;border:1px solid #555;border-radius:14px;background:#121318;padding:12px;pointer-events:auto}.fixture-main{max-width:1160px;margin:auto;padding:24px;min-height:1300px}.fixture-settings{margin-top:20px;border:1px solid #555;border-radius:20px}.fixture-weather{position:relative;padding-top:190px}.fixture-cloudy{position:absolute;display:block;top:10px;left:45%;width:180px;height:135px}.fixture-cloudy svg{width:100%;height:100%}.fixture-counter{margin:24px 0;min-height:44px}.fixture-card{min-height:180px;padding:32px;margin-top:24px}`);
fs.writeFileSync(path.join(fixture, 'app/providers.tsx'), `'use client';import {useState} from 'react';import Link from 'next/link';import {SessionProvider} from 'next-auth/react';import {WebsiteSeasonProvider} from '@/components/season/website-season-provider';import {LanguageProvider} from '@/lib/i18n/LanguageContext';import {SeasonDock} from '@/components/season/season-dock';import {CloudyProvider} from '@/components/cloudy/cloudy-provider';export function Providers({children}){const [owner,setOwner]=useState('900000000000000001');return <><div className="fixture-toolbar" data-no-translate><Link href="/settings">Settings</Link><Link href="/">Homepage</Link><Link href="/docs">Docs</Link><Link href="/dashboard/user">User dashboard</Link><Link href="/dashboard/admin">Admin dashboard</Link><Link href="/dashboard/mono">Mono dashboard</Link><button onClick={()=>setOwner('900000000000000001')}>Account A</button><button onClick={()=>setOwner('900000000000000002')}>Account B</button><button onClick={()=>setOwner('')}>Log out</button></div><SessionProvider key={owner||'guest'} session={owner?{user:{id:owner,name:'Synthetic account'},expires:'2099-01-01'}:null} refetchOnWindowFocus={false} refetchInterval={0}><WebsiteSeasonProvider><LanguageProvider initialLanguage="de"><CloudyProvider>{children}<SeasonDock/></CloudyProvider></LanguageProvider></WebsiteSeasonProvider></SessionProvider></>}`);
fs.writeFileSync(path.join(fixture, 'app/[[...route]]/page.tsx'), `'use client';import {useState} from 'react';import {usePathname} from 'next/navigation';import {WebsiteSeasonSettings} from '@/components/season/website-season-settings';import {NewHomepage} from '@/components/home/new-homepage';import Docs from '@/app/docs/page';import {PublicWebsiteSurface} from '@/components/public-website-surface';import {Card,CardTitle} from '@/components/ui/card';import {CloudyFace} from '@/components/cloudy/cloudy-face';import {CloudyWardrobe} from '@/components/cloudy/cloudy-wardrobe';export default function Page(){const route=usePathname(),[count,setCount]=useState(0);if(route==='/settings')return <main className="fixture-main"><h1>Preferences</h1><div className="fixture-settings"><WebsiteSeasonSettings/></div><CloudyWardrobe/></main>;if(!route.startsWith('/dashboard'))return <PublicWebsiteSurface>{route==='/docs'?<Docs/>:<NewHomepage/>}</PublicWebsiteSurface>;return <div className={route.endsWith('mono')?'mono-workspace':route.endsWith('admin')?'cloudtix-admin-shell':'cloudtix-workspace-shell'} data-mono-dashboard={route.endsWith('mono')?'1558791919444697191':undefined} data-theme-fixed={route.endsWith('mono')?'monochrome':undefined}><main className="fixture-main"><h1>Server dashboard</h1><nav className="fixture-navbar" data-snow-navbar>Navigation</nav><div className="fixture-weather"><span className="fixture-cloudy cloudy-body" data-snow-cloudy=""><CloudyFace/></span><Card className="fixture-card"><CardTitle>Snow landing card</CardTitle><p>All controls stay usable.</p><button className="fixture-counter" onClick={()=>setCount(value=>value+1)}>Counter {count}</button></Card><Card className="fixture-card"><CardTitle>Second card</CardTitle><p>Quiet accumulation.</p></Card></div></main></div>}`);

// Server and browser share the date, otherwise hydration sees two different hats.
const season = '2026-12-10T12:00:00Z';
fs.writeFileSync(path.join(fixture, 'season.cjs'), `const now=Date.now,shift=Date.parse('${season}')-now();Date.now=()=>now()+shift;`);
let browser, server, log = '';
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
(async () => {
  const socket = require('node:net').createServer();
  await new Promise(resolve => socket.listen(0, '127.0.0.1', resolve));
  const port = socket.address().port; await new Promise(resolve => socket.close(resolve));
  server = spawn(process.execPath, [path.join(dashboard, 'node_modules/next/dist/bin/next'), 'dev', fixture, '--webpack', '-H', '127.0.0.1', '-p', String(port)], { cwd: fixture, env: { ...process.env, NODE_OPTIONS: `--require ${path.join(fixture, 'season.cjs')}`, NEXT_TELEMETRY_DISABLED: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stdout.on('data', data => log += data); server.stderr.on('data', data => log += data);
  const base = `http://127.0.0.1:${port}`;
  let ready = false;
  for (let i = 0; i < 120; i++) { try { if ((await fetch(base + '/settings', { signal: AbortSignal.timeout(1500) })).ok) { ready = true; break; } } catch {} await delay(500); }
  if (!ready) throw Error(log.slice(-3000));
  browser = await chromium.launch({ headless: true, executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, hasTouch: true });
  // The hat lock ran until 27 December 2026; the check stays inside that window.
  await page.clock.install({ time: new Date(season) });
  const errors = [], checks = [];
  page.on('pageerror', error => { errors.push(error.message); console.error(error.stack); });
  let activeOwner = '900000000000000001';
  const cloudyAccounts = new Map(), accessoryWrites = [];
  await page.route('**/api/**', async route => {
    const request = route.request(), url = request.url(), account = url.match(/account\/(\d+)\/companion/);
    if (account) {
      const id = account[1];
      const value = cloudyAccounts.get(id) || {enabled:false,movement_ms:225,intro_version:1,intro_step:null,intro_page:null,accessories:{hat:'crown',outfit:'hoodie',bow:true,glasses:false}};
      if (request.method() === 'PATCH') { const patch = request.postDataJSON(); accessoryWrites.push({id,patch}); Object.assign(value, patch); }
      cloudyAccounts.set(id, value); return route.fulfill({json:value});
    }
    return route.fulfill({ json: url.includes('/api/auth/session') ? (activeOwner ? {user:{id:activeOwner,name:'Synthetic account'},expires:'2099-01-01'} : {}) : { guilds: 130, users: 7975, modules: 70, commands: 307, countries: [] } });
  });
  await page.goto(base + '/settings');
  const normal = page.locator('[data-season-option="normal"]'), christmas = page.locator('[data-season-option="christmas"]');
  await normal.waitFor(); assert.equal(await normal.getAttribute('aria-pressed'), 'true'); assert.equal(await page.locator('[data-snowfall]').count(), 0);
  await page.waitForFunction(() => document.documentElement.dataset.websiteSeason === 'normal' && document.querySelector('[data-season-option="christmas"]')?.disabled === false);
  if (process.argv.includes('--speed-only')) {
    await christmas.click();
    const speed = page.getByRole('slider',{name:'Fallgeschwindigkeit',exact:true});
    await speed.waitFor();assert.equal(await speed.inputValue(),'100');
    await page.locator('[data-snowfall][data-snow-running="true"]').waitFor();
    await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now()+1000)));
    await page.evaluate(()=>{
      window.speedTestCanvas=document.querySelector('[data-snowfall]');window.speedTestArcs=[];
      const clear=CanvasRenderingContext2D.prototype.clearRect, arc=CanvasRenderingContext2D.prototype.arc;
      CanvasRenderingContext2D.prototype.clearRect=function(...args){if(this.canvas===window.speedTestCanvas)window.speedTestArcs=[];return clear.apply(this,args);};
      CanvasRenderingContext2D.prototype.arc=function(x,y,...args){if(this.canvas===window.speedTestCanvas)window.speedTestArcs.push({x,y});return arc.call(this,x,y,...args);};
    });
    await speed.focus();await page.keyboard.press('Home');assert.equal(await speed.inputValue(),'50');
    await page.clock.runFor(2000);
    const y0=await page.evaluate(()=>window.speedTestArcs[0]?.y);assert.equal(typeof y0,'number');
    await page.clock.runFor(320);const y1=await page.evaluate(()=>window.speedTestArcs[0]?.y);
    await page.keyboard.press('End');assert.equal(await speed.inputValue(),'200');
    await page.clock.runFor(320);const y2=await page.evaluate(()=>window.speedTestArcs[0]?.y);
    const slowDistance=y1-y0, fastDistance=y2-y1, ratio=fastDistance/slowDistance;
    assert(slowDistance>0 && ratio>3.4 && ratio<4.6,'existing flakes respond immediately: '+JSON.stringify({slowDistance,fastDistance,ratio}));
    assert(await page.evaluate(()=>window.speedTestCanvas===document.querySelector('[data-snowfall]')),'Changing speed must retain the snow scene');
    await page.clock.resume();
    await page.getByRole('button',{name:'Schneefall pausieren',exact:true}).click();
    await speed.focus();await page.keyboard.press('Home');
    assert.equal(await page.locator('[data-snowfall]').getAttribute('data-snow-running'),'false');
    await page.getByRole('button',{name:'Schneefall fortsetzen',exact:true}).click();
    await speed.focus();await page.keyboard.press('End');for(let i=0;i<3;i++)await page.keyboard.press('ArrowLeft');
    assert.equal(await speed.inputValue(),'170');
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('cloudtix.website-season.v1.900000000000000001')).snowSpeed),1.7);
    await page.reload();await speed.waitFor();assert.equal(await speed.inputValue(),'170');
    activeOwner='900000000000000002';await page.getByRole('button',{name:'Account B',exact:true}).click();
    await page.locator('[data-season-option="normal"][aria-pressed="true"]').waitFor();await christmas.click();
    await speed.waitFor();assert.equal(await speed.inputValue(),'100');
    activeOwner='900000000000000001';await page.getByRole('button',{name:'Account A',exact:true}).click();
    await page.locator('[data-season-option="christmas"][aria-pressed="true"]').waitFor();assert.equal(await speed.inputValue(),'170');
    await normal.click();await christmas.click();assert.equal(await speed.inputValue(),'170');
    await page.goto(base+'/settings?lang=en');
    const englishSpeed=page.getByRole('slider',{name:'Snowfall speed',exact:true});await englishSpeed.waitFor();assert.equal(await englishSpeed.inputValue(),'170');
    await page.evaluate(()=>document.documentElement.dataset.theme='light');assert(await englishSpeed.isVisible());
    assert.deepEqual(errors,[]);
    const proof={default_percent:100,range_percent:[50,200],keyboard_control:true,slow_distance:slowDistance,fast_distance:fastDistance,speed_ratio:ratio,existing_scene_retained:true,pause_preserved:true,reload_persists:true,account_isolation:true,mode_switch_preserves_speed:true,german_and_english:true,light_theme:true,unexpected_browser_errors:errors,synthetic_sessions_only:true,screenshots_created:false,html_exports_created:false};
    fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(proof,null,2)+'\n');console.log(JSON.stringify(proof));return;
  }
  await page.getByRole('tab', { name: 'Hüte', exact: true }).click();
  await page.locator('.cloudy-hat-lock-message').getByText('Nach Weihnachten wieder änderbar.', {exact:true}).waitFor();
  assert(await page.locator('.cloudy-hat-lock .cloudy-outfit-grid').evaluate(el=>getComputedStyle(el).filter.includes('blur')));
  assert(await page.locator('.cloudy-hat-lock button').evaluateAll(buttons=>buttons.every(button=>button.disabled)));
  await page.getByRole('tab', {name:'Kleidung',exact:true}).click();
  assert(await page.getByRole('group',{name:'Kleidung auswählen',exact:true}).getByRole('button').first().isEnabled());
  await page.getByRole('tab', {name:'Extras',exact:true}).click();
  assert(await page.getByRole('tabpanel').getByRole('button').first().isEnabled());
  await page.getByRole('tab', {name:'Hüte',exact:true}).click();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('cloudtix.cloudy.900000000000000001')||'null')?.accessories.hat==='none');
  assert(accessoryWrites.some(write=>write.id===activeOwner && write.patch.accessories?.hat==='none' && write.patch.accessories.outfit==='hoodie' && write.patch.accessories.bow===true));
  checks.push({christmas_hat_locked:true, old_hat_reset_preserves_clothing:true, wardrobe_blurred:true, outfits_and_extras_usable:true});
  const dock = page.locator('[data-season-dock]'); await dock.waitFor({state:'visible'});
  let placement = await dock.boundingBox(); assert(placement.x<=17 && placement.y>=930);
  await page.evaluate(()=>{ const obstacle=document.createElement('button'); obstacle.id='dock-obstacle'; obstacle.style.cssText='position:fixed;bottom:0;left:0;width:150px;height:90px;z-index:71'; obstacle.textContent='Existing control';document.body.append(obstacle); });
  await page.waitForFunction(()=>{const a=document.querySelector('[data-season-dock]').getBoundingClientRect(), b=document.querySelector('#dock-obstacle').getBoundingClientRect();return a.bottom<=b.top-8 || a.left>=b.right+8;});
  await page.evaluate(()=>{document.querySelector('#dock-obstacle').remove();const sidebar=document.createElement('aside');sidebar.id='dock-sidebar';sidebar.className='mono-sidebar';sidebar.style.cssText='position:fixed;inset:0 auto 0 0;width:250px;z-index:71';const bar=document.createElement('div');bar.id='dock-savebar';bar.dataset.dashboardSaveBar='';bar.style.cssText='position:fixed;bottom:0;left:250px;right:0;height:80px;z-index:71';document.body.append(sidebar,bar);});
  await page.waitForFunction(()=>{const a=document.querySelector('[data-season-dock]').getBoundingClientRect();return a.left>=258 && a.bottom<=912;});
  await page.evaluate(()=>{const dialog=document.createElement('dialog');dialog.id='dock-dialog';document.body.append(dialog);dialog.showModal();});
  await dock.waitFor({state:'hidden'});
  await page.evaluate(()=>{document.querySelector('#dock-dialog').remove();document.querySelector('#dock-sidebar').remove();document.querySelector('#dock-savebar').remove();});
  await dock.waitFor({state:'visible'});
  checks.push({dock_bottom_left:true, dock_avoids_controls_sidebar_savebar:true, dock_yields_to_modal:true});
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
  await page.locator('[data-season-dock]').getByRole('button',{name:'Weihnachtsdesign',exact:true}).click();
  await page.waitForFunction(()=>document.documentElement.dataset.websiteSeason==='christmas');
  activeOwner = '900000000000000001'; await page.getByRole('button', { name: 'Account A', exact: true }).click();
  await page.locator('[data-season-option="christmas"][aria-pressed="true"]').waitFor();
  checks.push({guest_dock_works:true});
  console.log('Account isolation passed'); checks.push({ account_isolation: true, logout_restores_normal: true });

  for (const theme of ['dark', 'light']) {
    await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
    for (const href of ['Homepage', 'Docs', 'User dashboard', 'Admin dashboard', 'Mono dashboard']) {
      await page.getByRole('link', { name: href, exact: true }).click();
      await page.locator('h1').first().waitFor();
      assert.equal(await page.locator('html').getAttribute('data-website-season'), 'christmas');
      if(href==='Homepage') assert.equal(await page.locator('[data-new-homepage]').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(9, 10, 13)');
      if(href.endsWith('dashboard')) {const expected=theme==='light'&&href!=='Mono dashboard'?'rgb(255, 255, 255)':'rgb(23, 24, 29)';assert.equal(await page.locator('[data-snow-surface]').first().evaluate(el=>getComputedStyle(el).backgroundColor),expected,href+' '+theme);}
      await page.getByRole('link', { name: 'Settings', exact: true }).click();
      await page.locator('[data-season-option="christmas"]').waitFor();
    }
    console.log('Website and dashboard styles: '+theme); checks.push({ theme, public_and_all_dashboard_shells: true });
  }
  await page.goto(base + '/settings?lang=en');
  await page.getByRole('heading', { name: 'Website design', exact: true }).waitFor();
  await page.getByRole('tab', { name: 'Hats', exact: true }).click();
  await page.locator('.cloudy-hat-lock-message').getByText('You can change hats again after Christmas.', {exact:true}).waitFor();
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
  await page.locator('[data-christmas-hat="true"]').first().waitFor();
  await page.waitForTimeout(100);
  const navbarInk = await page.locator('[data-snow-navbar]').evaluate(el=>{const r=el.getBoundingClientRect(),c=document.querySelector('[data-snowfall]'),s=c.width/innerWidth,bytes=c.getContext('2d').getImageData((r.left+30)*s,(r.top-7)*s,(r.width-60)*s,7*s).data;let ink=0;for(let i=3;i<bytes.length;i+=4)if(bytes[i]>0)ink++;return ink;});
  assert(navbarInk>100,'navbar has uneven settled snow immediately: '+navbarInk);
  checks.push({navbar_snow_present_at_start:true, santa_hat_rendered:true});
  await page.getByRole('button', { name: 'Counter 0', exact: true }).click();
  await page.getByRole('button', { name: 'Counter 1', exact: true }).waitFor();
  await page.evaluate(() => {
    window.seasonTestShakes = 0;
    new MutationObserver(events => { for (const event of events) if (event.attributeName === 'data-snow-shaking' && event.target.getAttribute('data-snow-shaking') === 'true') window.seasonTestShakes++; }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['data-snow-shaking'] });
  });
  console.log('Starting accelerated snowfall');
  await page.clock.runFor(120000);
  const pile = await page.locator('.fixture-card').first().evaluate(element => {
    const rect = element.getBoundingClientRect(), canvas = document.querySelector('[data-snowfall]');
    const scale = canvas.width / innerWidth, context = canvas.getContext('2d');
    const bytes = context.getImageData(Math.round((rect.left + 30) * scale), Math.round((rect.top - 8) * scale), Math.floor((rect.width - 60) * scale), Math.ceil(9 * scale)).data;
    let ink = 0; for (let i = 3; i < bytes.length; i += 4) if (bytes[i] > 0) ink++;
    const all=context.getImageData(0,0,canvas.width,canvas.height).data;let total=0;for(let i=3;i<all.length;i+=4)if(all[i]>0)total++;
    return {ink,total,rect:rect.toJSON(),running:canvas.dataset.snowRunning,visibility:document.hidden,hit:document.elementFromPoint(rect.left+rect.width/2,rect.top+3)?.className,shakes:window.seasonTestShakes};
  });
  console.log('Snow accumulation, visibility and reactions: '+JSON.stringify(pile));
  assert(pile.ink > 20, `real falling flakes must leave a visible pile: ${JSON.stringify(pile)}`);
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
