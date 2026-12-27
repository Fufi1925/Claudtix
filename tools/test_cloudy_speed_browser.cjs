/** Actual provider/menu/preferences UI in local Chromium; synthetic accounts only. */
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http'),assert=require('node:assert/strict');
function tool(name){try{return require(name)}catch(error){if(!process.env.CLOUDTIX_BROWSER_TOOLS)throw error;return require(require.resolve(name,{paths:[process.env.CLOUDTIX_BROWSER_TOOLS]}))}}
const root=path.resolve(__dirname,'../dashboard'),work=fs.mkdtempSync(path.join(os.tmpdir(),'cloudtix-speed-ui-'));
const runtime=path.join(work,'runtime.tsx');
fs.writeFileSync(runtime,`import React from 'react';
let user='111111111111111111';const listeners=new Set<()=>void>();
export function useSession(){const id=React.useSyncExternalStore(fn=>{listeners.add(fn);return()=>{listeners.delete(fn)}},()=>user);return {data:{user:{id}},status:'authenticated'}}
export function changeUser(id:string){user=id;listeners.forEach(fn=>fn())}
export function usePathname(){return '/konto'};export function useRouter(){return {push(){}}};export function useLanguage(){return {language:'en'}}
const defaults={enabled:true,movement_ms:225,intro_version:1,accessories:{hat:'none',outfit:'none',bow:false,glasses:false},intro_step:null,intro_page:null};
export const api={getCloudy:async(id:string)=>JSON.parse(localStorage.getItem('fixture.'+id)||JSON.stringify(defaults)),saveCloudy:async(id:string,patch:any)=>{const next={...await api.getCloudy(id),...patch};localStorage.setItem('fixture.'+id,JSON.stringify(next));(window as any).saved={id,value:next.movement_ms};return next}};`);
const entry=path.join(work,'entry.tsx');
fs.writeFileSync(entry,`import React from 'react';import {createRoot} from 'react-dom/client';
import {CloudyProvider,useCloudy} from ${JSON.stringify(path.join(root,'components/cloudy/cloudy-provider.tsx'))};
import {CloudyMotionSettings} from ${JSON.stringify(path.join(root,'components/cloudy/cloudy-motion-settings.tsx'))};
import {CloudyMenu} from ${JSON.stringify(path.join(root,'components/cloudy/cloudy-menu.tsx'))};
import {cloudyMovementDuration} from ${JSON.stringify(path.join(root,'lib/cloudy.ts'))};import {changeUser} from './runtime';
function App(){const [open,setOpen]=React.useState(false);const cloudy=useCloudy();return <><button onClick={()=>setOpen(true)}>Open Cloudy</button><button onClick={()=>changeUser('111111111111111111')}>Account A</button><button onClick={()=>changeUser('222222222222222222')}>Account B</button><output id="duration">{cloudyMovementDuration(900,cloudy.movementMs)}</output><main id="account"><CloudyMotionSettings/></main>{open&&<CloudyMenu text="Cloudy" storm={false} onClose={()=>setOpen(false)} onChat={()=>{}} onHelp={()=>{}} onTrick={()=>{}} onHide={()=>{}}/>}</>}
createRoot(document.getElementById('root')!).render(<CloudyProvider><App/></CloudyProvider>);`);
const server=http.createServer((req,res)=>{if(['/app.js','/app.css'].includes(req.url)){res.setHeader('content-type',req.url.endsWith('css')?'text/css':'application/javascript');res.end(fs.readFileSync(work+req.url))}else{res.setHeader('content-type','text/html');res.end('<html><head><link rel="stylesheet" href="/app.css"></head><body style="background:#151515;color:white"><div id="root"></div><script src="/app.js"></script></body></html>')}});
(async()=>{
 await tool('esbuild').build({entryPoints:[entry],outfile:work+'/app.js',bundle:true,jsx:'automatic',loader:{'.css':'css'},nodePaths:[root+'/node_modules'],alias:{'@':root},define:{'process.env':'{}','process.env.NODE_ENV':'"production"'},plugins:[{name:'fixture',setup(build){build.onResolve({filter:/^(next\/navigation|next-auth\/react|@\/lib\/api|@\/lib\/i18n\/LanguageContext)$/},()=>({path:runtime}));build.onResolve({filter:/^next\/dynamic$/},()=>({path:'dynamic',namespace:'stub'}));build.onLoad({filter:/.*/,namespace:'stub'},()=>({contents:'export default ()=>()=>null',loader:'js'}))}}]});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await tool('playwright').chromium.launch({executablePath:['/usr/bin/chromium','/opt/pw-browsers/chromium'].find(file=>fs.existsSync(file)),headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage({viewport:{width:1280,height:1000}}),errors=[];page.on('pageerror',error=>errors.push(String(error)));
 try{
  await page.goto('http://127.0.0.1:'+server.address().port);
  const account=page.locator('#account input[type=number]');await account.waitFor();await page.waitForFunction(()=>!document.querySelector('#account fieldset').disabled);
  assert.equal(await account.inputValue(),'225');await account.fill('600');await page.getByRole('button',{name:'Open Cloudy',exact:true}).click();
  await page.getByRole('button',{name:/^Settings/}).click();
  const menu=page.getByRole('dialog'),speed=menu.locator('input[type=number]');await page.waitForFunction(()=>window.saved?.value===600);
  assert.equal(await speed.inputValue(),'600');await speed.fill('450');await page.waitForFunction(()=>window.saved?.value===450);
  assert.equal(await page.locator('#duration').textContent(),'1800');
  await menu.getByRole('button',{name:'Reset speed',exact:true}).click();await page.waitForFunction(()=>window.saved?.value===225);
  await menu.getByRole('button',{name:'Close Cloudy menu'}).click();
  await page.getByRole('button',{name:'Account B',exact:true}).click();await page.waitForFunction(()=>!document.querySelector('#account fieldset').disabled);
  assert.equal(await account.inputValue(),'225');await account.fill('100');await page.waitForFunction(()=>window.saved?.id==='222222222222222222'&&window.saved?.value===100);
  await page.getByRole('button',{name:'Account A',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#account input[type=number]').value==='225');
  await account.fill('49');await page.getByRole('button',{name:'Account A',exact:true}).focus();assert.equal(await account.inputValue(),'225');
  await page.reload();await page.waitForFunction(()=>!document.querySelector('#account fieldset').disabled);assert.equal(await account.inputValue(),'225');
  assert.deepEqual(errors,[]);console.log(JSON.stringify({menu_and_account_synced:true,reset_to_225_ms:true,motion_duration_scaled:true,accounts_isolated:true,reload_preserved:true,invalid_value_not_saved:true,browser_errors:0}));
 }finally{if(errors.length)console.error(JSON.stringify({browser_errors:errors}));await browser.close();await new Promise(resolve=>server.close(resolve))}
})().catch(error=>{console.error(error);server.close();process.exitCode=1});
