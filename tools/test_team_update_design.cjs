/** Full team editor, rich emoji fields and live channel/DM previews. No Discord calls. */
const fs=require('fs'),path=require('path'),os=require('os'),http=require('http'),assert=require('assert/strict'),{execFileSync}=require('child_process');
function tooling(name){try{return require(name);}catch(error){if(!process.env.CLOUDTIX_BROWSER_TOOLS)throw error;return require(require.resolve(name,{paths:[process.env.CLOUDTIX_BROWSER_TOOLS]}));}}
const root=path.resolve(__dirname,'../dashboard'),output=fs.mkdtempSync(path.join(os.tmpdir(),'cloudtix-team-update-'));
const server=http.createServer((req,res)=>{
 let file=req.url==='/app.js'||req.url==='/app.css'||req.url==='/tailwind.css'?output+req.url:req.url.startsWith('/emojis/')||req.url==='/support-footer.gif'?root+'/public'+req.url.split('?')[0]:null;
 if(file&&fs.existsSync(file)){res.setHeader('content-type',file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':file.endsWith('.json')?'application/json':file.endsWith('.gif')?'image/gif':'image/png');return res.end(fs.readFileSync(file));}
 if(req.url.startsWith('/api/')){res.setHeader('content-type','application/json');return res.end('{"emojis":[]}');}
 res.setHeader('content-type','text/html');res.end('<html lang="de"><head><link rel="stylesheet" href="/tailwind.css"><link rel="stylesheet" href="/app.css"><style>body{background:#09090b;color:white;font-family:Arial,sans-serif}button{cursor:pointer}.cloudtix-workspace-field{background:#111214}</style></head><body><div id="root"></div><script src="/app.js"></script></body></html>');
});
(async()=>{
 fs.writeFileSync(output+'/input.css','@tailwind base;@tailwind components;@tailwind utilities;');
 execFileSync(process.execPath,[root+'/node_modules/tailwindcss/lib/cli.js','-i',output+'/input.css','-o',output+'/tailwind.css','--content',['teamupdate-panel','team-update-message-preview','emoji-field','discord-emoji','form-elements'].map(name=>root+'/components/dashboard/'+name+'.tsx').concat(root+'/tests/fixtures/team-update.tsx').join(',')],{stdio:'pipe'});
 await tooling('esbuild').build({entryPoints:[root+'/tests/fixtures/team-update.tsx'],bundle:true,outfile:output+'/app.js',jsx:'automatic',nodePaths:[root+'/node_modules'],alias:{'@':root},define:{'process.env':'{}','process.env.NODE_ENV':'"development"'},plugins:[{name:'team-services',setup(build){build.onResolve({filter:/^(?:@\/lib\/api|@\/components\/dashboard\/(?:pickers|dashboard-page-header))$/},()=>({path:root+'/tests/fixtures/team-update-runtime.tsx'}));}}]});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const browser=await tooling('playwright').chromium.launch({headless:true,executablePath:process.env.CLOUDTIX_BROWSER_BINARY||'/usr/bin/chromium',args:['--no-sandbox']});const page=await browser.newPage({viewport:{width:1440,height:1100}}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
 const fixture=require(root+'/tests/fixtures/team-update-copy.json');
 try{
  await page.route('https://**/*',route=>{
    const id=route.request().url().match(/emojis\/(\d+)/)?.[1];
    const icon=({'1555917005310132255':'neutral_cross','1555849298682454036':'neutral_check','1555917027670097981':'neutral_info','1530375157988720792':'neutral_staff','1530375094893936800':'neutral_calendar'})[id]||'neutral_profile';
    return route.fulfill({status:200,contentType:'image/png',body:fs.readFileSync(root+'/public/emojis/cloudtix/neutral/'+icon+'.png')});
  });
  await page.goto('http://127.0.0.1:'+server.address().port);
  await page.locator('[data-team-banner-setting] button').waitFor();
  assert(await page.locator('[data-team-banner-setting] button').isDisabled());
  for(const language of ['de','en']){
   await page.waitForFunction(()=>typeof window.teamLanguage==='function');await page.evaluate(lang=>window.teamLanguage(lang),language);
   for(const [action,command] of Object.entries({uprank:'uprank',downrank:'downrank',kick:'teamkick',warn:'teamwarn',join:'teamanfang'})){
    await page.getByRole('button').filter({hasText:'/'+command}).click();
    await page.waitForFunction(title=>document.querySelector('[data-team-update-card] h4')?.textContent===title,fixture[language][action].title);
    assert.equal(await page.locator('[data-team-update-card]').count(),2);
    assert.equal(await page.locator('[data-team-branding]').count(),2);
    const text=await page.locator('[data-team-update-card]').first().innerText();assert(text.includes('Alex'));assert(text.includes('jordan'));assert(text.includes(language==='de'?'Grund:':'Reason:'));assert(!text.includes('<:'));
   }
  }
  await page.getByRole('button').filter({hasText:'/uprank'}).click();await page.waitForFunction(()=>document.querySelector('[data-team-update-card] h4')?.textContent==='Team promotion');
  const field=page.getByRole('textbox',{name:'Channel message',exact:true});await field.fill('**Our live draft**\n\nReason with {server}.');
  await page.waitForFunction(()=>document.querySelector('[data-team-update-card]')?.textContent.includes('Our live draft'));
  assert(!(await page.locator('[data-team-update-card]').nth(1).innerText()).includes('Our live draft'));
  await page.getByLabel('Accent colour',{exact:true}).evaluate(input=>{const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;setter.call(input,'#000000');input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));});
  await page.getByRole('button',{name:'Save template',exact:true}).click();await page.waitForFunction(()=>window.savedTeamTemplate?.body.includes('Our live draft'));
  assert.equal(await page.evaluate(()=>window.savedTeamTemplate.colour),0);
  await page.setViewportSize({width:390,height:1000});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
  await page.setViewportSize({width:1440,height:1100});await page.evaluate(()=>window.teamLanguage('de'));await page.waitForFunction(()=>document.querySelector('[data-team-update-card] h4')?.textContent==='Uprank im Team');
  await page.waitForFunction(()=>document.querySelector('[data-team-branding]')?.naturalWidth>0);
  await page.locator('[data-team-update-card]').first().screenshot({path:output+'/team-promotion-de.png'});
  await page.evaluate(()=>window.teamPremium(true));
  const toggle=page.locator('[data-team-banner-setting] button');await toggle.waitFor();await page.waitForFunction(()=>!document.querySelector('[data-team-banner-setting] button').disabled);
  await toggle.click();await page.waitForFunction(()=>window.savedTeamSettings?.show_banner===false);
  assert.equal(await page.locator('[data-team-branding]').count(),0);
  await page.evaluate(()=>window.teamLanguage('en'));await page.waitForFunction(()=>document.querySelectorAll('[data-team-update-card]').length===2);
  assert.equal(await page.locator('[data-team-branding]').count(),0);
  await page.evaluate(()=>window.failTeamSettings=true);await toggle.click();await page.waitForFunction(()=>document.querySelector('[data-team-banner-setting] button')?.getAttribute('aria-checked')==='false');
  assert.equal(await page.locator('[data-team-branding]').count(),0);
  await page.evaluate(()=>window.failTeamSettings=false);await toggle.click();await page.waitForFunction(()=>document.querySelectorAll('[data-team-branding]').length===2);
  await toggle.click();await page.waitForFunction(()=>document.querySelectorAll('[data-team-branding]').length===0);
  await page.evaluate(()=>window.teamPremium(false));await page.waitForFunction(()=>document.querySelectorAll('[data-team-branding]').length===2);
  assert(await toggle.isDisabled());
  assert.deepEqual(errors,[]);console.log(JSON.stringify({checks:'passed',output,pageErrors:errors,eventLanguagePreviews:10,liveDraft:true,separateDm:true,colourSave:true,mobile:true,premiumBranding:true,expiryRestoresBanner:true,saveFailureRollback:true}));
 }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
