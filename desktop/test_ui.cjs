// Run with Playwright and Chromium available; no real credentials or Discord calls.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const ui=path.join(__dirname,'ui');
const state={message:'Vollständigen ENV-Block einfügen',has_config:false,saved_count:0,revision:0,version:'browser-test-v2',phase:'env',dashboard_enabled:true,dashboard_ready:false,busy:false,running:false,bot_ready:false,bot_responsive:false,guild_count:0,logs:[]};
const submissions=[],errors=[],external=[];
const server=http.createServer((req,res)=>{
 if(req.url==='/api/state'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(state));}
 if(req.url==='/api/launch'){
  let data='';req.on('data',part=>data+=part);req.on('end',()=>{
   const packet=JSON.parse(data);submissions.push(packet);res.setHeader('Content-Type','application/json');
   if(packet.env==='BAD LINE'){res.statusCode=400;return res.end(JSON.stringify({error:'Ungültiges ENV-Format in Zeile 1'}));}
   state.has_config=true;state.saved_count=102;state.revision++;state.dashboard_ready=true;state.running=true;state.bot_ready=true;state.bot_responsive=true;state.guild_count=7;state.phase='online';state.message='Discord-Verbindung bestätigt.';
   res.end('{"ok":true}');
  });return;
 }
 if(req.url==='/api/stop'){state.dashboard_ready=false;state.running=false;state.bot_ready=false;state.bot_responsive=false;state.phase='stopped';res.setHeader('Content-Type','application/json');return res.end('{"ok":true}');}
 if(req.url==='/api/logs'){res.setHeader('Content-Type','text/plain');res.setHeader('Content-Disposition','attachment; filename="cloudtix-pc-host.log.txt"');return res.end('Geprüftes, bereinigtes Protokoll.');}
 const relative=req.url==='/'?'index.html':req.url.slice(1);
 if(!['index.html','app.js','style.css','logo.png'].includes(relative)){res.statusCode=404;return res.end();}
 res.setHeader('Content-Type',relative.endsWith('.js')?'application/javascript':relative.endsWith('.css')?'text/css':relative.endsWith('.png')?'image/png':'text/html');res.end(fs.readFileSync(path.join(ui,relative)));
});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 const executable=process.env.CLOUDTIX_CHROMIUM || (fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined);
 const browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000},acceptDownloads:true});
  page.on('pageerror',error=>errors.push(String(error)));page.on('request',req=>{if(!req.url().startsWith(origin))external.push(req.url());});
  await page.goto(origin+'/#'+'a'.repeat(64));
  assert.equal(await page.locator('textarea').count(),1);
  assert.equal(await page.locator('#dashboard-link').getAttribute('aria-disabled'),'true');
  assert.equal(await page.locator('#dashboard-link').getAttribute('href'),'http://localhost:3000');
  assert.equal(await page.locator('code').innerText(),'http://localhost:3000/api/auth/callback/discord');
  assert.equal(await page.locator('input:not([type=file]),select').count(),0);
  assert.equal(await page.locator('#launch').isEnabled(),true,'fresh installation must allow one-click setup');
  const certificate='-----BEGIN CERTIFICATE-----\nfixture-only\n-----END CERTIFICATE-----';
  const env=Array.from({length:100},(_,i)=>'EXAMPLE_'+i+'=test-value-'+i).join('\n')+'\nTOKEN=not-a-real-token\nAIVEN_CA_CERT="'+certificate+'"';
  await page.locator('#env').fill(env);await page.locator('#launch').click();
  await page.getByText('Verbunden · 7 Server automatisch erkannt',{exact:true}).waitFor();
  assert.equal(await page.locator('#dashboard-link').getAttribute('aria-disabled'),'false');
  assert.equal(submissions[0].env,env);assert.deepEqual(Object.keys(submissions[0]),['env']);
  assert.equal(await page.locator('#env').inputValue(),'');
  await page.locator('#stop').click();
  await page.getByRole('button',{name:'Gespeicherten ENV verwenden & starten',exact:true}).waitFor();
  await page.locator('#env').fill('BAD LINE');await page.locator('#launch').click();
  await page.locator('#alert').filter({hasText:'Ungültiges ENV-Format'}).waitFor();
  assert.equal(await page.locator('#env').inputValue(),'BAD LINE');
  await page.locator('#file').setInputFiles({name:'export.env',mimeType:'text/plain',buffer:Buffer.from(env)});
  // File.text() completes asynchronously after Playwright dispatches change.
  await page.waitForFunction(value=>document.getElementById('env').value===value,env);
  assert.equal(await page.locator('#env').inputValue(),env);
  const downloadPromise=page.waitForEvent('download');await page.locator('#logs-download').click();
  const download=await downloadPromise;assert.equal(download.suggestedFilename(),'cloudtix-pc-host.log.txt');
  state.needs_restart=true;state.message='Windows muss neu gestartet werden';state.phase='restart';
  await page.getByText('Windows-Neustart erforderlich',{exact:true}).waitFor();
  const output=process.env.CLOUDTIX_UI_SCREENSHOT;if(output)await page.screenshot({path:output,fullPage:true});
  await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log('PASS: single ENV field, 102 entries/certificate submitted unchanged, automatic start and seven servers, saved ENV reuse, atomic error retention, file input, log download, restart state, desktop/mobile, no external requests or JS errors');
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;server.close();});
