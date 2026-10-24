/** Actual React panel in an isolated Next app with a fake API. No live Discord.
 * node tools/check_absence_dashboard.cjs [screenshot-directory]
 */
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),dashboard=path.join(root,'dashboard');
const fixture=fs.mkdtempSync(path.join(os.tmpdir(),'cloudtix-absence-ui-')),output=process.argv[2]||path.join(fixture,'screenshots');
fs.mkdirSync(path.join(fixture,'app'));fs.mkdirSync(output,{recursive:true});
fs.symlinkSync(path.join(dashboard,'node_modules'),path.join(fixture,'node_modules'),'dir');
fs.symlinkSync(path.join(dashboard,'public'),path.join(fixture,'public'),'dir');
fs.writeFileSync(path.join(fixture,'package.json'),JSON.stringify({name:'cloudtix-absence-preview',private:true}));
fs.writeFileSync(path.join(fixture,'next.config.js'),`module.exports={experimental:{externalDir:true},webpack(c){c.resolve.alias['@']=${JSON.stringify(dashboard)};return c;}}`);
fs.writeFileSync(path.join(fixture,'tsconfig.json'),JSON.stringify({compilerOptions:{jsx:'preserve',module:'esnext',moduleResolution:'bundler',esModuleInterop:true,resolveJsonModule:true,target:'ES2017',paths:{'@/*':[dashboard+'/*']}}}));
fs.writeFileSync(path.join(fixture,'tailwind.config.ts'),fs.readFileSync(path.join(dashboard,'tailwind.config.ts'),'utf8').replace(/"\.\/(pages|components|app)\//g,(_,dir)=>`"${dashboard}/${dir}/`));
fs.writeFileSync(path.join(fixture,'postcss.config.js'),`module.exports={plugins:{tailwindcss:{config:${JSON.stringify(path.join(fixture,'tailwind.config.ts'))}},[${JSON.stringify(path.join(dashboard,'postcss/desktop-motion.cjs'))}]:{},[${JSON.stringify(path.join(dashboard,'postcss/light-theme.cjs'))}]:{}}}`);
fs.writeFileSync(path.join(fixture,'app/layout.tsx'),`import './style.css';export default function Layout({children}){return <html><body>{children}</body></html>}`);
fs.writeFileSync(path.join(fixture,'app/style.css'),`@tailwind base;@tailwind components;@tailwind utilities;body{margin:0;background:#0c0c0f;color:white;font-family:Arial,sans-serif;background-image:radial-gradient(#ffffff0b 1px,transparent 1px);background-size:24px 24px;}main{padding:48px;max-width:1440px;margin:auto;}@media(max-width:600px){main{padding:22px 16px}}`);
fs.writeFileSync(path.join(fixture,'app/page.tsx'),`'use client';import {AbsencesPanel} from '@/components/dashboard/absences-panel';import {LanguageProvider} from '@/lib/i18n/LanguageContext';export default function Page(){return <LanguageProvider><main><AbsencesPanel guildId="1558791919444697191" /></main></LanguageProvider>}`);
const gid='1558791919444697191',uid='1033826242270609449',second='1303627964734246944',channel='1562841979165876295';
const now=Date.now()/1000;
let premium=false,reads=0,settings={enabled:true,channel_id:channel,ask_reason:true,ask_duration:true,log_in_chat:false,show_banner:true,panel_title:'',panel_text:''};
let panel={channel_id:channel,message_id:'1562841979165876296',status:'ready'};
const make=(id,user,state='active')=>({id:id.repeat(32),guild_id:gid,user_id:user,user_name:user===uid?'Alex':'Jordan',reason:'Urlaub · <:custom:123456789012345678>',started_at:now-7200,ends_at:now+86400,ended_at:state==='active'?null:now-600,state,display_state:state});
let entries=[make('a',uid),make('b',second),make('c',uid,'returned')];
let audit=[{id:1,entry_id:entries[0].id,user_id:uid,actor_id:uid,action:'started',created_at:now-7200}];
const state=(url)=>{
 const q=(url.searchParams.get('query')||'').toLowerCase(),activeOnly=url.searchParams.get('active_only')==='true';
 const filtered=entries.filter(e=>(!activeOnly||e.state==='active')&&(!q||(e.user_name+e.user_id).toLowerCase().includes(q)));
 return {settings,chat_log_customizable:premium,chat_log_effective:premium&&settings.log_in_chat,chat_delivery:[{entry_id:entries[0].id,user_id:uid,channel_id:channel,message_id:"1562841979165876300",status:"sent",detail:"",created_at:now}],banner_customizable:premium,banner_effective:!premium||settings.show_banner,channels:[{id:channel,name:'abmeldungen'}],guild_name:'Leipzig RP',language:'en',entries:filtered,entries_total:filtered.length,active:entries.filter(e=>e.state==='active'),stats:{total:entries.length,users:2,active:entries.filter(e=>e.state==='active').length,started_7d:entries.length,returned:entries.filter(e=>e.state==='returned').length,expired:0},users:[{user_id:uid,count:entries.filter(e=>e.user_id===uid).length,last_at:now-7200},{user_id:second,count:1,last_at:now-7200}],audit,audit_total:audit.length,delivery:[{id:'dm1',entry_id:entries[0].id,user_id:uid,event:'started',status:'failed',detail:'dm_blocked',created_at:now-7200}],panel,members:{[uid]:{name:'Alex'},[second]:{name:'Jordan'}},server_time:now};
};
let browser,server;
(async()=>{
 const net=require('node:net'),socket=net.createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));const port=socket.address().port;await new Promise(r=>socket.close(r));
 server=spawn(process.execPath,[path.join(dashboard,'node_modules/next/dist/bin/next'),'dev',fixture,'-H','127.0.0.1','-p',String(port)],{cwd:fixture,env:{...process.env,NEXT_TELEMETRY_DISABLED:'1'},stdio:['ignore','pipe','pipe']});
 let log='';server.stdout.on('data',x=>log+=x);server.stderr.on('data',x=>log+=x);
 const base=`http://127.0.0.1:${port}`;let ready=false;
 for(let i=0;i<90;i++){try{if((await fetch(base,{signal:AbortSignal.timeout(1500)})).ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,500))}
 if(!ready)throw Error('Preview did not start: '+log.slice(-4000));
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1050}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.clock.install();
 await page.route('https://cdn.discordapp.com/**',route=>route.fulfill({contentType:'image/png',body:fs.readFileSync(path.join(dashboard,'public/emojis/cloudtix/partnership/partner_check.png'))}));
 await page.route('**/api/bot/**',async route=>{
   const req=route.request(),url=new URL(req.url());let answer;
   if(url.pathname.includes('/compose/emojis'))answer={emojis:[]};
   else if(req.method()==='GET'){reads++;answer=state(url)}
   else if(req.method()==='PUT'){settings=req.postDataJSON();answer={settings,banner_customizable:premium,banner_effective:!premium||settings.show_banner};audit.unshift({id:audit.length+1,entry_id:null,user_id:null,actor_id:second,action:'settings',created_at:now})}
   else if(url.pathname.endsWith('/panel')){answer={panel};audit.unshift({id:audit.length+1,entry_id:null,user_id:null,actor_id:second,action:'panel',created_at:now})}
   else{const id=url.pathname.split('/').at(-2),entry=entries.find(e=>e.id===id);assert.ok(entry);entry.state=entry.display_state='returned';entry.ended_at=now;answer=entry;audit.unshift({id:audit.length+1,entry_id:id,user_id:entry.user_id,actor_id:second,action:'returned',created_at:now})}
   await route.fulfill({json:answer});
 });
 await page.goto(base+'?lang=en');await page.getByRole('heading',{name:'Absence',level:1}).waitFor();
 const channelPicker=page.getByRole('combobox',{name:'Panel channel',exact:true});
 await channelPicker.click();await page.getByRole('option').first().waitFor();await page.keyboard.press('Escape');
 assert.equal(await channelPicker.getAttribute('aria-expanded'),'false');
 for(const native of await page.locator('select').all())assert.equal(await native.isVisible(),false);
 const chat=page.getByRole('checkbox',{name:/^Chat log in panel channel/});assert.equal(await chat.isDisabled(),true);assert.equal(await chat.isChecked(),false);
 const ad=page.getByRole('checkbox',{name:/^Show CloudTIX banner/});assert.equal(await ad.isDisabled(),true);assert.equal(await ad.isChecked(),true);
 await page.getByRole('checkbox',{name:/^Ask for a reason/}).uncheck();
 await page.getByRole('textbox',{name:'Panel title',exact:true}).fill('Our absence panel');
 await page.getByRole('button',{name:'Save',exact:true}).click();await page.getByRole('status').filter({hasText:'Settings saved.'}).waitFor();assert.equal(settings.ask_reason,false);
 await page.getByRole('button',{name:'Update panel',exact:true}).click();await page.getByRole('status').filter({hasText:'Panel published / updated.'}).waitFor();
 await page.screenshot({path:path.join(output,'configuration-en.png'),fullPage:true});console.log('Configuration, reason switch, save, publish and free banner guard: OK');
 await page.getByRole('button',{name:/^Absences/}).click();
 const search=page.getByRole('textbox',{name:'Search users',exact:true});await search.fill('Alex');await page.clock.fastForward(350);await page.waitForFunction(()=>document.querySelectorAll('[data-entry-id]').length===2);
 await search.fill('');await page.clock.fastForward(350);await page.waitForFunction(()=>document.querySelectorAll('[data-entry-id]').length===3);
 await page.getByRole('button',{name:'Currently absent',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('[data-entry-id]').length===2);
 await page.screenshot({path:path.join(output,'entries-en.png'),fullPage:true});
 await page.locator(`[data-entry-id="${entries[0].id}"]`).getByRole('button',{name:'Mark as returned',exact:true}).click();
 await page.getByRole('dialog').getByRole('button',{name:'Mark as returned',exact:true}).click();await page.getByRole('dialog').waitFor({state:'hidden'});assert.equal(entries[0].state,'returned');
 await page.getByRole('button',{name:'Live stats',exact:true}).click();await page.getByRole('heading',{name:'Currently away',exact:true}).waitFor();
 entries.push(make('d',uid));await page.clock.fastForward(15000);await page.locator(`[data-entry-id="${'d'.repeat(32)}"]`).waitFor();
 const previous=reads;await page.evaluate(()=>Object.defineProperty(document,'hidden',{configurable:true,value:true}));await page.clock.fastForward(30000);assert.equal(reads,previous);await page.evaluate(()=>Object.defineProperty(document,'hidden',{configurable:true,value:false}));
 await page.screenshot({path:path.join(output,'live-en.png'),fullPage:true});console.log('Search, active filter, return, live polling and hidden-tab pause: OK');
 await page.getByRole('button',{name:'Audit log',exact:true}).click();await page.getByRole('heading',{name:'Latest DM confirmations',exact:true}).waitFor();await page.getByRole('heading',{name:'Chat log and panel delivery',exact:true}).waitFor();await page.getByText('Log and panel delivered',{exact:false}).waitFor();await page.screenshot({path:path.join(output,'audit-en.png'),fullPage:true});
 premium=true;await page.goto(base+'?lang=en&premium=1');await page.getByRole('checkbox',{name:/^Chat log in panel channel/}).check();await page.getByRole('checkbox',{name:/^Ask for a reason/}).check();await page.getByLabel('Chat log preview',{exact:true}).waitFor();await page.getByText('Chat log enabled: member, reason and duration appear in this channel. Confirmation also sent by DM.',{exact:true}).waitFor();await page.getByRole('checkbox',{name:/^Show CloudTIX banner/}).uncheck();await page.getByRole('button',{name:'Save',exact:true}).click();await page.getByRole('status').filter({hasText:'Settings saved.'}).waitFor();assert.equal(await page.locator('img[src^="/support-footer.gif?v="]').count(),0);assert.equal(settings.show_banner,false);assert.equal(settings.log_in_chat,true);
 premium=false;await page.goto(base+'?lang=de');await page.getByRole('heading',{name:'Abmeldung',level:1}).waitFor();assert.equal(await page.locator('img[src^="/support-footer.gif?v="]').count(),1);assert.equal(await page.getByRole('checkbox',{name:/^Chat-Log im Panel-Kanal/}).isChecked(),false);assert.equal(await page.getByRole('checkbox',{name:/^Chat-Log im Panel-Kanal/}).isDisabled(),true);
 await page.setViewportSize({width:390,height:844});
 for(const [name,file] of [[/^Konfiguration$/,'configuration-mobile'],[/^Abmeldungen/,'entries-mobile'],[/^Audit-Log$/,'audit-mobile'],[/^Live-Stats$/,'live-mobile']]){
  await page.getByRole('button',{name}).click();await page.waitForTimeout(200);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'Mobile horizontal overflow');
  await page.screenshot({path:path.join(output,file+'.png'),fullPage:true});
 }
 premium=true;await page.goto(base+'?lang=de&premium=1');await page.getByRole('heading',{name:'Abmeldung',level:1}).waitFor();
 await page.getByLabel('Chat-Log-Vorschau',{exact:true}).waitFor();assert.equal(await page.getByRole('checkbox',{name:/^Chat-Log im Panel-Kanal/}).isChecked(),true);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'Premium preview mobile overflow');
 await page.screenshot({path:path.join(output,'premium-chat-mobile.png'),fullPage:true});
 await page.setViewportSize({width:1440,height:1050});await page.screenshot({path:path.join(output,'premium-chat-desktop.png'),fullPage:true});
 console.log('Premium chat log: guard, enable/save, public reason notice, delivery status, expiry and EN/DE mobile/desktop preview: OK');
 assert.deepEqual(errors,[]);console.log('Premium toggle, expired-Premium banner, EN/DE and all mobile tabs: OK');console.log('Screenshots: '+output);
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();server?.kill('SIGTERM')});
