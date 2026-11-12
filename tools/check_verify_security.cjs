/** Real VerifySecurity component, synthetic challenge/Turnstile; no images or accounts. */
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{chromium}=require('playwright');
const dashboard=path.resolve(__dirname,'../dashboard'),fixture=fs.mkdtempSync(path.join(os.tmpdir(),'cloudtix-verify-browser-'));
fs.mkdirSync(path.join(fixture,'app'));
for(const name of ['node_modules','public'])fs.symlinkSync(path.join(dashboard,name),path.join(fixture,name),'dir');
fs.writeFileSync(path.join(fixture,'package.json'),JSON.stringify({private:true,name:'verify-security-functional-test'}));
fs.writeFileSync(path.join(fixture,'next.config.js'),`module.exports={devIndicators:false,experimental:{externalDir:true},webpack(c){c.resolve.alias['@']=${JSON.stringify(dashboard)};return c;}}`);
fs.writeFileSync(path.join(fixture,'tsconfig.json'),JSON.stringify({compilerOptions:{jsx:'preserve',module:'esnext',moduleResolution:'bundler',esModuleInterop:true,resolveJsonModule:true,target:'ES2017',paths:{'@/*':[dashboard+'/*']}}}));
fs.writeFileSync(path.join(fixture,'tailwind.config.ts'),fs.readFileSync(path.join(dashboard,'tailwind.config.ts'),'utf8').replace(/"\.\/(pages|components|app)\//g,(_,dir)=>`"${dashboard}/${dir}/`));
fs.writeFileSync(path.join(fixture,'postcss.config.js'),`module.exports={plugins:{tailwindcss:{config:${JSON.stringify(path.join(fixture,'tailwind.config.ts'))}},[${JSON.stringify(path.join(dashboard,'postcss/light-theme.cjs'))}]:{}}}`);
fs.writeFileSync(path.join(fixture,'app/layout.tsx'),`import '@/app/globals.css';import {LanguageProvider} from '@/lib/i18n/LanguageContext';export default function Layout({children}){return <html data-theme="dark"><body><LanguageProvider initialLanguage="de">{children}</LanguageProvider></body></html>}`);
fs.writeFileSync(path.join(fixture,'app/page.tsx'),`import {VerifySecurity} from '@/components/verify-security';export default function Page(){return <VerifySecurity guildId="111111111111111111" language="de"/>}`);
const sdk=`window.testWidgets=[];window.testRenders=0;window.testRemoves=0;window.turnstile={render(container,options){const id=String(window.testRenders++);window.testWidgets.push(options);container.innerHTML='';const button=document.createElement('button');button.type='button';button.textContent='Complete synthetic browser check';button.onclick=()=>options.callback('synthetic-receipt-'+id);container.append(button);return id;},reset(id){window.testWidgets[Number(id)]['expired-callback']();},remove(id){window.testRemoves++;}};`;
let browser,server,log='';const delay=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const net=require('node:net').createServer();await new Promise(r=>net.listen(0,'127.0.0.1',r));const port=net.address().port;await new Promise(r=>net.close(r));
 server=spawn(process.execPath,[path.join(dashboard,'node_modules/next/dist/bin/next'),'dev',fixture,'--webpack','-H','127.0.0.1','-p',String(port)],{cwd:fixture,env:{...process.env,NEXT_TELEMETRY_DISABLED:'1'},stdio:['ignore','pipe','pipe']});
 server.stdout.on('data',d=>log+=d);server.stderr.on('data',d=>log+=d);const base=`http://127.0.0.1:${port}`;
 let ready=false;for(let i=0;i<100;i++){try{if((await fetch(base,{signal:AbortSignal.timeout(1500)})).ok){ready=true;break;}}catch{}await delay(500);}if(!ready)throw Error(log.slice(-3000));
 browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[],submissions=[];
 page.on('pageerror',e=>errors.push(e.message));let failScript=false,loads=0;
 await page.route('https://challenges.cloudflare.com/turnstile/v0/api.js*',route=>{loads++;return failScript?route.abort():route.fulfill({contentType:'application/javascript',body:sdk});});
 await page.route('**/api/verify/security*',route=>{
  if(route.request().method()==='POST'){submissions.push(route.request().postDataJSON());return route.fulfill({json:{status:'pending',reason:'browser_failed',remaining_attempts:4}});}
  return route.fulfill({json:{status:'pending',checks:{security_browser:true,security_anti_vpn:true},turnstile_site_key:'synthetic-public-site-key',browser_binding:'b'.repeat(64),expires:Math.floor(Date.now()/1000)+600,remaining_attempts:5}});
 });
 await page.goto(base);await page.getByRole('button',{name:'Complete synthetic browser check',exact:true}).waitFor();
 const submit=page.getByRole('button',{name:'Prüfen und verifizieren',exact:true});assert(await submit.isDisabled());
 assert.deepEqual(await page.evaluate(()=>({action:window.testWidgets.at(-1).action,cData:window.testWidgets.at(-1).cData})),{action:'cloudtix_verify',cData:'b'.repeat(64)});
 await page.evaluate(()=>window.testWidgets.at(-1)['error-callback']('110200'));
 await page.locator('main [role="alert"]').getByText(/Website-Domain/).waitFor();assert(await submit.isDisabled());assert.equal(submissions.length,0);
 await page.evaluate(()=>window.testWidgets.at(-1)['error-callback']('200500'));
 await page.locator('main [role="alert"]').getByText(/konnte nicht geladen/).waitFor();
 const rendersBeforeRetry=await page.evaluate(()=>{window.staleWidget=window.testWidgets.at(-1);return window.testRenders;});
 await page.getByRole('button',{name:'Browser-Prüfung erneut laden',exact:true}).click();
 await page.waitForFunction(previous=>window.testRenders>previous&&window.testRemoves>=1,rendersBeforeRetry);
 await page.evaluate(()=>window.staleWidget.callback('stale-receipt'));assert(await submit.isDisabled());
 await page.getByRole('button',{name:'Complete synthetic browser check',exact:true}).click();assert(await submit.isEnabled());await page.locator('main [role="alert"]').waitFor({state:'detached'});
 await submit.click();await page.locator('main [role="alert"]').waitFor();assert.equal(submissions.length,1);assert.match(submissions[0].browser_token,/^synthetic-receipt-/);assert(await submit.isDisabled());
 await page.getByRole('button',{name:'English',exact:true}).click();await page.getByRole('button',{name:'Check and verify',exact:true}).waitFor();
 await page.evaluate(()=>window.testWidgets.at(-1)['error-callback']('110110'));await page.locator('main [role="alert"]').getByText(/not configured correctly/).waitFor();
 failScript=true;await page.reload();await page.locator('main [role="alert"]').getByText(/could not load/).waitFor();
 const before=loads;failScript=false;await page.getByRole('button',{name:'Reload browser check',exact:true}).click();await page.getByRole('button',{name:'Complete synthetic browser check',exact:true}).waitFor();assert(loads>before);
 assert.deepEqual(errors,[]);console.log(JSON.stringify({domain_error_explained:true,connection_error_explained:true,widget_retry_without_page_reload:true,stale_callbacks_ignored:true,submit_requires_browser_receipt:true,submitted_token_resets:true,german_and_english:true,script_failure_can_retry:true,unexpected_errors:errors,synthetic_services:true,screenshots_created:false,html_exports_created:false}));
})().catch(e=>{console.error(e);console.error(log.slice(-2500));process.exitCode=1;}).finally(async()=>{await browser?.close();server?.kill('SIGTERM');});
