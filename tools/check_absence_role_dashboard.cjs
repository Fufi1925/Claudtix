/** Actual React panel in an isolated Next app with a fake API. No live Discord.
 * node tools/check_absence_role_dashboard.cjs [screenshot-directory]
 */
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),dashboard=path.join(root,'dashboard');
const fixture=fs.mkdtempSync(path.join(os.tmpdir(),'cloudtix-absence-ui-')),output=process.argv[2]||path.join(fixture,'screenshots');
fs.mkdirSync(path.join(fixture,'app'));fs.mkdirSync(output,{recursive:true});
fs.symlinkSync(path.join(dashboard,'node_modules'),path.join(fixture,'node_modules'),'dir');
fs.symlinkSync(path.join(dashboard,'public'),path.join(fixture,'public'),'dir');
fs.writeFileSync(path.join(fixture,'package.json'),JSON.stringify({name:'cloudtix-absence-preview',private:true}));
fs.writeFileSync(path.join(fixture,'next.config.js'),`module.exports={reactStrictMode:false,experimental:{externalDir:true},webpack(c){c.resolve.alias['@']=${JSON.stringify(dashboard)};return c;}}`);
fs.writeFileSync(path.join(fixture,'tsconfig.json'),JSON.stringify({compilerOptions:{jsx:'preserve',module:'esnext',moduleResolution:'bundler',esModuleInterop:true,resolveJsonModule:true,target:'ES2017',paths:{'@/*':[dashboard+'/*']}}}));
fs.writeFileSync(path.join(fixture,'tailwind.config.ts'),fs.readFileSync(path.join(dashboard,'tailwind.config.ts'),'utf8').replace(/"\.\/(pages|components|app)\//g,(_,dir)=>`"${dashboard}/${dir}/`));
fs.writeFileSync(path.join(fixture,'postcss.config.js'),`module.exports={plugins:{tailwindcss:{config:${JSON.stringify(path.join(fixture,'tailwind.config.ts'))}},[${JSON.stringify(path.join(dashboard,'postcss/desktop-motion.cjs'))}]:{},[${JSON.stringify(path.join(dashboard,'postcss/light-theme.cjs'))}]:{}}}`);
fs.writeFileSync(path.join(fixture,'app/layout.tsx'),`import './style.css';export default function Layout({children}){return <html><body>{children}</body></html>}`);
fs.writeFileSync(path.join(fixture,'app/style.css'),`@tailwind base;@tailwind components;@tailwind utilities;body{margin:0;background:#0c0c0f;color:white;font-family:Arial,sans-serif;background-image:radial-gradient(#ffffff0b 1px,transparent 1px);background-size:24px 24px;}main{padding:48px;max-width:1440px;margin:auto;}@media(max-width:600px){main{padding:22px 16px}}`);
fs.writeFileSync(path.join(fixture,'app/page.tsx'),`'use client';import {AbsencesPanel} from '@/components/dashboard/absences-panel';import {LanguageProvider} from '@/lib/i18n/LanguageContext';export default function Page(){return <LanguageProvider><main><AbsencesPanel guildId="1558791919444697191" /></main></LanguageProvider>}`);

const {execFileSync}=require('node:child_process');
const baseline=process.argv[3]||'f7bee8539a80345ec320e2f3b52a09125f540a12';
for(const [name,target] of [['absences-panel.tsx','AbsencesBefore.tsx'],['shift-statistics.tsx','ShiftsBefore.tsx']]){
 const text=execFileSync('git',['show',baseline+':dashboard/components/dashboard/'+name],{cwd:root,encoding:'utf8'});
 fs.writeFileSync(path.join(fixture,'app',target),text.replace(/from (["'])\.\//g,'from $1@/components/dashboard/'));
}
fs.writeFileSync(path.join(fixture,'app/Content.tsx'),`'use client';import {AbsencesPanel} from '@/components/dashboard/absences-panel';import {ShiftStatistics} from '@/components/dashboard/shift-statistics';import {AbsencesPanel as BeforeAbsences} from './AbsencesBefore';import {ShiftStatistics as BeforeShifts} from './ShiftsBefore';import {LanguageProvider} from '@/lib/i18n/LanguageContext';export default function Content({before,shift,language}:{before:boolean;shift:boolean;language:'de'|'en'}){return <LanguageProvider initialLanguage={language}><main>{shift?(before?<BeforeShifts guildId="900000000000000001"/>:<ShiftStatistics guildId="900000000000000001"/>):(before?<BeforeAbsences guildId="900000000000000001"/>:<AbsencesPanel guildId="900000000000000001"/>)}</main></LanguageProvider>}`);
fs.writeFileSync(path.join(fixture,'app/page.tsx'),`import Content from './Content';export default async function Page({searchParams}:{searchParams:Promise<Record<string,string>>}){const q=await searchParams;return <Content before={q.version==='before'} shift={q.view==='shift'} language={q.lang==='de'?'de':'en'}/>}`);
fs.appendFileSync(path.join(fixture,'next.config.js'),'\nmodule.exports.devIndicators=false;\n');
const gid='900000000000000001',uid='900000000000000002',channel='900000000000000003';
const now=Date.parse('2026-11-06T10:00:00Z')/1000;
let legacy=false;
let settings={enabled:true,channel_id:channel,ask_reason:true,ask_duration:true,log_in_chat:false,show_banner:true,panel_title:'',panel_text:'',sync_shifts:false,absent_role_id:null};
const shift={id:1,started_at:now-3600,ended_at:null,active_seconds:2400,pause_seconds:1200,elapsed_seconds:3600,status:'paused',absence_id:'synthetic-absence',paused_at:now-1200,current_pause_seconds:1200};
const week={start:'2026-11-02',end:'2026-11-09',started_at:now-4*86400,ends_at:now+3*86400,archived:false,closed_at:null,active_seconds:2400,pause_seconds:1200,completed_count:0,session_count:1,days:Array.from({length:7},(_,i)=>({date:'2026-11-'+String(2+i).padStart(2,'0'),active_seconds:i===4?2400:0,pause_seconds:i===4?1200:0}))};
const shiftData={user_id:uid,name:'Alex Beispiel',guild:{id:gid,name:'Demo-Team'},as_of:now,timezone:'Europe/Berlin',can_manage:false,can_start:true,module_enabled:true,total_active_seconds:2400,total_pause_seconds:1200,completed_count:0,current:shift,week,archives:[],history:[shift],page:0,history_count:1};
const absenceData=()=>({settings,roles:[{id:'900000000000000009',name:'Abwesend · Demo'},{id:'900000000000000008',name:'Urlaub · Demo'}],role_status:{pending:0,errors:[]},chat_log_customizable:false,chat_log_effective:false,banner_customizable:false,banner_effective:true,channels:[{id:channel,name:'abmeldungen-demo'}],guild_name:'Demo-Team',language:'de',entries:[],entries_total:0,active:[],stats:{total:0,users:0,active:0,started_7d:0,returned:0,expired:0},users:[],audit:[],audit_total:0,delivery:[],chat_delivery:[],panel:{channel_id:channel,message_id:'900000000000000004',status:'ready'},members:{},server_time:now});
let browser,server;
(async()=>{
 const net=require('node:net'),socket=net.createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));const port=socket.address().port;await new Promise(r=>socket.close(r));
 server=spawn(process.execPath,[path.join(dashboard,'node_modules/next/dist/bin/next'),'dev',fixture,'--webpack','-H','127.0.0.1','-p',String(port)],{cwd:fixture,env:{...process.env,NEXT_TELEMETRY_DISABLED:'1'},stdio:['ignore','pipe','pipe']});
 let log='';server.stdout.on('data',x=>log+=x);server.stderr.on('data',x=>log+=x);
 const base=`http://127.0.0.1:${port}`;let ready=false;
 for(let i=0;i<90;i++){try{if((await fetch(base,{signal:AbortSignal.timeout(1500)})).ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,500))}
 if(!ready)throw Error('Preview startup failed: '+log.slice(-3500));
 browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1050}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date(now*1000)});
 await page.route('https://cdn.discordapp.com/**',route=>route.fulfill({contentType:'image/png',body:fs.readFileSync(path.join(dashboard,'public/emojis/cloudtix/partnership/partner_check.png'))}));
 await page.route('**/api/bot/**',async route=>{
  const req=route.request(),url=new URL(req.url());let answer;
  if(url.pathname.includes('/compose/emojis'))answer={emojis:[]};
  else if(url.pathname.includes('/shift-tools/'))answer=shiftData;
  else if(url.pathname.includes('/operations/'))answer={actor_id:uid,can_manage:false,roles:[],channels:[],bookings:[],shift_slot:[],swap:[],handover:[],goals:[],absence:[],probation:[],progress:[],packages:[],cases:[],names:{}};
  else if(req.method()==='PUT'){if(legacy)assert.equal('absent_role_id' in req.postDataJSON(),false);settings=req.postDataJSON();answer={settings,banner_customizable:false,chat_log_customizable:false,banner_effective:true,chat_log_effective:false}}
  else answer=absenceData();
  if(legacy&&answer.settings){answer={...answer,settings:{...answer.settings}};delete answer.settings.absent_role_id;}
  await route.fulfill({json:answer});
 });
 const manifest={baseline_commit:baseline,viewport:{width:1440,height:1050},language:'de',synthetic_api_fixtures:true,production_data_used:false,files:[]};
 for(const version of ['before','after']){
  await page.goto(`${base}/?lang=de&view=absence&version=${version}`);
  await page.getByRole('heading',{name:'Abmeldung',exact:true}).waitFor();
  await page.getByRole('button',{name:'Speichern',exact:true}).waitFor();
  await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(250);await page.evaluate(()=>window.scrollTo(0,0));
  const name=`absence-role-pc-${version}.png`;await page.screenshot({path:path.join(output,name),fullPage:true});manifest.files.push(name);
 }
 const role=page.getByRole('combobox',{name:'Abwesenheitsrolle · Kostenlos',exact:true});await role.waitFor();assert.equal(await role.isDisabled(),false);
 await role.click();await page.getByRole('option',{name:'Abwesend · Demo',exact:true}).click();
 await page.getByRole('button',{name:'Speichern',exact:true}).click();await page.getByRole('status').filter({hasText:'Einstellungen gespeichert.'}).waitFor();assert.equal(settings.absent_role_id,'900000000000000009');await page.getByText('• Abwesenheitsrolle bis zur Rückkehr',{exact:false}).waitFor();
 await page.reload();await page.getByRole('combobox',{name:'Abwesenheitsrolle · Kostenlos',exact:true}).waitFor();await page.getByRole('combobox',{name:'Abwesenheitsrolle · Kostenlos',exact:true}).getByText('Abwesend · Demo',{exact:true}).waitFor();
 await page.goto(`${base}/?lang=en&view=absence&version=after`);const en=page.getByRole('combobox',{name:'Absence role · Free',exact:true});await en.click();await page.getByRole('option',{name:'Do not assign a role',exact:true}).click();await page.getByRole('button',{name:'Save',exact:true}).click();await page.getByRole('status').filter({hasText:'Settings saved.'}).waitFor();assert.equal(settings.absent_role_id,null);
 legacy=true;await page.reload();const unavailable=page.getByRole('combobox',{name:'Absence role · Free',exact:true});await unavailable.waitFor();assert.equal(await unavailable.isDisabled(),true);
 await page.getByRole('textbox',{name:'Panel title',exact:true}).fill('Compatible role fixture');await page.getByRole('button',{name:'Save',exact:true}).click();await page.getByRole('status').filter({hasText:'Settings saved.'}).waitFor();
 assert.deepEqual(errors,[]);Object.assign(manifest,{role_free_saved_and_reloaded:true,role_english_disabled:true,legacy_bot_compatible:true,browser_errors:errors});
 const crypto=require('node:crypto');for(const [version,bytes] of [['before',execFileSync('git',['show',baseline+':dashboard/components/dashboard/absences-panel.tsx'],{cwd:root})],['after',fs.readFileSync(path.join(dashboard,'components/dashboard/absences-panel.tsx'))]])manifest[version+'_component_sha256']=crypto.createHash('sha256').update(bytes).digest('hex');
 fs.writeFileSync(path.join(output,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');console.log(JSON.stringify(manifest));
})().catch(error=>{console.error(error);process.exitCode=1}).finally(async()=>{await browser?.close();server?.kill('SIGTERM')});
