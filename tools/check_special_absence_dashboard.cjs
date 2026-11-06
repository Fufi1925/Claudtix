/** Functional special-absence browser checks. Synthetic API, no screenshots or HTML exports.
 * node tools/check_special_absence_dashboard.cjs [checks-directory]
 */
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),dashboard=path.join(root,'dashboard');
const fixture=fs.mkdtempSync(path.join(os.tmpdir(),'cloudtix-special-absence-ui-')),output=process.argv[2]||path.join(fixture,'checks');
fs.mkdirSync(path.join(fixture,'app'));fs.mkdirSync(output,{recursive:true});
fs.symlinkSync(path.join(dashboard,'node_modules'),path.join(fixture,'node_modules'),'dir');
fs.symlinkSync(path.join(dashboard,'public'),path.join(fixture,'public'),'dir');
fs.writeFileSync(path.join(fixture,'package.json'),JSON.stringify({name:'cloudtix-special-absence-check',private:true}));
fs.writeFileSync(path.join(fixture,'next.config.js'),`module.exports={reactStrictMode:false,experimental:{externalDir:true},webpack(c){c.resolve.alias['@']=${JSON.stringify(dashboard)};return c;}}`);
fs.writeFileSync(path.join(fixture,'tsconfig.json'),JSON.stringify({compilerOptions:{jsx:'preserve',module:'esnext',moduleResolution:'bundler',esModuleInterop:true,resolveJsonModule:true,target:'ES2017',paths:{'@/*':[dashboard+'/*']}}}));
fs.writeFileSync(path.join(fixture,'tailwind.config.ts'),fs.readFileSync(path.join(dashboard,'tailwind.config.ts'),'utf8').replace(/"\.\/(pages|components|app)\//g,(_,dir)=>`"${dashboard}/${dir}/`));
fs.writeFileSync(path.join(fixture,'postcss.config.js'),`module.exports={plugins:{tailwindcss:{config:${JSON.stringify(path.join(fixture,'tailwind.config.ts'))}},[${JSON.stringify(path.join(dashboard,'postcss/desktop-motion.cjs'))}]:{},[${JSON.stringify(path.join(dashboard,'postcss/light-theme.cjs'))}]:{}}}`);
fs.writeFileSync(path.join(fixture,'app/layout.tsx'),`import './style.css';export default function Layout({children}){return <html><body>{children}</body></html>}`);
fs.writeFileSync(path.join(fixture,'app/style.css'),`@tailwind base;@tailwind components;@tailwind utilities;body{margin:0;background:#0c0c0f;color:white;font-family:Arial,sans-serif;background-image:radial-gradient(#ffffff0b 1px,transparent 1px);background-size:24px 24px;}main{padding:48px;max-width:1440px;margin:auto;}@media(max-width:600px){main{padding:22px 16px}}`);



fs.writeFileSync(path.join(fixture,'app/Content.tsx'),`'use client';import {AbsenceSpecialPanel} from '@/components/dashboard/absence-special-panel';import {AbsencesPanel} from '@/components/dashboard/absences-panel';import {LanguageProvider} from '@/lib/i18n/LanguageContext';export default function Content({main,language}:{main:boolean;language:'de'|'en'}){return <LanguageProvider initialLanguage={language}><main>{main?<AbsencesPanel guildId="900000000000000001"/>:<AbsenceSpecialPanel guildId="900000000000000001"/>}</main></LanguageProvider>}`);
fs.writeFileSync(path.join(fixture,'app/page.tsx'),`import Content from './Content';export default async function Page({searchParams}:{searchParams:Promise<Record<string,string>>}){const q=await searchParams;return <Content main={q.mode==='main'} language={q.lang==='de'?'de':'en'}/>}`);
fs.appendFileSync(path.join(fixture,'next.config.js'),'\nmodule.exports.devIndicators=false;\n');
const gid='900000000000000001',channel='900000000000000003',approval='900000000000000004';
let legacy=false,config={enabled:false,threshold_days:3,channel_id:null,reviewer_role_ids:[],allow_self_approval:false,require_rejection_reason:false,request_title:'',request_text:''};
const data=()=>({settings:config,requests:[],pending_count:0,normal_channel_id:channel,guild_name:'Synthetic team',channels:[{id:approval,name:'freigaben-demo'}],roles:Array.from({length:6},(_,i)=>({id:'90000000000000001'+i,name:'Team '+(i+1)}))});
const normal=()=>({settings:{enabled:true,channel_id:channel,ask_reason:true,ask_duration:true,log_in_chat:false,show_banner:true,panel_title:'',panel_text:'',sync_shifts:false,absent_role_id:null},special_supported:legacy?undefined:true,special_settings:legacy?undefined:config,roles:[],role_status:{pending:0,errors:[]},chat_log_customizable:false,banner_customizable:false,banner_effective:true,chat_log_effective:false,channels:[{id:channel,name:'abmeldungen-demo'}],entries:[],entries_total:0,active:[],stats:{total:0,users:0,active:0,started_7d:0,returned:0,expired:0},users:[],audit:[],audit_total:0,delivery:[],chat_delivery:[],panel:null,members:{},server_time:1793960000});
let browser,server;
(async()=>{
 const net=require('node:net'),socket=net.createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));const port=socket.address().port;await new Promise(r=>socket.close(r));
 server=spawn(process.execPath,[path.join(dashboard,'node_modules/next/dist/bin/next'),'dev',fixture,'--webpack','-H','127.0.0.1','-p',String(port)],{cwd:fixture,env:{...process.env,NEXT_TELEMETRY_DISABLED:'1'},stdio:['ignore','pipe','pipe']});
 let log='';server.stdout.on('data',x=>log+=x);server.stderr.on('data',x=>log+=x);
 const base=`http://127.0.0.1:${port}`;let ready=false;
 for(let i=0;i<90;i++){try{if((await fetch(base,{signal:AbortSignal.timeout(1500)})).ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,500))}
 if(!ready)throw Error('Browser fixture failed: '+log.slice(-3000));
 browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1050}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('AbortError: signal is aborted'))errors.push(m.text());});
 await page.route('**/api/bot/**',async route=>{
  const req=route.request();let answer;
  if(new URL(req.url()).pathname.endsWith('/special')){
   if(req.method()==='PUT')config=req.postDataJSON();answer=data();
  }else answer=normal();
  await route.fulfill({json:answer});
 });
 await page.goto(base+'/?lang=de');await page.getByRole('heading',{name:'Sonderabmeldungen',exact:true}).waitFor();
 const enabled=page.getByRole('checkbox',{name:/^Sonderabmeldungen aktivieren/});await enabled.check();
 await page.getByRole('combobox',{name:'Freigabekanal',exact:true}).click();await page.getByRole('option',{name:'# freigaben-demo',exact:true}).click();
 await page.getByRole('combobox',{name:'Freigaberollen · höchstens 5',exact:true}).click();
 for(let i=1;i<=5;i++)await page.getByRole('option',{name:'Team '+i,exact:true}).click();
 await page.getByRole('option',{name:'Team 6',exact:true}).click();await page.getByRole('alert').filter({hasText:'höchstens fünf Rollen'}).waitFor();
 await page.keyboard.press('Escape');
 await page.getByRole('spinbutton',{name:'Freigabe erforderlich ab Tagen',exact:true}).fill('4');
 await page.getByRole('checkbox',{name:/^Ablehnungsgrund erforderlich/}).check();
 await page.getByRole('textbox',{name:'Titel der Anfrage · optional',exact:true}).fill('Sonderanfrage · Demo');
 await page.getByRole('button',{name:'Speichern',exact:true}).click();await page.getByRole('status').filter({hasText:'Sonderabmeldungen gespeichert.'}).waitFor();
 assert.equal(config.enabled,true);assert.equal(config.threshold_days,4);assert.equal(config.reviewer_role_ids.length,5);assert.equal(config.require_rejection_reason,true);
 await page.reload();await page.getByRole('heading',{name:'Sonderabmeldungen',exact:true}).waitFor();await page.getByRole('checkbox',{name:/^Sonderabmeldungen aktivieren/}).waitFor();assert.equal(await page.getByRole('checkbox',{name:/^Sonderabmeldungen aktivieren/}).isChecked(),true);
 await page.goto(base+'/?lang=de&mode=main');const link=page.getByRole('link',{name:'Sonderabmeldungen einstellen',exact:true});await link.waitFor();assert.equal(await link.getAttribute('href'),`/dashboard/guild/${gid}/absences/special`);assert.equal(await page.getByRole('checkbox',{name:/^Dauer abfragen/}).isDisabled(),true);
 legacy=true;await page.reload();await page.getByText('Aktualisiere den Main-Bot für Sonderabmeldungen.',{exact:true}).waitFor();assert.equal(await page.getByRole('link',{name:'Sonderabmeldungen einstellen',exact:true}).count(),0);
 legacy=false;await page.goto(base+'/?lang=en');await page.getByRole('checkbox',{name:/^Enable special absences/}).uncheck();await page.getByRole('button',{name:'Save',exact:true}).click();await page.getByRole('status').filter({hasText:'Special absences saved.'}).waitFor();assert.equal(config.enabled,false);
 assert.deepEqual(errors,[]);
 const proof={synthetic_api:true,live_session:false,screenshots_created:false,html_exports_created:false,free_enabled_saved_reloaded:true,five_roles_limit:true,threshold_saved:true,main_link_correct:true,duration_locked:true,legacy_bot_hint:true,english_saved:true,browser_errors:errors};
 fs.writeFileSync(path.join(output,'browser-proof.json'),JSON.stringify(proof,null,2)+'\n');console.log(JSON.stringify(proof));
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();server?.kill('SIGTERM')});
