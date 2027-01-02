/** Anti-Nuke and AutoMod: setup, overview, rights, banner, former bot, English, motion. Called by check_user_dashboard.cjs. */
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
// Written by the bot itself, see bot/utils/antinuke_service.py and automod_service.py.
const answers = JSON.parse(fs.readFileSync(path.join(__dirname, '../dashboard/tests/fixtures/protection.json'), 'utf8'));

/** Source for the isolated fixture's API. Keeps settings like the bot and refuses what it would refuse. */
exports.fakeApi = `
const guardFlags=()=>typeof window==='undefined'?{}:JSON.parse(sessionStorage.getItem('guardFlags')||'{}');
const guardState=${JSON.stringify(answers)};let guardBanner={mode:'cloudtix',url:'',image:null,effective:'cloudtix',own_url:'',own_allowed:false};
const issueOf=(code,level,de,en)=>({code,level,de,en});
const nukeView=()=>{const on=guardFlags();if(on.down&&!window.testGuardUp)throw Error('Synthetic outage');if(on.old)return {guild_id:guild.id,status:true,actions:[],whitelist:[],warnings:[],trusted_bots:[]};
  const view=structuredClone(guardState.nuke);if(on.ready)view.configured=view.enabled=true;if(on.guest)Object.assign(view,{may_weaken:false,is_owner:false});
  if(on.broken)view.issues=[issueOf('no_audit','error','Dem Bot fehlt „Audit-Log anzeigen“.','The bot needs “View Audit Log”.'),issueOf('above','warning','Diese Rollen stehen nicht unter der Bot-Rolle: @Leitung.','These roles are not below the bot role: @Leitung.')];
  if(on.events)view.incidents=[{id:2,at:Date.now()/1000-3600,outcome:'stopped',result:'banned',undone:7,failed:1,person:{id:'5',name:'Lena Beispiel'},events:[{count:6,de:'Kanal gelöscht',en:'Channel deleted'},{count:2,de:'Rolle gelöscht',en:'Role deleted'}]},{id:1,at:1767225600,outcome:'observed',result:'observed',undone:0,failed:0,person:{id:'6',name:'Bot'},events:[{count:4,de:'Mitglied gebannt',en:'Member banned'}]}];
  return view;};
const modView=()=>{const on=guardFlags();if(on.down&&!window.testGuardUp)throw Error('Synthetic outage');if(on.old)return {guild_id:guild.id,enabled:true,rules:[],warnings:[]};
  const view=structuredClone(guardState.mod);if(on.ready)view.configured=view.enabled=true;
  if(on.events){view.events=[{id:3,at:Date.now()/1000-60,user_id:'5',name:'Lena Beispiel',avatar:null,rules:[{key:'spam',de:'Spam',en:'Spam'}],action:'mute',result:'done',messages:12,channel:'chat'},{id:2,at:1767225600,user_id:'6',name:'Kim',avatar:null,rules:[{key:'links',de:'Links',en:'Links'}],action:'mute',result:'failed:rank',messages:1,channel:'chat'}];view.stats={total:2,week:1,messages:13,per_rule:{spam:1,links:1}};}
  return view;};
const guardApi={
  getAntiNuke:()=>nukeView(),
  updateAntiNuke:(_id,patch)=>{const view=guardState.nuke;if(guardFlags().guest&&(patch.enabled===false||patch.exceptions||patch.response==='observe'))throw Error('Das schwächt den Schutz. Nur wem der Server gehört und Vertrauenspersonen dürfen das ändern.');
    for(const key of ['enabled','response','restore'])if(key in patch)view[key]=patch[key];for(const area of view.areas)Object.assign(area,patch.areas?.[area.key]||{});
    for(const [id,areas] of Object.entries(patch.exceptions||{})){view.exceptions=view.exceptions.filter(row=>row.id!==id);if(areas)view.exceptions.push({id,name:'Robin',avatar:null,areas});}
    if(patch.trusted)view.trusted=patch.trusted.map(id=>({id,name:'Robin',avatar:null}));view.configured=true;return {config:nukeView()};},
  updateAntiNukeAlerts:(_id,patch)=>{Object.assign(guardState.nuke.alerts,patch);return {config:nukeView()};},
  testAntiNuke:()=>({channel:'team'}),
  getAutomod:()=>modView(),
  updateAutomod:(_id,patch)=>{const view=guardState.mod;for(const key of Object.keys(patch))if(key==='rules')for(const rule of view.rules)Object.assign(rule,patch.rules[rule.key]||{});else if(key==='words')view.words=patch.words.map((rule,index)=>({id:'w'+(index+1),...rule}));else view[key]=patch[key];view.configured=true;return {config:modView()};},
  resetAutomod:()=>{for(const rule of guardState.mod.rules)rule.enabled=rule.recommended;return {config:modView()};},
  getServerBanner:()=>{const on=guardFlags();if(on.old)throw Error('Unknown');return {...guardBanner,own_allowed:Boolean(on.premium)};},
  setServerBanner:(_id,next)=>{const on=guardFlags();if(next.mode==='custom'&&!on.premium)throw Error('Ein eigenes Banner gehört zu Server-Premium.');guardBanner={...guardBanner,mode:next.mode,effective:next.mode,url:next.url||'',image:next.upload?{digest:'d'.repeat(64),name:next.upload.name,width:600,height:120}:guardBanner.image};return {...guardBanner,own_allowed:Boolean(on.premium)};},
  searchMembers:()=>({members:[{id:'777777777777777777',name:'robin',display_name:'Robin',avatar:null,bot:false,top_role:null}]}),
  getGuildModuleState:()=>({enabled:!typeof window!=='undefined'&&Boolean(guardFlags().ready||(location.pathname.endsWith('/antinuke')?guardState.nuke:guardState.mod).enabled)}),
  setGuildModuleState:(_id,key,next)=>{if(!next&&guardFlags().guest&&key==='antinuke')throw Error('Das schwächt den Schutz.');const view=key==='antinuke'?guardState.nuke:guardState.mod;view.enabled=next;view.configured=true;return {enabled:next};},
};
`.replace('!typeof window!==\'undefined\'&&', '');

const WIDTHS = [1440, 1024, 768, 390, 320];
async function layouts(page, main, name) {
  await page.evaluate(() => Promise.race([new Promise(done => setTimeout(done, 900)), Promise.all(document.getAnimations().filter(item => Number.isFinite(item.effect?.getComputedTiming().endTime)).map(item => item.finished.catch(() => undefined)))]));
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: no sideways scrolling at ${width}`);
    const small = await main.evaluate(node => [...node.querySelectorAll('button,a,summary,textarea,select,input:not([type=radio]):not([type=checkbox]):not([type=file]):not([data-dashboard-toggle])')]
      .filter(item => item.getClientRects().length && !item.closest('[inert]') && (item.getBoundingClientRect().height < 43.5 || item.getBoundingClientRect().width < 43.5)).map(item => item.outerHTML.slice(0, 130)));
    assert.deepEqual(small, [], `${name}: touch targets at ${width}`);
    const cut = await main.evaluate(node => [...node.querySelectorAll('section,form,li,.ct-guard-options label,.ct-mod-pick label,.ct-guard-limit')].filter(item => item.getClientRects().length && !item.closest('[inert]') && item.scrollWidth > item.clientWidth + 1 && !item.matches('.ct-hero')).map(item => item.outerHTML.slice(0, 120)));
    assert.deepEqual(cut, [], `${name}: nothing sticks out at ${width}`);
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
}

exports.checkProtection = async (page, base, gid) => {
  const url = tab => `${base}/dashboard/guild/${gid}/${tab}`;
  const calls = method => page.evaluate(name => (window.testCalls || []).filter(call => call.method === name).map(call => call.args), method);
  const last = async method => (await calls(method)).at(-1);
  const saved = method => page.waitForFunction(name => window.testCalls?.some(call => call.method === name), method);
  const forget = () => page.evaluate(() => { window.testCalls = []; });
  const main = page.locator('.ct-guard'), alert = page.getByRole('alertdialog'), popup = page.locator('.ct-choice-popup');
  const button = (name, exact = true) => main.getByRole('button', { name, exact });
  const again = async (tab, flags, query = '') => { await page.evaluate(next => sessionStorage.setItem('guardFlags', JSON.stringify(next)), flags); await page.goto(url(tab) + query); };
  const look = name => exports.look?.(page, name);
  const focused = async name => { const heading = main.getByRole('heading', { name }); await heading.waitFor(); assert(await heading.evaluate(node => node === document.activeElement), `${name}: the new step has the focus`); };
  const part = name => main.locator('summary', { hasText: name }).click();
  page.setDefaultTimeout(10_000);
  await page.setViewportSize({ width: 1440, height: 1000 });

  // CHECK_PART=automod or antinuke runs one half, so both can run side by side.
  const only = process.env.CHECK_PART;
  if (only !== 'automod') {
  // ── Anti-Nuke: three questions and a check ──
  await page.goto(url('antinuke'));
  await main.getByRole('heading', { level: 1, name: 'Anti-Nuke', exact: true }).waitFor();
  assert.equal(await page.locator('h1').count(), 1); assert.equal(await main.locator('[data-cloudy-seat]').count(), 1); assert.equal(await page.locator('.ct-module-status').count(), 0, 'one switch only');
  await main.getByRole('navigation', { name: 'Schritt 1 von 4' }).waitFor();
  assert(await main.getByRole('radio', { name: /Ausgewogen/ }).isChecked(), 'the recommendation is chosen');
  await main.getByText('Ein Teamkonto könnte hier viel zerstören, wenn es gehackt wird.').waitFor({ state: 'attached' });
  await layouts(page, main, 'Anti-Nuke Schritt 1'); await look('nuke-1');
  await button('Weiter').click(); await focused('Was passiert mit der Person?'); await look('nuke-2');
  await main.getByRole('radio', { name: /Nur melden/ }).check({ force: true }); assert.equal(await main.getByText('Server wiederherstellen').count(), 0, 'nothing to restore while only reporting');
  await main.getByRole('radio', { name: /^Bannen/ }).check({ force: true }); await layouts(page, main, 'Anti-Nuke Schritt 2');
  await button('Weiter').click(); await focused('Wer erfährt von einem Angriff?'); await main.getByText('Ohne Auswahl: #team').waitFor();
  await main.getByRole('combobox').first().click(); await popup.getByRole('option', { name: 'boosts', exact: true }).click(); await layouts(page, main, 'Anti-Nuke Schritt 3');
  await button('Weiter').click(); await focused('Passt alles?'); await main.getByText('Der Bot hat alle nötigen Rechte.').waitFor(); await layouts(page, main, 'Anti-Nuke Schritt 4'); await look('nuke-4');
  await button('Zurück').click(); await focused('Wer erfährt von einem Angriff?'); await button('Weiter').click();
  await button('Schutz starten').dblclick(); await main.getByText(/^Anti-Nuke ist aktiv\./).waitFor();
  const started = await calls('updateAntiNuke'); assert.equal(started.length, 1, 'a double click starts once');
  assert.equal(started[0][1].enabled, true); assert.deepEqual([started[0][1].areas.chdl, started[0][1].areas.prune], [{ enabled: true, limit: 2, window: 60 }, { enabled: true, limit: 0, window: 60 }]);
  assert.deepEqual((await last('updateAntiNukeAlerts'))[1], { channel_id: '500', dm_owner: true });
  assert.equal(await main.locator('.ct-steps').count(), 0);

  // Overview: levels, areas, save bar, advanced is closed until asked for.
  const bar = page.locator('#antinuke-save-bar'), deleting = main.locator('li').filter({ has: page.locator('#antinuke-area-chdl') });
  assert(await main.getByRole('radio', { name: /Ausgewogen/ }).isChecked()); assert.equal(await main.locator('details[open]').count(), 0);
  await main.getByText('Niemand hat versucht, deinen Server zu zerstören.').waitFor(); await main.getByText('Bis 2 in 1 Minute', { exact: true }).first().waitFor();
  await layouts(page, main, 'Anti-Nuke Übersicht'); await look('nuke');
  await deleting.getByRole('button', { name: /Kanäle löschen/ }).first().click(); await page.waitForFunction(() => document.querySelector('#antinuke-area-chdl').getBoundingClientRect().height > 90);
  await deleting.getByRole('button', { name: 'Kanäle löschen: mehr' }).click(); await main.getByText('Bis 3 in 1 Minute', { exact: true }).waitFor(); await main.getByText('Du hast einzelne Bereiche angepasst.').waitFor();
  const amount = deleting.getByRole('textbox'); await amount.fill('0'); await amount.press('Enter'); await main.getByText('Ab der ersten Änderung', { exact: true }).first().waitFor();
  await layouts(page, main, 'Anti-Nuke Bereich offen'); await bar.getByRole('button', { name: 'Verwerfen' }).click(); await main.getByText('Bis 2 in 1 Minute', { exact: true }).first().waitFor();
  await main.getByRole('checkbox', { name: 'Rollen anlegen' }).or(main.getByRole('switch', { name: 'Rollen anlegen' })).first().click();
  await forget(); await bar.getByRole('button', { name: 'Speichern', exact: true }).click(); await saved('updateAntiNuke');
  assert.deepEqual((await last('updateAntiNuke'))[1], { areas: { rlcr: { enabled: false, limit: 5, window: 60 } } }, 'only changed areas are sent'); assert.equal((await calls('updateAntiNukeAlerts')).length, 0);
  await bar.waitFor({ state: 'detached' });
  await main.getByRole('radio', { name: /Nur melden/ }).check({ force: true }); await bar.getByRole('button', { name: 'Speichern', exact: true }).click(); await alert.getByText(/weder gestoppt noch rückgängig/).waitFor(); await alert.getByRole('button', { name: 'Abbrechen' }).click(); await bar.getByRole('button', { name: 'Verwerfen' }).click();

  // People: an exception names its areas, a trusted person needs a yes.
  await part('Personen und Bots');
  const add = async (index, name) => { const field = main.locator('.ct-guard-people input').nth(index); await field.fill('rob'); await page.getByText('Robin', { exact: true }).last().click(); await main.locator('.ct-guard-people').getByText(name, { exact: true }).first().waitFor(); };
  await add(0, 'Robin').catch(async () => { await main.locator('.ct-guard-people input').first().fill('777777777777777777'); await page.keyboard.press('Enter'); });
  await main.getByText('Wähle, was erlaubt ist').waitFor(); await main.getByRole('button', { name: 'Kanäle anlegen', exact: true }).last().click();
  await layouts(page, main, 'Anti-Nuke Personen'); await look('nuke-people');
  await forget(); await bar.getByRole('button', { name: 'Speichern', exact: true }).click(); await saved('updateAntiNuke'); assert.deepEqual((await last('updateAntiNuke'))[1], { exceptions: { '777777777777777777': ['chcr'] } });
  await bar.waitFor({ state: 'detached' });
  await part('Wiederherstellen'); await part('Meldungen'); await layouts(page, main, 'Anti-Nuke erweitert');
  await forget(); await button('Testmeldung senden').click(); await saved('testAntiNuke');

  // Banner: off everywhere, an own one only with Premium, saved at once for all modules.
  await part('Banner in Nachrichten'); const banner = main.locator('.ct-event-banner'); await banner.getByText('Mit Server-Premium').waitFor();
  assert(await banner.getByRole('radio', { name: /Eigener Banner/ }).isDisabled()); assert.equal(await banner.getByRole('button', { name: /hochladen|wählen/ }).count(), 0);
  await banner.getByRole('radio', { name: /Kein Banner/ }).check({ force: true }); await saved('setServerBanner'); assert.deepEqual((await last('setServerBanner'))[1].mode, 'none'); assert.equal(await bar.count(), 0, 'the banner does not wait for the page');
  await layouts(page, main, 'Banner'); await look('banner'); await banner.getByRole('button', { name: 'Auf Standard zurücksetzen' }).click(); await page.waitForFunction(() => document.querySelector('.ct-event-banner input[value="cloudtix"]').checked);
  await again('antinuke', { ready: true, premium: true }); await part('Banner in Nachrichten');
  const png = Buffer.from(await page.evaluate(() => { const canvas = document.createElement('canvas'); canvas.width = 600; canvas.height = 120; return canvas.toDataURL('image/png').split(',')[1]; }), 'base64');
  await main.locator('.ct-event-banner input[type="file"]').setInputFiles({ name: 'zu-klein.txt', mimeType: 'text/plain', buffer: Buffer.from('x') }); await main.getByText('Nutze ein Bild als PNG, JPEG, GIF oder WebP.').waitFor();
  await main.locator('.ct-event-banner input[type="file"]').setInputFiles({ name: 'eigen.png', mimeType: 'image/png', buffer: png }); await saved('setServerBanner');
  const sent = (await last('setServerBanner'))[1]; assert.equal(sent.mode, 'custom'); assert(sent.upload.data_url.startsWith('data:image/png;base64,')); await main.getByText('eigen.png').waitFor();

  // States somebody can end up in.
  await again('antinuke', { ready: true, guest: true }); await part('Personen und Bots'); await main.getByText(/^Ausnahmen kann nur anlegen/).waitFor(); await main.getByText('Nur wem der Server gehört, kann diese Liste ändern.').waitFor(); assert.equal(await main.locator('.ct-guard-people input').count(), 0);
  await again('antinuke', { ready: true, broken: true, events: true }); await main.getByText('Dem Bot fehlt „Audit-Log anzeigen“.').waitFor(); await main.getByText('Eingeschaltet, aber so nicht wirksam.').waitFor(); await main.getByText('6× Kanal gelöscht, 2× Rolle gelöscht').waitFor(); await main.getByText(/7 rückgängig gemacht/).waitFor(); await layouts(page, main, 'Anti-Nuke Vorfälle'); await look('nuke-events');
  await again('antinuke', { old: true }); await main.getByText(/erscheinen nach dem nächsten Update des Bots/).waitFor(); assert.equal(await main.locator('details,.ct-steps').count(), 0);
  await again('antinuke', { down: true }); await page.getByRole('heading', { name: 'Anti-Nuke konnte nicht geladen werden' }).waitFor(); await page.evaluate(() => { window.testGuardUp = true; }); await page.getByRole('button', { name: 'Erneut versuchen' }).click(); await main.locator('.ct-steps').waitFor();

  }
  // ── AutoMod ──
  if (only !== 'antinuke') {
  if (only) await page.goto(url('automod'));
  await again('automod', {}); await main.getByRole('heading', { level: 1, name: 'AutoMod', exact: true }).waitFor(); await main.getByRole('navigation', { name: 'Schritt 1 von 4' }).waitFor();
  assert.deepEqual(await main.locator('.ct-mod-pick input:checked').evaluateAll(list => list.length), 4, 'the recommendation is chosen');
  for (const name of [/^Spam/, /^Wiederholungen/, /^Fremde Einladungen/, /^Massen-Erwähnungen/]) await main.getByRole('checkbox', { name }).uncheck({ force: true });
  assert(await button('Weiter').isDisabled(), 'at least one rule'); await main.getByRole('checkbox', { name: /^Spam/ }).check({ force: true }); await main.getByRole('checkbox', { name: /^Links/ }).check({ force: true });
  await layouts(page, main, 'AutoMod Schritt 1'); await look('mod-1');
  await button('Weiter').click(); await focused('Was passiert bei einem Verstoß?'); await main.getByRole('radio', { name: /^Löschen/ }).check({ force: true }); await layouts(page, main, 'AutoMod Schritt 2');
  await button('Weiter').click(); await focused('Wer ist ausgenommen, und wer schaut zu?'); await layouts(page, main, 'AutoMod Schritt 3'); await button('Weiter').click(); await focused('Passt alles?'); await main.getByText('Spam, Links', { exact: true }).waitFor();
  await button('AutoMod starten').dblclick(); await main.getByText(/^AutoMod ist aktiv/).waitFor();
  assert.equal((await calls('updateAutomod')).length, 1); const first = (await last('updateAutomod'))[1]; assert.deepEqual([first.enabled, first.rules.spam.enabled, first.rules.links.punishment, first.rules.caps.enabled], [true, true, 'delete', false]);

  const modBar = page.locator('#automod-save-bar'), links = main.locator('li').filter({ has: page.locator('#automod-rule-links') });
  await main.getByText('Alles ruhig').waitFor(); await layouts(page, main, 'AutoMod Übersicht'); await look('mod');
  const row = links.getByRole('button', { name: /^Links/ }).first();
  // The second click of the double click may already have opened it.
  if (await row.getAttribute('aria-expanded') === 'false') await row.click(); const field = links.getByRole('textbox', { name: 'Zusätzlich erlaubte Websites' });
  await field.fill('kein punkt'); await field.press('Enter'); await links.getByText('Gib eine Adresse wie example.com ein.').waitFor();
  await field.fill('https://www.Example.com/start, cloudtix.app'); await field.press('Enter'); await links.getByText('example.com', { exact: true }).waitFor(); await links.getByText('cloudtix.app', { exact: true }).waitFor();
  await links.getByRole('combobox', { name: 'Links: Maßnahme' }).or(links.getByRole('button', { name: 'Links: Maßnahme' })).first().click(); await page.getByRole('option', { name: 'Timeout', exact: true }).click(); await links.getByText('Danach kann die Person wieder schreiben.').waitFor();
  await layouts(page, main, 'AutoMod Regel offen'); await look('mod-rule');
  await button('Regel anlegen').click(); await modBar.getByRole('button', { name: 'Speichern', exact: true }).click(); await page.getByText('„Neue Regel“ braucht mindestens ein Wort.').waitFor();
  const words = main.getByRole('textbox', { name: 'Wörter oder Sätze' }); await words.fill('Gratis Nitro'); await words.press('Enter'); await words.fill('x'); await words.press('Enter'); await main.getByText('Ein Eintrag braucht 2 bis 60 Zeichen.').waitFor(); await words.fill('');
  await layouts(page, main, 'AutoMod Wortregel');
  await forget(); await modBar.getByRole('button', { name: 'Speichern', exact: true }).click(); await saved('updateAutomod'); const change = (await last('updateAutomod'))[1];
  assert.deepEqual([change.allowed_domains, change.rules.links.punishment, change.words], [['example.com', 'cloudtix.app'], 'mute', [{ name: 'Neue Regel', words: ['gratis nitro'], whole: true, enabled: true, punishment: 'delete', duration: 10 }]]);
  await modBar.waitFor({ state: 'detached' });
  for (const name of ['Ausnahmen', 'Meldungen', 'Filter von Discord', 'Zurücksetzen']) await part(name);
  await layouts(page, main, 'AutoMod erweitert'); await look('mod-advanced');
  await button('Regeln zurücksetzen').click(); await alert.getByRole('button', { name: 'Zurücksetzen' }).click(); await saved('resetAutomod');
  await again('automod', { ready: true, events: true }); await main.getByText('12 Nachrichten').waitFor(); await main.getByText(/steht nicht unter der Bot-Rolle/).waitFor(); await layouts(page, main, 'AutoMod Vorfälle');
  await again('automod', { old: true }); await main.getByText(/erscheint nach dem nächsten Update des Bots/).waitFor();

  }
  // ── English, light, motion ──
  const german = async name => assert.equal(await main.evaluate(node => { const copy = node.cloneNode(true); copy.querySelectorAll('input').forEach(item => item.remove()); return copy.textContent.match(/\b(?:der|die|das|und|nicht|Rolle|Kanal|Kanäle|Mitglied|Nachricht|Nachrichten|wird|für|ohne|Regel|Schritt)\b/g); }), null, `${name}: English page without German text`);
  for (const tab of only ? [only] : ['antinuke', 'automod']) {
    await again(tab, {}, '?lang=en'); for (let step = 0; step < 3; step++) { await main.locator('.ct-step').waitFor(); await german(`${tab} ${step + 1}`); await button('Continue').click(); await page.waitForTimeout(50); } await german(`${tab} 4`);
    await again(tab, { ready: true, events: true, premium: true }, '?lang=en'); await main.locator('.ct-guard-advanced').waitFor(); await main.locator('summary').evaluateAll(list => list.forEach(item => item.click())); await german(`${tab} overview`);
    await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; }); await layouts(page, main, `${tab} light`); await look(`${tab}-light`);
  }
  assert.equal(await main.getAttribute('data-calm'), null);
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.locator('.ct-guard[data-calm]').waitFor();
  assert.equal(await main.evaluate(node => [...node.querySelectorAll('*')].filter(item => getComputedStyle(item).animationName !== 'none').length), 0, 'reduced motion stops every animation here');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.evaluate(() => { localStorage.setItem('language', 'de'); sessionStorage.removeItem('guardFlags'); });
  page.setDefaultTimeout(30_000);
};
