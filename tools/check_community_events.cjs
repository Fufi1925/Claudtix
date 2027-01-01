/** Booster and invite log: switch, setup, banner, advanced view, preview, saving, former bot. Called by check_user_dashboard.cjs. */
const assert = require('node:assert/strict');

/** Source for the isolated fixture's API. Keeps settings like the bot and refuses what it would refuse. */
exports.fakeApi = `
const eventSwitches={};
const eventCard=()=>({message:null,title:null,color:'',footer:'',image:'',thumbnail:'',embed:true,ping:false,ping_role:null,autodel:0});
const eventTime=()=>Math.floor(Date.now()/1000);
const eventDays=Array.from({length:30},(_,i)=>i%7===3?2:0);
const eventShared=state=>({version:2,guild_id:guild.id,server:guild.name,member_count:428,language:'de',advertising:!window.testAdsOff,banner:{...state.banner,image:state.image},ping_problem:null});
const boostState={boost:{...eventCard(),channel:[]},roles:[],remove_roles:true,banner:{mode:'cloudtix',url:''},image:null};
const boostView=()=>{
  if(window.testEventsDown)throw Error('Synthetic outage');
  if(window.testEventsOld)return {guild_id:guild.id,boost:{channel:['500'],channels_info:[{id:'500',name:'allgemein',missing:false}],message:'Danke {user.name}!',embed:true,ping:false,image:'',thumbnail:'',autodel:0},roles:[],roles_info:[],placeholders:{},boost_count:3,boost_level:1,boosters:[]};
  return {...eventShared(boostState),boost:{...boostState.boost},channels:boostState.boost.channel.map(id=>({id,name:'boosts',problem:null})),roles:boostState.roles,remove_roles:boostState.remove_roles,roles_info:[],manage_roles:true,
    defaults:{title:'Neuer Server-Boost',message:'{user.mention} hat den Server geboostet. Danke!\\nBoosts: {server.boost_count}, {server.boost_level}'},tokens:['{user.mention}','{user.name}','{server.name}','{server.boost_count}','{server.boost_level}','{server.owner}'],
    boost_count:5,boost_level:1,next_level:7,boosters_total:2,boosters:[{id:'71',name:'Robin Beispiel',avatar:null,since:1735689600},{id:'72',name:'Sam',avatar:null,since:1738368000}],
    stats:{days:eventDays,month:8,ended:1,since:eventTime()-2000000,last_error:null},events:[{id:2,kind:'boost',amount:2,at:eventTime()-600,status:'sent',error:null,person:{id:'71',name:'Robin Beispiel',avatar:null}},{id:1,kind:'ended',amount:1,at:eventTime()-9000,status:'quiet',error:null,person:{id:'73',name:null,avatar:null}}],history_days:180};
};
const inviteState={card:eventCard(),channel_id:null,log_bots:true,log_unknown:true,leave_enabled:false,leave_message:null,min_account_days:0,banner:{mode:'cloudtix',url:''},image:null};
const invitePerson=(id,name)=>({id,name,avatar:null});
const inviteView=()=>{
  if(window.testEventsDown)throw Error('Synthetic outage');
  if(window.testEventsOld)return {guild_id:guild.id,channel_id:'500'};
  const {banner,image,...rest}=inviteState;
  return {...eventShared(inviteState),...rest,channel:rest.channel_id?{id:rest.channel_id,name:'einladungen',problem:null}:null,can_track:!window.testNoManage,
    defaults:{title:'Neues Mitglied',message:'{user.mention} ist beigetreten, eingeladen von {inviter.mention}.\\nEinladungen von {inviter.name}: {inviter.invites}',leave_title:'Mitglied hat den Server verlassen',leave:'{user.name} hat den Server verlassen. Eingeladen von: {inviter.name}'},
    tokens:['{user.mention}','{user.name}','{inviter.mention}','{inviter.name}','{inviter.invites}','{invite.code}'],
    stats:{days:eventDays,month:8,left:1,sources:{invite:5,vanity:1,bot:0,unknown:2},since:eventTime()-2000000,last_error:null},
    events:[{id:3,code:'abc',source:'invite',credit:'counted',at:eventTime()-300,left_at:null,status:'sent',error:null,person:invitePerson('81','Mia'),inviter:invitePerson('82','Jonas')},
      {id:2,code:null,source:'unknown',credit:'none',at:eventTime()-900,left_at:eventTime()-100,status:'sent',error:null,person:invitePerson('83','Ole'),inviter:null}],
    leaders:[{person:invitePerson('82','Jonas'),total:6,fake:0,left:1,rejoin:0,net:5}],history_days:90};
};
const eventBanner=(state,banner)=>{
  if(!banner)return;
  if(banner.upload){if(window.testBannerRefuse)throw Error('Banner: Das Bild ist beschädigt.');state.image={digest:'abc',name:banner.upload.name,width:600,height:200};}
  else if(banner.remove)state.image=null;
  state.banner={mode:banner.mode,url:banner.url||''};
};
const eventPatch=(card,patch)=>{for(const key of Object.keys(eventCard()))if(key in patch)card[key]=patch[key];};
const eventsApi={
  getGuildModuleState:(_id,key)=>({enabled:eventSwitches[key]!==false}),
  setGuildModuleState:(_id,key,enabled)=>{eventSwitches[key]=enabled;return {enabled};},
  getChannels:()=>[{id:'500',name:'boosts',type:0,position:1},{id:'501',name:'einladungen',type:0,position:2}],
  getBooster:()=>structuredClone(boostView()),testBooster:()=>({result:'Testnachricht gesendet.'}),
  updateBooster:(_id,patch)=>{eventBanner(boostState,patch.banner);eventPatch(boostState.boost,patch);if(patch.channels)boostState.boost.channel=patch.channels;if(patch.roles)boostState.roles=patch.roles;if('remove_roles' in patch)boostState.remove_roles=patch.remove_roles;return structuredClone({config:boostView()});},
  getInviteLog:()=>structuredClone(inviteView()),testInviteLog:()=>({result:'Testnachricht gesendet.'}),updateTracking:()=>({status:'success'}),
  updateInviteLog:(_id,patch)=>{eventBanner(inviteState,patch.banner);eventPatch(inviteState.card,patch);for(const key of ['channel_id','log_bots','log_unknown','leave_enabled','leave_message','min_account_days'])if(key in patch)inviteState[key]=patch[key];return structuredClone({config:inviteView()});},
};
`;

/** A real picture, made by the browser itself. */
const drawing = (page, width, height) => page.evaluate(([w, h]) => {
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  canvas.getContext('2d').fillRect(0, 0, w, h);
  return canvas.toDataURL('image/png').split(',')[1];
}, [width, height]).then(data => ({ name: 'mein-banner.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') }));

const WIDTHS = [1440, 1024, 768, 390, 320];
async function layouts(page, main, name) {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: no sideways scrolling at ${width}`);
    const small = await main.evaluate(node => [...node.querySelectorAll('button,a,textarea,input:not([type=radio]):not([type=file]):not([data-dashboard-toggle]),.ct-event-banner-options label')]
      .filter(item => item.getClientRects().length && item.getBoundingClientRect().height < 43.5).map(item => item.outerHTML.slice(0, 90)));
    assert.deepEqual(small, [], `${name}: touch targets at ${width}`);
    const cut = await main.evaluate(node => [...node.querySelectorAll('section,.ct-event-editor')].filter(item => item.scrollWidth > item.clientWidth + 1 && !item.matches('.ct-hero')).map(item => item.className));
    assert.deepEqual(cut, [], `${name}: nothing sticks out at ${width}`);
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
}

exports.checkEvents = async (page, base, gid) => {
  const url = tab => `${base}/dashboard/guild/${gid}/${tab}`;
  const last = async method => (await page.evaluate(name => (window.testCalls || []).filter(call => call.method === name).map(call => call.args), method)).at(-1);
  const saved = method => page.waitForFunction(name => window.testCalls?.some(call => call.method === name), method);
  const forget = () => page.evaluate(() => { window.testCalls = []; });
  const main = page.locator('.ct-event'), preview = main.locator('.ct-event-discord'), dialog = page.getByRole('alertdialog');
  page.setDefaultTimeout(10_000);
  const pick = async name => { await main.locator('.ct-event-field').first().locator('[aria-haspopup]').first().click(); await page.getByRole('option', { name }).first().click(); };
  await page.setViewportSize({ width: 1440, height: 1000 });

  // ── Booster ──
  await page.goto(url('booster'));
  await main.getByRole('heading', { level: 1, name: 'Booster', exact: true }).waitFor();
  assert.equal(await page.locator('h1').count(), 1);
  assert.equal(await page.locator('.ct-module-status').count(), 0, 'one switch only');
  assert.equal(await main.locator('[data-cloudy-seat]').count(), 1);
  await main.getByText('CloudTIX bedankt sich bei jedem Mitglied, das deinen Server boostet, und vergibt auf Wunsch Rollen.', { exact: true }).waitFor();
  assert(await main.getByRole('button', { name: 'Testnachricht senden' }).isDisabled(), 'no test without a channel');
  await main.getByText('Noch 2 Boosts bis zum nächsten Level.', { exact: true }).waitFor();
  await main.locator('.ct-boost-events').getByText('hat 2-mal geboostet').waitFor();

  // The switch asks before it stops, explains itself while off and keeps the page.
  const toggle = main.getByRole('checkbox', { name: 'Booster', exact: true });
  await toggle.click(); await dialog.getByRole('button', { name: 'Ausschalten', exact: true }).click();
  await main.locator('.ct-event-switch[data-on="false"]').waitFor();
  assert.equal(await main.locator('.ct-event-editor').count(), 1, 'settings stay reachable while the module is off');
  await toggle.click(); await main.locator('.ct-event-switch[data-on="true"]').waitFor();

  await pick(/boosts/);
  const text = main.getByLabel('Text', { exact: true });
  await text.fill('Danke **'); await main.getByRole('button', { name: 'Name', exact: true }).click();
  assert.equal(await text.inputValue(), 'Danke **{user.name}');
  await text.press('End'); await text.pressSequentially('**! <script>x</script>');
  assert.match(await preview.innerText(), /Danke Mika! <script>x<\/script>/, 'the preview follows every key and shows typed HTML as text');
  await main.getByRole('button', { name: 'Testnachricht senden' }).click(); await saved('testBooster');
  assert.equal((await last('testBooster'))[1].draft.message, 'Danke **{user.name}**! <script>x</script>');

  // Banner: default, refusals, own picture, none, reset.
  const choice = name => main.locator('.ct-event-banner').getByRole('radio', { name });
  assert(await choice(/CloudTIX-Banner/).isChecked()); assert.equal(await preview.locator('.ct-event-picture').count(), 1);
  await choice(/Kein Banner/).check(); assert.equal(await preview.locator('.ct-event-picture').count(), 0);
  const file = main.locator('.ct-event-banner input[type=file]');
  await file.setInputFiles({ name: 'x.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg/>') });
  await main.getByRole('alert').filter({ hasText: 'PNG, JPEG, GIF oder WebP' }).waitFor();
  await file.setInputFiles({ name: 'x.png', mimeType: 'image/png', buffer: Buffer.alloc(3 * 1024 * 1024 + 1) });
  await main.getByRole('alert').filter({ hasText: 'höchstens 3 MB' }).waitFor();
  await file.setInputFiles({ name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('kein Bild') });
  await main.getByRole('alert').filter({ hasText: 'nicht lesen' }).waitFor();
  await file.setInputFiles(await drawing(page, 100, 40));
  await main.getByRole('alert').filter({ hasText: '300 × 60' }).waitFor();
  await file.setInputFiles(await drawing(page, 600, 200));
  await main.locator('label[data-selected="true"]').getByText('mein-banner.png').waitFor();
  assert.match(await preview.locator('.ct-event-picture').getAttribute('src'), /^data:image\/png/);

  // Advanced replaces the simple view, keeps the draft and hands focus over.
  await main.getByRole('button', { name: /^Erweiterte Einstellungen/ }).click();
  const heading = main.getByRole('heading', { level: 2, name: 'Erweiterte Einstellungen', exact: true });
  await heading.waitFor(); assert(await heading.evaluate(node => node === document.activeElement));
  await main.getByLabel('Titel', { exact: true }).fill('Danke, {user.name}');
  await main.getByLabel('Fußzeile', { exact: true }).fill('{server.name}');
  await main.getByLabel('Bild', { exact: true }).fill('abc'); await main.getByRole('alert').filter({ hasText: 'vollständigen Link' }).waitFor();
  await main.getByLabel('Bild', { exact: true }).fill('');
  await main.getByLabel('Automatisch löschen', { exact: true }).fill('60');
  assert.match(await preview.innerText(), /Danke, Mika[\s\S]*CloudTIX Testgemeinschaft/);
  await main.getByRole('checkbox', { name: 'Als Karte senden', exact: true }).click();
  assert.equal(await preview.locator('.ct-event-card').count(), 0);
  await main.getByRole('checkbox', { name: 'Als Karte senden', exact: true }).click();
  await layouts(page, main, 'Booster erweitert');
  await main.getByRole('button', { name: 'Zurück zur einfachen Ansicht' }).click();
  assert.equal(await text.inputValue(), 'Danke **{user.name}**! <script>x</script>');

  const bar = page.locator('#booster-save-bar');
  await forget(); await page.evaluate(() => { window.testBannerRefuse = true; });
  await bar.getByRole('button', { name: 'Speichern', exact: true }).click();
  await page.getByText('Banner: Das Bild ist beschädigt.', { exact: true }).waitFor();
  assert.equal(await text.inputValue(), 'Danke **{user.name}**! <script>x</script>', 'a refusal keeps the draft');
  await page.evaluate(() => { window.testBannerRefuse = false; window.testCalls = []; });
  await bar.getByRole('button', { name: 'Speichern', exact: true }).click(); await saved('updateBooster');
  const patch = (await last('updateBooster'))[1];
  assert.deepEqual(Object.keys(patch).sort(), ['autodel', 'banner', 'channels', 'footer', 'message', 'title'], 'only changed settings are sent');
  assert.deepEqual([patch.channels, patch.banner.mode, patch.banner.upload.name], [['500'], 'custom', 'mein-banner.png']);
  await main.getByText('Bereit. Der nächste Boost erscheint in #boosts.', { exact: true }).waitFor();
  await bar.waitFor({ state: 'detached' });
  assert.match(await preview.locator('.ct-event-picture').getAttribute('src'), /booster\/banner\/abc$/);
  await main.getByRole('button', { name: 'Auf Standard zurücksetzen' }).click();
  assert(await choice(/CloudTIX-Banner/).isChecked());
  await forget(); await bar.getByRole('button', { name: 'Speichern', exact: true }).click(); await saved('updateBooster');
  assert.deepEqual((await last('updateBooster'))[1], { banner: { mode: 'cloudtix', url: '', remove: true } });
  await bar.waitFor({ state: 'detached' });
  await main.getByRole('button', { name: 'Standardtext' }).click(); assert.match(await text.inputValue(), /hat den Server geboostet/);
  await bar.getByRole('button', { name: 'Verwerfen' }).click();
  await layouts(page, main, 'Booster'); await exports.look?.(page, 'booster');

  // ── Invite log ──
  await page.goto(url('tracking'));
  await main.getByRole('heading', { level: 1, name: 'Einladungs-Log', exact: true }).waitFor();
  assert.equal(await main.locator('.ct-event-editor').count(), 1, 'a new server starts with the setup');
  await pick(/einladungen/);
  await forget(); await page.locator('#tracking-save-bar').getByRole('button', { name: 'Speichern', exact: true }).click(); await saved('updateInviteLog');
  assert.deepEqual((await last('updateInviteLog'))[1], { channel_id: '501' });
  await main.getByText('Bereit. Beitritte erscheinen in #einladungen.', { exact: true }).waitFor();
  await main.getByRole('button', { name: 'Übersicht', exact: true }).click();
  await main.locator('.ct-invite-feed').getByText('Jonas').waitFor();
  await main.getByText('Bei 63 % der Mitglieder ist klar, wer sie eingeladen hat.', { exact: true }).waitFor();
  await layouts(page, main, 'Einladungs-Log'); await exports.look?.(page, 'invites');
  await main.getByRole('button', { name: 'Nachricht', exact: true }).click();
  await main.getByRole('button', { name: /^Erweiterte Einstellungen/ }).click();
  await main.getByRole('checkbox', { name: 'Austritte', exact: true }).click();
  await main.getByLabel('Text beim Austritt', { exact: true }).fill('Tschüss {user.name}');
  await main.getByRole('button', { name: 'Austritt', exact: true }).click();
  assert.match(await preview.innerText(), /Tschüss Mika/);
  await main.getByRole('button', { name: 'Testnachricht senden' }).click(); await saved('testInviteLog');
  assert.equal((await last('testInviteLog'))[1].leave, true);
  await layouts(page, main, 'Einladungs-Log erweitert'); await exports.look?.(page, 'invites-advanced');
  await page.locator('#tracking-save-bar').getByRole('button', { name: 'Verwerfen' }).click();

  // ── States, language, motion ──
  const again = async (tab, flags, options = '') => {
    await page.evaluate(next => sessionStorage.setItem('eventFlags', JSON.stringify(next)), flags);
    await page.goto(url(tab) + options);
  };
  await page.addInitScript(() => Object.assign(window, JSON.parse(sessionStorage.getItem('eventFlags') || '{}')));
  await again('booster', { testEventsOld: true });
  await main.getByText(/Gemeldet werden Boosts nach dem nächsten Update des Bots/).waitFor();
  assert.equal(await main.locator('.ct-event-banner').count() + await main.locator('.ct-event-more').count(), 0, 'an older bot is offered only what it can do');
  assert.match(await preview.innerText(), /Danke Mika!/);
  await again('tracking', { testEventsOld: true });
  await main.getByText(/erscheinen nach dem nächsten Update des Bots/).waitFor(); assert.equal(await main.locator('.ct-event-editor').count(), 0);
  await again('tracking', { testNoManage: true });
  await main.getByText(/Dem Bot fehlt „Server verwalten“/).waitFor();
  await again('booster', { testAdsOff: true });
  await main.getByText(/unter Server-Premium ausgeschaltet/).waitFor(); assert.equal(await preview.locator('.ct-event-picture').count(), 0);
  await again('booster', { testEventsDown: true }, '?lang=en');
  await page.getByRole('heading', { name: 'Booster could not be loaded', exact: true }).waitFor();
  await page.evaluate(() => { sessionStorage.removeItem('eventFlags'); window.testEventsDown = false; });
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  for (const tab of ['booster', 'tracking']) {
    if (tab === 'tracking') await page.goto(url(tab) + '?lang=en');
    await main.locator('.ct-event-editor').waitFor();
    for (const advanced of [false, true]) {
      if (advanced) await main.getByRole('button', { name: /^Advanced settings/ }).click();
      // Messages use the server's language; everything around them follows the page.
      const german = await main.evaluate(node => { const copy = node.cloneNode(true); copy.querySelectorAll('.ct-event-discord,textarea').forEach(item => item.remove()); return copy.textContent.match(/\b(?:der|die|das|und|nicht|Rolle|Kanal|Mitglied|Nachricht|wird|für|ohne)\b/g); });
      assert.equal(german, null, `${tab}: English page without German text`);
    }
  }
  assert.equal(await main.getAttribute('data-calm'), null);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator('.ct-event[data-calm]').waitFor();
  assert.equal(await main.evaluate(node => [...node.querySelectorAll('*')].filter(item => getComputedStyle(item).animationName !== 'none').length), 0, 'reduced motion stops every animation here');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.evaluate(() => localStorage.setItem('language', 'de'));
  page.setDefaultTimeout(30_000);
};
