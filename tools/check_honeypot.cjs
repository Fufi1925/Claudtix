/** Honeypot tab: setup, incidents, every setting, confirmations, problems and the former bot version. Called by check_user_dashboard.cjs. */
const assert = require('node:assert/strict');

/** Source for the isolated fixture's API. Answers like the bot, including 409 for a busy channel. */
exports.fakeApi = `
const potRefuse=(status,text)=>{const error:any=new Error(text);error.status=status;throw error;};
const potNotice=(title,text)=>({title,text});
const potStart=()=>({enabled:false,channel_id:null,channel_name:null,message_id:null,custom_channel_id:null,kicks:0,action:'softban',timeout_minutes:1440,delete_days:1,
  whitelist_roles:[],whitelist_users:[],protect_staff:true,notify_member:true,log_channel_id:null,ping_role_id:null,notice_title:null,notice_text:null,events:[] as any[],issues:[] as any[]});
const pot:any=potStart();
const potDay=(back)=>new Date(Date.now()-back*86400000).toISOString().slice(0,10);
const potView=()=>{
  if(window.testPotDown)throw Error('Synthetic outage');
  const channels=[{id:'500',name:'allgemein',can_send:true},{id:'502',name:'protokoll',can_send:true},{id:'503',name:'geheim',can_send:false}];
  if(window.testPotOld)return {enabled:true,channel_id:'510',channel_name:'d0nt-s3nt-h3r3',kicks:46,delete_days:1,whitelist_roles:[],channels,roles:[],permissions:{ok:true,detail:''}};
  return structuredClone({...pot,guild_id:guild.id,channels,exempt_members:pot.whitelist_users.map(id=>({id,name:'Robin Beispiel',avatar:null})),language:'de',event_days:30,limits:{title:200,text:1500},
    issues:[...pot.issues,...(pot.enabled&&pot.action==='observe'?[{code:'observing',level:'info',de:'Der Honeypot beobachtet nur. Kein Konto wird bestraft.',en:'The honeypot only observes. No account is punished.'}]:[])],
    default_notices:Object.fromEntries(['softban','kick','timeout','ban','observe'].map(key=>[key,potNotice('Bitte nicht schreiben','Dieser Kanal ist eine Falle.\\n\\n**Folge: '+key+'.**')])),
    stats:{total:pot.kicks,detections:pot.events.length,messages:3,moderations_7d:2,history:Array.from({length:30},(_,i)=>({day:potDay(29-i),moderations:i<3?null:i%7===0?2:0,detections:null,messages:null}))}});
};
const potCheck=(data)=>{if(data.custom_channel_id==='500'&&!data.confirm)potRefuse(409,'In diesem Kanal haben Mitglieder in den letzten 14 Tagen geschrieben.');};
const honeypotApi={
  getCloudy:()=>({enabled:true,movement_ms:80,intro_version:9,intro_step:null,intro_page:null,look_chosen:true,accessories:{skin:'sky',hat:'viking',outfit:'robe',bow:true,glasses:false,moustache:false,balloon:true}}),
  saveCloudy:()=>honeypotApi.getCloudy(),
  honeypot:()=>potView(),
  honeypotSave:(_id,data)=>{potCheck(data);if(window.testPotFail)potRefuse(400,'Eine Angabe ist ungültig. Prüfe deine Eingaben.');const {confirm,...rest}=data;Object.assign(pot,rest);if('custom_channel_id' in rest&&rest.custom_channel_id)Object.assign(pot,{channel_id:rest.custom_channel_id,channel_name:'allgemein'});return potView();},
  honeypotToggle:(_id,enabled)=>{pot.enabled=enabled;if(enabled&&!pot.channel_id)Object.assign(pot,{channel_id:'510',channel_name:'d0nt-s3nt-h3r3'});return potView();},
  honeypotResend:()=>{pot.issues=[];return potView();},
  honeypotReset:(_id,scope)=>{const {notice_title,notice_text,...rest}=potStart();Object.assign(pot,{notice_title,notice_text});if(scope==='all'){const {enabled,channel_id,channel_name,custom_channel_id,message_id,kicks,events,issues,...defaults}=rest;Object.assign(pot,defaults);}return potView();}
};
if(typeof window!=='undefined')(window as any).testPot=pot;
`;

exports.checkHoneypot = async (page, base, gid) => {
  const url = `${base}/dashboard/guild/${gid}/honeypot`;
  const calls = method => page.evaluate(name => (window.testCalls || []).filter(call => call.method === name).map(call => call.args), method);
  const main = page.locator('.ct-honeypot'), dialog = page.getByRole('alertdialog'), bar = page.locator('#honeypot-save-bar');
  const button = name => main.getByRole('button', { name, exact: true });
  const tab = name => main.getByRole('tab', { name, exact: true });
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  const save = async () => { await bar.getByRole('button', { name: 'Speichern', exact: true }).click(); };
  // His words never cover the title, the status or a button.
  const overlap = () => page.evaluate(() => { const say = document.querySelector('.ct-hp-say').getBoundingClientRect(); return [...document.querySelectorAll('.ct-hero button,.ct-hero a,.ct-hp-status')].filter(node => { const box = node.getBoundingClientRect(), range = document.createRange(); range.selectNodeContents(node); const right = node.matches('p') ? range.getBoundingClientRect().right : box.right; return right > say.left && box.left < say.right && box.bottom > say.top && box.top < say.bottom; }).map(node => node.textContent); });
  const cloudy = page.locator('.cloudy-pet .cloudy-face');

  page.setDefaultTimeout(12_000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(url, { timeout: 60_000 });
  await main.getByRole('heading', { level: 1, name: 'Honeypot', exact: true }).waitFor();
  assert.equal(await page.locator('h1').count(), 1);
  assert.equal(await page.locator('.ct-module-status').count(), 0, 'the page brings its own switch');

  // First visit: everything is answered sensibly, one click is enough. Cloudy is at work.
  assert(await main.getByRole('radio', { name: /^Neuer Kanal ganz oben/ }).isChecked() && await main.getByRole('radio', { name: /^Softban/ }).isChecked());
  await cloudy.locator('[data-hat="beekeeper"]').waitFor({ state: 'attached' });
  assert.equal(await cloudy.getAttribute('data-action'), 'curious');
  await exports.look?.(page, 'setup');
  await main.getByRole('radio', { name: /^Vorhandener Kanal/ }).check({ force: true });
  assert(await button('Honeypot einschalten').isDisabled(), 'an existing channel has to be chosen');
  await main.getByRole('radio', { name: /^Neuer Kanal ganz oben/ }).check({ force: true });
  await button('Honeypot einschalten').click();
  await main.locator('[data-status="on"]').waitFor();
  assert.deepEqual([await calls('honeypotSave'), await calls('honeypotToggle')], [[], [[gid, true, false]]], 'nothing is saved that did not change');
  await page.waitForFunction(() => document.querySelector('.cloudy-pet .cloudy-face')?.dataset.happy === 'true');
  await main.getByText('Noch nichts passiert', { exact: true }).waitFor();

  await page.waitForFunction(() => getComputedStyle(document.querySelector('.ct-hp-say')).opacity === '1');

  assert.deepEqual(await overlap(), []);

  // New incidents appear without a reload, including the ones Discord refused.
  await page.evaluate(() => {
    const at = Math.floor(Date.now() / 1000), person = (id, name) => ({ id, name, avatar: null });
    window.testPot.kicks = 46;
    window.testPot.events = [{ id: 3, at, action: 'softban', result: 'done', messages: 4, person: person('901', 'free_nitro_24') }, { id: 2, at: at - 4000, action: 'softban', result: 'failed:rank', messages: 1, person: person('902', 'Mia') },
      { id: 1, at: at - 90000, action: 'observe', result: 'observed', messages: 1, person: person('903', null) }];
  });
  await button('Warnung neu senden').click();
  await main.getByText('Entfernt und wieder entbannt · 4 Nachrichten').waitFor();
  await main.getByText('Nicht möglich: Die Rolle steht über der Bot-Rolle', { exact: true }).waitFor();
  assert.equal(await main.locator('.ct-hp-numbers > strong').innerText(), '46');
  await main.locator('.ct-hp-bars').focus(); await page.keyboard.press('ArrowLeft');
  assert.match(await main.locator('.ct-hp-days p').innerText(), /Maßnahme/);
  await exports.look?.(page, 'overview');

  // Tabs work with the keyboard. A draft survives every tab and is sent as one change.
  await tab('Übersicht').focus(); await page.keyboard.press('ArrowRight');
  assert.equal(await tab('Maßnahme').getAttribute('aria-selected'), 'true');
  await main.getByRole('radio', { name: /^Timeout/ }).check({ force: true });
  await exports.look?.(page, 'action');
  await tab('Nachricht').click();
  await main.locator('.ct-hp-embed').getByText('Folge: timeout.').waitFor();
  await main.getByLabel('Überschrift').fill('Halt!');
  assert.match(await main.locator('.ct-hp-embed h3').innerText(), /Halt!/);
  await exports.look?.(page, 'message');
  await tab('Ausnahmen').click();
  await main.getByRole('checkbox', { name: 'Dein Team', exact: true }).click();
  const person = main.getByPlaceholder('Name suchen oder ID einfügen');
  await person.fill('200000000000000002'); await page.keyboard.press('Escape');
  await main.locator('.ct-hp-people li').getByText('200000000000000002').waitFor();
  await exports.look?.(page, 'exceptions');
  await page.evaluate(() => { window.testPotFail = true; });
  await save();
  await page.getByText('Eine Angabe ist ungültig. Prüfe deine Eingaben.', { exact: true }).waitFor();
  await page.evaluate(() => { window.testPotFail = false; });
  assert.equal(await main.locator('.ct-hp-people li').count(), 1, 'a refusal keeps the draft');
  await save();
  await bar.waitFor({ state: 'detached' });
  assert.deepEqual((await calls('honeypotSave')).at(-1), [gid, { action: 'timeout', notice_title: 'Halt!', protect_staff: false, whitelist_users: ['200000000000000002'] }]);
  await main.locator('.ct-hp-people').getByText('Robin Beispiel', { exact: true }).waitFor();

  // A channel with conversations needs a clear yes, a permanent ban as well.
  const pick = async (label, option) => { await main.getByRole('combobox', { name: label, exact: true }).click(); await page.getByRole('option', { name: option }).click(); };
  await tab('Kanäle').click();
  await pick('Köderkanal', '#allgemein'); await save();
  await dialog.getByRole('heading', { name: 'Diesen Kanal wirklich verwenden?', exact: true }).waitFor();
  await dialog.getByRole('button', { name: 'Abbrechen', exact: true }).click();
  assert.equal(await page.evaluate(() => window.testPot.custom_channel_id), null);
  await save(); await dialog.getByRole('button', { name: 'Trotzdem verwenden', exact: true }).click();
  await bar.waitFor({ state: 'detached' });
  assert.deepEqual((await calls('honeypotSave')).at(-1), [gid, { custom_channel_id: '500', confirm: true }]);
  await tab('Maßnahme').click(); await main.getByRole('radio', { name: /^Bann/ }).check({ force: true }); await save();
  await dialog.getByRole('button', { name: 'Abbrechen', exact: true }).click();
  assert.equal(await page.evaluate(() => window.testPot.action), 'timeout');
  await bar.getByRole('button', { name: /Verwerfen/ }).click();

  // Reset asks, keeps the channel and says so.
  await tab('Kanäle').click(); await button('Alles auf Standard').click();
  await dialog.getByRole('button', { name: 'Zurücksetzen', exact: true }).click();
  await page.waitForFunction(() => window.testPot.action === 'softban' && window.testPot.notice_title === null && window.testPot.custom_channel_id === '500');

  // A problem names itself, leads to the fix and worries Cloudy.
  await page.evaluate(() => { window.testPot.issues = [{ code: 'channel_hidden', level: 'error', de: 'Mitglieder ohne Rolle sehen den Köderkanal nicht.', en: 'Members without a role cannot see the bait channel.' }]; });
  await tab('Übersicht').click(); await button('Ausschalten').click(); await dialog.getByRole('button', { name: 'Ausschalten', exact: true }).click();
  await main.locator('[data-status="off"]').waitFor(); await button('Einschalten').click();
  await main.locator('[data-status="broken"]').waitFor();
  await page.waitForFunction(() => document.querySelector('.cloudy-pet .cloudy-face')?.dataset.action === 'sad');
  await exports.look?.(page, 'problem');
  await main.locator('.ct-hp-issues').getByRole('button', { name: 'Beheben', exact: true }).click();
  assert.equal(await tab('Kanäle').getAttribute('aria-selected'), 'true');

  // Every width: no sideways scrolling, large enough targets.
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    for (const name of ['Übersicht', 'Maßnahme', 'Nachricht', 'Ausnahmen', 'Kanäle']) {
      await tab(name).click();
      assert(await fits(), `no sideways scrolling at ${width} in ${name}: ` + await page.evaluate(() => [...document.querySelectorAll('.ct-honeypot *')].filter(node => node.getBoundingClientRect().right > innerWidth + 1 && !node.closest('.ct-hp-clouds,.ct-hp-tabs')).map(node => node.className || node.tagName).slice(0, 5)));
      const small = await main.evaluate(node => [...node.querySelectorAll('button,a,input.ct-settings-text,.ct-hp-choices label')]
        .filter(item => item.getClientRects().length && !item.closest('[data-dashboard-toggle],[data-cloudy-layer]') && item.getBoundingClientRect().height < 43.5).map(item => item.className || item.textContent));
      assert.deepEqual(small, [], `touch targets at ${width} in ${name}`);
    }
    assert.deepEqual(await overlap(), [], `words of Cloudy at ${width}`);
    await tab('Übersicht').click();
    if (width < 1000) await exports.look?.(page, `overview-${width}`);
  }
  await page.setViewportSize({ width: 1440, height: 1000 });

  // The device setting stops the movement of this page.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await main.locator('.ct-hp-clouds i').first().evaluate(node => getComputedStyle(node).animationName), 'none');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  assert.equal(await main.locator('.ct-hp-clouds i').first().evaluate(node => getComputedStyle(node).animationName), 'ct-hp-drift');

  // The website may be newer than the bot: nothing is offered that cannot work.
  await page.addInitScript(() => { window.testPotOld = sessionStorage.getItem('testPot') === 'old'; window.testPotDown = sessionStorage.getItem('testPot') === 'down'; });
  await page.evaluate(() => sessionStorage.setItem('testPot', 'old')); await page.goto(url);
  await main.getByText(/Alles Weitere erscheint nach dem nächsten Update des Bots/).waitFor();
  await tab('Maßnahme').click(); assert.equal(await main.getByRole('radio').count(), 0);
  await tab('Kanäle').click(); assert.equal(await button('Alles auf Standard').count(), 0);

  await page.evaluate(() => sessionStorage.setItem('testPot', 'down')); await page.goto(url + '?lang=en');
  await page.getByText('The bot is not responding right now.', { exact: false }).first().waitFor();
  await page.evaluate(() => { sessionStorage.removeItem('testPot'); window.testPotDown = false; });
  await button('Try again').click();
  await main.getByText('Set up in a minute', { exact: true }).waitFor();
  await button('Turn the honeypot on').click(); await main.locator('[data-status="on"]').waitFor();
  for (const name of ['Overview', 'Action', 'Exceptions', 'Channels']) {
    await tab(name).click();
    const german = await main.evaluate(node => node.innerText.match(/\b(?:der|die|das|und|nicht|Rolle|Kanal|Mitglied|Maßnahme)\b/g));
    assert.equal(german, null, `English page without German text in ${name}`);
  }
  await page.evaluate(() => localStorage.setItem('language', 'de'));
  page.setDefaultTimeout(30_000);
};
