/** Server statistics: setup, list, sorting, editor, limits, advanced settings, Premium ending, former bot. Called by check_user_dashboard.cjs. */
const assert = require('node:assert/strict');

/** Source for the isolated fixture's API. Keeps statistics like the bot and refuses what it would refuse. */
exports.fakeApi = `
const statLooks={humans:['👤','Nutzer',412],bots:['🤖','Bots',16],boosts:['🚀','Boosts',14],online:['🟢','Online',97],roles:['🎭','Rollen',23],channels:['📚','Kanäle',58]};
const statWorld={on:{},own:[],order:[],category:null,next:1,options:{interval:0,number_format:'plain',on_deleted:'recreate',auto_repair:true,sync_order:true,setup_done:false}};
const statRoles=Array.from({length:12},(_,i)=>({id:String(i+901),name:'Rolle '+(i+1),colour:0,count:i+3}));
const statView=()=>{
  if(window.testStatsDown)throw Error('Synthetic outage');
  const premium=Boolean(window.testStatsPremium),limit=premium?13:3;let used=0;
  const label=(emoji,name,value)=>(emoji?emoji+' ':'')+name+': '+value;
  const rank=key=>{const at=statWorld.order.indexOf(key);return at<0?99:at;};
  const grow=window.testStatsGrow||0;
  const own=[...statWorld.own].sort((a,b)=>rank('custom:'+a.id)-rank('custom:'+b.id)).map(row=>{const state=!row.enabled?'off':used<limit?(used++,'active'):'limit',value=row.source==='voice'?4:38;
    return {...row,key:'custom:'+row.id,state,value,label:label(row.emoji,row.name,state==='limit'?'–':value),channel_id:row.enabled?'7'+row.id.length:null,channel_name:row.enabled?label(row.emoji,row.name,value):null,own_channel:Boolean(row.channel),problem:state==='limit'?'limit':null,waiting:0,premium:row.source==='online'};});
  const kinds=Object.entries(statLooks).map(([key,[emoji,name,base]])=>{const value=base+(key==='humans'?grow:0),on=Boolean(statWorld.on[key]),blocked=window.testStatsBlocked===key;
    return {key,id:null,source:key,state:on?'active':'off',enabled:on,premium:['online','roles','channels'].includes(key),name,emoji,value,label:label(emoji,name,value),channel_id:on?'6':null,channel_name:on?label(emoji,name,blocked?value-3:value):null,own_channel:false,problem:on&&blocked?'blocked':null,waiting:window.testStatsWaiting&&on?240:0,roles:[],exclude:[],match:'any',people:'humans'};});
  const stats=[...kinds,...own].sort((a,b)=>rank(a.key)-rank(b.key));
  const look=Object.fromEntries(Object.entries(statLooks).map(([key,[emoji,name]])=>[key,{emoji,name}]));
  const old={can_manage_channels:true,premium,role_options:statRoles,default_styles:look,counts:Object.fromEntries(Object.entries(statLooks).map(([key,row])=>[key,row[2]])),category_id:statWorld.category,category_name:statWorld.category&&'Zahlen'};
  if(window.testStatsOld)return {...old,...Object.fromEntries(kinds.map(row=>[row.key+'_enabled',row.enabled])),channels:Object.fromEntries(kinds.map(row=>[row.key,{id:row.channel_id,name:row.channel_name,can_update:true}])),counter_styles:{},custom_counters:[],warning:''};
  return structuredClone({...old,version:2,server:guild.name,language:'de',members:428,configured:statWorld.options.setup_done||stats.some(row=>row.enabled)||own.length>0,stats,options:statWorld.options,intervals:[0,10,15,30,60,360],
    slots:{limit,free:3,premium:13,stored:own.length,active:used,paused:own.filter(row=>row.state==='limit').length},
    issues:window.testStatsIssue?[{code:'no_manage',level:'error',text:['Dem Bot fehlt das Recht „Kanäle verwalten“.','The bot needs “Manage Channels”.']}]:[],
    problems:{limit:['Pausiert, weil alle Plätze belegt sind. Der Eintrag bleibt gespeichert.','Paused because every place is taken. The entry stays saved.'],blocked:['Der Bot darf diesen Kanal nicht umbenennen.','The bot may not rename this channel.']},
    categories:[{id:'71',name:'Infos',free:40,usable:true},{id:'72',name:'Voll',free:0,usable:true}],voice_channels:[{id:'81',name:'Alte Lounge',category:'Sprache'}]});
};
const statsApi={
  getServerStats:()=>statView(),
  refreshServerStats:()=>statView(),
  previewServerStat:(_id,counter)=>({value:counter.source==='voice'?4:counter.roles.length?counter.roles.length*19:428}),
  updateServerStats:async(_id,data)=>{
    await new Promise(done=>setTimeout(done,120));
    const limit=window.testStatsPremium?13:3;let created=null;
    for(const key of Object.keys(statLooks))if(key+'_enabled' in data)statWorld.on[key]=data[key+'_enabled'];
    if('category_id' in data)statWorld.category=data.category_id;
    if(data.options)Object.assign(statWorld.options,data.options);
    if(data.order)statWorld.order=data.order;
    if(data.counter){const {channel_id,...fields}=data.counter,row=statWorld.own.find(entry=>entry.id===fields.id);
      if(fields.name==='verboten')throw Error('Diese Rolle gibt es nicht mehr. Wähle eine andere.');
      if(row)Object.assign(row,fields);else{if(statWorld.own.length>=limit)throw Error('Alle Plätze sind belegt.');created='s'+statWorld.next++;statWorld.own.push({id:created,enabled:true,exclude:[],match:'any',people:'humans',roles:[],...fields,channel:channel_id||null});}}
    if(data.remove)statWorld.own=statWorld.own.filter(row=>row.id!==data.remove);
    return {...statView(),created_id:created};
  },
};
`;

const WIDTHS = [1440, 1024, 768, 390, 320];
async function layouts(page, main, name) {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: no sideways scrolling at ${width}`);
    const small = await main.evaluate(node => [...node.querySelectorAll('button,a,select,input:not([type=radio]):not([type=checkbox])')]
      .filter(item => item.getClientRects().length && !item.closest('[inert]') && item.getBoundingClientRect().height < 43.5).map(item => item.outerHTML.slice(0, 120)));
    assert.deepEqual(small, [], `${name}: touch targets at ${width}`);
    const cut = await main.evaluate(node => [...node.querySelectorAll('section,form,li,fieldset')].filter(item => item.scrollWidth > item.clientWidth + 1 && !item.matches('.ct-hero')).map(item => item.outerHTML.slice(0, 120)));
    assert.deepEqual(cut, [], `${name}: nothing sticks out at ${width}`);
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
}

exports.checkStats = async (page, base, gid) => {
  const url = `${base}/dashboard/guild/${gid}/server-stats`;
  const last = async method => (await page.evaluate(name => (window.testCalls || []).filter(call => call.method === name).map(call => call.args), method)).at(-1)?.[1];
  const main = page.locator('.ct-stats'), rows = main.locator('.ct-stats-rows > li'), alert = page.getByRole('alertdialog');
  const button = (name, exact = true) => main.getByRole('button', { name, exact });
  const again = async flags => { await page.addInitScript(values => Object.assign(window, values), flags); await page.goto(url); };
  const row = name => rows.filter({ hasText: name });
  const pick = async (label, option) => { await main.getByRole('group', { name: label, exact: true }).locator('button').first().click(); await page.getByRole('option', { name: option }).first().click(); };
  const look = name => exports.look?.(page, name);
  page.setDefaultTimeout(10_000);
  await page.setViewportSize({ width: 1440, height: 1000 });

  // ── First visit: two questions, sensible answers, a live preview ──
  await page.goto(url);
  await main.getByRole('heading', { level: 1, name: 'Server-Statistiken', exact: true }).waitFor();
  assert.equal(await page.locator('h1').count(), 1); assert.equal(await main.locator('[data-cloudy-seat]').count(), 1);
  assert.equal(await page.locator('.ct-module-status').count(), 0, 'one switch only');
  const preview = main.locator('.ct-stats-discord');
  await main.getByText('Such dir aus, was ich zählen soll.', { exact: true }).waitFor({ state: 'attached' });
  assert.deepEqual(await preview.locator('li').allInnerTexts(), ['👤 Nutzer: 412', '🚀 Boosts: 14']);
  assert.equal(await main.getByRole('checkbox', { name: /Online/ }).count(), 0, 'nothing that needs Premium during the setup');
  await main.getByRole('checkbox', { name: /🤖/ }).check(); await preview.getByText('🤖 Bots: 16').waitFor();
  await main.getByRole('checkbox', { name: /Boosts/ }).uncheck(); assert.equal(await preview.locator('li').count(), 2);
  await layouts(page, main, 'Einrichtung'); await look('stats-setup-1');
  await button('Weiter').click(); await main.getByText('Schritt 2 von 2', { exact: true }).waitFor();
  assert(await main.getByRole('heading', { name: 'Wo sollen die Kanäle stehen?' }).evaluate(node => node === document.activeElement), 'focus follows the step');
  await main.getByRole('radio', { name: /Vorhandene Kategorie/ }).check(); assert(await button('Statistiken anlegen').isDisabled(), 'no category, no start');
  await main.getByRole('radio', { name: /Neue Kategorie/ }).check(); await layouts(page, main, 'Einrichtung 2'); await look('stats-setup-2');
  await button('Statistiken anlegen').click(); await row('👤 Nutzer: 412').waitFor();
  assert.deepEqual(await last('updateServerStats'), { humans_enabled: true, bots_enabled: true, category_id: 'new', options: { setup_done: true } });
  await page.getByText('Fertig. Die Kanäle stehen in Discord.', { exact: true }).waitFor();
  assert.equal(await main.locator('.ct-stats-setup').count(), 0);

  // ── List: one tap adds, switching off asks, numbers roll ──
  await button('🚀 Boosts: 14 hinzufügen').click(); await row('🚀 Boosts: 14').waitFor();
  assert.deepEqual(await last('updateServerStats'), { boosts_enabled: true });
  assert.equal(await main.locator('.ct-stats-quick a[href$="/premium"]').count(), 3, 'Premium statistics lead to Premium');
  await main.getByRole('checkbox', { name: '🤖 Bots: 16 anzeigen' }).click();
  await alert.getByText('Der Kanal „🤖 Bots: 16“ wird aus Discord entfernt. Einschalten legt ihn neu an.').waitFor();
  await alert.getByRole('button', { name: 'Abbrechen' }).click(); assert.equal(await rows.count(), 3);
  await main.getByRole('checkbox', { name: '🤖 Bots: 16 anzeigen' }).click(); await alert.getByRole('button', { name: 'Ausschalten' }).click();
  await button('🤖 Bots: 16 hinzufügen').waitFor(); assert.equal(await rows.count(), 2);
  await page.evaluate(() => { window.testStatsGrow = 7; }); await button('Jetzt prüfen').click(); await row('👤 Nutzer: 419').waitFor();

  // ── Custom statistic: choose a role and it is done ──
  const create = button('Eigene Statistik');
  await create.click(); await main.getByRole('heading', { name: 'Eigene Statistik' }).waitFor();
  const save = button('Statistik erstellen'); assert(await save.isDisabled(), 'no statistic without a role');
  assert(await main.getByRole('radio', { name: /Online/ }).isDisabled(), 'online needs Premium');
  await main.locator('.ct-stats-form .ct-vanity-field').first().locator('[aria-haspopup]').click(); await page.getByRole('option', { name: /Rolle 2/ }).click(); await page.keyboard.press('Escape');
  assert.equal(await main.getByLabel('Name', { exact: true }).inputValue(), 'Rolle 2', 'the role names the statistic');
  await preview.locator('[data-active]').getByText('🛡️ Rolle 2: 19').waitFor();
  await main.getByLabel('Name', { exact: true }).fill('Team'); await button('⭐').click(); await preview.getByText('⭐ Team: 19').waitFor();
  await main.getByLabel('Emoji', { exact: true }).fill('<:a:1>'); await main.getByText('Kanalnamen zeigen nur normale Emojis, keine Custom-Emojis.', { exact: true }).waitFor(); assert(await save.isDisabled());
  await button('⭐').click();
  const fold = button(/^Filter, Platzhalter und Kanal/, false); assert.equal(await fold.getAttribute('aria-expanded'), 'false'); await fold.click();
  await button('Anteil in %').click(); await preview.getByText('⭐ Team 4 %').waitFor(); await main.getByLabel('Name', { exact: true }).fill('Team');
  await pick('Kanal', /Alte Lounge/); await main.getByText(/Niemand kann diesem Kanal dann beitreten/).waitFor();
  await page.waitForTimeout(450); await layouts(page, main, 'Editor'); await look('stats-editor');
  await save.click(); await row('⭐ Team: 38').waitFor();
  assert.deepEqual(await last('updateServerStats'), { counter: { source: 'members', name: 'Team', emoji: '⭐', roles: ['902'], exclude: [], match: 'any', people: 'humans', channel_id: '81' } });
  await row('⭐ Team: 38').getByText('Mitglieder mit Rolle 2', { exact: true }).waitFor();
  await button('⭐ Team: 38 bearbeiten').click(); await main.getByLabel('Name', { exact: true }).fill('verboten'); await button('Speichern').click();
  await page.getByText('Diese Rolle gibt es nicht mehr. Wähle eine andere.', { exact: true }).waitFor(); assert.equal(await main.getByLabel('Name', { exact: true }).inputValue(), 'verboten', 'a refusal keeps the form');
  await button('Zurück zu deinen Statistiken').click();
  for (const name of ['Sprechend', 'Zocker']) { await create.click(); await main.getByRole('radio', { name: /Im Sprachkanal/ }).check(); await main.getByLabel('Name', { exact: true }).fill(name); await save.click(); await row(name).waitFor(); }
  await main.getByText('3 von 3', { exact: true }).waitFor(); assert(await create.isDisabled(), 'no fourth one without Premium'); await main.getByRole('link', { name: '13 mit Premium' }).waitFor();
  await page.evaluate(() => { window.testStatsWaiting = true; }); await button('Jetzt prüfen').click(); await row('👤 Nutzer: 419').getByText('Neue Zahl in etwa 4 Minuten', { exact: true }).waitFor();
  await layouts(page, main, 'Liste'); await look('stats-list');

  // ── Sorting with arrows and by dragging ──
  await button('Sortieren').click(); await button('👤 Nutzer: 419 nach unten').click();
  assert.match((await rows.allInnerTexts())[0], /Boosts/);
  await rows.last().scrollIntoViewIfNeeded(); await page.waitForTimeout(450);
  const grip = rows.last().locator('.ct-stats-grip'), from = await grip.boundingBox(), target = await rows.first().boundingBox();
  await page.mouse.move(from.x + 20, from.y + 20); await page.mouse.down(); await page.mouse.move(from.x + 20, target.y + 60, { steps: 8 }); await page.mouse.move(from.x + 20, target.y + 5, { steps: 4 }); await page.mouse.up();
  assert.match((await rows.allInnerTexts())[0], /Zocker/); await layouts(page, main, 'Sortieren'); await look('stats-sort');
  await button('Fertig').click(); await button('Sortieren').waitFor(); assert.deepEqual((await last('updateServerStats')).order.slice(0, 3), ['custom:s3', 'boosts', 'humans']);

  // ── Delete asks and frees the place ──
  await button('🔊 Sprechend: 4 löschen').click(); await alert.getByText('Die Statistik und ihr Kanal in Discord werden gelöscht.').waitFor(); await alert.getByRole('button', { name: 'Löschen' }).click();
  await main.getByText('2 von 3', { exact: true }).waitFor(); assert.deepEqual(await last('updateServerStats'), { remove: 's2' });

  // ── Advanced: closed first, unreachable while closed, saved together ──
  const advanced = button(/^Erweiterte Einstellungen/, false); assert(await main.locator('.ct-stats-view > .ct-stats-fold > div').evaluate(node => node.inert));
  await advanced.click(); await pick('Aktualisieren', /Jede Stunde/); await pick('Zahlenformat', /12\.345/); await pick('Wenn jemand einen Kanal löscht', /Statistik ausschalten/); await pick('Kategorie', /Infos/);
  await main.getByText('Die Statistik schaltet sich aus und bleibt gespeichert.', { exact: true }).waitFor(); await page.waitForTimeout(400); await layouts(page, main, 'Erweitert'); await look('stats-advanced');
  const bar = page.locator('#server-stats-save-bar'); await bar.getByRole('button', { name: 'Speichern', exact: true }).click(); await bar.waitFor({ state: 'detached' });
  assert.deepEqual(await last('updateServerStats'), { category_id: '71', options: { interval: 60, number_format: 'grouped', on_deleted: 'disable' } });

  // ── Premium ended: everything stays, the rest is paused ──
  await page.evaluate(async () => { window.testStatsPremium = true; }); await button('Jetzt prüfen').click(); await main.getByText('2 von 13', { exact: true }).waitFor();
  for (const name of ['Vier', 'Fünf', 'Sechs']) { await create.click(); await main.getByRole('radio', { name: /Alle Mitglieder/ }).check(); await main.getByLabel('Name', { exact: true }).fill(name); await save.click(); await row(name).waitFor(); }
  await page.evaluate(() => { window.testStatsPremium = false; }); await button('Jetzt prüfen').click();
  await main.getByText(/2 pausiert/).waitFor(); await row('Sechs: –').getByText('Pausiert, weil alle Plätze belegt sind. Der Eintrag bleibt gespeichert.').waitFor(); assert.equal(await rows.count(), 7);
  await look('stats-paused');

  // ── Trouble is named, next to the statistic ──
  await page.evaluate(() => { window.testStatsBlocked = 'humans'; window.testStatsIssue = true; }); await button('Jetzt prüfen').click();
  await row('👤 Nutzer').getByText('Der Bot darf diesen Kanal nicht umbenennen.').waitFor(); await main.getByText('Dem Bot fehlt das Recht „Kanäle verwalten“.').waitFor();

  // ── Former bot, outage, calm motion, English ──
  await again({ testStatsOld: true }); await main.getByText(/erscheinen nach dem nächsten Update des Bots/).waitFor();
  await button('Weiter').click(); await main.getByRole('radio', { name: /Ohne Kategorie/ }).check(); await button('Statistiken anlegen').click(); await row('👤 Nutzer: 412').waitFor();
  assert.deepEqual(await last('updateServerStats'), { humans_enabled: true, boosts_enabled: true }, 'only keys the former bot knows');
  assert.equal(await create.count(), 0); assert.equal(await button('Sortieren').count(), 0);
  await again({ testStatsOld: false, testStatsDown: true }); await main.or(page.getByRole('alert')).getByText('Server-Statistiken konnte nicht geladen werden').waitFor();
  await page.emulateMedia({ reducedMotion: 'reduce' }); await again({ testStatsDown: false }); await main.locator('.ct-stats-setup').waitFor();
  assert.equal(await main.locator('.ct-stats-pane').evaluate(node => getComputedStyle(node).animationName), 'none', 'reduced motion is respected');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.evaluate(() => localStorage.setItem('language', 'en')); await page.goto(url + '?lang=en'); await button('Continue').waitFor();
  assert.deepEqual((await main.innerText()).match(/\b(?:Welche|Kanäle|Statistiken anlegen|Weiter|Schritt|oder|und)\b/g), null, 'no German text in English');
  await page.evaluate(() => localStorage.setItem('language', 'de'));
};
