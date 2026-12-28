/** Real panel with synthetic APIs only. No screenshots, HTML exports or real bot tokens. */
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {chromium}=require('playwright'),root=path.resolve(__dirname,'..'),dashboard=path.join(root,'dashboard');
const fixture=fs.mkdtempSync(path.join(os.tmpdir(),'cloudtix-music-bots-ui-')),output=process.argv[2]||path.join(fixture,'proof.json');
fs.mkdirSync(path.join(fixture,'app/dashboard/admin'),{recursive:true});for(const name of ['node_modules','public'])fs.symlinkSync(path.join(dashboard,name),path.join(fixture,name),'dir');
fs.writeFileSync(path.join(fixture,'package.json'),JSON.stringify({name:'cloudtix-music-bots-check',private:true}));
fs.writeFileSync(path.join(fixture,'next.config.js'),`module.exports={devIndicators:false,reactStrictMode:true,experimental:{externalDir:true},webpack(c){c.resolve.alias['@']=${JSON.stringify(dashboard)};return c;}}`);
fs.writeFileSync(path.join(fixture,'tsconfig.json'),JSON.stringify({compilerOptions:{jsx:'preserve',module:'esnext',moduleResolution:'bundler',esModuleInterop:true,resolveJsonModule:true,target:'ES2017',paths:{'@/*':[dashboard+'/*']}}}));
fs.writeFileSync(path.join(fixture,'tailwind.config.ts'),fs.readFileSync(path.join(dashboard,'tailwind.config.ts'),'utf8').replace(/"\.\/(pages|components|app)\//g,(_,dir)=>`"${dashboard}/${dir}/`));
fs.writeFileSync(path.join(fixture,'postcss.config.js'),`module.exports={plugins:{tailwindcss:{config:${JSON.stringify(path.join(fixture,'tailwind.config.ts'))}},[${JSON.stringify(path.join(dashboard,'postcss/desktop-motion.cjs'))}]:{},[${JSON.stringify(path.join(dashboard,'postcss/light-theme.cjs'))}]:{}}}`);
fs.writeFileSync(path.join(fixture,'app/layout.tsx'),`import './style.css';export default function Layout({children}){return <html><body>{children}</body></html>}`);
fs.writeFileSync(path.join(fixture,'app/style.css'),`@tailwind base;@tailwind components;@tailwind utilities;body{margin:0;background:#0c0c0c;color:#eee;font-family:Arial,sans-serif;}main{max-width:1200px;padding:36px;margin:auto;}button{cursor:pointer}input,button{font:inherit}`);
fs.writeFileSync(path.join(fixture,'app/dashboard/admin/page.tsx'),`'use client';import {useEffect} from 'react';import {MusicBotsPanel} from '@/components/dashboard/music-bots-panel';import '@/components/dashboard/admin-workspace.css';import {LanguageProvider,useLanguage} from '@/lib/i18n/LanguageContext';function Content(){const {setLanguage}=useLanguage();useEffect(()=>{window.musicLanguage=setLanguage},[setLanguage]);return <div className="adm"><main><MusicBotsPanel/></main></div>}export default function Page(){return <LanguageProvider initialLanguage="de"><Content/></LanguageProvider>}`);
let browser,server,log='';
(async()=>{
 const net=require('node:net'),socket=net.createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));const port=socket.address().port;await new Promise(r=>socket.close(r));
 server=spawn(process.execPath,[path.join(dashboard,'node_modules/next/dist/bin/next'),'dev',fixture,'--webpack','-H','127.0.0.1','-p',String(port)],{cwd:fixture,env:{...process.env,NEXT_TELEMETRY_DISABLED:'1'},stdio:['ignore','pipe','pipe']});server.stdout.on('data',x=>log+=x);server.stderr.on('data',x=>log+=x);
 const base=`http://127.0.0.1:${port}`;let ready=false;for(let i=0;i<100;i++){try{if((await fetch(base+'/dashboard/admin',{signal:AbortSignal.timeout(1500)})).ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,500))}if(!ready)throw Error(log.slice(-2000));
 browser=await chromium.launch({headless:true,...(fs.existsSync('/usr/bin/chromium')?{executablePath:'/usr/bin/chromium'}:{}),args:['--no-sandbox']});const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[],requests=[];
 page.on('pageerror',e=>errors.push(e.message));
 const app='900000000000000003',secret='SYNTHETIC_MUSIC_TOKEN_FOR_UI_TEST_ONLY_1234567890';
 let entries=[],failAdd=false,failRead=false,managerReady=true,hosting=true,releaseAdd;
 const entry=(id=app)=>({application_id:id,bot_name:'Fixture Music '+id.slice(-1),enabled:true,prefix:'?',invite_url:`https://discord.com/oauth2/authorize?client_id=${id}&scope=bot&permissions=3148800`,status:'starting',guild_count:0,players:0});
 let pendingAdd=new Promise(r=>releaseAdd=r);
 await page.route('**/api/bot/admin/music-bots**',async route=>{
  const req=route.request(),method=req.method(),url=new URL(req.url());requests.push({method,path:url.pathname,body:req.postData()});
  if(method==='GET'){if(failRead)return route.fulfill({status:404,json:{detail:'Not Found'}});return route.fulfill({json:{entries,limit:10,prefix:'?',manager_ready:managerReady,hosting:{hosting_configured:hosting}}})}
  if(method==='POST'){await pendingAdd;if(failAdd)return route.fulfill({status:400,json:{detail:'invalid_token'}});const row=entry();entries.push(row);return route.fulfill({json:row})}
  const id=url.pathname.split('/').pop();
  if(method==='PATCH'){const enabled=JSON.parse(req.postData()).enabled;entries=entries.map(row=>row.application_id===id?{...row,enabled,status:enabled?'starting':'disabled'}:row);return route.fulfill({json:{ok:true}})}
  if(method==='DELETE'){entries=entries.filter(row=>row.application_id!==id);return route.fulfill({json:{ok:true}})}
 });
 await page.goto(base+'/dashboard/admin');await page.getByText('Noch kein zusätzlicher Musikbot hinterlegt.',{exact:true}).waitFor();
 const input=page.getByLabel('Neuer Bot-Token',{exact:true});assert.equal(await input.getAttribute('type'),'password');
 await input.fill(secret);await page.getByRole('button',{name:'Hinzufügen',exact:true}).click();assert.equal(await input.inputValue(),'');assert.equal(await page.getByRole('button',{name:'Hinzufügen',exact:true}).isDisabled(),true);assert.equal(requests.filter(r=>r.method==='POST').length,1);releaseAdd();
 await page.getByRole('heading',{name:'Fixture Music 3',exact:true}).waitFor();assert.equal(JSON.parse(requests.find(r=>r.method==='POST').body).token,secret);
 const invite=page.getByRole('link',{name:'Bot einladen',exact:true});assert.equal(new URL(await invite.getAttribute('href')).searchParams.get('client_id'),app);
 const toggle=page.getByRole('switch',{name:'Fixture Music 3 aktivieren',exact:true});await toggle.click();await page.getByText('Deaktiviert',{exact:true}).waitFor();assert.equal(JSON.parse(requests.find(r=>r.method==='PATCH').body).enabled,false);
 await page.getByRole('button',{name:'Fixture Music 3 entfernen',exact:true}).click();await page.getByRole('button',{name:'Abbrechen',exact:true}).click();assert.equal(requests.filter(r=>r.method==='DELETE').length,0);
 await page.getByRole('button',{name:'Fixture Music 3 entfernen',exact:true}).click();await page.getByRole('button',{name:'Musikbot entfernen',exact:true}).click();await page.getByText('Noch kein zusätzlicher Musikbot hinterlegt.',{exact:true}).waitFor();assert.equal(requests.filter(r=>r.method==='DELETE').length,1);
 failAdd=true;await input.fill(secret);await page.getByRole('button',{name:'Hinzufügen',exact:true}).click();await page.getByRole('alert').filter({hasText:'Der Token ist ungültig'}).waitFor();assert.equal(await input.inputValue(),'');assert(!((await page.locator('body').innerText()).includes(secret)));
 assert.equal(await page.evaluate(value=>JSON.stringify({...localStorage,...sessionStorage}).includes(value),secret),false);
 entries=Array.from({length:10},(_,i)=>entry(String(910000000000000000n+BigInt(i))));await page.getByRole('button',{name:'Musikbots aktualisieren',exact:true}).click();await page.getByText('10 / 10',{exact:true}).waitFor();assert.equal(await input.isDisabled(),true);assert.equal(await page.getByRole('button',{name:'Hinzufügen',exact:true}).isDisabled(),true);
 entries=[];failRead=true;await page.getByRole('button',{name:'Musikbots aktualisieren',exact:true}).click();await page.getByRole('alert').filter({hasText:'Aktualisiere den Hauptbot'}).waitFor();assert.equal(await input.isDisabled(),true);
 failRead=false;managerReady=false;await page.getByRole('button',{name:'Musikbots aktualisieren',exact:true}).click();await page.getByRole('status').filter({hasText:'Aktualisiere den Hauptbot'}).waitFor();assert.equal(await input.isDisabled(),true);
 managerReady=true;hosting=false;await page.getByRole('button',{name:'Musikbots aktualisieren',exact:true}).click();await page.getByRole('alert').filter({hasText:'Token-Verschlüsselung'}).waitFor();assert.equal(await input.isDisabled(),true);
 hosting=true;entries=[{...entry(),status:'error',error_code:'message_content_missing',retry_at:1800000000}];await page.getByRole('button',{name:'Musikbots aktualisieren',exact:true}).click();await page.getByRole('alert').filter({hasText:'Message Content Intent'}).waitFor();
 await page.evaluate(()=>window.musicLanguage('en'));await page.getByRole('heading',{name:'Additional music bots',exact:true}).waitFor();await page.getByRole('alert').filter({hasText:'Enable Message Content Intent'}).waitFor();assert.equal(await page.getByRole('switch').count(),1);
 await page.setViewportSize({width:390,height:844});assert.equal(await page.locator('main').evaluate(el=>el.scrollWidth<=el.clientWidth),true);assert.deepEqual(errors,[]);
 const proof={synthetic_api_only:true,no_live_bot_tokens:true,empty_state:true,masked_write_only_token:true,token_input_cleared_before_request:true,single_submit_lock:true,invite_link:true,animated_enable_switch:true,delete_cancel_and_confirm:true,invalid_token_help:true,no_token_in_dom_or_browser_storage:true,ten_slot_cap:true,missing_backend_restart_help:true,encryption_configuration_help:true,intent_failure_help:true,german_and_english:true,narrow_overflow:false,unexpected_browser_errors:errors,screenshots_created:false,html_exports_created:false};
 fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(proof,null,2)+'\n');console.log(JSON.stringify(proof));
})().catch(e=>{console.error(e);console.error(log.slice(-2200));process.exitCode=1}).finally(async()=>{await browser?.close();server?.kill('SIGTERM')});
