/** Auto roles and role panels: setup, editing, limits, preview, former bot, English, motion. Called by check_user_dashboard.cjs. */
const assert = require('node:assert/strict');

/** Source for the isolated fixture's API. Keeps settings like the bot and refuses what it would refuse. */
exports.fakeApi = `
const flags=()=>typeof window==='undefined'?{}:JSON.parse(sessionStorage.getItem('roleFlags')||'{}');
const roleList=[...Array.from({length:12},(_,i)=>({id:String(901+i)+'00000000000000',name:'Rolle '+(i+1),position:12-i,color:i%3?5793266:0,permissions:i===3?'8':'0',managed:false,bot_top_position:12})),{id:'999',name:'Fremder Bot',position:1,color:0,permissions:'0',managed:true,bot_top_position:12}];
const roleOf=id=>roleList.find(role=>role.id===String(id));
const autoState={humans:[],bots:[],ready:false,settings:{humans_enabled:true,bots_enabled:true,delay:0,min_account_days:0,wait_for_rules:false,exempt_users:[],log_channel_id:null,log_given:true,log_failed:true,retry:true}};
const autoView=()=>{
  const on=flags();if(on.down&&!window.testRolesUp)throw Error('Synthetic outage');
  if(on.old)return {guild_id:guild.id,humans:[roleList[1].id],bots:[]};
  const state=on.long?{...autoState,ready:true,humans:roleList.slice(1,6).map(role=>role.id)}:on.ready?{...autoState,ready:true}:autoState;
  const describe=id=>({id,name:roleOf(id)?.name??null,colour:roleOf(id)?.color??null,problem:roleOf(id)?null:'role_missing',powerful:roleOf(id)?.permissions==='8'});
  return structuredClone({version:2,guild_id:guild.id,configured:state.ready||Boolean(on.broken),max_roles:3,humans:on.broken?['904']:state.humans,bots:state.bots,roles:{humans:(on.broken?['904']:state.humans).map(describe),bots:state.bots.map(describe)},
    settings:state.settings,exempt_people:state.settings.exempt_users.map(id=>({id,name:'Robin',avatar:null})),log_channel:null,can_manage:!on.broken,bot_role:'CloudTIX',rules_screening:false,waiting:on.broken?2:0,
    history:{given:12,failed:1,last_error:'forbidden',days:Array.from({length:30},(_,i)=>({day:new Date(Date.now()-(29-i)*86400000).toISOString().slice(0,10),given:i%7===0?3:0,failed:i===20?1:0}))},last_error:'forbidden'});
};
const panelState={panels:[],dm:true,next:1,messages:[{id:'700000000000000001',author:'Lena',text:'Willkommen! Hier findest du alle Regeln.',at:1735689600},{id:'700000000000000002',author:'Team',text:'',at:1735693200}]};
const panelView=()=>{
  const on=flags();if(on.down&&!window.testRolesUp)throw Error('Synthetic outage');
  if(on.old)return {guild_id:guild.id,dm_enabled:true,total:2,messages:[{message_id:'700000000000000009',entries:[{emoji:'🎮',role_id:roleList[1].id,role_name:'Rolle 2',role_colour:5793266,missing_role:false},{emoji:'⭐',role_id:'5',role_name:null,role_colour:null,missing_role:true}]}]};
  return structuredClone({version:2,guild_id:guild.id,server:guild.name,dm_enabled:panelState.dm,searching:false,max_panels:25,limits:{reaction:20,button:25,menu:25},tokens:['{panel.roles}','{server.name}'],can_manage:true,bot_role:'CloudTIX',
    defaults:{reaction:{title:'Rollen auswählen',message:'Reagiere mit dem passenden Emoji, um eine Rolle zu bekommen.\\n\\n{panel.roles}'},button:{title:'Rollen auswählen',message:'Klicke auf eine Rolle, um sie zu bekommen.'},menu:{title:'Rollen auswählen',message:'Wähle im Menü aus, welche Rollen du haben möchtest.'}},
    panels:panelState.panels.map(panel=>({...panel,channel_name:panel.channel_id?'boosts':null,url:panel.gone?null:'https://discord.com/channels/1/2/3',problems:panel.gone||on.gone?['message_gone']:[],roles:panel.roles.map(role=>({...role,name:roleOf(role.role_id)?.name??null,colour:roleOf(role.role_id)?.color??null,problem:roleOf(role.role_id)?null:'role_missing',members:4}))}))});
};
const panelBase={name:'',enabled:true,own:true,mode:'multi',max_roles:0,required_roles:[],blocked_roles:[],removable:true,card:{title:null,message:null,footer:'',color:'',image:'',thumbnail:'',embed:true}};
const roleModulesApi={
  getRoles:()=>{if(window.failRoles)throw Error('Synthetic role lookup failure');return structuredClone(roleList);},
  getAutoRole:()=>autoView(),
  updateAutoRole:(_id,patch)=>{for(const group of ['humans','bots'])if(patch[group]){if(patch[group].length>3)throw Error('Höchstens 3 Rollen sind möglich.');autoState[group]=patch[group];}
    for(const key of Object.keys(autoState.settings))if(key in patch)autoState.settings[key]=patch[key];autoState.ready=true;return {config:autoView()};},
  getRolePanels:()=>panelView(),getPanelMessages:()=>({messages:panelState.messages}),
  createRolePanel:(_id,data)=>{if(data.roles?.some(role=>role.emoji==='🚫'))throw Error('🚫 kann der Bot nicht verwenden.');panelState.panels.push({...panelBase,...data,id:'abc'+panelState.next++});return {config:panelView()};},
  updateRolePanel:(_id,panel,data)=>{Object.assign(panelState.panels.find(entry=>entry.id===panel),data);return {config:panelView()};},
  resendRolePanel:(_id,panel)=>{const entry=panelState.panels.find(row=>row.id===panel);entry.gone=false;sessionStorage.removeItem('roleFlags');return {config:panelView()};},
  deleteRolePanel:(_id,panel)=>{panelState.panels=panelState.panels.filter(entry=>entry.id!==panel);return {config:panelView()};},
  removeOldReaction:()=>({}),saveRolePanelSettings:(_id,data)=>{panelState.dm=data.dm_enabled;return {config:panelView()};},checkRolePanels:()=>({config:panelView(),checked:1,repaired:0,gone:0}),
};
`;

const WIDTHS = [1440, 1024, 768, 390, 320];
async function layouts(page, main, name) {
  // Measure the resting state, not a row that is still growing.
  await page.evaluate(() => Promise.all(document.getAnimations().filter(item => Number.isFinite(item.effect?.getComputedTiming().endTime)).map(item => item.finished.catch(() => undefined))));
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: no sideways scrolling at ${width}`);
    const small = await main.evaluate(node => [...node.querySelectorAll('button,a,summary,textarea,select,input:not([type=radio]):not([type=checkbox]):not([data-dashboard-toggle])')]
      .filter(item => item.getClientRects().length && (item.getBoundingClientRect().height < 43.5 || item.getBoundingClientRect().width < 43.5)).map(item => item.outerHTML.slice(0, 130)));
    assert.deepEqual(small, [], `${name}: touch targets at ${width}`);
    const cut = await main.evaluate(node => [...node.querySelectorAll('section,form,.ct-event-editor,.ct-slots li,.ct-rp-rows li,.ct-rp-kinds label,.ct-rp-list>li')].filter(item => item.scrollWidth > item.clientWidth + 1 && !item.matches('.ct-hero')).map(item => item.outerHTML.slice(0, 120)));
    assert.deepEqual(cut, [], `${name}: nothing sticks out at ${width}`);
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
}

const R = number => String(900 + number) + '00000000000000';
exports.checkRoleModules = async (page, base, gid) => {
  const url = tab => `${base}/dashboard/guild/${gid}/${tab}`;
  const last = async method => (await page.evaluate(name => (window.testCalls || []).filter(call => call.method === name).map(call => call.args), method)).at(-1);
  const saved = method => page.waitForFunction(name => window.testCalls?.some(call => call.method === name), method);
  const forget = () => page.evaluate(() => { window.testCalls = []; });
  const main = page.locator('.ct-event'), alert = page.getByRole('alertdialog'), dialog = main.page().locator('.ct-choice-popup');
  const choose = async (field, name) => { await field.getByRole('combobox').first().click(); await dialog.getByRole('option', { name, exact: true }).click(); };
  const button = (name, exact = true) => main.getByRole('button', { name, exact });
  const again = async (tab, flags, query = '') => { await page.evaluate(next => sessionStorage.setItem('roleFlags', JSON.stringify(next)), flags); await page.goto(url(tab) + query); };
  const look = name => exports.look?.(page, name);
  page.setDefaultTimeout(10_000);
  await page.setViewportSize({ width: 1440, height: 1000 });

  // ── Auto roles: two questions ──
  await page.goto(url('autorole'));
  await main.getByRole('heading', { level: 1, name: 'Auto-Rollen', exact: true }).waitFor();
  assert.equal(await page.locator('h1').count(), 1); assert.equal(await main.locator('[data-cloudy-seat]').count(), 1); assert.equal(await page.locator('.ct-module-status').count(), 0, 'one switch only');
  await main.getByRole('navigation', { name: 'Schritt 1 von 2' }).waitFor();
  assert(await main.getByRole('checkbox', { name: /Neue Mitglieder/ }).isChecked());
  await main.getByRole('checkbox', { name: /Neue Mitglieder/ }).uncheck({ force: true }); assert(await button('Weiter').isDisabled(), 'somebody has to be chosen');
  await main.getByRole('checkbox', { name: /Neue Mitglieder/ }).check({ force: true }); await main.getByRole('checkbox', { name: /Neue Bots/ }).check({ force: true });
  await layouts(page, main, 'Auto-Rollen Schritt 1'); await look('auto-1');
  await button('Weiter').click();
  const heading = main.getByRole('heading', { name: 'Welche Rollen sollen es sein?' }); await heading.waitFor(); assert(await heading.evaluate(node => node === document.activeElement), 'the new step has the focus');
  const people = main.getByRole('group', { name: 'Neue Mitglieder', exact: true }), bots = main.getByRole('group', { name: 'Neue Bots', exact: true });
  await people.getByRole('combobox').click(); await dialog.getByRole('option', { name: 'Rolle 2', exact: true }).waitFor();
  assert.equal(await dialog.getByRole('option', { name: /Rolle 1$|Fremder Bot/ }).count(), 0, 'roles above the bot and integrations are not offered');
  await dialog.locator('input').fill('Rolle 5'); await page.keyboard.press('Enter');
  await people.getByText('Rolle 5', { exact: true }).waitFor(); await main.getByText('Gute Wahl.').waitFor({ state: 'attached' });
  assert(await button('Auto-Rollen starten').isDisabled(), 'every chosen group needs a role');
  await choose(people, 'Rolle 2'); await choose(people, 'Rolle 3'); assert.equal(await people.getByRole('combobox').count(), 0, 'three roles are the limit');
  await people.getByRole('button', { name: 'Rolle 3 entfernen' }).click(); await people.getByText('Rolle 3', { exact: true }).waitFor({ state: 'detached' });
  await choose(bots, 'Rolle 4'); await bots.getByText(/Teamrechte/).waitFor();
  await layouts(page, main, 'Auto-Rollen Schritt 2'); await look('auto-2');
  await button('Auto-Rollen starten').click(); await alert.getByText(/Rolle 4 hat Rechte/).waitFor(); await alert.getByRole('button', { name: 'Trotzdem speichern' }).click();
  await saved('updateAutoRole');
  assert.deepEqual((await last('updateAutoRole'))[1], { humans: [R(5), R(2)], bots: [R(4)], humans_enabled: true, bots_enabled: true });
  await main.getByText('Alles bereit. Der nächste Beitritt bekommt seine Rollen.').waitFor();
  await main.getByText('Neue Mitglieder bekommen 2 Rollen, neue Bots eine Rolle.').waitFor();
  assert.equal(await main.locator('.ct-steps').count(), 0);

  // Overview: lanes, save bar, advanced is closed until asked for.
  assert.equal(await main.locator('details[open]').count(), 0);
  await main.getByText('12 Rollen vergeben, 1 nicht').waitFor();
  const chart = main.locator('.ct-auto-history [role="img"]'); await chart.focus(); await page.keyboard.press('ArrowLeft'); await main.getByText(/: 0 Rollen vergeben$/).waitFor();
  const bar = page.locator('#autorole-save-bar'), lane = main.getByRole('group', { name: 'Neue Mitglieder', exact: true });
  await lane.getByRole('button', { name: 'Rolle 2 entfernen' }).click(); await bar.waitFor(); await bar.getByRole('button', { name: 'Verwerfen' }).click(); await lane.getByText('Rolle 2', { exact: true }).waitFor();
  await layouts(page, main, 'Auto-Rollen Übersicht'); await look('auto');
  await main.locator('summary').click();
  await choose(main.locator('.ct-settings-row').filter({ hasText: 'Viele Beitritte' }), 'boosts'); await main.getByText('Fehler melden').waitFor();
  await main.getByRole('combobox', { name: 'Rollen vergeben' }).or(main.getByRole('button', { name: 'Rollen vergeben' })).first().click(); await page.getByRole('option', { name: 'Nach 10 Minuten' }).click();
  await main.getByRole('checkbox', { name: 'Automatisch erneut versuchen' }).click();
  await layouts(page, main, 'Auto-Rollen erweitert'); await look('auto-advanced');
  await forget(); await bar.getByRole('button', { name: 'Speichern', exact: true }).click(); await saved('updateAutoRole');
  assert.deepEqual((await last('updateAutoRole'))[1], { log_channel_id: '500', delay: 600, retry: false }, 'only changes are sent');
  await bar.waitFor({ state: 'detached' }); await main.getByText('Nach 10 Minuten', { exact: true }).first().waitFor();
  await again('autorole', { ready: true }); await main.locator('.ct-lanes').waitFor(); assert.equal(await main.locator('.ct-steps').count(), 0, 'a configured server never sees the setup again, even with empty lists');
  await again('autorole', { long: true }); await lane.getByText('Rolle 6', { exact: true }).waitFor(); assert.equal(await lane.getByRole('combobox').count(), 0, 'longer lists from before can only shrink');
  await again('autorole', { broken: true }); await main.getByText(/Dem Bot fehlt „Rollen verwalten“. Gib/).waitFor(); await main.getByText('Gelöschte Rolle', { exact: true }).waitFor(); await main.getByText('2 Mitglieder warten gerade auf ihre Rollen.').waitFor();
  await again('autorole', { old: true }); await main.getByText(/erscheinen nach dem nächsten Update des Bots/).waitFor(); assert.equal(await main.locator('details').count(), 0); await lane.getByText('Rolle 2', { exact: true }).waitFor();
  await again('autorole', { down: true }); await page.getByRole('heading', { name: 'Auto-Rollen konnte nicht geladen werden' }).waitFor(); await page.evaluate(() => { window.testRolesUp = true; });
  await page.getByRole('button', { name: 'Erneut versuchen' }).click(); await main.locator('.ct-steps').waitFor();

  // ── Role panels: type, roles, place ──
  await again('reactionroles', {});
  await main.getByRole('heading', { level: 1, name: 'Reaktions-Rollen', exact: true }).waitFor(); assert.equal(await page.locator('h1').count(), 1);
  const preview = main.locator('.ct-rp-preview'), rows = main.locator('.ct-rp-rows');
  await layouts(page, main, 'Panel Schritt 1'); await look('panel-1');
  await main.getByRole('radio', { name: /Reaktionen/ }).check({ force: true }); await button('Vorhandene Nachricht').click(); await main.getByRole('radio', { name: /Buttons/ }).check({ force: true });
  await button('Weiter').click(); await main.getByRole('heading', { name: 'Welche Rollen stehen zur Auswahl?' }).waitFor(); assert(await button('Weiter').isDisabled());
  await choose(rows, 'Rolle 2'); await choose(rows, 'Rolle 3');
  await preview.getByRole('button', { name: 'Rolle 2', exact: true }).click(); await preview.locator('.ct-rp-member .ct-vanity-pill').getByText('Rolle 2').waitFor();
  await rows.getByRole('button', { name: 'Mehr zu Rolle 3' }).click(); await rows.getByLabel('Beschriftung').fill('Neuigkeiten'); await rows.getByRole('button', { name: 'Grün', exact: true }).click(); await rows.getByRole('button', { name: 'Nach oben' }).click();
  await preview.getByRole('button', { name: 'Neuigkeiten', exact: true }).waitFor();
  await rows.locator('.ct-rp-emoji input').first().fill('📰');
  await layouts(page, main, 'Panel Schritt 2'); await look('panel-2');
  await button('Weiter').click(); assert(await button('Panel senden').isDisabled());
  await choose(main.locator('.ct-vanity-field').filter({ hasText: 'Kanal' }), 'boosts');
  await main.getByLabel('Überschrift').fill('Such dir was aus <b>'); await preview.getByText('Such dir was aus <b>').waitFor();
  await main.locator('summary').click(); await main.getByRole('checkbox', { name: 'Mehrere Rollen' }).click();
  await preview.getByRole('button', { name: 'Neuigkeiten' }).click(); assert.equal(await preview.locator('.ct-rp-member .ct-vanity-pill').count(), 1, 'single choice replaces');
  await main.getByLabel('Bild', { exact: true }).fill('kein-link'); await main.getByRole('alert').filter({ hasText: 'vollständigen Link' }).waitFor(); await main.getByLabel('Bild', { exact: true }).fill('');
  await layouts(page, main, 'Panel Schritt 3'); await look('panel-3');
  await forget(); await button('Panel senden').click(); await saved('createRolePanel');
  const made = (await last('createRolePanel'))[1];
  assert.deepEqual([made.kind, made.own, made.channel_id, made.mode, made.card.title, made.card.message, 'message_id' in made], ['button', true, '500', 'single', 'Such dir was aus <b>', null, false]);
  assert.deepEqual(made.roles.map(role => [role.role_id, role.emoji, role.label, role.style]), [[R(3), '📰', 'Neuigkeiten', 3], [R(2), '', '', 2]]);
  await main.getByText('Dein Panel steht in Discord und funktioniert sofort.').waitFor();

  // Overview and editor.
  const panel = main.locator('.ct-rp-list > li').first(); await panel.getByText('8 vergebene Rollen').waitFor();
  await panel.getByRole('checkbox', { name: /aktiv$/ }).click(); await main.locator('.ct-rp-list > li[data-off]').waitFor(); await panel.getByRole('checkbox', { name: /aktiv$/ }).click(); await main.locator('.ct-rp-list > li:not([data-off])').waitFor();
  await layouts(page, main, 'Panels Übersicht'); await look('panels');
  await panel.getByRole('button', { name: /bearbeiten$/ }).click();
  const title = main.getByRole('heading', { level: 2, name: 'Such dir was aus <b>' }).first(); await title.waitFor();
  const saveBar = page.locator('#panel-save-bar');
  await button('Reaktionen').click(); assert.notEqual(await rows.locator('.ct-rp-emoji input').nth(1).inputValue(), '', 'reactions get an emoji of their own');
  await rows.locator('.ct-rp-emoji input').nth(1).fill('📰'); await main.getByText('Jedes Emoji darf nur einmal vorkommen.').waitFor(); await rows.locator('.ct-rp-emoji input').nth(1).fill('🎮');
  await preview.locator('.ct-rp-reactions button').nth(1).click(); await layouts(page, main, 'Panel bearbeiten'); await look('panel-editor');
  await button('Auswahlmenü').click(); await preview.getByRole('button', { name: 'Rolle auswählen' }).click(); await preview.locator('.ct-rp-menu li button').first().click();
  await forget(); await saveBar.getByRole('button', { name: 'Speichern', exact: true }).click(); await saved('updateRolePanel');
  assert.deepEqual(Object.keys((await last('updateRolePanel'))[2]).sort(), ['kind', 'roles'], 'only changes are sent'); await saveBar.waitFor({ state: 'detached' });
  await button('Zurück zu allen Panels').click();
  await main.locator('.ct-auto-advanced summary').click(); await main.getByRole('checkbox', { name: 'Mitglied per Direktnachricht informieren' }).click(); await saved('saveRolePanelSettings'); await button('Jetzt prüfen').click(); await saved('checkRolePanels');

  // An existing message: list and link.
  await button('Neues Panel').click(); await main.getByRole('radio', { name: /Reaktionen/ }).check({ force: true }); await button('Vorhandene Nachricht').click(); await button('Weiter').click(); await choose(rows, 'Rolle 5');
  await button('Weiter').click(); await choose(main.locator('.ct-vanity-field').filter({ hasText: 'Kanal' }).first(), 'boosts');
  await main.getByRole('radio', { name: /Hier findest du alle Regeln/ }).check({ force: true }); await main.getByText('Nachricht ohne Text').waitFor();
  await layouts(page, main, 'Vorhandene Nachricht'); await look('panel-message');
  const link = main.getByLabel('Oder Nachrichtenlink einfügen'); await link.fill('https://example.com'); await main.getByText('Das ist kein Nachrichtenlink von diesem Server.').waitFor();
  await link.fill(`https://discord.com/channels/${gid}/500/700000000000000002`); await forget(); await button('Reaktionen hinzufügen').click(); await saved('createRolePanel');
  assert.deepEqual([(await last('createRolePanel'))[1].own, (await last('createRolePanel'))[1].message_id], [false, '700000000000000002']);
  await main.locator('.ct-rp-list > li').nth(1).waitFor();
  for (const left of [1, 0]) { await main.locator('.ct-rp-list > li').first().getByRole('button', { name: /löschen$/ }).click(); await alert.getByRole('button', { name: 'Panel löschen' }).click(); await main.locator('.ct-rp-list > li').nth(left).waitFor({ state: 'detached' }); }
  await main.locator('.ct-steps').waitFor();

  // ── Former bot, outage, English, motion ──
  await again('reactionroles', { old: true }); await main.getByText(/erscheinen nach dem nächsten Update des Bots/).waitFor(); await main.getByText('Die Rolle wurde gelöscht.', { exact: true }).waitFor();
  assert.equal(await main.getByRole('button', { name: /bearbeiten$/ }).count(), 0, 'an older bot is offered only what it can do');
  await button('Neues Panel').click(); assert.equal(await main.getByRole('radio').count(), 1);
  await again('reactionroles', { down: true }, '?lang=en'); await page.getByRole('heading', { name: 'Reaction roles could not be loaded' }).waitFor(); await page.evaluate(() => { window.testRolesUp = true; });
  await page.getByRole('button', { name: 'Try again' }).click(); await main.locator('.ct-steps').waitFor();
  const german = async tab => assert.equal(await main.evaluate(node => { const copy = node.cloneNode(true); copy.querySelectorAll('.ct-rp-preview,textarea').forEach(item => item.remove()); return copy.textContent.match(/\b(?:der|die|das|und|nicht|Rolle|Kanal|Mitglied|Nachricht|wird|für|ohne)\b/g); }), null, `${tab}: English page without German text`);
  await page.evaluate(() => sessionStorage.removeItem('roleFlags'));
  await german('panel 1'); await button('Continue').click(); await choose(rows, 'Rolle 2'); await rows.getByRole('button', { name: /^More about/ }).click(); await page.evaluate(() => document.querySelectorAll('.ct-rp-role b').forEach(item => item.replaceChildren())); await german('panel 2');
  await button('Continue').click(); await main.locator('summary').click(); await page.evaluate(() => document.querySelectorAll('.ct-vanity-field input').forEach(item => item.remove())); await german('panel 3');
  await again('autorole', { ready: true }, '?lang=en'); await main.locator('summary').click(); await german('auto roles');
  assert.equal(await main.getAttribute('data-calm'), null);
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.locator('.ct-event[data-calm]').waitFor();
  assert.equal(await main.evaluate(node => [...node.querySelectorAll('*')].filter(item => getComputedStyle(item).animationName !== 'none').length), 0, 'reduced motion stops every animation here');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.evaluate(() => { localStorage.setItem('language', 'de'); sessionStorage.removeItem('roleFlags'); });
  page.setDefaultTimeout(30_000);
};
