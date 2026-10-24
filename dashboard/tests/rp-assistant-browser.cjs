const fs=require('fs'),path=require('path'),os=require('os'),http=require('http');
const root=path.resolve(__dirname,'..');
const req=require('module').createRequire(root+'/package.json');
const tmp=fs.mkdtempSync('/tmp/cloudtix-rp-preview-');
const webpackModule=req('next/dist/compiled/webpack/webpack');webpackModule.init();
const ts=req.resolve('typescript');
fs.writeFileSync(tmp+'/ts-loader.cjs',`const ts=require(${JSON.stringify(ts)});module.exports=function(source){return ts.transpileModule(source,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2020}}).outputText}`);
fs.writeFileSync(tmp+'/css-loader.cjs',`module.exports=function(source){const names=[...new Set([...source.matchAll(/\\.([a-zA-Z_][a-zA-Z0-9_-]*)/g)].map(x=>x[1]))];const prefix=require('path').basename(this.resourcePath).replace(/[^a-z]/g,'');let css=source;const mapping={};for(const name of names){mapping[name]=prefix+'_'+name;css=css.replace(new RegExp('\\\\.'+name+'(?![a-zA-Z0-9_-])','g'),'.'+mapping[name])}return 'const style=document.createElement("style");style.textContent='+JSON.stringify(css)+';document.head.appendChild(style);export default '+JSON.stringify(mapping)}`);
fs.writeFileSync(tmp+'/locale.ts',`export const useLanguage=()=>({language:new URLSearchParams(location.search).get('lang')||'en'});`);
const gid='1558791919444697191',uid='1033826242270609449',cid='1562841979165876295',qid='1562841979165876296',rid='1562841979165876297';
fs.writeFileSync(tmp+'/api.ts',`
const p=new URLSearchParams(location.search);const gid='${gid}',uid='${uid}',cid='${cid}',rid='${rid}';const now=Date.now()/1000;
let settings={enabled:true,team_role_ids:[rid],query_channel_id:'${qid}',sources:[{channel_id:cid,kind:'logs',sender_ids:['1562841979165876299'],mapping:{action:'Action',author:'Author',target:'Target',event_map:{}}}],use_shifts:true,use_absences:true,use_team_updates:true};
window.rpCalls=[];
const fixture={profiles:[{user_id:uid,name:'Police',roblox_id:'42',display_name:'Police Display',submitted_display_name:'Submitted Police',status:'self_reported',updated_at:now,channel_id:cid,message_id:'123'},{user_id:'1303627964734246944',name:'Player',roblox_id:'99',status:'conflict',updated_at:now}],events:[{kind:'Moderation action',actor_name:'Police',target_name:'Player',action:'Banned a player',at:now,channel_id:cid,message_id:'123'}],knowledge:[{user_id:uid,content:'Team members must check in before starting a shift.',at:now,channel_id:cid,message_id:'124'}],audit:[{actor_id:uid,action:'query_ok',subject_id:uid,at:now}]};
export const api={getRpAssistant:async(_g,section='profiles',offset=0,query='')=>{window.rpCalls.push(['read',section]);if(p.get('locked'))return{premium:false,language:p.get('lang')||'en'};return{premium:true,language:p.get('lang')||'en',settings,records:{items:fixture[section].filter(r=>!query||JSON.stringify(r).toLowerCase().includes(query.toLowerCase())),total:fixture[section].length},cursors:[{channel_id:cid,state:'synced',count:482,last_id:'123',updated_at:now,error:''}],ai_configured:true,channel_safe:!p.get('unsafe'),channel_problem:p.get('unsafe')?'Saved channel is public.':'',source_warnings:[],channels:[{id:cid,name:'server-log'},{id:'${qid}',name:'rp-assistant'}],roles:[{id:rid,name:'Team'},{id:'1562841979165876298',name:'Management'}]}},saveRpAssistant:async(_g,value)=>{settings=structuredClone(value);window.rpCalls.push(['save',value]);return{}},scanRpAssistant:async(_g,action)=>{window.rpCalls.push(['scan',action]);return{}},correctRpProfile:async()=>({}),removeRpProfile:async()=>({}),rpLogSample:async()=>({samples:[{message_id:'123',sender_id:'1562841979165876299',fields:[{name:'Author',value:'Police'},{name:'Target',value:'Player'},{name:'Action',value:'Banned a player'}],parsed:{kind:'Moderation action',action:'Banned a player',actor:{id:'42',name:'Police'},target:{id:'99',name:'Player'}}}]})};`);
fs.writeFileSync(tmp+'/entry.tsx',`import React from 'react';import{createRoot}from'react-dom/client';import{RPAssistantPanel}from'${root}/components/dashboard/rp-assistant-panel';createRoot(document.getElementById('app')!).render(<RPAssistantPanel guildId='${gid}'/>);`);
const compiler=webpackModule.webpack({mode:'development',context:root,entry:tmp+'/entry.tsx',output:{path:tmp,filename:'app.js'},resolve:{extensions:['.ts','.tsx','.js'],modules:[root+'/node_modules','node_modules'],alias:{'@/lib/api':tmp+'/api.ts','@/lib/i18n/LanguageContext':tmp+'/locale.ts','@':root}},module:{rules:[{test:/\.tsx?$/,use:tmp+'/ts-loader.cjs'},{test:/\.css$/,use:tmp+'/css-loader.cjs'}]},optimization:{minimize:false},devtool:false});
compiler.run(async(error,stats)=>{compiler.close(()=>{});if(error||stats.hasErrors()){console.error(error||stats.toString({all:false,errors:true}));process.exitCode=1;return}
const server=http.createServer((r,res)=>{if(r.url.startsWith('/app.js')){res.setHeader('content-type','text/javascript');res.end(fs.readFileSync(tmp+'/app.js'))}else{res.setHeader('content-type','text/html');res.end('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;padding:32px;background:#090909;color:white;font-family:Arial,sans-serif}fieldset{border:0;padding:0;min-width:0}h2,p{margin:0}a{color:inherit}button,input,select{box-sizing:border-box}button{cursor:pointer}@media(max-width:600px){body{padding:14px}}</style></head><body><div id="app"></div><script src="/app.js"></script></body></html>')}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const {chromium}=req('playwright');const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/chromium',args:['--no-sandbox']});
let count=0;try{for(const lang of ['en','de'])for(const width of [1440,390]){
const page=await browser.newPage({viewport:{width,height:1000}});const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:'+server.address().port+'/?lang='+lang);await page.getByRole('navigation').waitFor();
const labels=lang==='de'?['Einrichtung','Daten und Profile','Wissen und Logs','Scan und Status','Audit']:['Setup','Data and profiles','Knowledge and logs','Scan and status','Audit'];
for(let index=0;index<labels.length;index++){await page.getByRole('navigation').getByRole('button',{name:labels[index],exact:true}).click();await page.waitForTimeout(80);if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2))throw Error('Horizontal overflow '+lang+' '+width+' '+labels[index]);if(index===1){await page.getByText(lang==='de'?'Roblox-Anzeigename: Police Display':'Roblox display name: Police Display',{exact:true}).waitFor();await page.getByText(lang==='de'?'Angegebener Anzeigename: Submitted Police':'Submitted display name: Submitted Police',{exact:true}).waitFor();count+=2;}count++;if(width===1440)await page.screenshot({path:tmp+'/'+lang+'-'+index+'.png',fullPage:true});}
await page.getByRole('navigation').getByRole('button',{name:labels[0],exact:true}).click();
const sourceType=page.getByRole('combobox',{name:lang==='de'?'Quellentyp':'Source type',exact:true});
await sourceType.click();await page.getByRole('option',{name:lang==='de'?'Serverwissen':'Server knowledge',exact:true}).click();
if(!(await sourceType.textContent()).includes(lang==='de'?'Serverwissen':'Server knowledge'))throw Error('Custom source picker did not apply its option');
await sourceType.click();await page.getByRole('option',{name:lang==='de'?'Spiel-/Team-/Schichtlogs':'Game / team / shift logs',exact:true}).click();
for(const native of await page.locator('select').all())if(await native.isVisible())throw Error('A native selector is visible');count+=2;
await page.getByRole('button',{name:'Management',exact:true}).click();
await page.getByRole('button',{name:lang==='de'?'Speichern':'Save',exact:true}).click();
await page.getByText(lang==='de'?'Einstellungen gespeichert.':'Settings saved.',{exact:true}).waitFor();
if(!await page.evaluate(()=>window.rpCalls.some(c=>c[0]==='save'&&c[1].team_role_ids.length===2)))throw Error('Save did not retain role choice');count++;
await page.getByRole('button',{name:lang==='de'?'Gespeicherte Quelle prüfen':'Check saved source',exact:true}).click();await page.getByText('Banned a player',{exact:false}).first().waitFor();count++;
await page.screenshot({path:tmp+'/'+lang+'-'+width+'.png',fullPage:true});if(errors.length)throw Error(errors.join('\n'));await page.close();}
const page=await browser.newPage();await page.goto('http://127.0.0.1:'+server.address().port+'/?locked=1&lang=en');await page.getByText('Premium required',{exact:true}).waitFor();if(await page.getByRole('navigation').count())throw Error('Locked page exposes controls');count++;
await page.screenshot({path:tmp+'/premium-required.png',fullPage:true});
const draftPage=await browser.newPage();await draftPage.goto('http://127.0.0.1:'+server.address().port+'/?unsafe=1&lang=en');
await draftPage.getByText('Saved channel is public.',{exact:true}).waitFor();
const question=draftPage.getByRole('combobox',{name:'Question channel',exact:true});
await question.click();await draftPage.getByRole('option',{name:'#server-log',exact:true}).click();
await draftPage.getByText('Changed channels and roles are checked again when you save.',{exact:true}).waitFor();
if(await draftPage.getByText('Saved channel is public.',{exact:true}).count())throw Error('Saved channel warning was applied to an unvalidated draft');
await question.click();await draftPage.getByRole('option',{name:'#rp-assistant',exact:true}).click();
await draftPage.getByText('Saved channel is public.',{exact:true}).waitFor();count+=2;await draftPage.close();
console.log(JSON.stringify({checks:count,artifacts:tmp,status:'passed'}));
}catch(error){console.error(error);process.exitCode=1}finally{await browser.close();await new Promise(r=>server.close(r));}});
