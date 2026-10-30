/** Actual dashboard UI with synthetic support metadata; never contacts Discord. */
const {chromium}=require(process.env.FIXTURE_PLAYWRIGHT);
const assert=require('node:assert/strict');
const origin=process.env.FIXTURE_ORIGIN;
if(!origin?.startsWith('http://127.0.0.1:'))throw Error('Local fixture required');
(async()=>{
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage'],headless:true});
 const errors=[];let page;
 try{
  const context=await browser.newContext({viewport:{width:390,height:844}});
  await context.addCookies([{name:'__Secure-next-auth.session-token',value:process.env.FIXTURE_COOKIE.split('=').slice(1).join('='),domain:'127.0.0.1',path:'/',secure:true,httpOnly:true,sameSite:'Lax'},{name:'website-language',value:'de',url:origin}]);
  await context.addInitScript(()=>localStorage.setItem('language','de'));
  page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  let administrator=true;
  await page.route(url=>url.pathname==='/api/bot/supportqueue/200000000000000000',route=>route.fulfill({contentType:'application/json',body:JSON.stringify({
   enabled:true,module_enabled:true,guild_id:'200000000000000000',channel_id:'300000000000000000',notify_channel_id:'400000000000000000',bot_administrator:administrator,
   voice_channels:[{id:'300000000000000000',name:'Waiting',can_join:false,can_speak:false}],text_channels:[{id:'400000000000000000',name:'support',can_send:false}],
   roles:[],categories:[],waiting:[],opening:{is_open:true},runtime:{state:'idle',dependencies_ready:true},audio:{},notification_error:null,
  })}));
  await page.goto(origin+'/dashboard/guild/200000000000000000/supportqueue',{waitUntil:'domcontentloaded'});
  const notice=page.locator('[aria-labelledby="cookie-hinweis-titel"]');await notice.waitFor();await page.keyboard.press('Escape');await notice.waitFor({state:'hidden'});
  const notifications=page.getByRole('tab',{name:'Benachrichtigungen',exact:true});await notifications.click();
  await page.getByText('Administrator ist aktiv. Die benötigten Kanal-, Rollen- und Threadrechte sind damit bereits abgedeckt.',{exact:true}).waitFor();
  assert.equal(await page.getByText('Prüfe Kanal ansehen, Nachrichten senden, Nachrichtenverlauf lesen und Dateien anhängen.',{exact:true}).count(),0);
  assert.equal(await page.getByText(/Schreibrecht fehlt/).count(),0);
  await page.screenshot({path:process.env.FIXTURE_SCREENSHOT,fullPage:true});
  administrator=false;await page.reload({waitUntil:'domcontentloaded'});await notifications.click();
  await page.getByText('Prüfe Kanal ansehen, Nachrichten senden, Nachrichtenverlauf lesen und Dateien anhängen.',{exact:true}).waitFor();
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({administrator_overrides_individual_flags:true,non_administrator_still_warned:true,mobile:true,browser_errors:0}));
 }catch(error){if(page){console.error(JSON.stringify({url:page.url(),body:(await page.locator('body').innerText()).slice(-3500),errors}));await page.screenshot({path:process.env.FIXTURE_SCREENSHOT,fullPage:true});}throw error}
 finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
