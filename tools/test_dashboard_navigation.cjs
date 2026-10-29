/** Local Chromium test: tab data must start before slow module revalidation. */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const http = require('node:http'), assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
function tooling(name) {
  try { return require(name); }
  catch (error) { if (!process.env.CLOUDTIX_BROWSER_TOOLS) throw error; return require(require.resolve(name, { paths: [process.env.CLOUDTIX_BROWSER_TOOLS] })); }
}
const root = path.resolve(__dirname, '../dashboard');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'cloudtix-navigation-'));
const baseline = process.argv.includes('--baseline');
const modulePath = path.join(root, 'components/dashboard/guild-module-status.tsx');
const target = baseline ? path.join(work, 'baseline.tsx') : modulePath;
if (baseline) fs.writeFileSync(target, execFileSync('git', ['show', '87fcaca8:dashboard/components/dashboard/guild-module-status.tsx'], { cwd: root }));
const runtime = path.join(work, 'runtime.tsx');
fs.writeFileSync(runtime, `import React from 'react';
let pathname='/dashboard/guild/123/music';const listeners=new Set<()=>void>();
export function usePathname(){return React.useSyncExternalStore(fn=>{listeners.add(fn);return()=>{listeners.delete(fn)}},()=>pathname)}
export function move(path:string){pathname=path;listeners.forEach(fn=>fn())}
export function useLanguage(){return {language:'en'}}
export const api={getGuildModuleState:async(_id:string,key:string)=>{(window as any).stateStarted=performance.now();await new Promise(resolve=>setTimeout(resolve,1000));return {enabled:key!=='automod'}},setGuildModuleState:async()=>({enabled:true})};`);
const entry = path.join(work, 'entry.tsx');
fs.writeFileSync(entry, `import React from 'react';import {createRoot} from 'react-dom/client';
import {GuildModuleStatus} from ${JSON.stringify(target)};
import {usePathname,move} from './runtime';
import {startDomTranslations} from ${JSON.stringify(path.join(root, 'lib/i18n/dom-observer.ts'))};
import {translateDashboardDom} from ${JSON.stringify(path.join(root, 'lib/i18n/dom-translations.ts'))};
const clock=Date.now;let offset=0;Date.now=()=>clock()+offset;
function Data(){const current=usePathname();const [ready,setReady]=React.useState(false);React.useEffect(()=>{setReady(false);(window as any).dataStarted=performance.now();const timer=setTimeout(()=>setReady(true),300);return()=>clearTimeout(timer)},[current]);return <div id="data">{ready?'ready':'loading'}</div>}
function App(){const pathname=usePathname();return <><button id="next" onClick={()=>{offset+=20000;(window as any).clicked=performance.now();move('/dashboard/guild/123/honeypot')}}>Next</button><button id="disabled" onClick={()=>move('/dashboard/guild/123/automod')}>Disabled</button><GuildModuleStatus guildId="123" initialStates={{music:true,honeypot:true,automod:false}}><Data key={pathname}/></GuildModuleStatus><div id="translation-area"><div id="changed"><span>Einstellungen</span></div><div data-no-translate id="custom">Meine eigenen Servertexte</div></div></>}
createRoot(document.getElementById('root')!).render(<App/>);
(window as any).scanRoots=[];(window as any).observe=()=>startDomTranslations('en',(lang,root)=>{(window as any).scanRoots.push((root as Element).id||'body');translateDashboardDom(lang,root)});
`);
const server = http.createServer((req, res) => {
  if (req.url === '/app.js') { res.setHeader('content-type', 'application/javascript'); res.end(fs.readFileSync(path.join(work, 'app.js'))); }
  else { res.setHeader('content-type', 'text/html'); res.end('<html><body><div id="root"></div><script src="/app.js"></script></body></html>'); }
});
(async () => {
  await tooling('esbuild').build({ entryPoints: [entry], outfile: path.join(work, 'app.js'), bundle: true, jsx: 'automatic', nodePaths: [path.join(root, 'node_modules')], alias: { '@': root }, define: { 'process.env.NODE_ENV': '"production"' }, plugins: [{ name: 'local-services', setup(build) {
    build.onResolve({ filter: /^(next\/navigation|@\/lib\/api|@\/lib\/i18n\/LanguageContext)$/ }, () => ({ path: runtime }));
  } }] });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await tooling('playwright').chromium.launch({ executablePath: '/usr/bin/chromium', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage(); const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  try {
    await page.goto('http://127.0.0.1:' + server.address().port);
    await page.waitForFunction(() => document.getElementById('data')?.textContent === 'ready');
    await page.click('#next');
    await page.waitForFunction(() => document.getElementById('data')?.textContent === 'ready');
    const timing = await page.evaluate(() => ({ ready_ms: performance.now() - window.clicked, child_start_ms: window.dataStarted - window.clicked, status_start_ms: window.stateStarted - window.clicked }));
    if (!baseline) { assert.ok(timing.child_start_ms < 500, JSON.stringify(timing)); assert.ok(timing.ready_ms < 900, JSON.stringify(timing)); }
    await page.click('#disabled');
    await page.waitForFunction(() => !document.getElementById('data'));
    await page.evaluate(() => { window.stopObserver = window.observe(); });
    await page.waitForFunction(() => document.querySelector('#changed span').textContent === 'Settings');
    await page.evaluate(() => { window.scanRoots=[]; document.querySelector('#changed span').textContent='Speichern'; });
    await page.waitForFunction(() => document.querySelector('#changed span').textContent === 'Save');
    // Two animation frames let accidental self-observation loops surface.
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const roots = await page.evaluate(() => window.scanRoots);
    assert.deepEqual(roots, ['changed']);
    assert.equal(await page.locator('#custom').textContent(), 'Meine eigenen Servertexte');
    await page.evaluate(() => window.stopObserver());
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ baseline, ...timing, changed_subtree_only: true, self_observation_loop: false, disabled_module_hidden: true, browser_errors: 0 }));
  } finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
