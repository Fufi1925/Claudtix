/** Custom bot tab: whole setup, problems, switching, managing, phone, keyboard and reduced motion. Called by check_user_dashboard.cjs. */
const assert = require('node:assert/strict');

/** Source for the isolated fixture's API. Answers like the bot: predefined codes, never a token. */
exports.fakeApi = `
const cbRefuse=(status,data)=>{const error:any=new Error(data.code);error.status=status;error.data=data;throw error;};
const cbStart=()=>({phase:'granted',application_id:null as any,bot_name:null as any,bot_avatar:'',has_token:false,on_server:false,installation_stage:0,error_code:'',retry_at:0,activated_at:0,panel_report:'{}'});
const cb:any=cbStart();
const cbHere=()=>typeof window!=='undefined'&&window.location.pathname.endsWith('/custom-bot');
const cbView=(more={})=>{
  if(window.testCbDown)throw Error('Synthetic outage');
  if(window.testCbClosed)return {allowed:false,api:2,phase:'none'};
  if(window.testCbOld)return {allowed:true,status:'active',has_token:true,bot_name:'Nordlicht'};
  return structuredClone({allowed:true,api:2,guild_id:guild.id,hosting_configured:true,server:{id:guild.id,name:guild.name,icon:null,members:428},main_bot:{name:'CloudTIX',avatar:''},
    invite_url:cb.application_id?'https://discord.com/oauth2/authorize?client_id='+cb.application_id:undefined,...cb,...more});
};
const cbChecks=()=>{const on=cb.on_server,ok=(key,more={})=>({key,state:'ok',...more});
  return [ok('token'),window.testCbIntent?{key:'intents',state:'blocked',names:['message_content']}:ok('intents'),on?ok('membership'):{key:'membership',state:'blocked'},
    !on?{key:'permissions',state:'waiting'}:window.testCbRights?{key:'permissions',state:'blocked',names:['manage_roles','ban_members']}:ok('permissions'),
    on?{key:'role_position',state:'warning',names:['Leitung'],count:1}:{key:'role_position',state:'waiting'},ok('main_bot'),
    window.testCbVerify?{key:'verify_roles',state:'blocked',reason:'position',names:['Verifiziert']}:ok('verify_roles')];};
const cbPassed=(checks)=>checks.every(check=>!['blocked','waiting'].includes(check.state));
const customBotApi={
  // Other pages of the fixture belong to a server without access.
  getCustomBot:()=>cbHere()?cbView():{allowed:false},
  saveCustomBotToken:async(_id,token)=>{await new Promise(done=>setTimeout(done,60));if(token.startsWith('wrong'))cbRefuse(400,{code:'invalid_token'});
    Object.assign(cb,{application_id:'1100000000000000002',bot_name:token.startsWith('second')?'Polarstern':'Nordlicht',has_token:true,phase:cb.phase==='active'?'starting':'ready',installation_stage:1});return cbView();},
  checkCustomBot:async()=>{await new Promise(done=>setTimeout(done,60));const checks=cbChecks();return cbView({checks,passed:cbPassed(checks)});},
  activateCustomBot:()=>{const checks=cbChecks();if(!cbPassed(checks))cbRefuse(409,{code:'not_ready',checks});Object.assign(cb,{phase:'starting',installation_stage:2,error_code:''});return cbView({checks});},
  deactivateCustomBot:()=>{cb.phase='returning';return cbView();},
  removeCustomBot:()=>{Object.assign(cb,cbStart());return cbView();}
};
if(typeof window!=='undefined')(window as any).testCb=cb;
`;

exports.checkCustomBot = async (page, base, gid) => {
  const url = `${base}/dashboard/guild/${gid}/custom-bot`;
  const calls = method => page.evaluate(name => (window.testCalls || []).filter(call => call.method === name).map(call => call.args), method);
  const main = page.locator('.ct-cb'), dialog = page.getByRole('alertdialog');
  const button = name => main.getByRole('button', { name, exact: true });
  const set = values => page.evaluate(next => { Object.assign(window.testCb, next); document.dispatchEvent(new Event('visibilitychange')); }, values);
  const fits = async () => assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing is cut off');
  const targets = async () => assert.deepEqual(await main.evaluate(root => [...root.querySelectorAll('button,a,summary,input')].filter(node => node.offsetParent && node.getBoundingClientRect().height < 43.5).map(node => node.textContent || node.type)), [], 'controls are at least 44 pixels high');
  const TOKEN = 'synthetic-bot-token-for-this-test-only-000';

  page.setDefaultTimeout(12_000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(url, { timeout: 60_000 });
  await main.getByRole('heading', { level: 1, name: 'Custom Bot', exact: true }).waitFor();
  assert.equal(await page.locator('h1').count(), 1);

  // Step 1 tells what stays with CloudTIX. The overview always names server and state.
  await main.getByText('CloudTIX spielt weiter Musik', { exact: true }).waitFor();
  await main.getByText('CloudTIX vergibt die Verify-Rolle', { exact: true }).waitFor();
  const card = main.getByRole('region', { name: 'Bot-Vorschau' });
  assert.match(await card.innerText(), /Freigegeben[\s\S]*CloudTIX Testgemeinschaft/);
  const duties = () => main.locator('.ct-cb-duties dd').allInnerTexts();
  assert.deepEqual((await duties()).map(text => text.split('\n').pop()), Array(4).fill('CloudTIX'));
  const box = name => main.locator(name).boundingBox();
  assert((await box('.ct-cb-side')).x > (await box('.ct-cb-main')).x + 500, 'status and preview stand beside the setup');
  await targets(); await fits();

  await exports.look?.(page, 'intro');

  // Step 2: protected input, nothing stays in the page, a wrong token explains the next step.
  await button('Bot verbinden').last().click();
  assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Bot verbinden', 'focus moves to the new step');
  const field = main.getByLabel('Bot-Token', { exact: true });
  assert.equal(await field.getAttribute('type'), 'password');
  await field.fill('wrong-' + TOKEN); await page.keyboard.press('Enter');
  await main.getByText(/Discord kennt diesen Token nicht/).waitFor();
  assert.equal(await field.inputValue(), '', 'the field is empty after sending');
  await field.fill('Bot ' + TOKEN + ' '); await button('Verbinden').click();
  await main.locator('.ct-cb-identity').getByText('Nordlicht', { exact: true }).waitFor();
  assert.deepEqual((await calls('saveCustomBotToken')).map(args => args[1]), ['wrong-' + TOKEN, TOKEN], 'spaces and the word Bot are removed');
  assert.equal(await page.evaluate(token => document.documentElement.outerHTML.includes(token) || [...Object.values(localStorage), ...Object.values(sessionStorage)].join().includes(token), TOKEN), false);

  // Step 3 runs by itself, names what is missing and asks again after the invite.
  await button('Ja, das ist mein Bot').click();
  await main.getByText('2 Punkte sind noch offen.').or(main.getByText('Ein Punkt ist noch offen.')).waitFor();
  const invite = main.getByRole('link', { name: 'Bot einladen', exact: true });
  assert.match(await invite.getAttribute('href'), /client_id=1100000000000000002/);
  assert(await button('Weiter').isDisabled());
  await page.evaluate(() => { window.testCbIntent = true; window.testCbRights = true; window.testCbVerify = true; window.testCb.on_server = true; });
  await button('Erneut prüfen').click();
  await main.getByText(/Message Content Intent\./).waitFor();
  await main.getByText(/Rollen verwalten, Mitglieder bannen/).waitFor();
  await main.getByText('Schieb die Rolle CloudTIX über: Verifiziert.', { exact: true }).waitFor();
  await main.getByText('3 Punkte sind noch offen.', { exact: true }).waitFor();
  await exports.look?.(page, 'check');
  await targets();
  await page.evaluate(() => { window.testCbIntent = window.testCbRights = window.testCbVerify = false; });
  await button('Erneut prüfen').click();
  await main.getByText('Nordlicht kann übernehmen.', { exact: true }).waitFor();
  await main.getByText(/Nordlicht kann diese Rollen nicht vergeben: Leitung/).waitFor();

  // Step 4: a late problem leads back to the list, nothing was switched.
  await button('Weiter').click();
  await page.evaluate(() => { window.testCbRights = true; });
  await button('Nordlicht aktivieren').click();
  await main.getByText('Ein Punkt ist noch offen. Es wurde nichts umgestellt.', { exact: true }).waitFor();
  await main.getByText(/Rollen verwalten, Mitglieder bannen/).waitFor();
  await page.evaluate(() => { window.testCbRights = false; });
  await button('Erneut prüfen').click(); await main.getByText('Nordlicht kann übernehmen.', { exact: true }).waitFor();
  await button('Weiter').click(); await button('Nordlicht aktivieren').click();
  await main.getByRole('heading', { name: 'Nordlicht wird gestartet' }).waitFor();
  assert.equal(await main.locator('.ct-cb-progress li[data-state="current"]').innerText(), 'Mit Discord verbinden und Emojis übernehmen');
  assert.deepEqual((await duties()).map(text => text.split('\n').pop()), Array(4).fill('CloudTIX'), 'the main bot works until the switch');
  await exports.look?.(page, 'progress');
  await set({ installation_stage: 4 }); await main.getByText('Das Umschalten dauert meist wenige Sekunden.', { exact: true }).waitFor();
  await set({ phase: 'active', activated_at: 1800000000, panel_report: '{"moved":3,"failed":0}', installation_stage: 5 });
  await main.getByRole('heading', { name: 'Nordlicht ist verbunden' }).waitFor();
  await main.locator('.ct-cb-state[data-fresh]').waitFor();
  await main.getByText('3 Panels und Nachrichten sind umgezogen.', { exact: true }).waitFor();
  assert.deepEqual((await duties()).map(text => text.split('\n').pop()), ['Nordlicht', 'Nordlicht', 'CloudTIX', 'CloudTIX']);
  await targets(); await fits();

  await exports.look?.(page, 'active');

  // Managing: a rejected token keeps the connection, turning off and removing ask first.
  await button('Token wechseln').click();
  await main.getByLabel('Neuer Bot-Token', { exact: true }).fill('wrong-' + TOKEN); await button('Prüfen und wechseln').click();
  await main.getByText(/Discord kennt diesen Token nicht/).waitFor();
  await main.getByRole('heading', { name: 'Nordlicht ist verbunden' }).waitFor();
  await main.getByLabel('Neuer Bot-Token', { exact: true }).fill('second-' + TOKEN); await button('Prüfen und wechseln').click();
  await main.getByRole('heading', { name: 'Polarstern wird gestartet' }).waitFor();
  await set({ phase: 'error', error_code: 'intents_missing', retry_at: 1800000000 });
  await main.getByText(/Schalte unter Bot alle drei ein\. CloudTIX hat übernommen\./).waitFor();
  await button('Erneut versuchen').click(); await main.getByRole('heading', { name: 'Polarstern wird gestartet' }).waitFor();
  await set({ phase: 'active' }); await main.getByRole('heading', { name: 'Polarstern ist verbunden' }).waitFor();
  await main.locator('.ct-cb-manage').getByRole('button', { name: 'Ausschalten', exact: true }).click(); await dialog.waitFor();
  await page.keyboard.press('Escape'); assert.deepEqual(await calls('deactivateCustomBot'), []);
  await main.locator('.ct-cb-manage').getByRole('button', { name: 'Ausschalten', exact: true }).click(); await dialog.getByRole('button', { name: 'Ausschalten', exact: true }).click();
  await main.getByRole('heading', { name: 'CloudTIX übernimmt wieder' }).waitFor();
  await set({ phase: 'ready' }); await main.getByRole('heading', { name: 'Server prüfen' }).waitFor();

  // Phone: the step comes first, the card above only says which bot and server.
  await page.setViewportSize({ width: 390, height: 844 });
  await main.getByText('Schritt 3 von 4', { exact: true }).waitFor();
  const order = await Promise.all(['.ct-cb-card', '.ct-cb-step', '.ct-cb-duties'].map(box));
  assert(order[0].y < order[1].y && order[1].y < order[2].y && order[0].height < 150, JSON.stringify(order));
  assert(order[1].y < 844, 'the current step is visible without scrolling');
  await targets(); await fits();
  await exports.look?.(page, 'phone');
  await button('Zurück').click(); await main.getByText('Anderen Bot verbinden', { exact: true }).click(); await main.getByLabel('Token des anderen Bots', { exact: true }).waitFor(); await fits();
  await page.setViewportSize({ width: 320, height: 700 }); await fits();

  // Keyboard only, in English, with reduced motion of the system.
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => localStorage.setItem('language', 'en')); await page.reload();
  await main.getByRole('heading', { level: 1, name: 'Custom Bot', exact: true }).waitFor();
  assert.equal(await main.evaluate(root => [...root.querySelectorAll('*')].filter(node => !['none', ''].includes(getComputedStyle(node).animationName)).length), 0, 'no animation with reduced motion');
  await button('Connect the bot').last().focus(); await page.keyboard.press('Enter');
  const english = main.getByLabel('Bot token', { exact: true }); await english.focus(); await page.keyboard.type(TOKEN); await page.keyboard.press('Enter');
  await main.getByText('Being set up for CloudTIX Testgemeinschaft', { exact: true }).waitFor();
  assert.equal(await main.evaluate(root => /\b(und|nicht|Schritt|Zurück|wird)\b/.test(root.innerText)), false, 'no German words in the English page');
  await page.emulateMedia({ reducedMotion: null });

  // No access, an older bot and an outage are explained.
  for (const [flag, heading] of [['testCbClosed', 'Not enabled yet'], ['testCbOld', 'The bot still needs an update']]) {
    await page.evaluate(name => { window[name] = true; document.dispatchEvent(new Event('visibilitychange')); }, flag);
    await main.getByRole('heading', { name: heading }).waitFor();
    await page.evaluate(name => { window[name] = false; }, flag);
  }
  await page.evaluate(() => { window.testCbDown = true; document.dispatchEvent(new Event('visibilitychange')); });
  await main.getByText(/The bot is not responding right now/).waitFor();
  await page.evaluate(() => { window.testCbDown = false; });
  await page.addInitScript(() => localStorage.setItem('language', 'de'));
};
