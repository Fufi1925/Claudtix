/** Language question and guided setup: first visit, saving, resuming, rights, failures, phone, keyboard and reduced motion. Called by check_user_dashboard.cjs. */
const assert = require('node:assert/strict');

/** Stands in for the server layout: reads once, then stays mounted across pages of the server. Only active for this check. */
exports.host = `'use client';
import {useEffect,useState} from 'react';import {usePathname} from 'next/navigation';
import {api} from '@/lib/api';import {CloudyProvider} from '@/components/cloudy/cloudy-provider';
import {GuildSetupBoundary} from '@/components/dashboard/setup/setup-boundary';
export function SetupHost({children}){
  const id=usePathname().split('/')[3];const [state,setState]=useState(null);
  useEffect(()=>{if(!localStorage.getItem('ct-test-setup')||!id)return;let alive=true;api.getGuildSetup(id).catch(()=>null).then(setup=>{if(alive)setState({id,setup});});return()=>{alive=false};},[id]);
  if(typeof window==='undefined'||!state||state.id!==id)return <>{children}</>;
  return <CloudyProvider><GuildSetupBoundary key={id} guildId={id} initial={state.setup} canEdit={!localStorage.getItem('ct-test-readonly')} guildName="Testgemeinschaft">{children}</GuildSetupBoundary></CloudyProvider>;
}`;

/** Keeps the server in localStorage, so a reload shows what was really stored. */
exports.fakeApi = `
const suKeys=['welcome','autorole','automod','logging','tickets'];
const suRead=()=>JSON.parse(localStorage.getItem('ct-test-setup')||'{}');
const suWrite=(change)=>{const next={...suRead(),...change};localStorage.setItem('ct-test-setup',JSON.stringify(next));return next;};
const suView=()=>{const s=suRead();const base={guild_id:guild.id,language:s.language||'en',prefix:s.prefix||'>',seen:Boolean(s.seen)};
  return s.old?base:{...base,language_set:Boolean(s.language),progress:s.progress||{started:false,finished:false,step:null,skipped:[]}};};
const suFail=(name)=>{const wanted=window.testSetupFail?.[name];if(!wanted)return;if(wanted==='offline')throw new TypeError('Failed to fetch');const error:any=new Error(wanted.message||'Synthetic failure');error.status=wanted.status;error.rawDetail=wanted.message;throw error;};
const suWait=()=>new Promise(done=>setTimeout(done,window.testSetupDelay||30));
const suDone=(key)=>suWrite({done:[...new Set([...(suRead().done||[]),key])]});
const suOn=()=>typeof window!=='undefined'&&Boolean(localStorage.getItem('ct-test-setup'));
const setupApi={
  getGuildSetup:async()=>{suFail('read');return suView();},
  markGuildSetupSeen:async()=>{await suWait();suFail('seen');suWrite({seen:true});return {status:'success'};},
  updateGuildSetup:async(_id,data)=>{await suWait();suFail('language');suWrite({...data,seen:true});return suView();},
  saveGuildSetupProgress:async(_id,data)=>{suFail('progress');if(suRead().old){const error:any=new Error('Not Found');error.status=404;throw error;}
    const old=suView().progress;const skipped=[...old.skipped.filter(step=>step!==data.unskip),...(data.skip?[data.skip]:[])];
    suWrite({progress:{started:true,finished:data.finished??old.finished,step:data.step??old.step,skipped}});return suView().progress;},
  updateWelcome:async()=>{await suWait();suFail('welcome');suDone('welcome');return {status:'success'};},
  updateAutoRole:async()=>{suDone('autorole');return {status:'success'};},
  setAllLogging:async()=>{suDone('logging');return {result:'ok'};},
  createTicketPanel:async()=>{suWrite({panel:true});return {panel_id:9};},
  saveTicketCategory:async()=>({category_id:1}),
  postTicketPanel:async()=>{suFail('post');suDone('tickets');return {status:'success'};},
};
/** Replaces the busy test server of the other checks. */
const setupOverrides=()=>!suOn()?{}:({...setupApi,
  getChannels:async()=>[{id:'333333333333333333',name:'willkommen',type:'0'},{id:'444444444444444444',name:'team-protokoll',type:'0'}],
getTicketPanels:()=>({panels:suRead().panel?[{panel_id:9,channel_id:'333333333333333333',message_id:null,categories:[{name:'Hilfe'}]}]:[]}),
  updateAutomod:async()=>{suDone('automod');return {};},
  getModuleStatus:async()=>{suFail('status');const done=suRead().done||[];return {guild:{...guild},modules:suKeys.map(key=>({key,configured:done.includes(key),enabled:true})),active_count:done.length,total_count:30,completion:0,prefix:'>'};}});
`;

const seed = (page, base, state, more = {}) => page.evaluate(([value, extra]) => {
  for (const key of Object.keys(localStorage)) if (/^ct-test|setup-curtain/.test(key)) localStorage.removeItem(key);
  localStorage.setItem('ct-test-setup', JSON.stringify(value));
  for (const [key, entry] of Object.entries(extra)) localStorage.setItem(key, entry);
}, [state, more]);

exports.checkSetup = async (page, base, gid, uid) => {
  const home = `${base}/dashboard/guild/${gid}`, setup = home + '/setup';
  const dialog = page.locator('dialog[data-language-dialog]'), main = page.locator('.ct-setup');
  const calls = method => page.evaluate(name => (window.testCalls || []).filter(call => call.method === name).map(call => call.args), method);
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('ct-test-setup')));
  const button = name => main.getByRole('button', { name, exact: true });
  const question = name => main.getByRole('heading', { level: 2, name, exact: true });
  const pick = async (label, option) => { await main.getByRole('combobox', { name: label }).click(); await page.getByRole('option', { name: option, exact: true }).click(); };
  const fits = async () => assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing is cut off');
  const targets = async root => assert.deepEqual(await root.evaluate(node => [...node.querySelectorAll('button,a,summary,label')].filter(item => item.offsetParent && !item.closest('.ct-su-question,.ct-su-field') && item.getBoundingClientRect().height < 43.5).map(item => item.textContent)), [], 'controls are at least 44 pixels high');
  const look = async name => { await exports.look?.(page, name); };

  page.setDefaultTimeout(12_000);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1440, height: 1000 });
  const session = '**/api/auth/session';
  await page.route(session, route => route.fulfill({ json: { user: { id: uid, name: 'Alex Beispiel' }, expires: '2099-01-01' } }));
  await page.goto(base + '/public-check', { timeout: 60_000 });

  // A new server asks once, right over the page somebody opened.
  await seed(page, base, {});
  await page.goto(home, { timeout: 90_000 });
  await dialog.waitFor();
  assert.equal(await page.locator('dialog[open]').count(), 1);
  assert.equal(await dialog.getByRole('radio').count(), 2);
  assert.equal(new URL(page.url()).pathname, new URL(home).pathname, 'the question does not move anybody');
  assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('cloudtix-cloudy-root')).visibility), 'hidden', 'there is only one Cloudy');
  assert.equal((await stored()).language, undefined, 'opening stores nothing');
  await dialog.getByRole('radio', { name: 'English' }).check();
  await dialog.getByRole('heading', { name: 'Which language does your server speak?' }).waitFor();
  // The cloth moves, the chosen flag goes up and the other one comes down.
  await page.waitForTimeout(2600);
  const cloth = side => dialog.locator(`[data-arm=${side}] [data-part=strip]`).last().getAttribute('transform');
  const hand = side => dialog.locator(`[data-arm=${side}] [data-part=hand]`).evaluate(node => Number(node.getAttribute('transform').split(' ')[1].replace(')', '')));
  const first = await cloth('en'); await page.waitForTimeout(120); assert.notEqual(await cloth('en'), first, 'the cloth waves');
  assert(await hand('en') < await hand('de') - 25, 'the chosen flag is raised');
  await dialog.getByRole('radio', { name: 'Deutsch' }).check();
  await page.waitForFunction(() => { const y = side => Number(document.querySelector(`[data-arm=${side}] [data-part=hand]`).getAttribute('transform').split(' ')[1].replace(')', '')); return y('de') < y('en') - 25; });
  // Neighbouring strips meet: no steps in the cloth.
  const gap = await dialog.evaluate(node => { const m = [...node.querySelectorAll('[data-arm=de] [data-part=strip]')].map(strip => strip.getAttribute('transform').match(/-?[\d.]+(?:e-?\d+)?/g).map(Number)); return Math.max(...m.slice(1).map((next, i) => Math.abs((next[1] * (i + 1) * 72 / m.length + next[5]) - (m[i][1] * (i + 1) * 72 / m.length + m[i][5])))); });
  assert(gap < .05, 'strips join: ' + gap);
  await targets(dialog); await look('dialog-desktop');
  for (let i = 0; i < 6; i++) { await page.keyboard.press('Tab'); assert(await page.evaluate(() => !document.activeElement || document.activeElement === document.body || document.activeElement.closest('dialog')), 'focus stays in the dialog'); }

  // Failures keep the choice and say what to do. Nothing counts as saved.
  const proceed = dialog.getByRole('button', { name: /^(Weiter|Continue)$/ });
  await page.evaluate(() => { window.testSetupFail = { language: 'offline' }; });
  await proceed.click(); await dialog.getByText('Keine Verbindung. Prüfe dein Internet und versuche es noch einmal.').waitFor();
  await page.evaluate(() => { window.testSetupFail = { language: { status: 403, message: 'Changing server setup requires Manage Server or settings.edit.' } }; });
  await proceed.click(); await dialog.getByText(/Server verwalten/).waitFor();
  await page.evaluate(() => { window.testSetupFail = { language: { status: 503 } }; });
  await proceed.click(); await dialog.getByText('Der Bot antwortet gerade nicht. Versuche es gleich noch einmal.').waitFor();
  assert.equal((await stored()).language, undefined);
  assert(await dialog.getByRole('radio', { name: 'Deutsch' }).isChecked());

  // Two fast clicks save once. The page behind is already the setup when the dialog goes.
  await page.evaluate(() => { window.testSetupFail = {}; window.testSetupDelay = 250; window.testCalls = []; });
  await proceed.evaluate(node => { node.click(); node.click(); node.form.requestSubmit(); });
  await dialog.getByRole('button', { name: 'Wird gespeichert …' }).waitFor();
  await dialog.getByRole('button', { name: 'Gespeichert', exact: true }).waitFor();
  await look('dialog-saved');
  await page.waitForURL('**/setup'); await dialog.waitFor({ state: 'detached' });
  assert.equal((await calls('updateGuildSetup')).length, 1, 'saved exactly once');
  assert.deepEqual((await stored()).language, 'de');
  assert.equal(await page.evaluate(() => document.body.style.overflow), '');
  await page.evaluate(() => { window.testSetupDelay = 0; });

  // Welcome: one required area, five optional ones, and a greeting that plays once.
  await main.getByRole('heading', { level: 1, name: 'Richten wir Testgemeinschaft ein' }).waitFor();
  assert.deepEqual(await main.locator('.ct-su-preview small').allInnerTexts(), ['Eingerichtet', ...Array(5).fill('Optional')]);
  assert.equal(await main.locator('[data-cloudy-seat]').count(), 1);
  await targets(main); await fits(); await look('welcome');
  await page.waitForTimeout(1300);
  await page.evaluate(url => history.pushState(null, '', url), home); await page.locator('.cloudtix-workspace-stat').first().waitFor();
  assert.equal(await dialog.count(), 0, 'nobody is asked twice');
  // The overview leads back to the unfinished setup.
  await page.getByRole('link', { name: 'Einrichtung öffnen' }).waitFor();
  await page.evaluate(url => history.pushState(null, '', url), setup); await button('Los geht’s').waitFor();
  assert.equal(await main.getAttribute('data-fresh'), null, 'the greeting does not play again');

  // The language is done already, so the first question is the welcome channel.
  await button('Los geht’s').click();
  await question('Wo sollen neue Mitglieder begrüßt werden?').waitFor();
  assert.equal(await page.evaluate(() => document.activeElement.tagName), 'H2', 'focus moves to the question');
  assert(await button('Speichern und weiter').isDisabled());
  await pick(/Kanal wählen/, 'willkommen');
  await look('step');
  await page.evaluate(() => { window.testSetupFail = { welcome: { status: 502 } }; });
  await button('Speichern und weiter').click(); await main.getByText('Der Bot antwortet gerade nicht. Versuche es gleich noch einmal.').waitFor();
  await main.getByRole('combobox', { name: /willkommen/ }).waitFor();
  await page.evaluate(() => { window.testSetupFail = {}; window.testSetupDelay = 200; window.testCalls = []; });
  await button('Speichern und weiter').evaluate(node => { node.click(); node.click(); });
  await question('Welche Rolle bekommen neue Mitglieder?').waitFor();
  assert.equal((await calls('updateWelcome')).length, 1); assert.deepEqual((await calls('updateWelcome'))[0][1], { channel_id: '333333333333333333' });
  assert.equal((await calls('saveGuildSetupProgress')).length, 1, 'one request per step');
  assert.equal((await calls('getModuleStatus')).length, 0, 'no second status request');
  assert.match(await main.locator('.ct-su-rail li').nth(1).getByRole('button').getAttribute('aria-label'), /Begrüßung, Eingerichtet/);

  // Skip, leave, come back: the same place, with everything remembered by the server.
  await button('Überspringen').click(); await question('Wovor soll CloudTIX schützen?').waitFor();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('ct-test-setup')).progress.step === 'protection');
  await page.reload(); await question('Wovor soll CloudTIX schützen?').waitFor();
  assert.deepEqual((await stored()).progress.skipped, ['roles']);
  await main.getByRole('checkbox', { name: 'Fremde Einladungen' }).or(main.getByRole('switch', { name: 'Fremde Einladungen' })).click();
  await targets(main);
  await page.evaluate(() => { window.testCalls = []; });
  await button('Speichern und weiter').click(); await question('Wo soll das Protokoll stehen?').waitFor();
  assert.deepEqual((await calls('updateAutomod'))[0][1], { enabled: true, rules: { spam: { enabled: true }, invites: { enabled: false }, mentions: { enabled: true } } });
  // Back and forth keeps what was entered.
  await pick(/Kanal wählen/, 'team-protokoll'); await button('Zurück').click(); await question('Schutz ist eingerichtet').waitFor();
  await button('Weiter').click(); await main.getByRole('combobox', { name: /team-protokoll/ }).waitFor();
  await button('Speichern und weiter').click(); await question('Wo können Mitglieder Hilfe anfragen?').waitFor();

  // A failed ticket button continues with the same panel.
  await pick(/Kanal wählen/, 'willkommen'); await pick(/Team-Rolle wählen/, 'Rolle 1');
  await page.evaluate(() => { window.testCalls = []; window.testSetupFail = { post: { status: 403, message: 'The bot may not post in #willkommen.' } }; });
  await button('Ticket-Button senden').click(); await main.getByText('The bot may not post in #willkommen.').waitFor();
  await page.evaluate(() => { window.testSetupFail = {}; });
  await button('Ticket-Button senden').click();
  await main.getByRole('heading', { level: 1, name: 'Alles bereit' }).waitFor();
  assert.equal((await calls('createTicketPanel')).length, 1, 'no second panel');
  await main.getByText('CloudTIX arbeitet. Was du übersprungen hast, wartet hier.').waitFor();
  assert.equal(await main.locator('.ct-su-tick').count(), 1);
  await look('finish'); await targets(main); await fits();
  assert.equal((await stored()).progress.finished, true);

  // Afterwards: no celebration, no welcome. One area can still be opened and leads back here.
  await page.reload(); await main.getByText('5 von 6 Bereichen sind eingerichtet.').waitFor();
  assert.equal(await main.locator('.ct-su-tick').count(), 0);
  await main.getByRole('button', { name: /Startrolle/ }).click(); await question('Welche Rolle bekommen neue Mitglieder?').waitFor();
  await pick(/Rolle wählen/, 'Rolle 2'); await button('Speichern und weiter').click();
  await main.getByText('6 von 6 Bereichen sind eingerichtet.').waitFor();
  await page.waitForFunction(() => !JSON.parse(localStorage.getItem('ct-test-setup')).progress.skipped.length);
  // Language and prefix are saved together and apply at once.
  await main.getByText('Erweiterte Einstellungen').click();
  await main.getByRole('textbox', { name: 'Befehlspräfix' }).fill('a b'); await main.getByText('1 bis 10 Zeichen ohne Leerzeichen.').waitFor();
  await main.getByRole('textbox', { name: 'Befehlspräfix' }).fill('!'); await main.getByRole('radio', { name: 'English' }).check();
  await page.locator('#server-setup, [data-save-bar], .ct-save-bar, [class*="save"]').getByRole('button', { name: /^(Speichern|Änderungen speichern)$/ }).last().click();
  await main.getByText('6 of 6 areas are set up.').waitFor();
  assert.equal((await stored()).prefix, '!'); assert.equal((await stored()).language, 'en');
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'en');

  // Servers from before: configured ones open the overview, an older bot works without stored progress.
  await seed(page, base, { language: 'de', done: ['tickets', 'automod'] });
  await page.goto(setup); await main.getByText('3 von 6 Bereichen sind eingerichtet.').waitFor(); assert.equal(await dialog.count(), 0);
  await button('Weiter einrichten').waitFor();
  await seed(page, base, { old: true, language: 'de', seen: true });
  await page.goto(setup); await button('Los geht’s').click(); await button('Überspringen').click(); await question('Welche Rolle bekommen neue Mitglieder?').waitFor();
  assert.equal(await main.getByText(/ließ sich nicht speichern/).count(), 0);

  // Somebody without the right is not asked and cannot change the language.
  await seed(page, base, {}, { 'ct-test-readonly': '1' });
  await page.goto(setup); await main.getByRole('button', { name: /^(Ohne Anleitung|Without guidance)$/ }).click();
  await main.getByText(/“Manage Server” on this server/).waitFor(); assert.equal(await dialog.count(), 0);
  assert(await main.getByRole('radio', { name: 'Deutsch' }).isDisabled());
  assert.equal((await calls('saveGuildSetupProgress')).length, 0);

  // No answer from the bot: an explanation and a second try.
  await seed(page, base, { language: 'de', seen: true });
  await page.addInitScript(() => { if (sessionStorage.getItem('ct-fail-status')) window.testSetupFail = { status: { status: 503 } }; });
  await page.evaluate(() => sessionStorage.setItem('ct-fail-status', '1'));
  await page.goto(setup); await main.getByText(/Deine Einstellungen bleiben gespeichert/).waitFor();
  await page.evaluate(() => { sessionStorage.removeItem('ct-fail-status'); window.testSetupFail = {}; });
  await button('Erneut versuchen').click(); await button('Los geht’s').waitFor();

  // "Later" is remembered for this account; Escape does the same. Nothing moves.
  await seed(page, base, {}); await page.goto(home); await dialog.waitFor(); await page.keyboard.press('Escape'); await dialog.waitFor({ state: 'detached' });
  assert.equal(new URL(page.url()).pathname, new URL(home).pathname); assert.equal((await stored()).language, undefined);
  await page.reload(); await page.locator('.cloudtix-workspace-stat').first().waitFor(); await page.waitForTimeout(400); assert.equal(await dialog.count(), 0);
  await page.goto(setup); await main.getByRole('button', { name: 'Get started' }).click(); await question('Which language does your server speak?').waitFor();
  assert.equal(await main.getByRole('button', { name: 'Skip' }).count(), 0, 'the language is required');

  // Phone: a sheet with stacked choices, then one question with buttons at the thumb. Tablet and landscape fit as well.
  await seed(page, base, {}); await page.setViewportSize({ width: 390, height: 844 }); await page.goto(home); await dialog.waitFor(); await page.waitForTimeout(700);
  const sheet = await dialog.boundingBox(); assert(Math.abs(sheet.y + sheet.height - 844) < 2 && sheet.width === 390, 'the sheet sits at the bottom');
  const rows = await dialog.locator('fieldset label').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().top)); assert(rows[1] > rows[0] + 50, 'choices are stacked');
  await targets(dialog); await look('dialog-phone');
  await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(300); await look('dialog-landscape');
  const later = dialog.getByRole('button', { name: /^(Später|Later)$/ }); await later.scrollIntoViewIfNeeded(); const reach = await later.boundingBox(); assert(reach.y >= 0 && reach.y + reach.height <= 390, 'every control is reachable');
  await page.setViewportSize({ width: 390, height: 844 }); await dialog.getByRole('radio', { name: 'Deutsch' }).check(); await proceed.click(); await dialog.waitFor({ state: 'detached' });
  await button('Los geht’s').waitFor(); await fits(); await look('welcome-phone');
  await button('Los geht’s').click(); await question('Wo sollen neue Mitglieder begrüßt werden?').waitFor(); await fits(); await targets(main); await page.waitForTimeout(500); await look('step-phone');
  await main.locator('[data-cloudy-seat][data-seated]').waitFor({ timeout: 15_000, state: 'attached' });
  const save = await button('Speichern und weiter').boundingBox(); assert(save.width > 300 && save.y + save.height <= 844, 'the main button is wide and visible');
  await page.setViewportSize({ width: 834, height: 1112 }); await page.waitForTimeout(300); await fits(); await look('step-tablet');

  // Light design and reduced motion: same content, no movement.
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.setViewportSize({ width: 1440, height: 1000 });
  await seed(page, base, {}); await page.goto(home); await dialog.waitFor(); await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; }); await page.waitForTimeout(400);
  const rest = await cloth('en'); await page.waitForTimeout(250); assert.equal(await cloth('en'), rest, 'the flag rests');
  assert(await hand('en') < await hand('de') - 25, 'the choice still shows'); await look('dialog-light');
  await dialog.getByRole('radio', { name: 'Deutsch' }).check(); await proceed.click(); await dialog.waitFor({ state: 'detached' });
  await button('Los geht’s').click(); await question('Wo sollen neue Mitglieder begrüßt werden?').waitFor();
  assert.equal(await main.evaluate(node => node.getAnimations({ subtree: true }).filter(a => a.playState === 'running').length), 0);
  await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; }); await page.waitForTimeout(300); await look('step-light');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.evaluate(() => { for (const key of Object.keys(localStorage)) if (key.startsWith('ct-test')) localStorage.removeItem(key); });
  await page.unroute(session);
  console.log('Language dialog and guided setup: OK');
};
