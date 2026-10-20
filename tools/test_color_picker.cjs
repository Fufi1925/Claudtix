/** Real pointer, keyboard, portal and no-colour storage interactions. */
const fs=require('fs'),path=require('path'),os=require('os'),http=require('http'),assert=require('node:assert/strict');
function tooling(name){try{return require(name);}catch(e){return require(require.resolve(name,{paths:[process.env.CLOUDTIX_BROWSER_TOOLS||'/tmp/claudtix-emoji-browser']}));}}
const root=path.resolve(__dirname,'../dashboard'),out=fs.mkdtempSync(path.join(os.tmpdir(),'cloudtix-colors-'));
const server=http.createServer((req,res)=>{const file=['/app.js','/app.css'].includes(req.url)?out+req.url:null;if(file){res.setHeader('content-type',req.url.endsWith('.css')?'text/css':'application/javascript');return res.end(fs.readFileSync(file));}res.setHeader('content-type','text/html');res.end('<html><head><link rel="stylesheet" href="/app.css"><style>body{margin:0;background:#17161c;color:#ddd;font:16px Arial}main{max-width:520px;margin:48px auto;padding:20px}section{margin:28px 0}h1{font-size:18px;letter-spacing:.14em;text-transform:uppercase}button,input{font:inherit}p{color:#aaa}</style></head><body><div id="root"></div><script src="/app.js"></script></body></html>');});
(async()=>{
 await tooling('esbuild').build({entryPoints:[root+'/tests/fixtures/color-picker.tsx'],outfile:out+'/app.js',bundle:true,jsx:'automatic',nodePaths:[root+'/node_modules'],alias:{'@':root},define:{'process.env':'{}','process.env.NODE_ENV':'"development"'}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const browser=await tooling('playwright').chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox']});const page=await browser.newPage({viewport:{width:1233,height:1280}});const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 try{
  await page.goto('http://127.0.0.1:'+server.address().port);await page.getByRole('button',{name:'Embed color: #BE1FB6',exact:true}).click();
  await page.getByRole('button',{name:'No color',exact:true}).waitFor();await page.screenshot({path:out+'/picker.png'});
  const hex=page.getByRole('textbox',{name:'HEX code',exact:true});await hex.fill('#000000');assert.equal(await page.evaluate(()=>window.colorState.value),'#000000');
  await hex.fill('XYZ');assert.equal(await page.evaluate(()=>window.colorState.value),'#000000');await page.getByRole('slider',{name:'Hue',exact:true}).focus();assert.equal(await hex.inputValue(),'000000');
  await page.getByRole('button',{name:'No color',exact:true}).click();assert.equal(await page.evaluate(()=>window.colorState.value),'none');assert.equal(await page.getByRole('dialog').count(),0);
  await page.getByRole('button',{name:'Reload saved',exact:true}).click();assert.equal(await page.evaluate(()=>window.colorState.value),'none');
  await page.getByRole('button',{name:'Numeric: #BE1FB6',exact:true}).click();await page.getByRole('button',{name:'No color',exact:true}).click();assert.equal(await page.evaluate(()=>window.colorState.number),-1);
  await page.getByRole('button',{name:'Bare: #000000',exact:true}).click();await hex.fill('ABCDEF');assert.equal(await page.evaluate(()=>window.colorState.bare),'ABCDEF');await page.keyboard.press('Escape');
  await page.locator('[data-color-picker]').nth(3).getByRole('button').click();await page.getByRole('button',{name:'No color',exact:true}).click();assert.equal(await page.evaluate(()=>window.colorState.nullable),null);
  await page.getByRole('button',{name:'Embed color: No color',exact:true}).click();await hex.fill('BE1FB6');
  const area=page.getByRole('slider',{name:'Colour area',exact:true});const rect=await area.boundingBox();await page.mouse.move(rect.x+rect.width*.3,rect.y+rect.height*.4);await page.mouse.down();await page.mouse.move(rect.x+rect.width*.8,rect.y+rect.height*.2,{steps:8});await page.mouse.up();assert.match(await page.evaluate(()=>window.colorState.value),/^#[\dA-F]{6}$/);
  const before=await page.evaluate(()=>window.colorState.value);await area.focus();await page.keyboard.press('ArrowLeft');assert.notEqual(await page.evaluate(()=>window.colorState.value),before);
  await page.getByRole('slider',{name:'Hue',exact:true}).focus();await page.keyboard.press('End');await page.keyboard.press('Escape');assert.equal(await page.getByRole('dialog').count(),0);
  await page.getByRole('textbox',{name:'Message text',exact:true}).click();assert.equal(await page.getByRole('dialog').count(),0);
  await page.evaluate(()=>window.colorLanguage('de'));await page.locator('[data-color-picker]').first().getByRole('button').click();await page.getByRole('button',{name:'Keine Farbe',exact:true}).waitFor();await page.keyboard.press('Escape');
  await page.locator('[data-color-picker]').nth(3).getByRole('button').click();await page.evaluate(()=>window.colorDisabled(true));await page.waitForFunction(()=>!document.querySelector('[data-color-dialog]'));
  await page.setViewportSize({width:320,height:568});await page.locator('[data-color-picker]').first().getByRole('button').click();const popup=page.locator('[data-popover-layer]');const bounds=await popup.boundingBox();assert(bounds.x>=0&&bounds.x+bounds.width<=320&&bounds.y>=0&&bounds.y+bounds.height<=568);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=320));
  await page.getByRole('button',{name:'Keine Farbe',exact:true}).click();assert.equal(await page.evaluate(()=>window.colorState.value),'none');
  assert.deepEqual(errors,[]);console.log(JSON.stringify({checks:'passed',output:out,noColor:true,black:true,hex:true,drag:true,keyboard:true,languageSwitch:true,mobile:true,disabled:true,pageErrors:errors}));
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
