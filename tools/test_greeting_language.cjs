/** Real greeting editor/provider check; APIs and Discord are isolated fixtures. */
const fs=require('fs'),path=require('path'),os=require('os'),http=require('http'),assert=require('assert/strict');
function tooling(name){try{return require(name);}catch(error){if(!process.env.CLOUDTIX_BROWSER_TOOLS)throw error;return require(require.resolve(name,{paths:[process.env.CLOUDTIX_BROWSER_TOOLS]}));}}
const root=path.resolve(__dirname,'../dashboard'),output=fs.mkdtempSync(path.join(os.tmpdir(),'cloudtix-greeting-browser-'));
const server=http.createServer((request,response)=>{
 if(request.url==='/app.js'){response.setHeader('content-type','application/javascript');response.end(fs.readFileSync(output+'/app.js'));}
 else if(request.url.startsWith('/greetings/')){response.setHeader('content-type','image/gif');response.end(fs.readFileSync(root+'/public'+request.url));}
 else {response.setHeader('content-type','text/html');response.end('<html lang="de"><head><style>body{font:14px sans-serif;color:white;background:#151515}button,input,textarea{padding:8px;margin:4px}img{max-width:700px}section{margin:10px}</style></head><body><div id="root"></div><script src="/app.js"></script></body></html>');}
});
(async()=>{
 await tooling('esbuild').build({entryPoints:[root+'/tests/fixtures/greeting-language.tsx'],bundle:true,outfile:output+'/app.js',jsx:'automatic',nodePaths:[root+'/node_modules'],alias:{'@':root},define:{'process.env':'{}','process.env.NODE_ENV':'"development"'},plugins:[{name:'isolated-greeting-services',setup(build){build.onResolve({filter:/^(?:@\/lib\/(?:api|website)|next-auth\/react|@\/components\/dashboard\/(?:save-bar|pickers|form-elements|emoji-field|discord-emoji))$/},()=>({path:root+'/tests/fixtures/greeting-language-runtime.tsx'}));}}]});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await tooling('playwright').chromium.launch({headless:true,executablePath:process.env.CLOUDTIX_BROWSER_BINARY||'/usr/bin/chromium',args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1400,height:1000}}),errors=[];page.on('pageerror',error=>errors.push(String(error)));
 try{
  await page.route('https://**/*',route=>route.fulfill({status:200,contentType:'image/gif',body:fs.readFileSync(root+'/public/greetings/welcome-cloudtix-v1.gif')}));
  await page.goto('http://127.0.0.1:'+server.address().port);
  await page.waitForFunction(()=>typeof window.loadGreeting==='function');
  for(const kind of ['welcome','leave'])for(const saved of ['en','de']){
   await page.evaluate(({kind,saved})=>window.loadGreeting(kind,saved),{kind,saved});
   for(const language of ['de','en']){
    await page.evaluate(language=>window.changeGreetingLanguage(language),language);
    const expected=`/greetings/${kind==='leave'?'goodbye':'welcome'}${language==='de'?'-de':''}-cloudtix-v1.gif`;
    await page.waitForFunction(expected=>{const images=[...document.querySelectorAll('[data-theme-fixed="dark"] img')].filter(image=>image.getAttribute('src').includes('/greetings/'));return images.length===1&&images[0].getAttribute('src')===expected;},expected);
    assert.equal(await page.locator('[data-theme-fixed="dark"] source').getAttribute('srcset'),expected.replace('.gif','-still.png'));
   }
   // Even an English template fetched from an old endpoint must follow Setup.
   await page.evaluate(()=>window.changeGreetingLanguage('de'));
   await page.getByRole('button',{name:/CloudTIX (?:Standard|standard|default)/}).click();
   assert(await page.locator('input').evaluateAll((inputs,name)=>inputs.some(input=>input.value.endsWith(`/greetings/${name}-de-cloudtix-v1.gif`)),kind==='leave'?'goodbye':'welcome'));
  }
  assert.deepEqual(errors,[]);await page.screenshot({path:output+'/greetings.png',fullPage:true});
  console.log(JSON.stringify({checks:'passed',output,pageErrors:errors,languagePreviews:8,localizedTemplateSelections:4}));
 }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
