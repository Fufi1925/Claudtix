/** Real absence UI, local Chromium and synthetic API responses; no Discord writes. */
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http'),assert=require('node:assert/strict');
function tool(name){try{return require(name)}catch(error){if(!process.env.CLOUDTIX_BROWSER_TOOLS)throw error;return require(require.resolve(name,{paths:[process.env.CLOUDTIX_BROWSER_TOOLS]}))}}
const root=path.resolve(__dirname,'../dashboard'),work=fs.mkdtempSync(path.join(os.tmpdir(),'cloudtix-absence-ui-'));
const runtime=path.join(work,'runtime.tsx');
fs.writeFileSync(runtime,`export function useLanguage(){return {language:'de'}}
let fail=true;(window as any).recover=()=>{fail=false};
const settings={enabled:true,channel_id:null,ask_reason:true,ask_duration:true,log_in_chat:false,show_banner:true,panel_title:'',panel_text:''};
export const api={getAbsences:async()=>{if(fail)throw new Error('Manage Server permission is required.');return {settings,channels:[],members:{},entries:[],active:[],users:[],audit:[],delivery:[],entries_total:0,audit_total:0,stats:{total:0,users:0,active:0,started_7d:0,returned:0,expired:0},panel:null,banner_customizable:false,banner_effective:true,chat_log_customizable:false}}};`);
fs.writeFileSync(path.join(work,'entry.tsx'),`import React from 'react';import {createRoot} from 'react-dom/client';import {AbsencesPanel} from ${JSON.stringify(path.join(root,'components/dashboard/absences-panel.tsx'))};createRoot(document.getElementById('root')!).render(<AbsencesPanel guildId="1558791919444697191"/>);`);
const server=http.createServer((req,res)=>{if(['/app.js','/app.css'].includes(req.url)){res.setHeader('content-type',req.url.endsWith('css')?'text/css':'application/javascript');res.end(fs.readFileSync(work+req.url))}else{res.setHeader('content-type','text/html');res.end('<html><head><link rel="stylesheet" href="/app.css"></head><body><div id="root"></div><script src="/app.js"></script></body></html>')}});
(async()=>{
 let browser;
 try{
  await tool('esbuild').build({entryPoints:[work+'/entry.tsx'],outfile:work+'/app.js',bundle:true,jsx:'automatic',loader:{'.css':'css'},nodePaths:[root+'/node_modules'],alias:{'@':root},define:{'process.env':'{}','process.env.NODE_ENV':'"production"'},plugins:[{name:'fixture',setup(build){build.onResolve({filter:/^(@\/lib\/api|@\/lib\/i18n\/LanguageContext)$/},()=>({path:runtime}));}}]});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  browser=await tool('playwright').chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];page.on('pageerror',error=>errors.push(String(error)));
  await page.clock.install();await page.goto('http://127.0.0.1:'+server.address().port);
  const alert=page.getByRole('alert');await alert.waitFor();assert.match(await alert.innerText(),/Dein angemeldetes Konto benötigt Zugriff/);
  assert.equal(await page.getByRole('switch').isDisabled(),true);
  await page.evaluate(()=>window.recover());await page.clock.runFor(15500);
  await page.getByRole('heading',{name:'Panel einrichten',exact:true}).waitFor();assert.equal(await alert.count(),0);
  assert.equal(await page.getByRole('switch').isDisabled(),false);
  assert.ok(await page.getByText('Administrator schließt alle benötigten Kanalrechte des Bots ein.',{exact:true}).isVisible());
  for(const name of ['Abmeldungen','Audit-Log','Live-Stats'])await page.getByRole('button',{name,exact:true}).click();
  assert.deepEqual(errors,[]);console.log(JSON.stringify({mobile_permission_copy_names_account:true,administrator_hint:true,polling_recovery_clears_old_error:true,tabs_render:true,browser_errors:0}));
 }finally{if(browser)await browser.close();if(server.listening)await new Promise(resolve=>server.close(resolve));fs.rmSync(work,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exitCode=1});
