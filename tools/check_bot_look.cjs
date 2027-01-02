/** Settings and bot design: guided start, previews, saving, refusals, reset, former bot, missing rights. Called by check_user_dashboard.cjs. */
const assert = require('node:assert/strict');

/** Source for the isolated fixture's API. Keeps values like the bot and refuses what it would refuse. */
exports.fakeApi = `
const prefsStart={mention_prefix_response:true,delete_command_messages:false,delete_command_delay:0,command_cooldown:0,disabled_commands:'',dm_mod_actions:true,require_reason_moderation:false,protect_admin_roles:true,mod_log_channel:'',warn_threshold:0,warn_action:'none',warn_mute_minutes:60,embed_color:'',compact_embeds:false,show_command_footer:true,same_voice_only:true,dj_role:'',queue_limit:0};
const prefsWorld={values:{...prefsStart},prefix:'>',touched:false,setup:{steps:['commands','moderation','messages'],step:null,done:false}};
const prefsView=()=>{
  if(window.testPrefsDown)throw Error('Synthetic outage');
  if(window.testPrefsReady&&!prefsWorld.touched){prefsWorld.touched=true;prefsWorld.values.command_cooldown=5;}
  const settings=Object.entries(prefsWorld.values).map(([key,value])=>({key,value,default:prefsStart[key]}));
  if(window.testPrefsOld)return {groups:[],settings:[...settings.filter(row=>!['queue_limit','warn_mute_minutes'].includes(row.key)),{key:'ignore_bots',value:true}]};
  return structuredClone({guild_id:guild.id,language:'de',prefix:prefsWorld.prefix,default_prefix:'>',settings,commands:['ban','fun','help','play'],checked_at:1798900000,
    problems:window.testPrefsBroken?[{key:'dj_role',de:'Die gewählte DJ-Rolle gibt es nicht mehr.',en:'The chosen DJ role no longer exists.'}]:[],
    setup:{...prefsWorld.setup,configured:prefsWorld.touched||prefsWorld.prefix!=='>'}});
};
const lookFonts=[['ggsans','gg sans'],['tempo','Tempo'],['sakura','Sakura'],['jellybean','Jellybean'],['modern','Modern'],['medieval','Medieval'],['8bit','8Bit'],['vampyre','Vampyre'],['monkeybars','Monkey Bars'],['mainframe','Mainframe'],['headbang','Headbang'],['journal','Journal']];
const lookEffects=[['solid','Solid',1],['gradient','Gradient',2],['neon','Neon',1],['toon','Toon',1],['pop','Pop',1],['gummy','Gummy',1],['prism','Prism',5]];
const lookWorld={nickname:'',bio:'',style:null,avatar:null,banner:null,logo:null,setup:{steps:['name','images','bio'],step:null,done:false},saved:false};
const lookPicture='/design-logos/classic.png';
const lookView=warning=>{
  if(window.testLookDown)throw Error('Synthetic outage');
  const old=window.testLookOld,premium=!window.testLookFree,sync=window.testLookDiffers?'differs':'ok';
  return structuredClone({guild_id:guild.id,guild_name:guild.name,premium,may_edit:premium&&!window.testLookGuest,editable_nickname:lookWorld.nickname,bio:lookWorld.bio,logo_id:lookWorld.logo,
    logos:[{id:'classic',name:'Classic',url:'/design-logos/classic.png'},{id:'cloud',name:'Cloud',url:'/design-logos/cloud.png'}],permissions:{ok:true,detail:''},limits:{nickname:32,bio:190,image_bytes:8388608},
    current:{name:'CloudTIX',nickname:lookWorld.nickname||null,avatar:lookWorld.avatar||lookPicture,guild_avatar:lookWorld.avatar,global_avatar:lookPicture,banner:lookWorld.banner},
    ...(old?{}:{name_style:{value:lookWorld.style,state:sync,suggested:window.testLookFormer&&!lookWorld.style?{font:'jellybean',effect:'gradient',colors:['#FF0000','#00FF00']}:null,
      fonts:lookFonts.map(([key,name])=>({key,name,available:key!=='headbang'||!window.testLookRefused})),effects:lookEffects.map(([key,name,colors])=>({key,name,colors,available:true}))},
      unicode_name:Boolean(window.testLookFormer),sync:{checked_at:1798900000,fields:{nickname:'ok',avatar:'ok',banner:'ok',name_style:sync}},setup:{...lookWorld.setup,configured:lookWorld.saved||Boolean(window.testLookReady)},warning:warning||null})});
};
const wait=()=>new Promise(done=>setTimeout(done,120));
const botLookApi={
  getPrefix:()=>({prefix:prefsWorld.prefix}),updatePrefix:(_id,prefix)=>{prefsWorld.prefix=prefix;return {status:'success'}},
  getGuildBehaviour:()=>prefsView(),
  updateGuildBehaviour:async(_id,patch)=>{await wait();if(window.testPrefsRefuse)throw Error('CloudTIX darf in #team nicht schreiben.');const {prefix,...rest}=patch;if(prefix!==undefined)prefsWorld.prefix=prefix;Object.assign(prefsWorld.values,rest);prefsWorld.touched=true;return {status:'success',...prefsView()}},
  saveBehaviourSetup:(_id,data)=>{Object.assign(prefsWorld.setup,data);return prefsWorld.setup},
  design:()=>lookView(),saveDesignSetup:(_id,data)=>{Object.assign(lookWorld.setup,data);return lookWorld.setup},
  designSave:async(_id,data)=>{await wait();
    if('nickname' in data)lookWorld.nickname=data.nickname;if('bio' in data)lookWorld.bio=data.bio;
    if('avatar' in data){lookWorld.avatar=data.avatar;lookWorld.logo=null;}if('banner' in data)lookWorld.banner=data.banner;
    if('logo_id' in data){lookWorld.logo=data.logo_id;lookWorld.avatar='/design-logos/'+data.logo_id+'.png';}lookWorld.saved=true;
    if('name_style' in data){if(window.testLookRefuse){if(Object.keys(data).length===1)throw Error('Discord hat diesen Schriftstil abgelehnt.');return lookView({de:'Discord hat diesen Schriftstil abgelehnt.',en:'Discord refused this name style.'});}lookWorld.style=data.name_style;window.testLookDiffers=false;}
    return lookView()},
  designReset:async()=>{await wait();Object.assign(lookWorld,{nickname:'',bio:'',style:null,avatar:null,banner:null,logo:null});return lookView()},
  getChannels:()=>[{id:'777777777777777777',name:'team',type:'text',position:1},{id:'777777777777777778',name:'Lounge',type:'voice',position:2}],
  getRoles:()=>[{id:'888888888888888888',name:'DJ',color:0,position:2},{id:'888888888888888889',name:'@everyone',color:0,position:0}],
};
`;

const WIDTHS = [1440, 1180, 1024, 768, 390, 320];
async function layouts(page, main, name) {
  await page.waitForTimeout(350); // A button that just appeared still grows.
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: no sideways scrolling at ${width}`);
    const small = await main.evaluate(node => [...node.querySelectorAll('button,a,select,textarea,label:has(> input[type=radio]),input:not([type=radio],[type=checkbox],[type=file])')]
      .filter(item => item.getClientRects().length && !item.closest('[inert]') && getComputedStyle(item).opacity !== '0' && item.getBoundingClientRect().height < 43.5).map(item => item.outerHTML.slice(0, 140)));
    assert.deepEqual(small, [], `${name}: touch targets at ${width}`);
    const cut = await main.evaluate(node => [...node.querySelectorAll('section,form,li,fieldset,figure,.ct-settings-row')].filter(item => item.scrollWidth > item.clientWidth + 1 && !item.matches('.ct-hero')).map(item => item.outerHTML.slice(0, 140)));
    assert.deepEqual(cut, [], `${name}: nothing sticks out at ${width}`);
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
}

exports.checkBotLook = async (page, base, gid) => {
  const calls = method => page.evaluate(name => (window.testCalls || []).filter(call => call.method === name).map(call => call.args[1]), method);
  const last = async method => (await calls(method)).at(-1);
  const alert = page.getByRole('alertdialog'), look = name => exports.look?.(page, name);
  const main = page.locator('.ct-event'), button = (name, exact = true) => main.getByRole('button', { name, exact });
  // Every flag belongs to one visit, so each scenario gets its own page state.
  const visit = async (tab, flags = {}) => { await page.goto(`${base}/public-check`); await page.evaluate(values => sessionStorage.setItem('testFlags', JSON.stringify(values)), flags); await page.goto(`${base}/dashboard/guild/${gid}/${tab}`); await main.first().waitFor(); };
  await page.addInitScript(() => { try { Object.assign(window, JSON.parse(sessionStorage.getItem('testFlags') || '{}')); if (window.testEnglish) localStorage.setItem('language', 'en'); } catch {} });
  page.setDefaultTimeout(10_000);
  await page.setViewportSize({ width: 1440, height: 1000 });

  // ── Settings: three questions with a preview that answers ──
  await visit('settings');
  const scene = main.locator('.ct-prefs-scene'), step = number => main.getByText(`Schritt ${number} von 3`, { exact: true }).waitFor();
  await main.getByRole('heading', { level: 1, name: 'Einstellungen', exact: true }).waitFor(); await step(1);
  assert.equal(await page.locator('h1').count(), 1); assert.equal(await main.locator('[data-cloudy-seat]').count(), 1);
  const prefix = main.getByRole('textbox', { name: 'Präfix', exact: true });
  await prefix.fill('!'); await scene.getByText('Mein Präfix hier ist !').waitFor();
  await prefix.fill('a b'); await main.getByText('Bitte ohne Leerzeichen.', { exact: true }).waitFor(); assert(await button('Weiter').isDisabled());
  await prefix.fill('!'); await main.getByRole('checkbox', { name: 'Auf Erwähnung antworten' }).uncheck(); await scene.getByText('Mein Präfix hier ist').waitFor({ state: 'detached' });
  await layouts(page, main, 'Einrichtung'); await look('settings-setup-1');
  await button('Weiter').click(); await step(2);
  assert.deepEqual(await last('updateGuildBehaviour'), { prefix: '!', mention_prefix_response: false }); assert.deepEqual(await last('saveBehaviourSetup'), { step: 'moderation' });
  assert(await main.getByRole('heading', { name: 'Was soll bei Strafen gelten?' }).evaluate(node => node === document.activeElement), 'focus follows the step');
  await main.getByRole('checkbox', { name: 'Grund verlangen' }).check(); await scene.getByText('Grund: Werbung').waitFor(); await layouts(page, main, 'Einrichtung 2'); await look('settings-setup-2');
  await button('Zurück').click(); await step(1); await button('Weiter').click(); await step(2); await button('Weiter').click(); await step(3);
  await main.getByRole('checkbox', { name: 'Kurze Nachrichten' }).check(); await scene.getByText('Angefragt von Lena').waitFor({ state: 'detached' });
  await button('Fertig').click(); await main.getByRole('status').filter({ hasText: 'Vom Bot bestätigt' }).waitFor();
  assert.deepEqual(await last('saveBehaviourSetup'), { done: true }); assert.equal(await main.locator('.ct-prefs-setup').count(), 0);
  await main.getByText('4 Einstellungen sind für deinen Server angepasst.', { exact: true }).waitFor();

  // ── Overview: save, refuse, reset one, reset all ──
  const bar = page.locator('#settings-save-bar');
  await main.getByRole('checkbox', { name: 'Befehle aufräumen' }).check(); await scene.locator('li[data-gone]').waitFor(); await bar.getByRole('button', { name: 'Speichern', exact: true }).click(); await bar.waitFor({ state: 'detached' });
  assert.deepEqual(await last('updateGuildBehaviour'), { delete_command_messages: true }, 'only the change is sent');
  await main.getByText('Gemerkt! Gilt ab sofort.', { exact: true }).waitFor({ state: 'attached' });
  await page.evaluate(() => { window.testPrefsRefuse = true; }); await main.getByRole('checkbox', { name: 'Betroffene informieren' }).uncheck(); await bar.getByRole('button', { name: 'Speichern', exact: true }).click();
  await page.getByText('CloudTIX darf in #team nicht schreiben.', { exact: true }).waitFor(); assert.equal(await main.getByRole('checkbox', { name: 'Betroffene informieren' }).isChecked(), false, 'a refusal keeps the input');
  await page.evaluate(() => { window.testPrefsRefuse = false; }); await bar.getByRole('button', { name: 'Verwerfen' }).click(); await bar.waitFor({ state: 'detached' });
  await button('Grund verlangen auf Standard').click(); assert.equal(await main.getByRole('checkbox', { name: 'Grund verlangen' }).isChecked(), false); await bar.getByRole('button', { name: 'Speichern', exact: true }).click(); await bar.waitFor({ state: 'detached' });
  await main.getByRole('group', { name: 'Moderationsprotokoll' }).locator('button').first().click(); assert.equal(await page.getByRole('option', { name: /Lounge/ }).count(), 0, 'no voice channel as a log'); await page.getByRole('option', { name: /team/ }).click(); await scene.getByText('Der Vorgang steht im Protokollkanal.').waitFor();
  await layouts(page, main, 'Übersicht'); await look('settings-overview');
  const advanced = button(/^Erweiterte Einstellungen/, false); assert.equal(await advanced.getAttribute('aria-expanded'), 'false'); assert(await main.locator('.ct-stats-fold > div').evaluate(node => node.inert)); await advanced.click();
  const commands = main.getByRole('combobox', { name: 'Ausgeschaltete Befehle' }); await commands.fill('unsinn'); await commands.press('Enter'); await main.getByText('Den Befehl „unsinn“ gibt es nicht.', { exact: true }).waitFor(); await bar.getByText(/Den Befehl „unsinn“ gibt es nicht/).waitFor(); assert(await bar.getByRole('button', { name: 'Speichern', exact: true }).isDisabled());
  await button('unsinn wieder erlauben').click(); await commands.fill('fun'); await commands.press('Enter');
  await main.getByRole('spinbutton', { name: 'Pause zwischen Befehlen' }).fill('90'); await main.getByText('Erlaubt sind 0 bis 60.', { exact: true }).waitFor(); await main.getByRole('spinbutton', { name: 'Pause zwischen Befehlen' }).fill('5');
  assert.equal(await main.getByRole('spinbutton', { name: 'Dauer des Timeouts' }).count(), 0); await main.getByRole('group', { name: 'Folge', exact: true }).locator('button').first().click(); await page.getByRole('option', { name: 'Timeout' }).click(); await main.getByRole('spinbutton', { name: 'Dauer des Timeouts' }).waitFor();
  await page.waitForTimeout(400); await layouts(page, main, 'Erweitert'); await look('settings-advanced');
  await bar.getByRole('button', { name: 'Speichern', exact: true }).click(); await bar.waitFor({ state: 'detached' });
  assert.deepEqual(await last('updateGuildBehaviour'), { mod_log_channel: '777777777777777777', disabled_commands: 'fun', command_cooldown: 5, warn_action: 'mute' });
  await button('Alle Einstellungen zurücksetzen').click(); await alert.getByRole('button', { name: 'Zurücksetzen' }).click(); await main.getByText('Alles steht auf Standard.', { exact: true }).waitFor(); assert.equal((await last('updateGuildBehaviour')).prefix, '>');

  // ── Settings in other situations ──
  await visit('settings', { testPrefsReady: true }); await main.getByText('Angepasst: Pause zwischen Befehlen.', { exact: true }).waitFor(); assert.equal(await main.locator('.ct-prefs-setup').count(), 0, 'a configured server is never sent through the setup'); assert.deepEqual(await calls('updateGuildBehaviour'), []);
  await visit('settings', { testPrefsReady: true, testPrefsBroken: true }); await main.getByText('Nicht alles wirkt in Discord', { exact: true }).waitFor(); await main.getByText('Die gewählte DJ-Rolle gibt es nicht mehr.', { exact: true }).waitFor();
  await visit('settings', { testPrefsOld: true }); await main.getByText(/Der Bot wird gerade aktualisiert/).waitFor(); await main.getByRole('textbox', { name: 'Präfix', exact: true }).fill('?'); await bar.getByRole('button', { name: 'Speichern', exact: true }).click(); await bar.waitFor({ state: 'detached' }); assert.equal(await last('updatePrefix'), '?', 'the former bot stores the prefix on its own route');
  await visit('settings', { testPrefsDown: true }); await main.or(page.getByRole('alert')).first().waitFor(); 

  // ── Bot design: name, picture, text, each saved at once ──
  await visit('design'); await step(1);
  const stage = main.locator('.ct-look-discord'), shown = stage.locator('.ct-look-name'), name = main.getByRole('textbox', { name: 'Name auf diesem Server' });
  assert.equal(await main.locator('.ct-look-fonts input').count(), 12, 'exactly Discord’s twelve fonts'); await name.fill('Wolke'); assert.equal(await shown.textContent(), 'Wolke');
  await main.getByRole('radio', { name: 'Sakura' }).check(); assert.match(await shown.evaluate(node => getComputedStyle(node).fontFamily), /CloudTIX Sakura/);
  await page.waitForFunction(() => document.fonts.check('400 20px "CloudTIX Sakura"')); await layouts(page, main, 'Design-Einrichtung'); await look('design-setup-1');
  await button('Übernehmen und weiter').click(); await step(2); assert.deepEqual(await last('designSave'), { nickname: 'Wolke', name_style: { font: 'sakura', effect: 'solid', colors: ['#FFFFFF'] } });
  const files = main.locator('input[type=file]'); await files.first().setInputFiles({ name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('x') }); await main.getByText('Bitte wähle PNG, JPEG, GIF oder WebP.', { exact: true }).waitFor();
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  await files.first().setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: png }); await stage.locator('.ct-look-avatar img[src^="data:"]').waitFor(); await layouts(page, main, 'Design-Einrichtung 2');
  await main.getByRole('button', { name: 'Cloud', exact: true }).click(); await stage.locator('.ct-look-avatar img[src$="cloud.png"]').waitFor(); await button('Übernehmen und weiter').click(); await step(3); assert.deepEqual(await last('designSave'), { logo_id: 'cloud' }, 'picture and collection never travel together');
  await main.getByRole('textbox', { name: 'Über mich' }).fill('Hilfe in #support'); await stage.getByText('Hilfe in #support').waitFor(); await button('Fertig').click(); await main.getByText(/^Mit Discord abgeglichen/).waitFor(); assert.deepEqual(await last('saveDesignSetup'), { done: true });

  // ── Editing, effects, three views, refusal, reset ──
  const designBar = page.locator('#design-save-bar');
  await main.getByRole('radio', { name: 'Verlauf' }).check(); assert.equal(await main.getByRole('button', { name: /^Farbe \d/ }).count(), 2); await main.getByRole('radio', { name: 'Prism' }).check(); assert.equal(await main.getByRole('button', { name: /^Farbe \d/ }).count(), 5); await main.getByRole('radio', { name: 'Neon' }).check(); await button('#F07CC0').click();
  for (const [view, key] of [['Chat', 'message'], ['Mitglieder', 'members'], ['Profil', 'profile']]) { await button(view).click(); await main.locator(`.ct-look-discord[data-view="${key}"] .ct-look-name[data-effect="neon"]`).waitFor(); }
  await layouts(page, main, 'Design-Übersicht'); await look('design-overview');
  await page.evaluate(() => { window.testLookRefuse = true; }); await name.fill('Wölkchen'); await designBar.getByRole('button', { name: 'Speichern', exact: true }).click(); await page.getByText('Discord hat diesen Schriftstil abgelehnt.', { exact: true }).first().waitFor();
  await designBar.getByText('1 Änderung noch nicht gespeichert.').waitFor(); assert(await main.getByRole('radio', { name: 'Neon' }).isChecked(), 'the refused style stays in the editor, the name is saved');
  await page.evaluate(() => { window.testLookRefuse = false; }); await designBar.getByRole('button', { name: 'Speichern', exact: true }).click(); await designBar.waitFor({ state: 'detached' }); assert.deepEqual(await last('designSave'), { name_style: { font: 'sakura', effect: 'neon', colors: ['#F07CC0'] } });
  await button(/^Erweiterte Einstellungen/, false).click(); await page.waitForTimeout(400); await layouts(page, main, 'Design erweitert'); await look('design-advanced');
  await button('Über mich zurücksetzen').click(); await alert.getByRole('button', { name: 'Zurücksetzen' }).click(); await main.getByText('Eigenes Design: Name, Profilbild, Schrift und Effekt.', { exact: true }).waitFor(); assert.deepEqual(await last('designSave'), { bio: '' });
  await button('Ganzes Design zurücksetzen').click(); await alert.getByRole('button', { name: 'Zurücksetzen' }).click(); await main.getByText('Der Bot sieht hier aus wie überall.', { exact: true }).waitFor();

  // ── Bot design in other situations ──
  await visit('design', { testLookFree: true }); await main.getByRole('link', { name: 'Mit Premium gestalten' }).waitFor(); assert.equal(await main.locator('input,textarea').count(), 0, 'no controls that could not be used'); await layouts(page, main, 'Ohne Premium'); await look('design-free');
  await visit('design', { testLookGuest: true }); await main.getByRole('heading', { name: 'Nur für den Inhaber' }).waitFor(); assert.equal(await main.locator('input,textarea').count(), 0);
  await visit('design', { testLookOld: true }); await main.getByText(/erscheinen nach dem nächsten Update/).waitFor(); assert.equal(await main.locator('.ct-look-fonts').count(), 0); await name.fill('Alt'); await designBar.getByRole('button', { name: 'Speichern', exact: true }).click(); await designBar.waitFor({ state: 'detached' });
  await visit('design', { testLookReady: true, testLookFormer: true, testLookRefused: true }); assert.equal(await main.locator('.ct-look-setup').count(), 0); assert(await main.getByRole('radio', { name: 'Headbang' }).isDisabled()); await button('Ausprobieren').click(); assert(await main.getByRole('radio', { name: 'Jellybean' }).isChecked()); assert.deepEqual(await calls('designSave'), [], 'trying changes nothing in Discord'); await designBar.getByRole('button', { name: 'Verwerfen' }).click(); await designBar.waitFor({ state: 'detached' });
  await visit('design', { testLookReady: true, testLookDiffers: true }); await main.getByText('Weicht von Discord ab', { exact: true }).waitFor(); await button('Wieder übernehmen').click(); await main.getByText(/^Mit Discord abgeglichen/).waitFor();

  // ── English, light, and calm when the system asks for it ──
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const [tab, flags, text] of [['settings', { testPrefsReady: true }, 'Advanced settings'], ['design', { testLookReady: true }, 'Advanced settings']]) {
    await visit(tab, { ...flags, testEnglish: true }); await main.getByText(text, { exact: true }).waitFor();
    assert.equal(await page.locator('.ct-event[data-calm]').count(), 1); assert.deepEqual(await main.evaluate(node => [...node.querySelectorAll('*')].filter(item => getComputedStyle(item).animationName !== 'none').map(item => item.className)), [], 'no movement');
    const german = await main.innerText(); assert(!/[äöüß]|Einstellung|speicher/i.test(german), german.match(/.*(?:[äöüß]|Einstellung|speicher).*/i)?.[0]);
    await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; }); await look(`${tab}-light`); await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  }
  await page.emulateMedia({ reducedMotion: null }); await page.goto(base + '/public-check'); await page.evaluate(() => sessionStorage.removeItem('testFlags'));
};
