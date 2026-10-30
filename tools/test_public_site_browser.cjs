/** Public pages against the real local Next server and synthetic HTTPS backend. */
const {chromium}=require(process.env.FIXTURE_PLAYWRIGHT||'playwright');
const assert=require('node:assert/strict');
const origin=process.env.FIXTURE_ORIGIN;
const guides=JSON.parse(process.env.FIXTURE_PUBLIC_GUIDES||'[]');
if(!origin||!origin.startsWith('http://127.0.0.1:'))throw Error('Local fixture origin required');
async function acknowledgeNotice(page){
 await page.goto(origin,{waitUntil:'domcontentloaded'});
 const notice=page.locator('[aria-labelledby="cookie-hinweis-titel"]');
 await notice.waitFor();await page.keyboard.press('Escape');await notice.waitFor({state:'hidden'});
}
(async()=>{
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const errors=[],visited=[];
 try{
  for(const width of [1366,390]){
   const context=await browser.newContext({viewport:{width,height:900}});
   await context.addInitScript(()=>localStorage.setItem('language','de'));
   const page=await context.newPage();page.on('pageerror',error=>errors.push(String(error)));
   await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
   await acknowledgeNotice(page);
   for(const path of ['/','/docs','/commands','/premium','/status','/privacy','/terms','/imprint','/team','/growth','/ideas','/honeypot/stats']){
    const response=await page.goto(origin+path,{waitUntil:'domcontentloaded'});assert.equal(response.status(),200,path);
    await page.locator('h1').first().waitFor();await page.waitForFunction(()=>document.documentElement.lang==='de');await page.waitForTimeout(200);
    const layout=await page.evaluate(()=>({width:window.innerWidth,scroll:document.documentElement.scrollWidth,overflow:[...document.querySelectorAll('main *')].filter(el=>el.getBoundingClientRect().right>window.innerWidth+1&&getComputedStyle(el).position!=='absolute').slice(0,8).map(el=>({tag:el.tagName,class:el.className}))}));
    assert.ok(layout.scroll<=layout.width+1,`${width}px overflow ${path}: ${JSON.stringify(layout)}`);
    if(path==='/status'&&width===390){const title=page.getByRole('heading',{name:'Bot bereit · Direktprüfung',exact:true});await title.waitFor();assert.ok((await title.boundingBox()).width>180,'Mobile status text must use the available card width');}
    visited.push({path,width});
   }
   const application=await page.request.get(origin+'/team/apply',{maxRedirects:0});
   assert.ok([302,303,307,308].includes(application.status()));assert.match(application.headers().location,/auth|login|signin/);
   await context.close();
  }
  for(const language of ['de','en']){
   const context=await browser.newContext({viewport:{width:390,height:844}});
   await context.addInitScript(language=>localStorage.setItem('language',language),language);
   await context.addCookies([{name:'website-language',value:language,url:origin}]);
   const page=await context.newPage();page.on('pageerror',error=>errors.push(String(error)));
   await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
   await acknowledgeNotice(page);
   for(const guide of guides){
    await page.goto(origin+'/docs#'+guide.id,{waitUntil:'domcontentloaded'});
    await page.getByRole('heading',{name:guide.title[language],exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>window.location.hash), '#'+guide.id);
   }
   // The last deep link has hydrated the actual guide UI; now exercise navigation and search.
   await page.getByRole('button',{name:guides[0].title[language],exact:true}).click();
   await page.getByRole('heading',{name:guides[0].title[language],exact:true}).waitFor();
   await page.locator('input').first().fill('225');await page.getByRole('heading',{name:language==='de'?'Cloudy einstellen':'Customize Cloudy',exact:true}).waitFor();
   await page.goto(origin+'/premium',{waitUntil:'domcontentloaded'});
   await page.getByRole('heading',{name:language==='de'?'Mehr Möglichkeiten für deine Community.':'More possibilities for your community.',exact:true}).waitFor();
   const premium=await page.locator('main').innerText();assert.ok(premium.includes('28'));assert.equal(/Lifetime|Lebenslang/.test(premium),false);
   let commandCalls=0,fail=true;
   await page.route(url=>url.origin===origin&&/^\/api\/bot\/commands\/?$/.test(url.pathname),route=>{
    commandCalls++;return route.fulfill({status:fail?503:200,contentType:'application/json',body:JSON.stringify(fail?{detail:'Synthetic directory unavailable'}:{prefix:'>',top_count:3,categories:[],commands:[{name:'ping',category:'General',description:'Latency',aliases:[],signature:'',uses:0,slash:true},{name:'purge',category:'Moderation',description:'Clear messages',aliases:[],signature:'',uses:0,slash:false},{name:'shift',category:'Slash',description:'Shift command',aliases:[],signature:'',uses:0,slash:true}]})});
   });
   await page.goto(origin+'/commands',{waitUntil:'domcontentloaded'});
   const refresh=page.getByRole('button',{name:language==='de'?'Verzeichnis aktualisieren':'Refresh directory',exact:true});await refresh.waitFor();await page.getByText('Synthetic directory unavailable',{exact:true}).waitFor();
   fail=false;await refresh.click();await page.getByText('/shift',{exact:true}).waitFor();
   await page.getByRole('checkbox',{name:language==='de'?'Nur mit Slash-Befehl':'Only commands with a slash variant',exact:true}).check();assert.equal(await page.getByText('>purge',{exact:true}).count(),0);assert.ok(commandCalls>=2);
   await page.goto(origin+'/status',{waitUntil:'domcontentloaded'});await page.getByRole('heading',{name:language==='de'?'Bot bereit · Direktprüfung':'Bot ready · direct check',exact:true}).waitFor();
   const status=await page.request.get(origin+'/api/status?was=history');const value=await status.json();assert.equal(value.data.source,'direct');assert.deepEqual(value.data.slots,[]);assert.equal(value.data.uptime.known,false);
   await page.screenshot({path:process.env.FIXTURE_SCREENSHOT_PREFIX+'-'+language+'.png',fullPage:true});
   await context.close();
  }
  assert.deepEqual(errors,[]);console.log(JSON.stringify({public_pages:visited,guide_topics:guides.length,languages:['de','en'],docs_deep_links_and_search:true,premium_boost_copy:true,commands_retry_and_slash_only:true,honest_direct_status:true,no_horizontal_overflow:true,browser_errors:0}));
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
