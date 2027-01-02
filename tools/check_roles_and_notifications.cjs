/** Vanity roles and social notifications: setup, rules, advanced settings, creators, messages, former bot. Called by check_user_dashboard.cjs. */
const assert = require('node:assert/strict');

/** Source for the isolated fixture's API. Keeps settings like the bot and refuses what it would refuse. */
exports.fakeApi = `
const socialCard=()=>({message:null,title:null,color:'',footer:'',image:'',thumbnail:'',embed:true,ping:false,ping_role:null,autodel:0});
const socialNow=()=>Math.floor(Date.now()/1000);
const vanityState={rules:[],settings:{log_granted:true,log_removed:true,exempt_roles:[],exempt_users:[],remove_after:1,restore:false},cards:{granted:socialCard(),removed:socialCard()}};
const vanityView=()=>{
  if(window.testSocialDown)throw Error('Synthetic outage');
  const rules=vanityState.rules.map(rule=>({...rule,role_name:'Rolle 2',role_colour:5793266,log_channel_name:rule.log_channel_id?'boosts':null,log_problem:null,holders:3,granted_total:12,removed_total:4,problem:window.testVanityProblem||null,problem_text:null}));
  if(window.testSocialOld)return {guild_id:guild.id,setups:rules.map(({match,...rule})=>rule),stats:{setups:rules.length,active:rules.length,holders:3,granted_total:12},presence_intent:true};
  return structuredClone({version:2,guild_id:guild.id,server:guild.name,member_count:428,language:'de',setups:rules,settings:vanityState.settings,cards:vanityState.cards,exempt_people:vanityState.settings.exempt_users.map(id=>({id,name:'Robin',avatar:null})),
    defaults:{granted:{title:'Vanity-Rolle vergeben',message:'{user.mention} trägt **{vanity.trigger}** im Status und hat {vanity.role} bekommen.'},removed:{title:'Vanity-Rolle entfernt',message:'{user.mention} trägt **{vanity.trigger}** nicht mehr im Status.'}},
    tokens:['{user.mention}','{user.name}','{vanity.trigger}','{vanity.role}'],suggestion:'testgemeinschaft',presence_intent:!window.testNoPresence,max_rules:20,history_days:30,
    stats:{holders:rules.length*3,granted:9,removed:4,since:socialNow()-900000,days:{granted:Array.from({length:30},(_,i)=>i%5===0?2:0),removed:Array.from({length:30},(_,i)=>i%9===0?1:0)}},
    events:rules.length?[{id:3,kind:'granted',error:null,at:socialNow()-90,display:rules[0].display,person:{id:'81',name:'Mia',avatar:null}},{id:2,kind:'removed',error:null,at:socialNow()-9000,display:rules[0].display,person:{id:'82',name:'Jonas',avatar:null}},{id:1,kind:'failed',error:'role_high',at:socialNow()-19000,display:rules[0].display,person:{id:'',name:null,avatar:null}}]:[]});
};
const social={creators:[],next:1};
const socialEvents={youtube:['video','short','live','upcoming','premiere'],twitch:['live','offline','update','video','clip'],tiktok:['video']};
const socialView=()=>{
  if(window.testSocialDown)throw Error('Synthetic outage');
  if(window.testSocialOld)return {guild_id:guild.id,entries:[{channel_id:'UCabc',handle:'@alt',title:'Alter Kanal',url:'https://www.youtube.com/channel/UCabc',post_channel:'500',post_channel_name:'boosts',role_id:null,on_upload:true,on_live:true}],max:3,slots_left:2,warnings:[]};
  const text=kind=>({title:'{creator.name}: '+kind,message:'**{media.title}**'});
  return structuredClone({version:2,guild_id:guild.id,server:guild.name,language:'de',max:10,max_buttons:3,history_days:30,tokens:['{creator.name}','{media.title}','{media.url}'],default_buttons:{watch:'Ansehen',channel:'Zum Kanal'},
    platforms:[{key:'youtube',name:'YouTube',connect:'name',ready:true,events:socialEvents.youtube.map(key=>({key,missing:window.testNoKeys&&!['video','short'].includes(key)?'youtube_key':null}))},
      {key:'twitch',name:'Twitch',connect:'name',ready:!window.testNoKeys,events:socialEvents.twitch.map(key=>({key,missing:window.testNoKeys?'twitch_key':null}))},
      {key:'tiktok',name:'TikTok',connect:'login',ready:!window.testNoKeys,events:[{key:'video',missing:window.testNoKeys?'tiktok_key':null},{key:'live',missing:'tiktok_live'}]}],
    defaults:Object.fromEntries(Object.entries(socialEvents).map(([key,kinds])=>[key,Object.fromEntries(kinds.map(kind=>[kind,text(kind)]))])),
    creators:social.creators.map(creator=>({...creator,channels:[{id:creator.channel_id,name:'boosts',problem:null}],error:window.testSocialError||null,waiting:false,ping_problem:null,unavailable:[]})),
    stats:{sent:2,failed:1,skipped:1},events:social.creators.length?[
      {id:'4',sub_id:'1',platform:'twitch',creator:'Nora',avatar:null,kind:'live',title:'Abendrunde',url:'https://www.twitch.tv/nora',status:'sent',error:null,at:socialNow()-300,channel_name:'boosts',message_url:'https://discord.com/channels/1/2/3'},
      {id:'3',sub_id:'1',platform:'youtube',creator:'Kanal',avatar:null,kind:'video',title:'Ein Video',url:'https://www.youtube.com/watch?v=x',status:'failed',error:'channel_silent',at:socialNow()-900,channel_name:'boosts',message_url:null},
      {id:'2',sub_id:'1',platform:'tiktok',creator:'Tanz',avatar:null,kind:'video',title:'Werbung',url:'https://www.tiktok.com/@tanz/video/1',status:'skipped',error:'filtered',at:socialNow()-9900,channel_name:null,message_url:null}]:[]});
};
const socialApi={
  getVanityRoles:()=>vanityView(),
  saveVanityRole:(_id,data)=>{
    if(data.vanity==='verboten')throw Error('Für diesen Text gibt es schon eine Regel.');
    const old=vanityState.rules.find(rule=>rule.vanity===(data.previous||data.vanity)),rule={enabled:true,match:'invite',...old,...data};
    delete rule.previous;rule.display=rule.match==='text'?rule.vanity:'.gg/'+rule.vanity;
    if(old)vanityState.rules[vanityState.rules.indexOf(old)]=rule;else vanityState.rules.push(rule);
    return {config:vanityView()};
  },
  deleteVanityRole:(_id,vanity)=>{vanityState.rules=vanityState.rules.filter(rule=>rule.vanity!==vanity);return {config:vanityView()};},
  getVanityHolders:()=>({holders:[{user_id:'81',name:'Mia',avatar:null,since:1735689600,manual:false},{user_id:'82',name:'Jonas',avatar:null,since:1735689600,manual:true}]}),
  syncVanityRole:()=>({result:'ok'}),testVanityLog:()=>({result:'ok'}),
  saveVanitySettings:(_id,patch)=>{for(const kind of ['granted','removed'])if(patch[kind])Object.assign(vanityState.cards[kind],patch[kind]);for(const key of Object.keys(vanityState.settings))if(key in patch)vanityState.settings[key]=patch[key];if('log_channel_id' in patch)for(const rule of vanityState.rules)rule.log_channel_id=patch.log_channel_id;return {config:vanityView()};},
  resetVanitySettings:()=>{vanityState.cards={granted:socialCard(),removed:socialCard()};return {config:vanityView()};},
  getNotify:()=>socialView(),
  addNotify:(_id,data)=>{
    if(data.name.includes('weg'))throw Error('Diesen Kanal gibt es nicht. Prüfe Name oder Link.');
    social.creators.push({id:String(social.next++),platform:data.platform,name:data.platform==='twitch'?'Nora':'Kanal',handle:'@kanal',url:'https://www.youtube.com/channel/UCx',avatar:null,enabled:true,channel_id:data.channel_id,
      events:Object.fromEntries(socialEvents[data.platform].map(key=>[key,{on:['video','live'].includes(key),channel:null,title:null,message:null}])),card:{...socialCard(),image:'{media.image}',buttons:null,ping_role:data.role_id||null},include:[],exclude:[],cooldown:0});
    return {config:socialView()};
  },
  updateNotify:(_id,id,patch)=>{const creator=social.creators.find(entry=>entry.id===id);if(patch.reset){creator.cooldown=0;creator.include=[];creator.card={...socialCard(),image:'{media.image}',buttons:null};}
    for(const key of ['enabled','channel_id','include','exclude','cooldown'])if(key in patch)creator[key]=patch[key];if(patch.card)Object.assign(creator.card,patch.card);if(patch.events)for(const [key,value] of Object.entries(patch.events))Object.assign(creator.events[key],value);return {config:socialView()};},
  removeNotify:(_id,id)=>{social.creators=social.creators.filter(entry=>entry.id!==id);return {config:socialView()};},
  testNotify:()=>({result:'ok'}),retryNotify:()=>({config:socialView()}),linkNotify:()=>({url:'https://www.tiktok.com/v2/auth/authorize/?state=test',expires_at:socialNow()+86400}),
};
`;

const WIDTHS = [1440, 1024, 768, 390, 320];
async function layouts(page, main, name) {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: no sideways scrolling at ${width}`);
    const small = await main.evaluate(node => [...node.querySelectorAll('button,a,summary,textarea,select,input:not([type=radio]):not([type=file]):not([data-dashboard-toggle])')]
      .filter(item => item.getClientRects().length && !item.closest('.ct-social-messages b') && item.getBoundingClientRect().height < 43.5).map(item => item.outerHTML.slice(0, 110)));
    assert.deepEqual(small, [], `${name}: touch targets at ${width}`);
    const cut = await main.evaluate(node => [...node.querySelectorAll('section,form,.ct-event-editor,li')].filter(item => item.scrollWidth > item.clientWidth + 1 && !item.matches('.ct-hero')).map(item => item.outerHTML.slice(0, 120)));
    assert.deepEqual(cut, [], `${name}: nothing sticks out at ${width}`);
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
}

exports.checkSocial = async (page, base, gid) => {
  const url = tab => `${base}/dashboard/guild/${gid}/${tab}`;
  const last = async method => (await page.evaluate(name => (window.testCalls || []).filter(call => call.method === name).map(call => call.args), method)).at(-1);
  const saved = method => page.waitForFunction(name => window.testCalls?.some(call => call.method === name), method);
  const forget = () => page.evaluate(() => { window.testCalls = []; });
  const main = page.locator('.ct-event'), preview = main.locator('.ct-event-discord'), alert = page.getByRole('alertdialog');
  const pick = async (row, name) => { await main.locator(row).first().locator('[aria-haspopup]').first().click(); await page.getByRole('option', { name }).first().click(); };
  page.setDefaultTimeout(10_000);
  await page.setViewportSize({ width: 1440, height: 1000 });

  // ── Vanity: two answers are enough ──
  await page.goto(url('vanityroles'));
  await main.getByRole('heading', { level: 1, name: 'Vanity-Rollen', exact: true }).waitFor();
  assert.equal(await page.locator('h1').count(), 1); assert.equal(await main.locator('[data-cloudy-seat]').count(), 1);
  assert.equal(await page.locator('.ct-module-status').count(), 0, 'one switch only');
  const text = main.getByLabel('Dieser Text steht im Status', { exact: true }), demo = main.locator('.ct-vanity-demo'), bubble = main.getByLabel('Status zum Ausprobieren');
  assert.equal(await text.inputValue(), '.gg/testgemeinschaft', 'the own server URL is offered');
  const create = main.getByRole('button', { name: 'Regel anlegen', exact: true });
  assert(await create.isDisabled(), 'no rule without a role');
  await text.fill('https://discord.gg/Mein-Server');
  await demo.getByText('Dieser Status zählt.', { exact: true }).waitFor(); assert.equal(await bubble.inputValue(), 'komm zu .gg/mein-server');
  await bubble.fill('mein-server'); await demo.getByText('Dieser Status zählt nicht.', { exact: true }).waitFor();
  await main.getByRole('checkbox', { name: 'Auch ohne Link zählen', exact: true }).click(); await demo.getByText('Dieser Status zählt.', { exact: true }).waitFor();
  await main.getByRole('checkbox', { name: 'Auch ohne Link zählen', exact: true }).click(); await bubble.fill('discord.gg/MEIN-SERVER !');
  await pick('.ct-vanity-field:has([aria-haspopup])', /Rolle 2/); await demo.locator('.ct-vanity-pill').getByText('Rolle 2').waitFor();
  await layouts(page, main, 'Vanity Einrichtung'); await exports.look?.(page, 'vanity-setup');
  await create.click(); await saved('saveVanityRole');
  assert.deepEqual((await last('saveVanityRole'))[1], { vanity: 'mein-server', role_id: '902', log_channel_id: null, match: 'invite' });
  const rule = main.locator('.ct-vanity-rules > li');
  await rule.getByText('.gg/mein-server', { exact: true }).waitFor();
  await main.locator('.ct-vanity-events').getByText('hat die Rolle für .gg/mein-server bekommen').waitFor();
  await main.getByText('9 vergeben, 4 entfernt').waitFor();
  const chart = main.locator('.ct-vanity-days [role="img"]'); await chart.focus(); await page.keyboard.press('ArrowLeft'); await main.locator('.ct-vanity-days p').getByText('0 vergeben, 0 entfernt').waitFor();

  // Rules: pause, people, edit, refusal, remove with a clear question.
  await rule.getByRole('checkbox', { name: 'Regel .gg/mein-server aktiv' }).click(); await main.locator('.ct-vanity-rules > li[data-off]').waitFor();
  await rule.getByRole('checkbox', { name: 'Regel .gg/mein-server aktiv' }).click(); await main.locator('.ct-vanity-rules > li:not([data-off])').waitFor();
  await rule.getByRole('button', { name: '3 Mitglieder' }).click();
  await page.getByText('hatte die Rolle schon vorher', { exact: true }).waitFor(); await page.getByRole('button', { name: 'Schließen', exact: true }).click();
  await rule.getByRole('button', { name: '.gg/mein-server bearbeiten' }).click(); await text.fill('verboten');
  await main.getByRole('button', { name: 'Regel speichern' }).click(); await page.getByText('Für diesen Text gibt es schon eine Regel.', { exact: true }).waitFor();
  assert.equal(await text.inputValue(), 'verboten', 'a refusal keeps the form');
  await text.fill('.gg/neu'); await main.getByRole('button', { name: 'Regel speichern' }).click(); await rule.getByText('.gg/neu', { exact: true }).waitFor();
  assert.equal((await last('saveVanityRole'))[1].previous, 'mein-server');
  await main.getByRole('button', { name: 'Jetzt abgleichen' }).click(); await saved('syncVanityRole');
  await layouts(page, main, 'Vanity Übersicht'); await exports.look?.(page, 'vanity');

  // Advanced: only changes are sent, the preview follows, leaving keeps the draft.
  await main.getByRole('button', { name: /^Erweiterte Einstellungen/ }).click();
  await main.getByText(/Wer offline oder unsichtbar ist, behält seine Rolle/).waitFor();
  const own = main.getByLabel('Text', { exact: true });
  await own.fill('Danke **'); await main.getByRole('button', { name: 'Name', exact: true }).click(); await own.press('End'); await own.pressSequentially('** <b>x</b>');
  assert.match(await preview.innerText(), /Danke Mika <b>x<\/b>/);
  assert(await main.getByRole('button', { name: 'Testnachricht senden' }).isDisabled(), 'no test without a channel');
  await pick('.ct-event-editor .ct-event-field', /boosts/);
  await main.getByRole('button', { name: 'Testnachricht senden' }).click(); await saved('testVanityLog');
  assert.deepEqual([(await last('testVanityLog'))[1].kind, (await last('testVanityLog'))[1].channel_id], ['granted', '500']);
  await layouts(page, main, 'Vanity erweitert'); await exports.look?.(page, 'vanity-advanced');
  await main.getByRole('button', { name: 'Rolle entfernt', exact: true }).click();
  await main.getByRole('checkbox', { name: 'Diese Nachricht senden', exact: true }).click(); assert.equal(await own.count(), 0);
  await forget(); await page.locator('#vanity-save-bar').getByRole('button', { name: 'Speichern', exact: true }).click(); await saved('saveVanitySettings');
  assert.deepEqual(Object.keys((await last('saveVanitySettings'))[1]).sort(), ['granted', 'log_channel_id', 'log_removed']);
  await page.locator('#vanity-save-bar').waitFor({ state: 'detached' });
  await main.getByRole('button', { name: 'Zurück zur Übersicht' }).click();
  await rule.getByRole('button', { name: '.gg/neu entfernen' }).click();
  await page.getByRole('button', { name: 'Entfernen und Rollen zurücknehmen' }).click(); await saved('deleteVanityRole');
  assert.deepEqual((await last('deleteVanityRole')).slice(1), ['neu', true]); await create.waitFor();

  // ── Notifications: platform, creator, channel ──
  await page.goto(url('notify'));
  await main.getByRole('heading', { level: 1, name: 'Benachrichtigungen', exact: true }).waitFor(); assert.equal(await page.locator('h1').count(), 1);
  await main.getByRole('heading', { name: 'Wem möchtest du folgen?' }).waitFor();
  const add = main.getByRole('button', { name: 'Hinzufügen', exact: true }), name = main.getByLabel('Link oder Name des Kanals');
  assert(await add.isDisabled());
  await name.fill('https://www.twitch.tv/nora'); assert(await main.getByRole('radio', { name: /Twitch/ }).isChecked(), 'a pasted link chooses the platform');
  await layouts(page, main, 'Creator hinzufügen'); await exports.look?.(page, 'notify-setup');
  await main.getByRole('radio', { name: /TikTok/ }).check(); await main.getByText(/nur mit Zustimmung/).waitFor();
  await main.getByText('Livestream beginnt: TikTok bietet dafür keine offizielle Schnittstelle an.', { exact: true }).waitFor();
  await pick('.ct-social-fields .ct-settings-row', /boosts/);
  await main.getByRole('button', { name: 'Link erstellen', exact: true }).click(); await main.getByLabel('Link für den Creator').waitFor();
  assert.match(await main.getByLabel('Link für den Creator').inputValue(), /^https:\/\/www\.tiktok\.com\//);
  await layouts(page, main, 'TikTok-Link');
  await main.getByRole('radio', { name: /YouTube/ }).check(); await name.fill('@weg'); await add.click();
  await page.getByText('Diesen Kanal gibt es nicht. Prüfe Name oder Link.', { exact: true }).waitFor(); assert.equal(await name.inputValue(), '@weg');
  await name.fill('@kanal'); await forget(); await add.click(); await saved('addNotify');
  assert.deepEqual((await last('addNotify'))[1], { platform: 'youtube', name: '@kanal', channel_id: '500', role_id: '' });
  await main.getByText('Deine Creator', { exact: true }).waitFor();
  await main.locator('.ct-social-messages').getByText(/Der Bot darf dort nicht schreiben/).waitFor();
  await main.getByText('Nicht gesendet. Passte nicht zu deinen Filtern.', { exact: true }).waitFor();
  await forget(); await main.getByRole('button', { name: 'Erneut senden' }).click(); await saved('retryNotify'); assert.equal((await last('retryNotify'))[1], '3');
  await layouts(page, main, 'Benachrichtigungen'); await exports.look?.(page, 'notify');

  // One creator: events are open, everything else waits in closed parts.
  await main.locator('.ct-social-creators button').first().click();
  const heading = main.getByRole('heading', { level: 2, name: 'Kanal', exact: true }); await heading.waitFor(); assert(await heading.evaluate(node => node === document.activeElement));
  assert.equal(await main.locator('.ct-social-part[open]').count(), 0);
  await main.getByRole('checkbox', { name: 'Premieren', exact: true }).click();
  await preview.getByText('Kanal: premiere').waitFor(); await preview.getByText('Ansehen').waitFor();
  await main.locator('summary').filter({ hasText: 'Texte' }).click();
  await main.getByLabel('Titel', { exact: true }).fill('Los geht es'); await main.getByLabel('Nachricht', { exact: true }).fill('{media.title} läuft');
  assert.match(await preview.innerText(), /Los geht es[\s\S]*Beispieltitel läuft/);
  await main.locator('summary').filter({ hasText: 'Aussehen und Buttons' }).click();
  await main.getByLabel('Beschriftung von Button 1').fill(''); await main.getByRole('alert').filter({ hasText: 'Gib dem Button eine Beschriftung.' }).waitFor();
  await main.getByLabel('Beschriftung von Button 1').fill('Jetzt schauen'); await preview.getByText('Jetzt schauen').waitFor();
  await main.locator('summary').filter({ hasText: 'Filter und Abstand' }).click();
  await main.getByLabel('Nie melden mit').fill('Werbung'); await main.getByLabel('Nie melden mit').press('Enter'); await main.getByRole('button', { name: 'werbung entfernen' }).waitFor();
  await main.locator('summary').filter({ hasText: 'Kanal je Ereignis' }).click();
  await layouts(page, main, 'Creator bearbeiten'); await exports.look?.(page, 'notify-editor');
  await main.getByRole('button', { name: 'Testnachricht senden' }).click(); await saved('testNotify');
  assert.equal((await last('testNotify'))[2].kind, 'premiere');
  const bar = page.locator('#notify-save-bar');
  await forget(); await bar.getByRole('button', { name: 'Speichern', exact: true }).click(); await saved('updateNotify');
  const patch = (await last('updateNotify'))[2];
  assert.deepEqual([Object.keys(patch).sort(), patch.events.premiere.on, patch.exclude, patch.card.buttons[0].label], [['card', 'events', 'exclude'], true, ['werbung'], 'Jetzt schauen']);
  await bar.waitFor({ state: 'detached' });
  await main.getByRole('button', { name: 'Auf Standard zurücksetzen' }).click(); await alert.getByRole('button', { name: 'Zurücksetzen', exact: true }).click(); await preview.getByText('Ansehen').waitFor();
  await main.getByRole('button', { name: 'Creator entfernen' }).click(); await alert.getByRole('button', { name: 'Entfernen', exact: true }).click(); await main.getByRole('heading', { name: 'Wem möchtest du folgen?' }).waitFor();

  // ── States, language, motion ──
  const again = async (tab, flags, options = '') => {
    await page.evaluate(next => sessionStorage.setItem('socialFlags', JSON.stringify(next)), flags);
    await page.goto(url(tab) + options);
  };
  await page.addInitScript(() => Object.assign(window, JSON.parse(sessionStorage.getItem('socialFlags') || '{}')));
  await again('vanityroles', { testSocialOld: true }); await main.getByText(/erscheinen nach dem nächsten Update des Bots/).waitFor();
  assert.equal(await main.getByRole('checkbox', { name: 'Auch ohne Link zählen' }).count(), 0, 'an older bot is offered only what it can do');
  await again('vanityroles', { testNoPresence: true }); await main.getByText(/Presence Intent/).waitFor();
  await again('notify', { testSocialOld: true }); await main.getByText('Alter Kanal', { exact: true }).waitFor(); assert.equal(await main.locator('.ct-social-messages').count(), 0);
  await again('notify', { testNoKeys: true });
  assert(await main.getByRole('radio', { name: /Twitch/ }).isDisabled()); await main.getByText('Twitch ist auf CloudTIX noch nicht freigeschaltet.', { exact: true }).waitFor();
  await main.getByText(/Dafür braucht CloudTIX einen Zugang zur YouTube-Schnittstelle/).waitFor();
  await again('notify', { testSocialDown: true }, '?lang=en'); await page.getByRole('heading', { name: 'Notifications could not be loaded', exact: true }).waitFor();
  await page.evaluate(() => { sessionStorage.removeItem('socialFlags'); window.testSocialDown = false; });
  const german = async tab => assert.equal(await main.evaluate(node => { const copy = node.cloneNode(true); copy.querySelectorAll('.ct-event-discord,textarea,.ct-social-messages b').forEach(item => item.remove()); return copy.textContent.match(/\b(?:der|die|das|und|nicht|Rolle|Kanal|Mitglied|Nachricht|wird|für|ohne)\b/g); }), null, `${tab}: English page without German text`);
  await page.getByRole('button', { name: 'Try again', exact: true }).click(); await main.getByLabel('Channel link or name').fill('@kanal'); await german('notify');
  await pick('.ct-social-fields .ct-settings-row', /boosts/); await main.getByRole('button', { name: 'Add', exact: true }).click();
  await main.locator('.ct-social-creators button').first().click(); await main.locator('summary').first().waitFor();
  for (const part of await main.locator('summary').all()) await part.click();
  await page.evaluate(() => document.querySelectorAll('.ct-social-head h2,.ct-social-head .ct-event-face').forEach(item => item.replaceChildren())); await german('notify editor');
  await page.goto(url('vanityroles') + '?lang=en'); await main.getByRole('button', { name: 'Create rule' }).waitFor(); await german('vanity');
  assert.equal(await main.getAttribute('data-calm'), null);
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.locator('.ct-event[data-calm]').waitFor();
  assert.equal(await main.evaluate(node => [...node.querySelectorAll('*')].filter(item => getComputedStyle(item).animationName !== 'none').length), 0, 'reduced motion stops every animation here');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.evaluate(() => localStorage.setItem('language', 'de'));
  page.setDefaultTimeout(30_000);
};
