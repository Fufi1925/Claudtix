/** Actual React panel in an isolated Next app with a fake API. No live Discord.
 * node tools/check_claudex_conversation.cjs [screenshot-directory]
 */
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),dashboard=path.join(root,'dashboard');
const fixture=fs.mkdtempSync(path.join(os.tmpdir(),'cloudtix-claudex-ui-')),output=process.argv[2]||path.join(fixture,'screenshots');
fs.mkdirSync(path.join(fixture,'app'));fs.mkdirSync(output,{recursive:true});
fs.symlinkSync(path.join(dashboard,'node_modules'),path.join(fixture,'node_modules'),'dir');
fs.symlinkSync(path.join(dashboard,'public'),path.join(fixture,'public'),'dir');
fs.writeFileSync(path.join(fixture,'package.json'),JSON.stringify({name:'cloudtix-claudex-preview',private:true}));
fs.writeFileSync(path.join(fixture,'next.config.js'),`module.exports={reactStrictMode:false,experimental:{externalDir:true},webpack(c){c.resolve.alias['@']=${JSON.stringify(dashboard)};return c;}}`);
fs.writeFileSync(path.join(fixture,'tsconfig.json'),JSON.stringify({compilerOptions:{jsx:'preserve',module:'esnext',moduleResolution:'bundler',esModuleInterop:true,resolveJsonModule:true,target:'ES2017',paths:{'@/*':[dashboard+'/*']}}}));
fs.writeFileSync(path.join(fixture,'tailwind.config.ts'),fs.readFileSync(path.join(dashboard,'tailwind.config.ts'),'utf8').replace(/"\.\/(pages|components|app)\//g,(_,dir)=>`"${dashboard}/${dir}/`));
fs.writeFileSync(path.join(fixture,'postcss.config.js'),`module.exports={plugins:{tailwindcss:{config:${JSON.stringify(path.join(fixture,'tailwind.config.ts'))}},[${JSON.stringify(path.join(dashboard,'postcss/desktop-motion.cjs'))}]:{},[${JSON.stringify(path.join(dashboard,'postcss/light-theme.cjs'))}]:{}}}`);
fs.writeFileSync(path.join(fixture,'app/layout.tsx'),`import './style.css';export default function Layout({children}){return <html><body>{children}</body></html>}`);
fs.writeFileSync(path.join(fixture,'app/style.css'),`@tailwind base;@tailwind components;@tailwind utilities;body{margin:0;background:#0c0c0f;color:white;font-family:Arial,sans-serif;background-image:radial-gradient(#ffffff0b 1px,transparent 1px);background-size:24px 24px;}main{padding:48px;max-width:1440px;margin:auto;}@media(max-width:600px){main{padding:22px 16px}}`);


const {execFileSync}=require('node:child_process');
const baseline=process.argv[3]||'bc1e4e4645e40a2ccc22d7100601090e2ea97f9d';
const old=execFileSync('git',['show',baseline+':dashboard/components/dashboard/claudex-panel.tsx'],{cwd:root,encoding:'utf8'});
fs.writeFileSync(path.join(fixture,'app/Before.tsx'),old.replace(/from (["'])\.\//g,'from $1@/components/dashboard/'));
fs.writeFileSync(path.join(fixture,'app/Content.tsx'),`'use client';import {ClaudexPanel} from '@/components/dashboard/claudex-panel';import {ClaudexPanel as Before} from './Before';import {LanguageProvider} from '@/lib/i18n/LanguageContext';export default function Content({before,language}:{before:boolean;language:'de'|'en'}){return <LanguageProvider initialLanguage={language}><main>{before?<Before guildId="900000000000000001"/>:<ClaudexPanel guildId="900000000000000001"/>}</main></LanguageProvider>}`);
fs.writeFileSync(path.join(fixture,'app/page.tsx'),`import Content from './Content';export default async function Page({searchParams}:{searchParams:Promise<Record<string,string>>}){const q=await searchParams;return <Content before={q.version==='before'} language={q.lang==='de'?'de':'en'}/>}`);
fs.appendFileSync(path.join(fixture,'next.config.js'),'\nmodule.exports.devIndicators=false;\n');
const gid='900000000000000001',channel='900000000000000003';
let config={enabled:true,channel_id:channel,commands_enabled:false,history_pairs:6,personality_mode:'neutral',personality:'',deletion_ack:true,response_length:'short',stopped_reason:'',conversation_version:2},legacy=false,premium=true;
const state=()=>({premium,config:legacy?Object.fromEntries(Object.entries(config).filter(([key])=>key!=='conversation_version')):config,channels:[{id:channel,name:'ki-chat-demo'}],usage:{monthly:{total:12000,used:275,reserved:0,remaining:11725},daily:{total:400,used:12,reserved:0,remaining:388}},sources:[],requests:[],provider_configured:true,module_enabled:true});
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
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error' && !m.text().includes('AbortError: signal is aborted'))errors.push(m.text());});
 await page.route('**/api/bot/**',async route=>{
  if(route.request().method()==='PATCH')config=route.request().postDataJSON().config;
  await route.fulfill({json:state()});
 });
 const manifest={baseline_commit:baseline,viewport:{width:1440,height:1050},language:'de',synthetic_api_fixtures:true,production_data_used:false,files:[]};
 for(const version of ['before','after']){
  await page.goto(`${base}/?lang=de&version=${version}`);
  await page.getByRole('heading',{name:'Ein Kanal. Gute Gespräche.'}).waitFor();
  await page.getByRole('combobox',{name:'Persönlichkeit',exact:true}).waitFor();
  await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(250);await page.evaluate(()=>window.scrollTo(0,0));
  const name=`claudex-pc-${version}.png`;await page.screenshot({path:path.join(output,name),fullPage:true});manifest.files.push(name);
 }
 const personality=page.getByRole('combobox',{name:'Persönlichkeit',exact:true});
 assert.equal(await personality.locator('option').count(),8);
 assert.equal(await page.getByRole('combobox',{name:'Antwortlänge',exact:true}).inputValue(),'short');
 await personality.selectOption('bavarian');await page.getByRole('button',{name:'Einstellungen speichern',exact:true}).click();await page.getByRole('status').filter({hasText:'Gespeichert.'}).waitFor();assert.equal(config.personality_mode,'bavarian');
 await page.reload();await page.getByRole('combobox',{name:'Persönlichkeit',exact:true}).waitFor();assert.equal(await page.getByRole('combobox',{name:'Persönlichkeit',exact:true}).inputValue(),'bavarian');
 await page.goto(`${base}/?lang=en&version=after`);await page.getByRole('combobox',{name:'Personality',exact:true}).selectOption('swiss');await page.getByRole('button',{name:'Save settings',exact:true}).click();await page.getByRole('status').filter({hasText:'Saved.'}).waitFor();assert.equal(config.personality_mode,'swiss');
 legacy=true;config.personality_mode='neutral';await page.goto(`${base}/?lang=en&version=after`);await page.getByRole('combobox',{name:'Personality',exact:true}).waitFor();assert.equal(await page.getByRole('combobox',{name:'Personality',exact:true}).locator('option').count(),2);await page.getByText('Update the main bot for new personalities, short default replies and automatic language matching.').waitFor();
 legacy=false;premium=false;await page.goto(`${base}/?lang=en&version=after`);await page.getByRole('heading',{name:'Premium required'}).waitFor();assert.equal(await page.locator('[inert]').count(),1);
 assert.deepEqual(errors,[]);Object.assign(manifest,{presets_saved_reloaded:true,english_saved:true,legacy_bot_compatible:true,premium_gate_preserved:true,browser_errors:errors});
 const crypto=require('node:crypto');manifest.before_component_sha256=crypto.createHash('sha256').update(old).digest('hex');manifest.after_component_sha256=crypto.createHash('sha256').update(fs.readFileSync(path.join(dashboard,'components/dashboard/claudex-panel.tsx'))).digest('hex');
 fs.writeFileSync(path.join(output,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');console.log(JSON.stringify(manifest));
})().catch(error=>{console.error(error);process.exitCode=1}).finally(async()=>{await browser?.close();server?.kill('SIGTERM')});
