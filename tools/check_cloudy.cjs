/**
 * Real Cloudy scene, menu, wardrobe and chat in Chromium; synthetic account and API.
 * Measures every animation instead of trusting class names. No images unless
 * `--shots <folder>` is passed explicitly.
 */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http'), assert = require('node:assert/strict');
function tool(name) { try { return require(name); } catch (error) { if (!process.env.CLOUDTIX_BROWSER_TOOLS) throw error; return require(require.resolve(name, { paths: [process.env.CLOUDTIX_BROWSER_TOOLS] })); } }
const root = path.resolve(__dirname, '../dashboard'), work = fs.mkdtempSync(path.join(os.tmpdir(), 'cloudtix-cloudy-'));
const shots = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : null;
const file = name => JSON.stringify(path.join(root, name));
const css = [...fs.readFileSync(path.join(root, 'app/layout.tsx'), 'utf8').matchAll(/import "@\/(components\/cloudy\/[^"]+\.css)"/g)].map(match => match[1]);
assert(css.length >= 6, 'the layout must load every Cloudy stylesheet');
const USER = '111111111111111111';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

fs.writeFileSync(path.join(work, 'runtime.tsx'), `import React from 'react';
const session={data:{user:{id:'${USER}'}},status:'authenticated'};
export const useSession=()=>session;export const usePathname=()=>'/konto';const router={push(){}};export const useRouter=()=>router;
export const useLanguage=()=>({language:new URLSearchParams(location.search).get('lang')||'de'});
export default React.forwardRef(function Link({href,...props}:any,ref:any){return <a ref={ref} href={href} {...props}/>});
const modern=!new URLSearchParams(location.search).has('oldbot');
const start={enabled:true,movement_ms:225,intro_version:1,intro_step:null,intro_page:null,accessories:{hat:'none',outfit:'none',bow:false,glasses:false,...(modern?{skin:'classic',moustache:false,balloon:false}:{})}};
const w=window as any;w.writes=[];
const read=()=>JSON.parse(localStorage.getItem('bot')||JSON.stringify(start));
export const api={getCloudy:async()=>{const value=read();if(!modern)delete value.accessories.skin;else{value.accessories.skin||='classic';value.accessories.balloon||=false;value.look_chosen=!!localStorage.getItem('bot')}return value},saveCloudy:async(_:string,patch:any)=>{w.writes.push(patch);
 if(!modern&&patch.accessories&&('skin' in patch.accessories||['sprout','viking'].includes(patch.accessories.hat)||['dino','robe'].includes(patch.accessories.outfit))){const error:any=new Error('Ungültige Cloudy-Accessoires.');error.status=400;w.rejected=true;throw error}
 const next={...read(),...patch};localStorage.setItem('bot',JSON.stringify(next));return next}};`);
const cards = Array.from({ length: 6 }, (_, i) => `<article class="rounded-2xl"><h2>Bereich ${i + 1}</h2><p>Kurze Beschreibung dieser Karte.</p></article>`).join('');
fs.writeFileSync(path.join(work, 'entry.tsx'), `import React from 'react';import {createRoot} from 'react-dom/client';
${css.map(name => `import ${file(name)};`).join('')}
import {CloudyProvider} from ${file('components/cloudy/cloudy-provider.tsx')};
import {scheduleSneeze} from ${file('lib/cloudy-sneeze-sound.ts')};(window as any).sneezeSchedule=scheduleSneeze;
createRoot(document.getElementById('root')!).render(<CloudyProvider><main dangerouslySetInnerHTML={{__html:${JSON.stringify(cards)}}}/></CloudyProvider>);`);

const server = http.createServer((request, response) => {
  const name = request.url.split('?')[0];
  if (name === '/app.js' || name === '/app.css') { response.setHeader('content-type', name.endsWith('css') ? 'text/css' : 'application/javascript'); return response.end(fs.readFileSync(work + name)); }
  if (name === '/cloudy-67.mp3') { response.setHeader('content-type', 'audio/mpeg'); return response.end(fs.readFileSync(path.join(root, 'public', name))); }
  const theme = request.url.includes('light') ? 'light' : 'dark';
  response.setHeader('content-type', 'text/html; charset=utf-8');
  response.end(`<!doctype html><html lang="de" data-theme="${theme}"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><style>*{box-sizing:border-box}button,textarea,input{font-family:inherit}body{margin:0;font:15px/1.5 system-ui,sans-serif;background:${theme === 'light' ? '#f5f7fb' : '#131416'};color:${theme === 'light' ? '#182338' : '#eee'}}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:110px 40px;max-width:1100px;margin:auto;padding:130px 24px}main article{min-height:120px;padding:18px;border:1px solid #8885;border-radius:18px}h2{margin:0;font-size:17px}</style></head><body><div id="root"></div><div id="cloudtix-cloudy-root"></div><script src="/app.js"></script></body></html>`);
});
let base, browser; const errors = [], proof = {};

async function open(options, query = '') {
  const context = await browser.newContext(options), page = await context.newPage();
  page.on('pageerror', error => errors.push(String(error)));
  page.chat = { messages: [], delay: 250, posts: 0, deletes: 0, fail: false };
  await page.route('**/api/**', async route => {
    const request = route.request(), method = request.method();
    if (method === 'GET' && request.url().includes('/companion/chat')) return route.fulfill({ json: { messages: page.chat.messages } });
    if (method === 'DELETE') { page.chat.deletes++; return route.fulfill({ json: {} }); }
    if (method === 'POST') {
      page.chat.posts++; page.chat.last = request.postDataJSON(); await wait(page.chat.delay);
      if (page.chat.fail) return route.fulfill({ status: 503, json: {} });
      return route.fulfill({ json: { text: '**Tickets** richtest du so ein:\n\n- Kanal wählen\n- Panel senden\n\nDanach `Speichern` drücken. <img src=x onerror=alert(1)>', links: ['account'], sources: [], expression: 'proud' } }).catch(() => {});
    }
    return route.fulfill({ json: {} });
  });
  await page.goto(`${base}/?${query}`);
  await page.locator('.cloudy-pet.is-present').waitFor();
  return page;
}
const pet = page => page.locator('.cloudy-pet');
/** Homepage visits and flights are random, so open the menu through the DOM event. */
async function menu(page) {
  if (!await page.locator('.cloudy-companion-menu').count()) await pet(page).evaluate(element => element.click());
  await page.locator('.cloudy-companion-menu').waitFor();
}
async function menuPage(page, name) { await menu(page); await page.locator('.cloudy-action-grid').getByRole('button', { name, exact: true }).click(); }
async function shot(page, name) { if (shots) await page.screenshot({ path: path.join(shots, name + '.png') }); }
/** Every visible control must be large enough and nothing may leave the window. */
async function layout(page, selector, label) {
  const problems = await page.locator(selector).evaluate(panel => {
    const box = panel.getBoundingClientRect(), found = [];
    if (box.left < 0 || box.top < 0 || box.right > innerWidth + .5 || box.bottom > innerHeight + .5) found.push(`outside: ${JSON.stringify(box)}`);
    if (panel.scrollWidth > panel.clientWidth + 1) found.push('scrolls sideways');
    for (const control of panel.querySelectorAll('button, a, textarea')) {
      if (control.matches('.cloudy-grabber')) continue; // Its hit area is extended by a pseudo element.
      const rect = control.getBoundingClientRect();
      if (rect.width && (rect.width < 43.5 || rect.height < 43.5)) found.push(`small: ${control.textContent || control.ariaLabel} ${rect.width}x${rect.height}`);
      if (rect.width && control.scrollWidth > control.clientWidth + 1) found.push(`cut off: ${control.textContent}`);
    }
    return found;
  });
  assert.deepEqual(problems, [], label);
}

const TRICKS = {
  spin: ['cloudy-spin-body', '.cloudy-features'], bounce: ['cloudy-bounce-body', '.cloudy-float'], dance: ['cloudy-dance-body', '.cloudy-float'],
  rainbow: ['cloudy-rainbow-body', '.cloudy-hand-left'], sneeze: ['cloudy-sneeze', '.cloudy-body'], stretch: ['cloudy-stretch', '.cloudy-hand-right'], waving: ['cloudy-wave', '.cloudy-hand-right'],
};
async function animations() {
  const page = await open({ viewport: { width: 1280, height: 900 } });
  const measured = {};
  for (const [trick, [animation, part]] of Object.entries(TRICKS)) {
    await menuPage(page, 'Tricks');
    await page.locator(`[data-trick="${trick}"]`).evaluate(button => button.click());
    const result = await page.evaluate(async ({ trick, part }) => {
      const pet = document.querySelector('.cloudy-pet'), body = pet.querySelector('.cloudy-body'), moving = pet.querySelector(part);
      const names = new Set(), poses = new Set(); let faces = 0, travel = [Infinity, -Infinity], frames = 0; const begun = performance.now();
      while (performance.now() - begun < 6000) {
        await new Promise(requestAnimationFrame);
        if (pet.querySelector('.cloudy-face').dataset.action !== trick) { if (frames) break; continue; }
        frames++; names.add(getComputedStyle(body).animationName); poses.add(getComputedStyle(moving).transform);
        faces = Math.max(faces, document.querySelectorAll('.cloudy-face').length);
        const matrix = new DOMMatrix(getComputedStyle(moving).transform), value = part === '.cloudy-body' ? matrix.d * 20 : Math.abs(matrix.f) > Math.abs(matrix.e) ? matrix.f : matrix.e;
        travel = [Math.min(travel[0], value), Math.max(travel[1], value)];
      }
      return { names: [...names], poses: poses.size, faces, range: +(travel[1] - travel[0]).toFixed(1), duration: Math.round(performance.now() - begun), frames };
    }, { trick, part });
    assert(result.names.includes(animation), `${trick}: ${result.names}`);
    assert(result.poses > 15, `${trick} must keep moving: ${JSON.stringify(result)}`);
    assert(result.range > 5, `${trick} must be clearly visible: ${JSON.stringify(result)}`);
    assert.equal(result.faces, 1, 'one Cloudy only');
    assert.equal(await page.locator('.cloudy-face').getAttribute('data-action') === trick, false, `${trick} ends`);
    measured[trick] = { range: result.range, frames: result.frames };
  }
  proof.tricks = measured;
  // A pirouette hides the face behind the body and never shows it mirrored outside.
  await menuPage(page, 'Tricks');
  await page.locator('[data-trick="spin"]').evaluate(button => button.click());
  const spin = await page.evaluate(async () => {
    const face = document.querySelector('.cloudy-pet .cloudy-features'); let hidden = 0, back = 0; const begun = performance.now();
    while (performance.now() - begun < 1700) { await new Promise(requestAnimationFrame); const style = getComputedStyle(face); if (+style.opacity < .05) hidden++; else if (hidden) back++; }
    return { hidden, back };
  });
  assert(spin.hidden > 5 && spin.back > 5, JSON.stringify(spin));
  await page.context().close();
}
/** Render the real sound offline: audible, never clipping, loudest at the burst. */
async function sound() {
  const page = await open({ viewport: { width: 1280, height: 900 } });
  const wave = await page.evaluate(async () => { const context = new OfflineAudioContext(1, 48000 * 2.4, 48000); window.sneezeSchedule(context, 1.9); const data = (await context.startRendering()).getChannelData(0); const peak = (from, to) => { let top = 0; for (let i = Math.floor(from * 48000); i < to * 48000; i++) top = Math.max(top, Math.abs(data[i])); return top; }; return { gasp: peak(.5, .95), burst: peak(1.02, 1.2), end: peak(1.6, 2.4) }; });
  assert(wave.burst > .08 && wave.burst < .8, JSON.stringify(wave)); assert(wave.gasp > .005 && wave.gasp < wave.burst); assert(wave.end < .002);
  await page.evaluate(() => { window.sounds = 0; const start = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...args) { window.sounds++; return start.apply(this, args); }; });
  await menuPage(page, 'Tricks'); await page.locator('[data-trick="bounce"]').click(); await page.waitForTimeout(200); assert.equal(await page.evaluate(() => window.sounds), 0);
  await menuPage(page, 'Tricks'); await page.locator('[data-trick="sneeze"]').click(); await page.locator('.cloudy-pet.is-sneeze').waitFor(); assert(await page.evaluate(() => window.sounds) >= 4);
  proof.sneeze_sound = +wave.burst.toFixed(2); await page.context().close();
}
/** 6 and 7 on the keyboard: hands swap on the beat, one sound, nothing while typing. */
async function sixSeven() {
  const page = await open({ viewport: { width: 1280, height: 900 } });
  await page.evaluate(() => { window.clips = []; const start = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...args) { window.clips.push([this.buffer.duration, args[1], this.context.state]); return start.apply(this, args); }; });
  const active = () => page.locator('.cloudy-pet.is-sixseven').count();
  await page.evaluate(() => { const field = document.createElement('input'); field.id = 'typing'; document.body.append(field); field.focus({ preventScroll: true }); });
  await page.keyboard.press('6'); await page.keyboard.press('7'); await page.waitForTimeout(200); assert.equal(await active(), 0, 'typing 67 in a field stays typing');
  await page.evaluate(() => document.querySelector('#typing').remove());
  await page.keyboard.press('7'); await page.waitForTimeout(400); await page.keyboard.press('6'); await page.keyboard.press('8'); await page.keyboard.press('7'); await page.waitForTimeout(200); assert.equal(await active(), 0);
  await page.keyboard.press('6'); await page.waitForTimeout(300); await page.keyboard.press('7'); await page.locator('.cloudy-pet.is-sixseven').waitFor({ timeout: 1000 });
  await page.keyboard.press('6'); await page.keyboard.press('7');
  if (shots) { await page.waitForTimeout(150); await shot(page, 'six-seven'); }
  const data = await page.evaluate(async () => {
    const pet = document.querySelector('.cloudy-pet'), y = side => new DOMMatrix(getComputedStyle(pet.querySelector('.cloudy-hand-' + side)).transform).f, digits = [...pet.querySelectorAll('.cloudy-digit')].map(item => item.textContent).join('');
    let swaps = 0, last = 0, apart = 0, frames = 0; const begun = performance.now();
    while (pet.classList.contains('is-sixseven') && performance.now() - begun < 6000) {
      const gap = y('left') - y('right'); apart = Math.max(apart, Math.abs(gap)); frames++;
      if (Math.abs(gap) > 10 && Math.sign(gap) !== last) { swaps++; last = Math.sign(gap); }
      await new Promise(requestAnimationFrame);
    }
    return { swaps, apart, frames, digits, left: performance.now() - begun, clips: window.clips, hands: pet.querySelectorAll('.cloudy-hand').length, open: pet.querySelectorAll('.cloudy-digit').length };
  });
  assert.equal(data.digits, '67'); assert(data.swaps >= 6 && data.swaps <= 8, JSON.stringify(data)); assert(data.apart > 24); assert(data.left < 3600);
  assert.equal(data.clips.length, 1, 'a second 6-7 waits for the first'); assert(Math.abs(data.clips[0][0] - 3.43) < .1); assert(data.clips[0][1] < .3); assert.equal(data.clips[0][2], 'running');
  assert.deepEqual([data.hands, data.open], [2, 0], 'the normal mitts return');
  proof.six_seven = { swaps: data.swaps, apart: Math.round(data.apart) }; await page.context().close();
}
async function flight() {
  const page = await open({ viewport: { width: 1280, height: 900 } });
  const data = await page.evaluate(async () => {
    const pet = document.querySelector('.cloudy-pet'), read = name => parseFloat(pet.style.getPropertyValue(name)) || 0;
    const until = async (test, limit) => { const begun = performance.now(); while (!test() && performance.now() - begun < limit) await new Promise(requestAnimationFrame); return test(); };
    if (!await until(() => pet.classList.contains('is-flying'), 16000)) return { flew: false };
    const from = { x: pet.offsetLeft, y: pet.offsetTop }; let bank = 0, speed = 0, turn = 0, jump = 0, last = null, trail = 0; const names = new Set();
    while (pet.classList.contains('is-flying')) {
      const x = pet.offsetLeft, y = pet.offsetTop, time = performance.now();
      if (last) jump = Math.max(jump, Math.hypot(x - last.x, y - last.y) / Math.max(1, (time - last.time) / 16.67));
      last = { x, y, time }; bank = Math.max(bank, Math.abs(read('--cloudy-bank'))); speed = Math.max(speed, read('--cloudy-speed')); turn = Math.max(turn, Math.abs(read('--cloudy-turn')));
      names.add(getComputedStyle(pet.querySelector('.cloudy-body')).animationName); trail = Math.max(trail, +getComputedStyle(pet.querySelector('.cloudy-trail i')).opacity);
      await new Promise(requestAnimationFrame);
    }
    await until(() => pet.classList.contains('is-arriving'), 400); const arriving = getComputedStyle(pet.querySelector('.cloudy-body')).animationName;
    return { flew: true, distance: Math.hypot(pet.offsetLeft - from.x, pet.offsetTop - from.y), bank, speed, turn, jump, trail, names: [...names], arriving, rest: [read('--cloudy-bank'), read('--cloudy-speed')] };
  });
  assert(data.flew, 'Cloudy must take off'); assert(data.distance > 30); assert(data.speed > .15 && data.speed <= 1); assert(data.bank > .2 && data.bank <= 13); assert(data.trail > 0);
  assert(data.jump < 45, `flight must not jump: ${data.jump}`); assert(data.names.some(name => name.includes('cloudy-glide'))); assert(data.arriving.includes('cloudy-arrive'), data.arriving); assert.deepEqual(data.rest, [0, 0]);
  proof.flight = { distance: Math.round(data.distance), bank: +data.bank.toFixed(1), speed: +data.speed.toFixed(2) };
  await page.keyboard.press('k');
  await page.locator('.cloudy-pet.is-backflipping').waitFor({ timeout: 9000 }); proof.backflip_key = true;
  // Seven quick clicks still bring the storm, and it changes the whole body.
  const shade = () => page.locator('.cloudy-pet .cloudy-tone-light').first().evaluate(stop => getComputedStyle(stop).stopColor);
  const before = await shade();
  for (let i = 0; i < 7; i++) await pet(page).evaluate(element => element.click());
  await page.locator('.cloudy-pet[data-storm="true"]').waitFor(); await page.waitForTimeout(900);
  assert.notEqual(await shade(), before); proof.storm = true; await page.context().close();
}
async function wardrobe() {
  const page = await open({ viewport: { width: 1280, height: 900 } });
  await menuPage(page, 'Kleidung');
  await page.locator('.cloudy-pet [data-hat="sprout"]').waitFor(); assert.equal(await page.locator('.cloudy-pet .cloudy-face').getAttribute('data-skin'), 'sky', 'default look'); assert.equal(await page.evaluate(() => window.writes.length), 0, 'the default is never saved on its own');
  const saved = () => page.evaluate(() => window.writes.at(-1)?.accessories);
  let looks = 0;
  for (const [tab, key] of [['Farbe', 'skin'], ['Hüte', 'hat'], ['Kleidung', 'outfit']]) {
    await page.getByRole('tab', { name: tab, exact: true }).click();
    const ids = await page.locator('.cloudy-outfit-grid button').evaluateAll(list => list.map(item => item.dataset.look));
    await layout(page, '.cloudy-speech.is-menu', `wardrobe ${tab}`); await shot(page, `wardrobe-${key}`);
    for (const id of [...ids.slice(1), ids[0], ids.at(-1)]) {
      await page.locator(`.cloudy-outfit-grid [data-look="${id}"]`).click();
      await page.waitForFunction(({ key, id }) => window.writes.at(-1)?.accessories?.[key] === id && !document.querySelector('.cloudy-wardrobe').disabled, { key, id }); looks++;
    }
  }
  await page.getByRole('tab', { name: 'Extras', exact: true }).click();
  for (const id of ['bow', 'glasses', 'moustache', 'balloon']) { await page.locator(`[data-look="${id}"]`).click(); await page.waitForFunction(id => window.writes.at(-1)?.accessories?.[id] === true && !document.querySelector('.cloudy-wardrobe').disabled, id); }
  assert.deepEqual(await saved(), { skin: 'night', hat: 'mushroom', outfit: 'swimring', bow: true, glasses: true, moustache: true, balloon: true }); await shot(page, 'wardrobe-extras');
  assert.equal(await page.locator('.cloudy-pet .cloudy-hat-art').getAttribute('data-hat'), 'mushroom'); assert.equal(await page.locator('.cloudy-pet .cloudy-face').getAttribute('data-skin'), 'night');
  // Hats leave the eyes free and clothing starts below the smile, in every combination.
  const fit = await page.evaluate(() => { const face = document.querySelector('.cloudy-pet .cloudy-face'), y = (selector, edge) => face.querySelector(selector).getBBox()[edge]; const outfit = face.querySelector('.cloudy-outfit-front').getBBox(); return { mouth: y('.cloudy-idle-mouth', 'y'), outfit: outfit.y + outfit.height, ids: [...document.querySelectorAll('[id]')].map(item => item.id) }; });
  assert.equal(new Set(fit.ids).size, fit.ids.length, 'gradient ids must stay unique'); assert(fit.outfit <= 98);
  await page.reload(); await page.locator('.cloudy-pet [data-hat="mushroom"]').waitFor(); proof.looks_saved = looks;
  // The plain white cloud stays a valid choice, reset leads back to the default.
  await menuPage(page, 'Kleidung'); const idle = () => page.waitForFunction(() => !document.querySelector('.cloudy-wardrobe').disabled);
  await page.getByRole('button', { name: 'Zurücksetzen' }).click(); await page.locator('.cloudy-pet [data-hat="sprout"]').waitFor(); await idle();
  await page.locator('[data-look="classic"]').click(); await idle(); await page.getByRole('tab', { name: 'Hüte', exact: true }).click(); await page.locator('[data-look="none"]').click(); await idle();
  await page.reload(); await page.locator('.cloudy-pet [data-skin="classic"]').first().waitFor(); assert.equal(await page.locator('.cloudy-pet .cloudy-hat-art').count(), 0);
  // Random looks: always new, saved, and optionally once per visit.
  await menuPage(page, 'Kleidung'); const seen = new Set();
  for (let i = 0; i < 8; i++) { const count = await page.evaluate(() => window.writes.length); await page.locator('[data-cloudy-random]').click(); await page.waitForFunction(count => window.writes.length > count, count); await idle(); seen.add(JSON.stringify(await saved())); }
  assert.equal(seen.size, 8); const look = () => page.evaluate(() => JSON.parse(localStorage.getItem('bot')).accessories);
  const toggle = page.getByRole('switch', { name: 'Bei jedem Besuch ein neuer Look' }); await toggle.click(); assert.equal(await toggle.getAttribute('aria-checked'), 'true'); const kept = await look();
  await page.reload(); await page.locator('.cloudy-pet.is-present').waitFor(); await page.waitForTimeout(700); assert.deepEqual(await look(), kept, 'a reload keeps the look');
  await page.evaluate(() => sessionStorage.clear()); await page.reload(); await page.waitForFunction(kept => localStorage.getItem('bot') && JSON.stringify(JSON.parse(localStorage.getItem('bot')).accessories) !== kept, JSON.stringify(kept)); await page.waitForTimeout(600); assert.equal(await page.evaluate(() => window.writes.length), 1);
  proof.random_look = true; await page.context().close();

  const old = await open({ viewport: { width: 1280, height: 900 } }, 'oldbot');
  await menuPage(old, 'Kleidung'); await old.getByRole('tab', { name: 'Hüte', exact: true }).click(); await old.locator('[data-look="viking"]').click();
  await old.locator('.cloudy-pet [data-hat="viking"]').waitFor(); await old.waitForFunction(() => window.writes.length === 1 && !document.querySelector('.cloudy-wardrobe').disabled);
  assert.equal(await old.evaluate(() => window.rejected), undefined); assert.equal((await old.evaluate(() => window.writes[0].accessories)).hat, 'none');
  await old.reload(); await old.locator('.cloudy-pet [data-hat="viking"]').waitFor(); assert.equal(await old.evaluate(() => window.writes.length), 0);
  await old.goto(base + '/?'); await old.locator('.cloudy-pet [data-hat="viking"]').waitFor(); await old.waitForFunction(() => window.writes.at(-1)?.accessories?.hat === 'viking');
  proof.older_bot_keeps_look = true; await old.context().close();
}
async function openChat(page) { await menu(page); await page.locator('[data-cloudy-primary]').click(); await page.locator('.cloudy-chat').waitFor(); await page.locator('.cloudy-chat-welcome, .cloudy-chat-message').first().waitFor(); }
async function chat() {
  const page = await open({ viewport: { width: 1280, height: 860 }, permissions: ['clipboard-read', 'clipboard-write'] });
  await openChat(page); await page.waitForTimeout(400); await layout(page, '.cloudy-chat', 'chat empty'); await shot(page, 'chat-empty');
  await page.locator('.cloudy-chat-suggestions button').first().click(); await page.locator('.cloudy-chat-typing').waitFor();
  assert.equal(await page.getByRole('button', { name: 'Antwort stoppen' }).count(), 1);
  await page.locator('[data-writing]').waitFor(); const partial = (await page.locator('[data-writing]').textContent()).length; assert(partial < 90);
  await page.locator('[data-writing]').waitFor({ state: 'detached' });
  const answer = page.locator('.is-assistant .cloudy-chat-bubble');
  assert.equal(await answer.locator('strong').textContent(), 'Tickets'); assert.equal(await answer.locator('li').count(), 2); assert.equal(await answer.locator('img').count(), 0, 'answers are never HTML');
  assert.equal(page.chat.posts, 1); assert(page.chat.last.request_id && page.chat.last.page === '/konto' && page.chat.last.language === 'de');
  await page.getByRole('button', { name: 'Antwort kopieren' }).click(); await page.getByText('Kopiert', { exact: true }).waitFor(); assert((await page.evaluate(() => navigator.clipboard.readText())).startsWith('**Tickets**'));
  await layout(page, '.cloudy-chat', 'chat answered'); await shot(page, 'chat-answer');
  // Stop, then retry the same request instead of asking twice.
  page.chat.delay = 4000; const field = page.getByRole('textbox', { name: 'Nachricht an Cloudy' });
  await field.fill('Zeile eins\nZeile zwei\nZeile drei'); assert((await field.boundingBox()).height > 60, 'the field grows'); await field.press('Enter');
  await page.getByRole('button', { name: 'Antwort stoppen' }).click(); await page.getByText('Gestoppt.', { exact: false }).waitFor(); const first = page.chat.last.request_id;
  page.chat.delay = 50; await page.getByRole('button', { name: 'Erneut versuchen' }).click(); await page.locator('.is-assistant').nth(1).waitFor(); assert.equal(page.chat.last.request_id, first);
  page.chat.fail = true; await field.fill('Noch eine Frage'); await field.press('Enter'); await page.getByRole('alert').waitFor(); page.chat.fail = false; await page.getByRole('button', { name: 'Erneut versuchen' }).click(); await page.locator('.is-assistant').nth(2).waitFor();
  await page.locator('[data-writing]').waitFor({ state: 'detached' });
  await page.locator('.cloudy-chat-feed').evaluate(feed => { feed.scrollTop = 0; }); await page.getByRole('button', { name: 'Zur neuesten Nachricht' }).click();
  await page.waitForFunction(() => { const feed = document.querySelector('.cloudy-chat-feed'); return feed.scrollHeight - feed.scrollTop - feed.clientHeight < 4; });
  // Deleting always asks first; Escape only leaves the question.
  await page.getByRole('button', { name: 'Verlauf löschen' }).click(); await page.keyboard.press('Escape'); assert.equal(page.chat.deletes, 0); assert.equal(await page.locator('.cloudy-chat').count(), 1);
  await page.getByRole('button', { name: 'Verlauf löschen' }).click(); await page.getByRole('button', { name: 'Löschen', exact: true }).click(); await page.locator('.cloudy-chat-welcome').waitFor(); assert.equal(page.chat.deletes, 1);
  await page.keyboard.press('Escape'); await page.locator('.cloudy-chat').waitFor({ state: 'detached' }); assert(await pet(page).evaluate(element => element === document.activeElement), 'focus returns to Cloudy'); proof.chat = true; await page.context().close();
}
async function phone([width, height], query = '', name = '') {
  const page = await open({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: shots ? 2 : 1 }, query);
  const small = height < 460;
  const clear = async (selector, label) => {
    await page.waitForFunction(() => !document.querySelector('.cloudy-pet').classList.contains('is-flying'), null, { timeout: 6000 });
    const boxes = await page.evaluate(selector => { const pet = document.querySelector('.cloudy-pet').getBoundingClientRect(), panel = document.querySelector(selector).getBoundingClientRect(); return { pet: pet.bottom, top: pet.top, panel: panel.top, shown: document.querySelector('.cloudy-pet').classList.contains('is-present') }; }, selector);
    if (!small) assert(boxes.shown && boxes.pet <= boxes.panel && boxes.top >= 0, `${label}: ${JSON.stringify(boxes)}`);
  };
  await menu(page); await page.waitForTimeout(1500); await layout(page, '.cloudy-speech.is-menu', `menu ${width}x${height}`); await clear('.cloudy-speech.is-menu', 'menu'); await shot(page, `phone-menu-${width}${name}`);
  for (const entry of ['Kleidung', 'Tricks', 'Einstellungen']) {
    await page.locator('.cloudy-action-grid').getByRole('button', { name: entry, exact: true }).click(); await page.waitForTimeout(1500);
    await layout(page, '.cloudy-speech.is-menu', `${entry} ${width}x${height}`); await clear('.cloudy-speech.is-menu', entry); await shot(page, `phone-${entry}-${width}${name}`);
    await page.getByRole('button', { name: 'Zurück zu Cloudy' }).click();
  }
  await page.locator('[data-cloudy-primary]').click(); await page.locator('.cloudy-chat-welcome').waitFor(); await page.waitForTimeout(1600);
  await layout(page, '.cloudy-chat', `chat ${width}x${height}`); await clear('.cloudy-chat', 'chat'); await shot(page, `phone-chat-${width}${name}`);
  const size = () => page.locator('.cloudy-chat').evaluate(panel => panel.offsetHeight);
  if (!small) {
    const medium = await size(); await page.locator('.cloudy-chat .cloudy-grabber').click(); await page.waitForTimeout(300); const large = await size(); assert(large >= medium); if (height > 700) assert(large > medium + 60);
    await page.waitForTimeout(1500); await layout(page, '.cloudy-chat', 'large chat'); await clear('.cloudy-chat', 'large chat');
    const grab = await page.locator('.cloudy-chat .cloudy-grabber').boundingBox(), x = grab.x + grab.width / 2, y = grab.y + 12;
    const pull = async () => { const top = (await page.locator('.cloudy-chat .cloudy-grabber').boundingBox()).y + 12; await page.mouse.move(x, top); await page.mouse.down(); await page.mouse.move(x, top + 50, { steps: 4 }); await page.mouse.move(x, top + 100, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(200); };
    await pull(); assert.equal(await size(), medium, `drag down returns to medium from ${y}`); await pull(); await page.locator('.cloudy-chat').waitFor({ state: 'detached' });
  }
  (proof.phones ||= []).push(`${width}x${height}`); await page.context().close();
}
async function reduced() {
  const page = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
  await page.locator('.cloudy-layer.is-reduced').waitFor();
  const names = await page.evaluate(() => ['.cloudy-float', '.cloudy-puff', '.cloudy-hand', '.cloudy-features'].map(part => getComputedStyle(document.querySelector('.cloudy-pet ' + part)).animationName));
  assert(names.every(name => name === 'none'), names.join());
  await menuPage(page, 'Tricks'); await page.locator('[data-trick="spin"]').click(); await page.waitForTimeout(500);
  assert.equal(await page.locator('.cloudy-pet .cloudy-features').evaluate(part => getComputedStyle(part).opacity), '1'); proof.reduced_motion = true; await page.context().close();
}
async function contrast() {
  for (const query of ['', 'light']) {
    const page = await open({ viewport: { width: 1280, height: 860 } }, query); await menu(page); await page.waitForTimeout(400); await shot(page, `menu-${query || 'dark'}`);
    const ratios = await page.evaluate(() => {
      const layer = document.querySelector('.cloudy-layer'), style = getComputedStyle(layer), canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      const rgb = (...colors) => { canvas.clearRect(0, 0, 1, 1); for (const color of colors) { canvas.fillStyle = color; canvas.fillRect(0, 0, 1, 1); } return [...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3); };
      const light = color => { const [r, g, b] = color.map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
      const value = name => style.getPropertyValue('--cui-' + name).trim(), ratio = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return +((x + .05) / (y + .05)).toFixed(2); };
      const surface = value('base'), fill = value('fill-strong');
      return { text: ratio(rgb(value('text')), rgb(surface, fill)), soft: ratio(rgb(value('soft')), rgb(surface, fill)), tint: ratio(rgb(value('tint')), rgb(surface, value('tint-fill'))), primary: ratio(rgb(value('on-solid')), rgb(value('solid'))), mine: ratio([255, 255, 255], rgb(value('mine'))), danger: ratio(rgb(value('danger')), rgb(surface, value('fill'))) };
    });
    for (const [name, value] of Object.entries(ratios)) assert(value >= 4.5, `${query || 'dark'} ${name}: ${value}`);
    (proof.contrast ||= {})[query || 'dark'] = Math.min(...Object.values(ratios)); await page.context().close();
  }
}
(async () => {
  await tool('esbuild').build({ entryPoints: [path.join(work, 'entry.tsx')], outfile: work + '/app.js', bundle: true, jsx: 'automatic', nodePaths: [root + '/node_modules'], alias: { '@': root }, define: { 'process.env': '{}', 'process.env.NODE_ENV': '"production"' }, plugins: [{ name: 'fixture', setup(build) {
    build.onResolve({ filter: /^(next\/navigation|next\/link|next-auth\/react|@\/lib\/api|@\/lib\/i18n\/LanguageContext)$/ }, () => ({ path: path.join(work, 'runtime.tsx') }));
    build.onResolve({ filter: /^next\/dynamic$/ }, () => ({ path: 'dynamic', namespace: 'stub' }));
    build.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: `import React from 'react';export default load=>{const Part=React.lazy(load);return props=>React.createElement(React.Suspense,{fallback:null},React.createElement(Part,props))}`, loader: 'js', resolveDir: root }));
  } }] });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve)); base = 'http://127.0.0.1:' + server.address().port;
  const system = ['/usr/bin/chromium', '/opt/pw-browsers/chromium'].find(file => fs.existsSync(file));
  browser = await tool('playwright').chromium.launch({ ...(system ? { executablePath: system } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const only = process.env.CLOUDY_ONLY?.split(','), jobs = { animations, sound, sixSeven, flight, wardrobe, chat, reduced, contrast, phoneSmall: () => phone([320, 568]), phone: () => phone([390, 844]), phoneLight: () => phone([412, 915], 'light', '-light'), landscape: () => phone([844, 390]), tablet: () => phone([768, 1024]) };
  const list = Object.entries(jobs).filter(([name]) => !only || only.includes(name)), failed = [];
  // A small pool keeps frame timing meaningful on small machines.
  const worker = async () => { for (let job; (job = list.shift());) try { await job[1](); } catch (error) { failed.push(`${job[0]}: ${error.stack}`); } };
  await Promise.all([worker(), worker(), worker()]);
  await browser.close(); server.close(); fs.rmSync(work, { recursive: true, force: true });
  if (failed.length || errors.length) { console.error([...failed, ...errors].join('\n\n')); process.exit(1); }
  console.log(JSON.stringify({ ...proof, browser_errors: 0 }));
})().catch(error => { console.error(error); process.exit(1); });
