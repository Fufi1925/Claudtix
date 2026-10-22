/** First-visit popup against the real boundary/setup/provider, with local fake
 * persistence. Requires dashboard dependencies, Playwright, Chromium and ffmpeg.
 * node tools/check_guild_language_welcome.cjs [preview-directory]
 */
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {spawn,execFileSync}=require('node:child_process'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),dashboard=path.join(root,'dashboard');
const fixture=fs.mkdtempSync(path.join(os.tmpdir(),'cloudtix-language-welcome-')),output=process.argv[2]||path.join(fixture,'preview');
fs.mkdirSync(path.join(fixture,'app/dashboard/guild/[guildId]/[[...section]]'),{recursive:true});fs.mkdirSync(output,{recursive:true});
fs.symlinkSync(path.join(dashboard,'node_modules'),path.join(fixture,'node_modules'),'dir');
fs.symlinkSync(path.join(dashboard,'public'),path.join(fixture,'public'),'dir');
fs.writeFileSync(path.join(fixture,'package.json'),JSON.stringify({name:'cloudtix-language-preview',private:true}));
fs.writeFileSync(path.join(fixture,'next.config.js'),`module.exports={experimental:{externalDir:true},webpack(c){c.resolve.alias['@']=${JSON.stringify(dashboard)};return c;}}`);
fs.writeFileSync(path.join(fixture,'tsconfig.json'),JSON.stringify({compilerOptions:{jsx:'preserve',module:'esnext',moduleResolution:'bundler',esModuleInterop:true,resolveJsonModule:true,target:'ES2017',paths:{'@/*':[dashboard+'/*']}}}));
fs.writeFileSync(path.join(fixture,'tailwind.config.ts'),fs.readFileSync(path.join(dashboard,'tailwind.config.ts'),'utf8').replace(/"\.\/(pages|components|app)\//g,(_,dir)=>`"${dashboard}/${dir}/`));
fs.writeFileSync(path.join(fixture,'postcss.config.js'),`module.exports={plugins:{tailwindcss:{config:${JSON.stringify(path.join(fixture,'tailwind.config.ts'))}},[${JSON.stringify(path.join(dashboard,'postcss/desktop-motion.cjs'))}]:{},[${JSON.stringify(path.join(dashboard,'postcss/light-theme.cjs'))}]:{}}}`);
fs.writeFileSync(path.join(fixture,'app/layout.tsx'),`import './style.css';export default function Layout({children}){return <html><body>{children}</body></html>}`);
fs.writeFileSync(path.join(fixture,'app/style.css'),`@tailwind base;@tailwind components;@tailwind utilities;body{margin:0;background:#0c0c0f;color:white;font-family:Arial,sans-serif;background-image:radial-gradient(#ffffff0b 1px,transparent 1px);background-size:24px 24px;}.shell{display:grid;grid-template-columns:240px 1fr;min-height:100vh}.side{background:#111114;border-right:1px solid #ffffff12;padding:36px 24px;color:#9b9ba8;font-size:12px}.side b{display:block;color:white;margin-bottom:40px;font-size:18px}.side span{display:block;padding:14px 12px;border-radius:10px}.side span:first-of-type{background:#ffffff08;color:white}.main{padding:36px 48px;max-width:1280px}.top{padding:20px 0 36px;color:#a4a4b2;font-size:12px}.main h1{font-size:36px;margin:0 0 12px;font-weight:700;letter-spacing:-.04em}.intro{font-size:13px;color:#9999a9;margin-bottom:32px}.overview{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}.overview>div{padding:30px;border:1px solid #ffffff16;border-radius:18px;background:#18181b}.overview strong{display:block;font-size:28px;margin-top:15px}.overview p{color:#999;font-size:12px}@media(max-width:600px){.shell{display:block}.side{display:none}.main{padding:22px 20px}}`);
fs.writeFileSync(path.join(fixture,'app/dashboard/guild/[guildId]/[[...section]]/page.tsx'),`'use client';
import {useEffect,useState} from 'react';import {usePathname} from 'next/navigation';
import {GuildSetupBoundary,GuildSetupPanel} from '@/components/dashboard/guild-setup';import {LanguageProvider,useLanguage} from '@/lib/i18n/LanguageContext';import {api} from '@/lib/api';
function Body({gid}){const path=usePathname();const {language}=useLanguage();return <div className="shell"><aside className="side"><b>☁ CloudTIX</b><span>Setup</span><span>Overview</span><span>Welcome</span><span>Tickets</span><span>Team updates</span><span>Absence</span><span>Partnerships</span><span>Statistics</span><span>Settings</span></aside><main className="main"><div className="top">CloudTIX / Leipzig RP / Setup</div><h1>{language==='de'?'Dein Server-Dashboard':'Your server dashboard'}</h1><p className="intro">{language==='de'?'Ein Ort für deine Community.':'One place for your community.'}</p><span data-no-translate id="active-language">{language}</span>{path.endsWith('/setup')?<GuildSetupPanel/>:<div className="overview"><div>Members<strong>1,284</strong><p>Your community</p></div><div>Modules<strong>24</strong><p>Ready to configure</p></div><div>CloudTIX<strong>Online</strong><p>Server overview</p></div></div>}</main></div>}
export default function Page({params}){const [initial,setInitial]=useState(null),[user,setUser]=useState('');const gid=params.guildId;useEffect(()=>{let alive=true;const id=document.cookie.match(/(?:^|; )preview-user=([^;]+)/)?.[1]||'10';setUser(id);setInitial(null);api.getGuildSetup(gid,id).then(v=>{if(alive)setInitial(v)});return()=>{alive=false}},[gid]);return <LanguageProvider>{initial&&<GuildSetupBoundary key={user+':'+gid} initial={initial} userId={user} guildName="Leipzig RP"><Body gid={gid}/></GuildSetupBoundary>}</LanguageProvider>}`);

const gid='1558791919444697191',other='1562053460227137537';
let settings={[gid]:{language:'en',prefix:'!'}},visits=new Set(),failSave=false,failSkip=false,forbidden=false,applies=[];
let browser,server;
(async()=>{
 const net=require('node:net'),socket=net.createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));const port=socket.address().port;await new Promise(r=>socket.close(r));
 server=spawn(process.execPath,[path.join(dashboard,'node_modules/next/dist/bin/next'),'dev',fixture,'-H','127.0.0.1','-p',String(port)],{cwd:fixture,env:{...process.env,NEXT_TELEMETRY_DISABLED:'1'},stdio:['ignore','pipe','pipe']});
 let log='';server.stdout.on('data',x=>log+=x);server.stderr.on('data',x=>log+=x);
 const base=`http://127.0.0.1:${port}`;let ready=false;
 for(let i=0;i<90;i++){try{const r=await fetch(base+`/dashboard/guild/${gid}`,{signal:AbortSignal.timeout(1500)});if(r.ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,500))}
 if(!ready)throw Error('Preview did not start: '+log.slice(-4000));
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:1440,height:1050}}),page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await context.route('**/api/bot/**',async route=>{
  const req=route.request(),url=new URL(req.url()),match=url.pathname.match(/guilds\/(\d+)\/setup/);assert.ok(match,'Unexpected API request '+url.pathname);
  const id=match[1],cookie=(await req.allHeaders()).cookie||'',user=cookie.match(/preview-user=([^;]+)/)?.[1]||'10',key=user+':'+id;
  const config=settings[id]||{language:'en',prefix:'>'};
  if(req.method()==='POST'){
   if(failSkip)return route.fulfill({status:503,json:{detail:'Storage unavailable'}});
   visits.add(key);return route.fulfill({json:{status:'success'}});
  }
  if(req.method()==='PUT'){
   if(failSave||forbidden)return route.fulfill({status:forbidden?403:503,json:{detail:'Save unavailable'}});
   settings[id]=req.postDataJSON();visits.add(key);applies.push({user,guild:id,...settings[id]});
  }
  await route.fulfill({json:{guild_id:id,...(settings[id]||config),seen:visits.has(key)}});
 });
 async function visit(user,id=gid){await context.addCookies([{name:'preview-user',value:user,url:base}]);await page.goto(base+`/dashboard/guild/${id}`)}
 await visit('10');await page.waitForURL(`**/dashboard/guild/${gid}/setup`);const modal=page.getByRole('dialog');await modal.waitFor();
 assert.equal(await modal.getByRole('radio').count(),2);assert.equal(visits.size,0,'Opening must not mark the welcome complete');
 await page.waitForTimeout(500);await page.screenshot({path:path.join(output,'welcome-en-desktop.png'),fullPage:true});
 await modal.getByRole('radio',{name:/^Deutsch/}).check();await modal.getByRole('button',{name:'Sprache übernehmen',exact:true}).waitFor();
 await page.waitForTimeout(250);await page.screenshot({path:path.join(output,'welcome-de-desktop.png'),fullPage:true});
 const frames=path.join(output,'animation-frames');fs.mkdirSync(frames,{recursive:true});
 const box=await modal.boundingBox(),clip={x:Math.max(0,box.x-22),y:Math.max(0,box.y-140),width:box.width+44,height:box.height+165};
 let firstTransform=await modal.locator('[data-waving-flag]').evaluate(el=>getComputedStyle(el).transform);
 for(let i=0;i<24;i++){await page.screenshot({path:path.join(frames,String(i).padStart(3,'0')+'.png'),clip});await page.waitForTimeout(100)}
 const laterTransform=await modal.locator('[data-waving-flag]').evaluate(el=>getComputedStyle(el).transform);assert.notEqual(firstTransform,laterTransform,'The flag must wave');
 execFileSync('ffmpeg',['-loglevel','error','-y','-filter_complex_threads','1','-threads','1','-framerate','8','-i',frames+'/%03d.png','-filter_complex','split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer','-loop','0',path.join(output,'cloudia-waving-preview.gif')]);
 await page.keyboard.press('Tab');assert.ok(await page.evaluate(()=>document.querySelector('dialog')?.contains(document.activeElement)),'Focus must stay in the modal');
 await page.locator('input[aria-label="Command prefix"]').evaluate(input=>input.focus());assert.ok(await page.evaluate(()=>document.querySelector('dialog')?.contains(document.activeElement)),'The background must be inert');
 failSave=true;await modal.getByRole('button',{name:'Sprache übernehmen',exact:true}).click();await modal.getByRole('alert').waitFor();assert.equal(visits.size,0);assert.equal(settings[gid].language,'en');
 failSave=false;await modal.getByRole('button',{name:'Sprache übernehmen',exact:true}).click();await modal.waitFor({state:'hidden'});assert.equal(settings[gid].language,'de');assert.equal(settings[gid].prefix,'!');assert.equal(applies.length,1);await page.waitForFunction(()=>document.querySelector('#active-language')?.textContent==='de');
 await page.goto(base+`/dashboard/guild/${gid}`);await page.getByRole('heading',{name:'Dein Server-Dashboard'}).waitFor();assert.equal(await modal.count(),0);assert.ok(!page.url().endsWith('/setup'));
 console.log('EN/DE choice, waving, saved prefix, failure/retry, per-user persistence and focus: OK');
 await visit('11');await modal.waitFor();assert.equal(await modal.getByRole('radio',{name:/^Deutsch/}).isChecked(),true);
 failSkip=true;await modal.getByRole('button',{name:'Vorerst überspringen',exact:true}).click();await modal.getByRole('alert').waitFor();assert.equal(visits.has('11:'+gid),false);failSkip=false;
 await modal.getByRole('button',{name:'Vorerst überspringen',exact:true}).click();await modal.waitFor({state:'hidden'});assert.equal(settings[gid].language,'de');
 await visit('10',other);await modal.waitFor();assert.equal(await modal.getByRole('radio',{name:/^English/}).isChecked(),true);assert.equal(visits.has('10:'+other),false);
 forbidden=true;await modal.getByRole('button',{name:'Apply language',exact:true}).click();await modal.getByRole('alert').filter({hasText:'Manage Server'}).waitFor();forbidden=false;
 await page.keyboard.press('Escape');await modal.waitFor({state:'hidden'});assert.equal(visits.has('10:'+other),true);
 await visit('12');await modal.waitFor();await page.setViewportSize({width:390,height:844});await page.waitForTimeout(500);await page.screenshot({path:path.join(output,'welcome-de-mobile.png'),fullPage:false});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Mobile page overflow');
 const rect=await modal.boundingBox();assert.ok(rect.x>=0&&rect.x+rect.width<=390&&rect.y>=0&&rect.y+rect.height<=844,'Mobile card must fit');
 await page.setViewportSize({width:844,height:390});await page.screenshot({path:path.join(output,'welcome-landscape.png'),fullPage:false});await modal.getByRole('button',{name:'Vorerst überspringen',exact:true}).scrollIntoViewIfNeeded();const skipBox=await modal.getByRole('button',{name:'Vorerst überspringen',exact:true}).boundingBox();assert.ok(skipBox.y>=0&&skipBox.y+skipBox.height<=390,'Landscape controls must remain reachable');
 console.log('Separate accounts/servers, skip failure/retry, permission errors, Escape, mobile and landscape: OK');
 await page.setViewportSize({width:1440,height:1050});await page.emulateMedia({reducedMotion:'reduce'});
 assert.notEqual(await modal.locator('[data-waving-flag]').evaluate(el=>getComputedStyle(el).animationName),'none','Desktop follows the existing motion policy');
 await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'))});
 await page.waitForFunction(()=>document.querySelector('dialog')?.dataset.paused==='true');assert.equal(await modal.locator('[data-waving-flag]').evaluate(el=>getComputedStyle(el).animationPlayState),'paused');
 const touch=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});const touchPage=await touch.newPage();
 await touch.route('**/api/bot/**',route=>route.fulfill({json:{guild_id:other,language:'en',prefix:'>',seen:false}}));await touchPage.goto(base+`/dashboard/guild/${other}/setup`);await touchPage.getByRole('dialog').waitFor();assert.equal(await touchPage.locator('[data-waving-flag]').evaluate(el=>getComputedStyle(el).animationName),'none');await touch.close();
 assert.deepEqual(errors,[]);console.log('Hidden-tab pause, reduced touch motion, desktop motion and browser errors: OK');console.log('Preview: '+output);
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();server?.kill('SIGTERM')});
