/**
 * Cloudy's wardrobe page with the real dashboard shell; synthetic account and API.
 * No images unless `--shots <folder>` is passed explicitly.
 */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process');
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
const gallery=async (id, action?)=>{
  const response=await fetch('/api/bot/bot/account/'+id+'/companion/outfits',action ? {method:'PATCH',body:JSON.stringify(action)} : {});
  if(!response.ok)throw Object.assign(new Error('gallery'),{status:response.status});
  return response.json();
};
const known={
 getCloudyOutfits:gallery,changeCloudyOutfit:gallery,
 getCloudy:async()=>({enabled:true,movement_ms:80,intro_version:9,intro_step:null,intro_page:null,look_chosen:true,accessories:read()}),
 saveCloudy:async(_id,patch)=>{if(w.failSave)throw Error('offline');w.saved.push(patch);if(patch.accessories)sessionStorage.setItem('bot',JSON.stringify({...read(),...patch.accessories}));return known.getCloudy()},
};
export const api=new Proxy(known,{get(target,key){if(key==='then')return undefined;return async(...args)=>key in target?target[key](...args):{};}});
`);
write('app/[[...route]]/page.tsx', `'use client';
import Layout from '@/app/dashboard/layout';import Page from '@/app/dashboard/cloudy/page';
export default function Check(){return <Layout><Page/></Layout>}
`);
// The isolated gallery uses the real storage module with a disposable database.
const galleryScript = `
import sys,json,importlib.util
spec=importlib.util.spec_from_file_location('preferences', sys.argv[1])
store=importlib.util.module_from_spec(spec)
spec.loader.exec_module(store)
store.DB_PATH='test-gallery.db'
try:
    result=store.update_outfits(sys.argv[2], json.loads(sys.argv[3])) if sys.argv[3] else store.get_outfits(sys.argv[2])
    print(json.dumps({"json": result}))
except store.OutfitConflict: print('{"status":409}')
except store.GalleryFull: print('{"status":422}')
except ValueError: print('{"status":400}')
`;
function gallery(action = '') {
  return JSON.parse(execFileSync('python3', ['-c', galleryScript, path.resolve(dashboard, '../bot/utils/account_preferences.py'), uid, action], { cwd: work, encoding: 'utf8' }));
}
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const errors = [], missing = [];
let server, browser, base, log = '';
async function open(options = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'de-DE', ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', error => { console.error(error.message); errors.push(error.message); });
  page.on('response', response => { if (response.url().includes('/cloudy-wardrobe/') && !response.ok()) missing.push(response.url()); });
  await page.route('**/api/**', route => route.fulfill({ json: route.request().url().includes('/api/auth/session') ? { user: { id: uid, name: 'Alex Beispiel' }, hasDiscordToken: true, expires: '2099-01-01' } : route.request().url().includes('/coins/') ? { balance: 40, earned: 40, days_collected: 4, streak: 4, longest_streak: 4, public: false, can_claim: false, last_claim_at: 0, next_claim_at: 0, daily_reward: 10, transactions: [], offers: [] } : { emojis: [] } }));
  await page.route('**/api/bot/bot/account/' + uid + '/companion/outfits', route => route.fulfill(gallery(route.request().postData() || '')));
  await page.goto(base + '/dashboard/cloudy', { timeout: 90000 });
  await page.locator('.cw-doll img[data-slot="skin"]').waitFor();
  await page.waitForFunction(() => [...document.querySelectorAll('.cw-stage img')].every(image => image.complete && image.naturalWidth));
  return page;
}
const box = (page, selector) => page.locator(selector).first().evaluate(node => { const a = node.getBoundingClientRect(), b = document.querySelector('.cw-stage').getBoundingClientRect(); return { left: (a.left - b.left) / b.width, right: (a.right - b.left) / b.width, middle: ((a.left + a.right) / 2 - b.left) / b.width }; });
const layer = (page, slot) => page.locator(`.cw-doll img[data-slot="${slot}"]`);
const shot = async (page, name) => { assert.equal(await page.locator('.cw-stage').evaluate(node => node.scrollLeft + node.scrollTop), 0, name + ': the stage must not scroll'); if (shots) { fs.mkdirSync(shots, { recursive: true }); await page.screenshot({ path: path.join(shots, name + '.png'), fullPage: true }); } };
const part = (page, name) => page.locator('.cw-portals').getByRole('button', { name });


const exact = (scope, name) => scope.getByRole('button', { name, exact: true });
const pause = page => exact(page, 'Bewegung pausieren').click();
const assertTargets = async (scope, name) => {
  const small = await scope.locator('button,input,a').evaluateAll(nodes => nodes.filter(node => node.offsetParent && !node.closest('[inert]')).filter(node => {
    const box = node.getBoundingClientRect(); return box.height < 43.5 || box.width < 43.5;
  }).map(node => [node.textContent, node.clientWidth, node.clientHeight]));
  assert.deepEqual(small, [], name + ': small targets');
};
async function libraryTest(page) {
  const dialog = page.locator('.cw-gallery');
  const inside = name => exact(dialog, name).click();
  const openLibrary = () => exact(page, 'Meine Outfits').click();
  await openLibrary();
  await dialog.getByText('Dein erstes Outfit').waitFor();
  await inside('Outfit speichern');
  assert.equal(await dialog.locator('input').evaluate(n => n === document.activeElement), true);
  await dialog.locator('input').fill('   ');
  assert(await exact(dialog, 'Speichern').isDisabled());
  await dialog.locator('input').fill('Wolkenfest');
  await inside('Speichern');
  await dialog.waitFor({state:'detached'});
  assert.equal(await page.evaluate(() => window.saved.length), 0, 'saving a named copy does not equip Cloudy');
  await page.reload(); await layer(page,'skin').waitFor();
  await openLibrary();
  const heart = exact(dialog, 'Favorit „Wolkenfest“');
  await heart.click();
  await dialog.locator('.cw-heart[aria-pressed=true]').waitFor();
  await inside('Favoriten');
  await dialog.getByText('Wolkenfest',{exact:true}).click();
  await inside('Teilen');
  const code = await dialog.locator('input').inputValue();
  assert.match(code, /^CT1-[A-Z]+-[A-Z]+-[A-Z]+-[0-9A-F]$/);
  assert(!code.includes('Wolkenfest') && !code.includes(uid));
  await page.context().grantPermissions(['clipboard-write','clipboard-read']);
  await inside('Code kopieren');
  await dialog.getByText('Code kopiert').waitFor();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), code);
  await page.evaluate(() => { Object.defineProperty(navigator,'clipboard',{value:undefined,configurable:true}); });
  await inside('Code kopiert');
  await dialog.getByRole('alert').waitFor();
  assert.equal(await dialog.locator('input').evaluate(node => node.value.slice(node.selectionStart,node.selectionEnd)),code);
  await page.evaluate(() => { delete navigator.clipboard; });
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'detached'});
  await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
  await openLibrary(); await inside('Code eingeben');
  const field = dialog.locator('input');
  await field.fill(code);
  await dialog.locator('.cw-caption bdi').getByText('Wolkenfest').waitFor();
  assert.equal(await field.evaluate(node => getComputedStyle(node).backgroundColor), 'rgb(255, 255, 255)');
  await inside('Anprobieren');
  await dialog.waitFor({state:'detached'});
  await page.locator('.cw-status strong').getByText('Wolkenfest').waitFor();
  assert(await exact(page,'Outfit speichern').isDisabled());
  await openLibrary();
  await dialog.getByText('Wolkenfest',{exact:true}).click();
  await inside('Bearbeiten');
  await part(page,/Kopf/).click();
  await page.locator('.cw-inside:not([inert])').waitFor();
  const previous = exact(page,'Vorheriges Regal');
  while (await previous.isEnabled()) await previous.click();
  await exact(page,'Blaue Kappe').click();
  await exact(page,'Änderungen sichern').click();
  assert.equal(await dialog.locator('input').inputValue(), 'Wolkenfest');
  await dialog.locator('input').fill('Himmel');
  await inside('Speichern');
  await dialog.waitFor({state:'detached'});
  assert.equal(await page.evaluate(() => window.saved.length), 0);
  assert(await exact(page,'Outfit speichern').isDisabled());
  assert.equal(gallery().json.outfits[0].look.hat, 'cap');
  assert.equal(gallery().json.outfits[0].favorite, true);
  await openLibrary(); await inside('Code eingeben');
  await dialog.locator('input').fill('CT1-INVALID');
  assert(await exact(dialog,'Anprobieren').isDisabled());
  await dialog.locator('input').fill(code);
  await inside('Anprobieren');
  await dialog.waitFor({state:'detached'});
  assert.equal(await page.evaluate(() => window.saved.length), 0);
  await openLibrary();
  const first = gallery().json.outfits[0];
  await dialog.getByText('Himmel',{exact:true}).waitFor();
  assert.equal(gallery(JSON.stringify({op:'favorite',id:first.id,revision:first.revision,favorite:false})).json.outfits[0].favorite,false);
  await exact(dialog,'Favorit „Himmel“').click();
  await dialog.getByRole('alert').waitFor();
  await inside('Neu laden');
  await dialog.getByText('Himmel',{exact:true}).click();
  await inside('Löschen');
  await inside('Abbrechen');
  assert.equal(gallery().json.outfits.length,1);
  await inside('Löschen'); await inside('Outfit löschen');
  await dialog.getByText('Dein erstes Outfit').waitFor();
  assert.equal(gallery().json.outfits.length,0);
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'detached'});
  assert.equal(await page.evaluate(() => document.activeElement.classList.contains('cw-library')),true,'focus returns to opener');
}

async function verifyFit(page, name) {
  const issues = await page.locator('.cw-stage').evaluate(node => {
    const { left, right, bottom, top } = node.getBoundingClientRect();
    const wrong = [];
    for (const control of node.querySelectorAll('button:not(dialog button),.cw-tag,.cw-status')) {
      if (!control.offsetParent || control.closest('[inert]')) continue;
      const b = control.getBoundingClientRect();
      if (b.left < left - 1 || b.right > right + 1 || b.top < top - 1 || b.bottom > bottom + 1 || control.scrollWidth > control.clientWidth + 2)
        wrong.push([control.textContent, b.left-left, b.right-right, control.scrollWidth, control.clientWidth]);
    }
    const rack = node.querySelector('.cw-rack');
    const cloud = node.querySelector('.cw-island').getBoundingClientRect();
    const doll = node.querySelector('.cw-doll').getBoundingClientRect();
    if (Math.abs(doll.x + doll.width / 2 - cloud.x - cloud.width / 2) > 1 ||
        Math.abs(doll.y + doll.height * .826 - cloud.y - cloud.height * .46) > 1)
      wrong.push(['Cloudy lost contact with the cloud']);
    if (node.dataset.open === 'true') {
      if (rack.scrollHeight > rack.clientHeight + 1) wrong.push(['vertical clipping', rack.scrollHeight, rack.clientHeight]);
      if ([...rack.querySelectorAll('.cw-product img')].some(image => image.clientHeight < 40))
        wrong.push(['label squeezed the preview out of its tile']);
    } else {
      const doors = [...node.querySelectorAll('.cw-door')].map(door => door.getBoundingClientRect());
      const tray = node.querySelector('.cw-tray').getBoundingClientRect();
      if (node.clientWidth <= 720 && doors.some(box => box.top - cloud.bottom < 5 || tray.top - box.bottom < 4))
        wrong.push(['portal too close to cloud or actions']);
      if (node.clientWidth > 720 && tray.top - cloud.bottom < 5) wrong.push(['cloud touches tray']);
      // The tallest balloon begins at 8% of the render width. Keep the
      // complete cheering movement clear of the controls above.
      if (doll.top + doll.width * .045 < node.querySelector('.cw-bar').getBoundingClientRect().bottom)
        wrong.push(['balloon overlaps the tools']);
      const tags = Array.from(node.querySelectorAll('.cw-tag'), n => n.getBoundingClientRect()).sort((a,b) => a.left - b.left);
      if (tags.some((tag, i) => i > 0 && tags[i-1].right > tag.left && tags[i-1].bottom > tag.top)) wrong.push(['overlap']);
    }
    return wrong;
  });
  assert.deepEqual(issues, [], name + ': clipping or overlap ' + JSON.stringify(issues));
  await assertTargets(page.locator('.cw-stage'),name);
}
async function checkClouds(page, day) {
  const stage = page.locator('.cw-stage');
  const images = await stage.evaluate(async node => {
    const url = (selector, pseudo) => {
      const style = getComputedStyle(node.querySelector(selector), pseudo);
      return style.backgroundImage.match(/url\("([^"]+)"\)/)?.[1];
    };
    const sources = [url('.cw-horizon', '::before'), url('.cw-bank'), url('.cw-island')];
    return Promise.all(sources.map(async src => {
      const image = new Image();
      image.src = src;
      await image.decode();
      return { file: new URL(image.src).pathname, width: image.naturalWidth, local: new URL(image.src).origin === location.origin };
    }));
  });
  const width = await stage.evaluate(node => node.clientWidth < 760) ? 1200 : day ? 2304 : 1804;
  const light = day ? 'day' : 'dusk';
  const names = [(day ? 'albury-' : 'noaa-') + width, (day ? 'albury-' : 'noaa-') + 1200, 'island-' + light];
  assert.deepEqual(images.map(img => img.file), names.map(name => '/images/cloudy-wardrobe/' + name + '.webp'));
  assert(images.every(img => img.local), 'the sky and both volumes load locally');
  assert.deepEqual(images.map(img => img.width), [width, 1200, 1120]);
  assert.equal(await stage.locator('.cw-door .cw-passage').count(), 3);
  assert.equal(await stage.locator('.cw-door .cw-bank').count(), 6);
}
async function checkCredits(page, en = false) {
  const title = en ? 'Photo credits' : 'Bildnachweise';
  const info = exact(page, title);
  await info.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: title });
  await dialog.waitFor();
  await assertTargets(dialog, title);
  assert(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth), 'credits fit');
  assert.deepEqual(await dialog.locator('a').evaluateAll(nodes => nodes.map(a => a.href)), [
    'https://commons.wikimedia.org/wiki/File:Small_puffy_cumulus_clouds.jpg',
    'https://creativecommons.org/licenses/by-sa/4.0/',
    'https://commons.wikimedia.org/wiki/File:Cumulus12_-_NOAA.jpg',
    'https://commons.wikimedia.org/wiki/Template:PD-USGov-NOAA',
  ]);
  assert.match(await dialog.textContent(), /Thennicke/);
  assert.match(await dialog.textContent(), /NOAA/);
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'detached'});
  assert(await info.evaluate(node => node === document.activeElement), 'credits restore focus');
}
async function swipeLeft(page) {
  const scene = page.locator('.cw-scene');
  const start = { identifier: 17, clientX: 203, clientY: 165 };
  const end = { ...start, clientX: 55, clientY: 174 };
  await scene.dispatchEvent('touchstart', { touches: [start], changedTouches: [start] });
  await scene.dispatchEvent('touchend', { touches: [], changedTouches: [end] });
}
async function mobileTests(page, width) {
  const scene = page.locator('.cw-stage');
  await verifyFit(page, 'portals ' + width);
  await checkClouds(page, false);
  await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
  await checkClouds(page, true);
  if (width === 320) await checkCredits(page);
  if (width <= 390) {
    await swipeLeft(page);
    await page.locator('.cw-door[data-position="0"][data-part="extras"]').waitFor();
    await swipeLeft(page);
    await page.locator('.cw-door[data-position="0"][data-part="head"]').waitFor();
    await wait(480);
  }
  await part(page, /Kopf/).click();
  await page.locator('.cw-stage[data-open="true"]').waitFor();
  await wait(900); await shot(page, 'w' + width + '-open');
  await verifyFit(page, 'fitting ' + width);
  if (width <= 390) {
    assert(Math.abs((await box(page,'.cw-doll')).middle - .5) < .02);
    await swipeLeft(page);
    await scene.locator('.cw-sections').waitFor();
    await exact(scene, 'Farben').click();
    while (await exact(scene, 'Vorheriges Regal').isEnabled()) await exact(scene, 'Vorheriges Regal').click();
    await exact(scene, 'Minze').click();
    await wait(410);
    await verifyFit(page, 'clothes ' + width);
    await exact(scene,'Outfit speichern').click();
    const dialog = page.locator('.cw-gallery');
    await dialog.locator('input').waitFor();
    await wait(340);
    assert(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth), 'modal overflow');
    await assertTargets(dialog,'dialog ' + width);
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'detached'});
    assert.equal(await scene.getAttribute('data-open'), 'true', 'Escape closes just the modal');
  }
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), width + 'px open scrolls sideways');
  if (width === 320) {
    await page.keyboard.press('Escape');
    await page.locator('.cw-stage[data-open="false"]').waitFor();
    await pause(page);
    await page.emulateMedia({ contrast: 'more' });
    for (const theme of ['dark', 'light']) {
      await page.evaluate(theme => { document.documentElement.dataset.theme = theme; }, theme);
      assert(await scene.evaluate(node => {
        const style = getComputedStyle(node);
        const color = key => style.getPropertyValue('--cw-' + key).trim();
        return color('panel') === color('base') && color('control') === color('tile') && color('line') === color('muted');
      }), 'increased contrast removes translucency in ' + theme + ' mode');
    }
    await page.evaluate(() => document.documentElement.style.setProperty('font-size', '32px', 'important'));
    await verifyFit(page, 'portals at double text size');
    await checkCredits(page);
    await part(page, /Körper/).click();
    await page.locator('.cw-stage[data-open="true"]').waitFor();
    await verifyFit(page, 'clothes at double text size');
  }
  if (width === 390) {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForTimeout(200);
    assert.equal(await page.locator('.cw-stage').getAttribute('data-animate'), 'true', 'the system setting changes nothing');
    await page.keyboard.press('Escape');
    await page.locator('.cw-stage[data-open="false"]').waitFor();
    await libraryTest(page);
  }
}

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
  const middle = await box(page, '.cw-doll'); assert(Math.abs(middle.middle - .50) < .03, JSON.stringify(middle));
  assert.equal(await page.locator('.cloudy-pet').count(), 0);
  assert.match(await layer(page, 'hat').getAttribute('src'), /hat-viking/);
  assert.equal(await page.locator('#cloudtix-workspace-navigation a[href="/dashboard/cloudy"]').count(), 1);
  assert.equal(await page.locator('.cw-door').count(), 3);
  await verifyFit(page,'desktop');
  await checkClouds(page, false);
  await checkCredits(page);
  // Opening an area moves Cloudy to the left and the wardrobe in.
  await part(page, /Kopf/).click();
  await page.locator('.cw-stage[data-open="true"]').waitFor();
  await page.waitForFunction(() => {
    const figure = document.querySelector('.cw-figure'), stage = document.querySelector('.cw-stage');
    return parseFloat(getComputedStyle(figure).left) / stage.clientWidth < .245;
  });
  const left = await box(page, '.cw-doll'), closet = await box(page, '.cw-inside');
  assert(await page.locator('.cw-portals').evaluate(el => {
    const offset = (part, side) => new DOMMatrix(getComputedStyle(el.querySelector('[data-part="' + part + '"] .cw-' + side)).transform).m41;
    return offset('head','west') < 0 && offset('head','east') > 0 && offset('body','west') === 0 && offset('extras','east') === 0;
  }), 'only the active portal opens');
  assert(left.middle < .25 && left.left > -.12, JSON.stringify(left)); assert(closet.left > .4 && closet.right < 1, JSON.stringify(closet));
  assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Kopf');
  // The shelf opens where the worn hat is. Trying on does not save.
  assert.match(await page.locator('.cw-item[aria-pressed="true"]').textContent(), /Wikingerhelm/);
  const seen = new Set(); const previous = page.getByRole('button', { name: 'Vorheriges Regal' }), next = page.getByRole('button', { name: 'Nächstes Regal' });
  while (await previous.isEnabled()) await previous.click();
  for (;;) { for (const name of await page.locator('.cw-item').allTextContents()) seen.add(name); if (!await next.isEnabled()) break; await next.click(); }
  assert.equal(seen.size, 21, 'every hat has a place');
  while (await previous.isEnabled()) await previous.click();
  await next.click(); await page.getByRole('button', { name: 'Zauberhut' }).click(); await page.locator('.cw-doll[data-face=happy]').waitFor(); await shot(page, 'hats');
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
  await pause(page);
  await page.locator('.cw-stage[data-animate="false"]').waitFor();
  // A preference change in another tab must not restart an explicit pause.
  const motion = value => page.evaluate(([id, motion]) => {
    const key = 'cloudtix.cloudy.automation.' + id;
    localStorage.setItem(key, JSON.stringify({ mode: 'auto', motion }));
    window.dispatchEvent(new StorageEvent('storage', { key }));
  }, [uid, value]);
  await motion('off');
  await exact(page, 'Bewegung fortsetzen').waitFor({ state: 'detached' });
  assert.equal(await exact(page, 'Bewegung pausieren').count(), 0);
  await motion('calm');
  await exact(page, 'Bewegung fortsetzen').click();
  await exact(page, 'Bewegung pausieren').waitFor();
  assert.equal(await page.locator('.cw-stage').getAttribute('data-animate'), 'false', 'calm keeps the scene still');
  await exact(page, 'Zufälliger Look').click();
  await page.locator('.cw-doll[data-face="happy"]').waitFor();
  await motion('off');
  await page.locator('.cw-doll[data-face="open"]').waitFor();
  await page.keyboard.press('Escape');
  await motion('full');
  await page.locator('.cw-stage[data-animate="true"]').waitFor();
  console.log('Wear, reload and motion passed. Checking named outfits.');
  await libraryTest(page);
  // Escape closes, a failed save keeps the look on this device.
  await part(page, /Extras/).click(); await wait(200); await page.keyboard.press('Escape'); await wait(300);
  assert.equal(await page.locator('.cw-stage').getAttribute('data-open'), 'false');
  await page.evaluate(() => { window.failSave = true; }); const before = await layer(page, 'hat').getAttribute('src');
  await page.getByRole('button', { name: 'Zufälliger Look' }).click(); await wait(500);
  assert.notEqual(await layer(page, 'hat').getAttribute('src'), before);
  await page.getByRole('button', { name: 'Anziehen' }).click();
  await page.getByText('Dein Look ist hier gespeichert', { exact: false }).waitFor();
  // A read failure must not look like a genuinely empty account.
  // Keep the outage active through the Strict Mode remount as well.
  const pathOutfits = '**/api/bot/bot/account/' + uid + '/companion/outfits';
  const unavailable = route => route.fulfill({status:503});
  await page.route(pathOutfits, unavailable);
  await exact(page,'Meine Outfits').click();
  await page.locator('.cw-gallery [role=alert]').waitFor();
  assert.equal(await page.locator('.cw-empty').count(),0);
  await page.unroute(pathOutfits, unavailable);
  await exact(page.locator('.cw-gallery'),'Neu laden').click();
  await page.locator('.cw-empty').waitFor();
  await page.keyboard.press('Escape');
  await page.evaluate(() => localStorage.setItem('language','en'));
  await page.reload();
  await checkCredits(page, true);
  await exact(page,'My outfits').click();
  await exact(page.locator('.cw-gallery'),'Enter code').click();
  await page.locator('.cw-gallery input').fill('CT1-SKY-SPROUT-NONE-0');
  await exact(page.locator('.cw-gallery'),'Try on').click();
  await page.locator('.cw-status').getByText('Sky blue · Sprout').waitFor();
  await page.context().close();

  for (const width of [320, 390, 768, 1024]) {
    console.log('Checking '+width+'px');
    page = await open({ viewport: { width, height: 844 }, hasTouch: width < 800, isMobile: width < 800 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}px scrolls sideways`);
    await wait(700); await shot(page, `w${width}`);
    await mobileTests(page, width);
    await page.context().close();
  }
  assert.deepEqual(missing, []); assert.deepEqual(errors, []);
  console.log('Wardrobe: all shelves, wear, offline fallback, library, sharing, stale edits, swipes, keyboard, motion, themes, targets and widths passed.');
})().catch(error => { console.error(error); console.error(log.slice(-900)); process.exitCode = 1; }).finally(async () => {
  await browser?.close(); server?.kill(); await wait(300); fs.rmSync(work, { recursive: true, force: true });
});
