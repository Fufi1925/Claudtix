/** Real public routes, root layout and middleware; synthetic local backend only.
 * Never exports HTML, captures screenshots or contacts production APIs.
 */
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const root=path.resolve(__dirname,'..'),dashboard=path.join(root,'dashboard');
require(path.join(dashboard,'tests/security-fixture.cjs'));
const {chromium}=require('playwright');
const fixture=fs.mkdtempSync(path.join(os.tmpdir(),'cloudtix-public-seo-'));
const output=process.argv[2]||path.join(fixture,'proof.json');
for(const name of ['node_modules','public'])fs.symlinkSync(path.join(dashboard,name),path.join(fixture,name),'dir');
fs.cpSync(path.join(dashboard,'app'),path.join(fixture,'app'),{recursive:true});
fs.copyFileSync(path.join(dashboard,'middleware.ts'),path.join(fixture,'middleware.ts'));
fs.writeFileSync(path.join(fixture,'package.json'),JSON.stringify({name:'cloudtix-public-seo-check',private:true}));
fs.writeFileSync(path.join(fixture,'next.config.js'),`const actual=require(${JSON.stringify(path.join(dashboard,'next.config.js'))});module.exports={devIndicators:false,reactStrictMode:true,headers:actual.headers,rewrites:actual.rewrites,experimental:{externalDir:true},webpack(c){c.cache=false;c.resolve.alias['@']=${JSON.stringify(dashboard)};return c;}}`);
fs.writeFileSync(path.join(fixture,'tsconfig.json'),JSON.stringify({compilerOptions:{jsx:'preserve',module:'esnext',moduleResolution:'bundler',esModuleInterop:true,resolveJsonModule:true,target:'ES2017',paths:{'@/*':[dashboard+'/*']}}}));
fs.writeFileSync(path.join(fixture,'tailwind.config.ts'),fs.readFileSync(path.join(dashboard,'tailwind.config.ts'),'utf8').replace(/"\.\/(pages|components|app)\//g,(_,dir)=>`"${dashboard}/${dir}/`));
fs.writeFileSync(path.join(fixture,'postcss.config.js'),`module.exports={plugins:{tailwindcss:{config:${JSON.stringify(path.join(fixture,'tailwind.config.ts'))}},[${JSON.stringify(path.join(dashboard,'postcss/desktop-motion.cjs'))}]:{},[${JSON.stringify(path.join(dashboard,'postcss/light-theme.cjs'))}]:{}}}`);
let server,backend,browser,log='';
(async()=>{
 backend=http.createServer((req,res)=>{req.resume();res.setHeader('content-type','application/json');if(req.url==='/api/v1/firewall/check')res.end('{"allowed":true}');else if(req.url==='/api/v1/bot/premium-preview')res.end('{}');else {res.statusCode=503;res.end('{"detail":"synthetic backend: not available"}')}});
 await new Promise(r=>backend.listen(0,'127.0.0.1',r));
 const socket=http.createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));const port=socket.address().port;await new Promise(r=>socket.close(r));const base=`http://127.0.0.1:${port}`;
 const env={...process.env,NEXT_TELEMETRY_DISABLED:'1',NEXTAUTH_URL:base,API_BASE_URL:`http://127.0.0.1:${backend.address().port}/api/v1`,WARTUNG:'false',DASHBOARD_API_KEY:require('node:crypto').randomBytes(48).toString('base64url')};
 for(const key of ['VERCEL','VERCEL_ENV','BACKEND_TLS_CA_CERT','NODE_OPTIONS'])delete env[key];
 server=spawn(process.execPath,[path.join(dashboard,'node_modules/next/dist/bin/next'),'dev',fixture,'--webpack','-H','127.0.0.1','-p',String(port)],{cwd:fixture,env,stdio:['ignore','pipe','pipe']});
 server.stdout.on('data',x=>{log+=x;fs.appendFileSync(path.join(fixture,'server.log'),x)});server.stderr.on('data',x=>{log+=x;fs.appendFileSync(path.join(fixture,'server.log'),x)});console.log('Next fixture: '+fixture);
 let ready=false;for(let i=0;i<100;i++){try{if((await fetch(base+'/robots.txt',{signal:AbortSignal.timeout(1000)})).ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,500))}if(!ready)throw Error('Next fixture did not start: '+log.slice(-1800));
 browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
 const crawl=await browser.newContext({javaScriptEnabled:false,viewport:{width:1440,height:1000}}),page=await crawl.newPage();
 const proof={synthetic_backend_only:true,screenshots_created:false,html_exports_created:false,pages:[]};
 for(const pathname of ['/','/docs','/features','/features/tickets','/features/moderation','/features/team','/features/music'])for(const language of ['en','de']){
  const requested=pathname+(language==='de'?'?lang=de':'');const response=await page.goto(base+requested,{waitUntil:'domcontentloaded',timeout:120000});assert.equal(response.status(),200,requested);
  assert.equal(await page.locator('html').getAttribute('lang'),language);
  const canonical=new URL(requested,base).href;assert.equal(new URL(await page.locator('link[rel="canonical"]').getAttribute('href')).href,canonical);
  for(const lang of ['en','de','x-default'])assert.equal(await page.locator(`link[rel="alternate"][hreflang="${lang}"]`).count(),1);
  assert.match(await page.locator('meta[name="robots"]').getAttribute('content'),/^index, follow/);
  const heading=await page.locator('h1').first().innerText(),description=await page.locator('meta[name="description"]').getAttribute('content');assert(heading.length>5);assert(description.length>50);
  const data=JSON.parse(await page.locator('#cloudtix-structured-data').textContent());assert.equal(data['@graph'].find(x=>x['@type']==='WebPage').url,canonical);
  if(pathname==='/')assert.match(heading,/CloudTIX/);
  if(pathname.startsWith('/features/')){assert.equal(await page.locator('main ol li').count(),3);assert.equal(await page.locator('main a[href*="/features/"]').count(),3)}
  console.log('Crawled '+requested);proof.pages.push({path:requested,status:response.status(),language,title:await page.title(),heading});
 }
 const normal=await (await fetch(base+'/features/music?lang=de')).text(),google=await (await fetch(base+'/features/music?lang=de',{headers:{'user-agent':'Googlebot'}})).text();
 for(const html of [normal,google]){assert(html.includes('Was ein Spotify-Link bedeutet'));assert(html.includes('kein direkter Stream'));assert(html.includes('href="/features/team?lang=de"'))}
 const map=await fetch(base+'/sitemap.xml');assert.equal(map.status,200);const xml=await map.text();assert(xml.includes('/features/music?lang=de'));assert(xml.includes('hreflang="en"'));assert(!xml.includes('<lastmod>'));assert(!xml.includes('/dashboard'));
 const robots=await (await fetch(base+'/robots.txt')).text();assert(robots.includes('Sitemap: '+base+'/sitemap.xml'));
 const unknown=await page.goto(base+'/features/unknown',{waitUntil:'domcontentloaded'});assert.equal(unknown.status(),404);assert.match(await page.locator('meta[name="robots"]').first().getAttribute('content'),/noindex/);
 const privatePage=await fetch(base+'/dashboard',{redirect:'manual'});assert.equal(privatePage.status,307);assert.match(privatePage.headers.get('x-robots-tag'),/noindex/);
 // A spoofed public language header cannot turn a German preference into a different page.
 const spoof=await (await fetch(base+'/features?lang=de',{headers:{'x-cloudtix-public-language':'en'}})).text();assert(spoof.includes('<html lang="de"'));
 await crawl.close();
 const context=await browser.newContext({viewport:{width:1440,height:1000}}),interactive=await context.newPage(),errors=[];
 interactive.on('pageerror',e=>errors.push(e.message));
 // Isolate browser UI tests from unrelated service availability and outbound links.
 await interactive.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin!==base)return route.abort();if(u.pathname.startsWith('/api/'))return route.fulfill({json:u.pathname==='/api/auth/session'?{}:{}});return route.continue()});
 await interactive.goto(base+'/features/music?lang=de',{waitUntil:'domcontentloaded'});await interactive.getByRole('heading',{name:'Musik & Voice',exact:true}).waitFor();
 await interactive.waitForFunction(()=>Boolean(document.querySelector('[data-public-design]')?.getAttribute('data-public-motion')));
 await interactive.locator('[aria-labelledby="cookie-hinweis-titel"]').getByRole('button',{name:'Verstanden',exact:true}).click();
 await interactive.getByRole('button',{name:'Sprache',exact:true}).click();await interactive.getByRole('button',{name:/English/}).click();await interactive.waitForURL(base+'/features/music');
 await interactive.getByRole('heading',{name:'Music & voice',exact:true}).waitFor();assert.equal(await interactive.locator('html').getAttribute('lang'),'en');assert.match(await interactive.title(),/Discord Music Bot/);assert.equal(await interactive.locator('link[rel="canonical"]').getAttribute('href'),base+'/features/music');
 assert.equal(await interactive.locator('main').evaluate(el=>el.scrollWidth<=el.clientWidth),true);
 await interactive.goto(base+'/?lang=de',{waitUntil:'domcontentloaded'});await interactive.locator('#new-home-title').waitFor();assert.equal(await interactive.locator('#new-home-title').evaluate(el=>el.scrollWidth<=el.clientWidth),true);
 assert.deepEqual(errors,[]);
 Object.assign(proof,{googlebot_same_public_content:true,language_switch_updates_html_and_metadata:true,private_noindex_and_auth_redirect:true,sitemap_and_robots:true,unknown_feature_404:true,validated_language_header:true,desktop_overflow:false,unexpected_browser_errors:errors});
 fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(proof,null,2)+'\n');console.log(JSON.stringify(proof));
})().catch(e=>{console.error(e);console.error(log.slice(-3500));process.exitCode=1}).finally(async()=>{await browser?.close();server?.kill('SIGTERM');backend?.closeAllConnections();backend?.close()});
