/** Render the real dashboard panel against a local fake API, without OAuth or
 * live Discord. Requires dashboard dependencies, Playwright and Chromium.
 * Usage: node tools/check_partnership_dashboard.cjs [output-directory]
 */
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const {spawn} = require("node:child_process"), assert = require("node:assert/strict");
const {chromium} = require("playwright");
const root = path.resolve(__dirname, ".."), dashboard = path.join(root, "dashboard");
const fixture = fs.mkdtempSync(path.join(os.tmpdir(), "cloudtix-partnership-ui-"));
const output = process.argv[2] || path.join(fixture, "screenshots");
fs.mkdirSync(path.join(fixture, "app")); fs.mkdirSync(output, {recursive:true});
fs.symlinkSync(path.join(dashboard, "node_modules"), path.join(fixture, "node_modules"), "dir");
fs.symlinkSync(path.join(dashboard, "public"), path.join(fixture, "public"), "dir");
fs.writeFileSync(path.join(fixture,"package.json"), JSON.stringify({name:"cloudtix-partnership-preview",private:true}));
fs.writeFileSync(path.join(fixture,"next.config.js"),`module.exports={experimental:{externalDir:true},webpack(c){c.resolve.alias['@']=${JSON.stringify(dashboard)};return c;}}`);
fs.writeFileSync(path.join(fixture,"tsconfig.json"),JSON.stringify({compilerOptions:{jsx:"preserve",module:"esnext",moduleResolution:"bundler",esModuleInterop:true,resolveJsonModule:true,target:"ES2017",paths:{"@/*":[dashboard+"/*"]}}}));
fs.writeFileSync(path.join(fixture,"tailwind.config.ts"),fs.readFileSync(path.join(dashboard,"tailwind.config.ts"),"utf8").replace(/"\.\/(pages|components|app)\//g,(_,dir)=>`"${dashboard}/${dir}/`));
fs.writeFileSync(path.join(fixture,"postcss.config.js"),`module.exports={plugins:{tailwindcss:{config:${JSON.stringify(path.join(fixture,"tailwind.config.ts"))}},[${JSON.stringify(path.join(dashboard,"postcss/desktop-motion.cjs"))}]:{},[${JSON.stringify(path.join(dashboard,"postcss/light-theme.cjs"))}]:{}}}`);
fs.writeFileSync(path.join(fixture,"app/layout.tsx"),`import './style.css';export default function Layout({children}){return <html><body>{children}</body></html>}`);
fs.writeFileSync(path.join(fixture,"app/style.css"),`@tailwind base;@tailwind components;@tailwind utilities;body{margin:0;background:#0c0c0f;color:white;font-family:Arial,sans-serif;background-image:radial-gradient(#ffffff0b 1px,transparent 1px);background-size:24px 24px;}main{padding:48px;max-width:1440px;margin:auto;}@media(max-width:600px){main{padding:22px 16px}}`);
fs.writeFileSync(path.join(fixture,"app/page.tsx"),`'use client';import {PartnershipsPanel} from '@/components/dashboard/partnerships-panel';import {LanguageProvider} from '@/lib/i18n/LanguageContext';export default function Page(){return <LanguageProvider><main><PartnershipsPanel guildId="1558791919444697191" /></main></LanguageProvider>}`);

const A="1558791919444697191",B="1562053460227137537",C="1562841979165876295",D="1562841979165876296";
const make = (id,source,target,state) => ({id,source_id:source,target_id:target,source_name:source===A?"Leipzig RP":"Hannover RP",target_name:target===A?"Leipzig RP":target===C?"Dresden Community":"Berlin RP",source_invite:"https://discord.gg/LeipzigRP",target_invite:"https://discord.gg/HannoverRP",state,message:"Gemeinsam mehr erreichen. <:partner_check:123456789012345678>",created_at:1792674000,updated_at:1792674000});
let settings={enabled:true,receive_requests:false,invite_url:"https://discord.gg/LeipzigRP",description:"Willkommen bei Leipzig RP!",channel_id:null};
let rows=[make("b".repeat(32),B,A,"pending"),make("c".repeat(32),A,C,"accepted"),make("d".repeat(32),A,D,"active")], audit=[];
const data=()=>({guild_id:A,settings,channels:[{id:"1562841979165876300",name:"partnerschaften"}],incoming:rows.filter(r=>r.target_id===A&&r.state!=="active"),outgoing:rows.filter(r=>r.source_id===A&&r.state!=="active"),partners:rows.filter(r=>r.state==="active"),incoming_total:rows.filter(r=>r.target_id===A&&r.state!=="active").length,outgoing_total:rows.filter(r=>r.source_id===A&&r.state!=="active").length,partners_total:rows.filter(r=>r.state==="active").length,attention:rows.filter(r=>r.target_id===A&&r.state==="pending"||r.source_id===A&&r.state==="accepted").length,audit,audit_total:audit.length,delivery:[{id:"delivery1",request_id:rows[0].id,event:"requested",destination:"owner",status:"failed",detail:"dm_blocked",created_at:1792674000}]});
let server,browser;
(async()=>{
  const net=require('node:net');const socket=net.createServer();await new Promise(resolve=>socket.listen(0,'127.0.0.1',resolve));const port=socket.address().port;await new Promise(resolve=>socket.close(resolve));
  server=spawn(process.execPath,[path.join(dashboard,"node_modules/next/dist/bin/next"),"dev",fixture,"-H","127.0.0.1","-p",String(port)],{cwd:fixture,env:{...process.env,NEXT_TELEMETRY_DISABLED:"1"},stdio:["ignore","pipe","pipe"]});
  let log="";server.stdout.on('data',x=>log+=x);server.stderr.on('data',x=>log+=x);
  const base=`http://127.0.0.1:${port}`;
  let ready=false;
  for(let i=0;i<90;i++){try{const r=await fetch(base,{signal:AbortSignal.timeout(1500)});if(r.ok){ready=true;break;}}catch{}await new Promise(resolve=>setTimeout(resolve,500));}
  if(!ready)throw Error("Preview did not start: "+log.slice(-4000));
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium",args:["--no-sandbox"]});
  const page=await browser.newPage({viewport:{width:1440,height:1050}}),errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.route("https://cdn.discordapp.com/**",route=>route.fulfill({contentType:"image/png",body:fs.readFileSync(path.join(dashboard,"public/emojis/cloudtix/partnership/partner_check.png"))}));
  await page.route("**/api/bot/**",async route=>{
    const req=route.request(),url=new URL(req.url());let answer;
    if(url.pathname.includes("compose/emojis"))answer={emojis:[{id:"123456789012345678",name:"partner_check",raw:"<:partner_check:123456789012345678>",url:"/emojis/cloudtix/partnership/partner_check.png",source:"cloudtix",group:"CloudTIX",label:"Partner check",animated:false}]};
    else if(req.method()==="GET")answer=data();
    else {
      const body=req.postDataJSON();
      if(req.method()==="PUT")answer=settings=body;
      else if(url.pathname.endsWith("/requests")){
        if(body.target_id===A)return route.fulfill({status:409,json:{detail:"You cannot request your own server."}});
        answer=make("e".repeat(32),A,body.target_id,"pending");answer.message=body.message;rows.push(answer);
      }else{const parts=url.pathname.split('/'),action=parts.pop(),id=parts.pop();answer=rows.find(r=>r.id===id);assert.ok(answer);answer.state=({accept:"accepted",confirm:"active",reject:"rejected",cancel:"cancelled",end:"ended"})[action];}
      audit.unshift({id:audit.length+1,request_id:answer.id||null,source_id:A,target_id:answer.target_id||A,action:answer.state||"settings",actor_id:"1303627964734246944",created_at:1792675000});
    }
    await route.fulfill({json:answer});
  });
  await page.goto(base+"?lang=en");
  await page.getByRole("heading",{name:"Partnerships",exact:true}).waitFor();
  const picker=page.getByRole("combobox").first();await picker.click();await page.getByRole("option").first().waitFor();await page.keyboard.press("Escape");assert.equal(await picker.getAttribute("aria-expanded"),"false");
  for(const native of await page.locator("select").all())assert.equal(await native.isVisible(),false);
  await page.getByRole("switch",{name:"Receive requests"}).click();
  await page.getByRole("button",{name:"Save",exact:true}).click();
  await page.getByRole("status").filter({hasText:"Settings saved."}).waitFor();assert.equal(settings.receive_requests,true);
  const editor=page.locator('[contenteditable="true"]').first();await editor.click();assert.equal(await page.getByRole('textbox',{name:'Emoji suchen'}).count(),0);
  await page.screenshot({path:path.join(output,"configuration-en.png"),fullPage:true});console.log("Configuration, opt-in save and editor focus: OK");
  await page.getByRole("button",{name:/^Requests/}).click();
  await page.waitForTimeout(250);
  assert.ok(await page.locator('blockquote img').first().evaluate(img=>img.getBoundingClientRect().width<25),"Custom emoji must stay inline");
  await page.screenshot({path:path.join(output,"requests-en.png"),fullPage:true});
  await page.getByRole("button",{name:"Accept",exact:true}).click();
  await page.getByRole("dialog").getByRole("button",{name:"Accept",exact:true}).click();
  await page.getByRole("dialog").waitFor({state:"hidden"});assert.equal(rows[0].state,"accepted");
  await page.getByRole("button",{name:"Confirm",exact:true}).click();await page.getByRole("dialog").getByRole("button",{name:"Confirm",exact:true}).click();await page.getByRole("dialog").waitFor({state:"hidden"});assert.equal(rows[1].state,"active");
  await page.getByRole("button",{name:"Request a partnership",exact:true}).click();
  await page.getByRole("textbox",{name:"Server ID",exact:true}).fill(B);
  await page.getByRole("button",{name:"Send request",exact:true}).click();await page.getByRole("button",{name:"Request a partnership",exact:true}).waitFor();assert.equal(rows.length,4);
  await page.getByRole("button",{name:"Partners",exact:true}).click();await page.getByRole("heading",{name:"Active partnerships"}).waitFor();await page.screenshot({path:path.join(output,"partners-en.png"),fullPage:true});
  await page.getByRole("button",{name:"Audit logs",exact:true}).click();await page.getByRole("heading",{name:"A clear record of every step"}).waitFor();await page.screenshot({path:path.join(output,"audit-en.png"),fullPage:true});
  console.log("Requests, accept, confirm, create, partner list and audit: OK");
  await page.goto(base+"?lang=de");await page.getByRole("heading",{name:"Partnerschaften",exact:true}).waitFor();
  await page.getByRole("button",{name:/^Anfragen/}).click();await page.screenshot({path:path.join(output,"requests-de.png"),fullPage:true});
  await page.setViewportSize({width:390,height:844});
  for(const [name,file] of [[/^Konfiguration$/,"configuration-mobile"],[/^Anfragen/,"requests-mobile"],[/^Partner$/,"partners-mobile"],[/^Audit-Logs$/,"audit-mobile"]]){
    await page.getByRole("button",{name}).click();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),"Mobile horizontal overflow");
    await page.screenshot({path:path.join(output,file+".png"),fullPage:true});
  }
  assert.deepEqual(errors,[]);console.log("EN/DE, all four mobile tabs, overflow and browser errors: OK");console.log("Screenshots: "+output);
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();server?.kill('SIGTERM')});
