/** Jail tab: setup, jail, change, release, settings and the former bot version. Called by check_user_dashboard.cjs. */
const assert = require('node:assert/strict');

/** Source for the isolated fixture's API. Behaves like the bot, including progress and refusals. */
exports.fakeApi = `
const jailTime=()=>Math.floor(Date.now()/1000);
const jailRoles=[{id:'901',name:'Mitglied',missing:false,colour:0},{id:'902',name:'Stammgast',missing:false,colour:3447003},{id:'903',name:null,missing:true,colour:0}];
const jailState={configured:false,open:3,job:null,settings:{jail_role:null,jail_channel:null,mod_role:null,log_channel:null,notify_member:true,notify_channel:true},inmates:[],history:[]};
const jailPerson=(id,name)=>({id,name,avatar:null});
const jailView=()=>{
  if(window.testJailDown)throw Error('Synthetic outage');
  if(window.testJailOld)return {guild_id:guild.id,jail_role:{id:'901'},jail_channel:{id:'500'},mod_role:{id:null},log_channel:{id:null},configured:true,problem:null,
    inmates:[{user_id:'200000000000000002',name:'Robin',avatar:null,left:false,mod_id:'1',mod_name:'Alex',reason:'No reason provided',jailed_at:'2027-01-01T10:00:00',duration:3600}]};
  if(jailState.job?.running){jailState.job.done+=12;if(jailState.job.done>=24){jailState.job={running:false,done:24,total:24,failed:0};jailState.open=0;}}
  const s=jailState.settings;
  return {version:2,server_time:jailTime(),jail_role:{id:s.jail_role},jail_channel:{id:s.jail_channel},mod_role:{id:s.mod_role},log_channel:{id:s.log_channel},notify_member:s.notify_member,notify_channel:s.notify_channel,
    inmates:jailState.inmates,history:jailState.history,history_days:180,stats:{month:9,week:[0,2,1,0,0,3,1]},
    health:{role:s.jail_role?null:'not_configured',channel:s.jail_channel?null:'not_configured',manage_roles:true,manage_channels:true},
    channels:{open:Array.from({length:jailState.open},(_,i)=>({id:String(700+i),name:'offen-'+(i+1)})),open_total:jailState.open,protected:24-jailState.open},job:jailState.job,configured:Boolean(s.jail_role&&s.jail_channel)};
};
const jailApi={
  getJail:()=>structuredClone(jailView()),
  setupJail:()=>{Object.assign(jailState.settings,{jail_role:'901',jail_channel:'500'});jailState.job={running:true,done:0,total:24,failed:0};return {result:'CloudTIX sperrt die Kanäle. Das dauert einen Moment.'};},
  updateJail:(_id,patch)=>{Object.assign(jailState.settings,patch);return {result:'Gespeichert.'};},
  jailMember:(_id,{user_id,minutes,reason})=>{
    if(window.testJailRefuse)throw Error('Der Serverinhaber kann nicht ins Jail.');
    const old=jailState.inmates.find(row=>row.user_id===user_id);
    const row={user_id,name:user_id==='200000000000000002'?'Robin Beispiel':'Sam',avatar:null,left:false,moderator:jailPerson('1','Alex'),reason:reason||old?.reason||'',started_at:jailTime()-600,ends_at:minutes?jailTime()+minutes*60:null,roles:jailRoles};
    jailState.inmates=[row,...jailState.inmates.filter(item=>item!==old)];return {result:old?'Die Jail-Zeit wurde geändert.':'Das Mitglied ist im Jail.'};
  },
  releaseJail:(_id,user_id)=>{
    const row=jailState.inmates.find(item=>item.user_id===user_id);jailState.inmates=jailState.inmates.filter(item=>item!==row);
    jailState.history.unshift({user_id,person:jailPerson(user_id,row.name),moderator:row.moderator,releaser:jailPerson('1','Alex'),reason:row.reason,started_at:row.started_at,ends_at:row.ends_at,released_at:jailTime(),outcome:'released'});
    return {result:'Das Mitglied ist frei und hat seine Rollen zurück.'};
  }
};
`;

exports.checkJail = async (page, base, gid) => {
  const url = `${base}/dashboard/guild/${gid}/jail`;
  const calls = method => page.evaluate(name => (window.testCalls || []).filter(call => call.method === name).map(call => call.args), method);
  const dialog = page.getByRole('alertdialog');
  const main = page.locator('.ct-jail');
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(url);
  await main.getByRole('heading', { level: 1, name: 'Jail', exact: true }).waitFor();
  assert.equal(await page.locator('h1').count(), 1, 'the hero brings the only page title');
  assert.equal(await main.locator('.ct-hero [data-cloudy-seat]').count(), 1);
  assert.equal(await main.locator('.ct-metric').count(), 4);
  assert.equal(await main.getByRole('button', { name: 'Mitglied ins Jail', exact: true }).count(), 0, 'nobody can be jailed before setup');
  await page.evaluate(() => { window.testMarker = true; });

  // Setup asks first, then shows real progress until every channel is locked.
  await main.getByRole('button', { name: 'Automatisch einrichten', exact: true }).click();
  await dialog.getByRole('button', { name: 'Abbrechen', exact: true }).click();
  assert.equal((await calls('setupJail')).length, 0);
  await main.getByRole('button', { name: 'Automatisch einrichten', exact: true }).click();
  await dialog.getByRole('button', { name: 'Einrichten', exact: true }).click();
  await main.getByRole('button', { name: /^Sperrt Kanäle: \d+ von 24$/ }).waitFor();
  await main.getByText('Alle sind für die Jail-Rolle gesperrt.', { exact: true }).waitFor();
  assert.equal(await main.locator('.ct-jail-checks [data-ok="true"]').count(), 4);

  // Jail a member: focus moves into the form, a refusal keeps the entries.
  await main.getByRole('button', { name: 'Mitglied ins Jail', exact: true }).click();
  const form = main.locator('.ct-jail-form');
  const member = form.getByPlaceholder('Name suchen oder ID einfügen');
  await member.waitFor();
  assert(await form.evaluate(node => node.contains(document.activeElement)), 'focus moves into the form');
  assert(await form.getByRole('button', { name: 'Ins Jail', exact: true }).isDisabled());
  await member.fill('200000000000000002'); await page.keyboard.press('Escape');
  await form.getByLabel('Grund (optional)').fill('Spam im Chat');
  await form.getByRole('button', { name: 'Eigene Dauer', exact: true }).click();
  await form.getByLabel('Anzahl').fill('400');
  await form.getByRole('alert').waitFor();
  assert(await form.getByRole('button', { name: 'Ins Jail', exact: true }).isDisabled());
  await form.getByLabel('Anzahl').fill('3');
  await form.getByRole('button', { name: 'Stunden', exact: true }).click();
  await page.evaluate(() => { window.testJailRefuse = true; });
  await form.getByRole('button', { name: 'Ins Jail', exact: true }).click();
  await page.getByText('Der Serverinhaber kann nicht ins Jail.', { exact: true }).waitFor();
  assert.equal(await form.getByLabel('Grund (optional)').inputValue(), 'Spam im Chat');
  await page.evaluate(() => { window.testJailRefuse = false; });
  await form.getByRole('button', { name: 'Ins Jail', exact: true }).click();
  const inmate = main.locator('.ct-jail-inmate');
  await inmate.waitFor();
  assert.deepEqual((await calls('jailMember')).at(-1), [gid, { user_id: '200000000000000002', minutes: 180, reason: 'Spam im Chat' }]);
  assert.equal(await form.count(), 0);
  await main.getByText('Gerade ist 1 Mitglied im Jail.', { exact: true }).waitFor();
  assert.match(await inmate.innerText(), /Noch 3 Stunden|Noch 2 Stunden, 59 Minuten/);
  for (const role of ['Mitglied', 'Stammgast', 'Gelöschte Rolle']) await inmate.locator('.ct-jail-roles').getByText(role, { exact: true }).waitFor();

  // Unsaved settings survive every other action and a refresh.
  const notify = main.getByRole('checkbox', { name: 'Direktnachricht', exact: true });
  await notify.click();
  await page.locator('#jail-save-bar').getByText('Änderung noch nicht gespeichert').waitFor();
  await inmate.getByRole('button', { name: 'Zeit oder Grund von Robin Beispiel ändern', exact: true }).click();
  await form.getByRole('button', { name: 'Ohne Ende', exact: true }).click();
  await form.getByRole('button', { name: 'Änderung übernehmen', exact: true }).click();
  await inmate.getByText('Ohne Ende', { exact: true }).waitFor();
  assert.equal(await notify.isChecked(), false, 'the draft is still there');
  await page.locator('#jail-save-bar').getByRole('button', { name: 'Speichern', exact: true }).click();
  await page.waitForFunction(() => window.testCalls.some(call => call.method === 'updateJail'));
  assert.deepEqual((await calls('updateJail')).at(-1), [gid, { notify_member: false }], 'only changed settings are sent');
  await page.locator('#jail-save-bar').waitFor({ state: 'detached' });
  assert.equal(await notify.isChecked(), false);

  // Release asks for this member and lands in the history.
  await inmate.getByRole('button', { name: 'Robin Beispiel freilassen', exact: true }).click();
  await dialog.getByRole('heading', { name: 'Robin Beispiel freilassen?', exact: true }).waitFor();
  await dialog.getByRole('button', { name: 'Freilassen', exact: true }).click();
  await main.getByText('Gerade ist niemand im Jail.', { exact: true }).waitFor();
  await main.locator('.ct-jail-history').getByText('Robin Beispiel', { exact: true }).waitFor();
  assert.deepEqual(await calls('releaseJail'), [[gid, '200000000000000002']]);

  // Small screens, both colour schemes, English, touch targets.
  await main.getByRole('button', { name: 'Mitglied ins Jail', exact: true }).click();
  await member.fill('200000000000000003'); await page.keyboard.press('Escape');
  await form.getByRole('button', { name: 'Ins Jail', exact: true }).click();
  await inmate.waitFor();
  await main.getByRole('button', { name: 'Mitglied ins Jail', exact: true }).click();
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    assert(await fits(), `no sideways scrolling at ${width}`);
    const small = await main.evaluate(node => [...node.querySelectorAll('.ct-hero-button,.ct-jail-actions button,.ct-jail-choices button,.ct-jail-icon,.ct-jail-form input')]
      .filter(item => item.getClientRects().length && item.getBoundingClientRect().height < 43.5).map(item => item.className || item.textContent));
    assert.deepEqual(small, [], `touch targets at ${width}`);
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await exports.look?.(page);
  await form.getByRole('button', { name: 'Schließen', exact: true }).click();

  // The website may be newer than the bot: nothing is offered that cannot work.
  await page.evaluate(() => { window.testJailOld = true; });
  await main.getByRole('button', { name: 'Aktualisieren', exact: true }).click();
  await main.getByText('Robin', { exact: true }).waitFor();
  assert.equal(await main.getByRole('button', { name: /freilassen|Mitglied ins Jail/ }).count(), 0);
  await main.getByText('Die Prüfung erscheint nach dem nächsten Update des Bots.', { exact: true }).waitFor();

  await page.addInitScript(() => { window.testJailDown = sessionStorage.getItem('testJailDown') === '1'; });
  await page.evaluate(() => sessionStorage.setItem('testJailDown', '1'));
  await page.goto(url + '?lang=en');
  await page.getByRole('heading', { name: 'Jail could not be loaded', exact: true }).waitFor();
  await page.evaluate(() => { sessionStorage.removeItem('testJailDown'); window.testJailDown = false; });
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await page.getByText('Take away a member’s access for a while instead of banning them.', { exact: true }).waitFor();
  const german = await page.locator('.ct-jail').evaluate(node => node.innerText.match(/\b(?:der|die|das|und|nicht|Rolle|Kanal|Mitglied)\b/g));
  assert.equal(german, null, 'English page without German text');
  await page.evaluate(() => localStorage.setItem('language', 'de'));
};
