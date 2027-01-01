/** Functional sidebar audit with real Next routing and synthetic user/access state.
 * No screenshots, HTML exports, production sessions or API writes.
 */
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),dashboard=path.join(root,'dashboard'),fixture=process.argv[3]||fs.mkdtempSync(path.join(os.tmpdir(),'cloudtix-sidebar-check-'));
const output=process.argv[2]||path.join(fixture,'checks');fs.mkdirSync(output,{recursive:true});
fs.mkdirSync(path.join(fixture,'app/[[...route]]'),{recursive:true});
if(!fs.existsSync(path.join(fixture,'node_modules')))fs.symlinkSync(path.join(dashboard,'node_modules'),path.join(fixture,'node_modules'),'dir');if(!fs.existsSync(path.join(fixture,'public')))fs.symlinkSync(path.join(dashboard,'public'),path.join(fixture,'public'),'dir');
fs.writeFileSync(path.join(fixture,'package.json'),JSON.stringify({name:'cloudtix-sidebar-check',private:true}));
fs.writeFileSync(path.join(fixture,'next.config.js'),`module.exports={devIndicators:false,reactStrictMode:true,experimental:{externalDir:true},webpack(c){c.resolve.alias['@']=${JSON.stringify(dashboard)};return c;}}`);
fs.writeFileSync(path.join(fixture,'tsconfig.json'),JSON.stringify({compilerOptions:{jsx:'preserve',module:'esnext',moduleResolution:'bundler',esModuleInterop:true,resolveJsonModule:true,target:'ES2017',paths:{'@/*':[dashboard+'/*']}}}));
fs.writeFileSync(path.join(fixture,'tailwind.config.ts'),fs.readFileSync(path.join(dashboard,'tailwind.config.ts'),'utf8').replace(/"\.\/(pages|components|app)\//g,(_,dir)=>`"${dashboard}/${dir}/`));
fs.writeFileSync(path.join(fixture,'postcss.config.js'),`module.exports={plugins:{tailwindcss:{config:${JSON.stringify(path.join(fixture,'tailwind.config.ts'))}},[${JSON.stringify(path.join(dashboard,'postcss/desktop-motion.cjs'))}]:{},[${JSON.stringify(path.join(dashboard,'postcss/light-theme.cjs'))}]:{}}}`);
fs.writeFileSync(path.join(fixture,'app/layout.tsx'),`import './style.css';import Shell from './Shell';export default function Layout({children}){return <html><body><Shell>{children}</Shell></body></html>}`);
fs.writeFileSync(path.join(fixture,'app/style.css'),`@tailwind base;@tailwind components;@tailwind utilities;body{margin:0;background:#0c0c0f;color:white;font-family:Arial,sans-serif;}button{cursor:pointer}input,button{font:inherit}button{border:0}a{text-decoration:none;color:inherit}`);
fs.writeFileSync(path.join(fixture,'app/[[...route]]/page.tsx'),`export default function Page(){return <p>Synthetic page content</p>}`);
fs.writeFileSync(path.join(fixture,'app/Shell.tsx'),`'use client';
import React,{useState} from 'react';import {usePathname} from 'next/navigation';
import {SessionProvider} from 'next-auth/react';import {CoinsProvider} from '@/components/coins/coins-provider';
import {LanguageProvider,useLanguage} from '@/lib/i18n/LanguageContext';
import {WorkspaceNavigation} from '@/components/dashboard/workspace-navigation';import {MonochromeWorkspace} from '@/components/dashboard/monochrome-workspace';
import {guildWorkspaceNavigation} from '@/lib/workspace-navigation-items';
import '@/components/dashboard/workspace.css';import '@/components/dashboard/mobile-workspace.css';import '@/components/dashboard/dashboard-navigation-design.css';import '@/components/dashboard/workspace-sidebar.css';import '@/components/dashboard/user-workspace.css';import '@/components/dashboard/user-reference.css';import '@/components/dashboard/user-interactions.css';import '@/components/dashboard/user-sidebar.css';
function Content({children}){const route=usePathname(),gid=route.split('/')[3]||'900000000000000001';const [collapsed,setCollapsed]=useState(false),[user,setUser]=useState('synthetic-user-one'),[access,setAccess]=useState({ai:false,customBot:false,ownerOperations:false,supportRequests:2});const {setLanguage}=useLanguage();
React.useEffect(()=>{(window as any).sidebarUser=setUser;(window as any).sidebarAccess=setAccess;(window as any).sidebarLanguage=setLanguage;},[setLanguage]);
const items=guildWorkspaceNavigation(gid,access);if(typeof window!=='undefined')(window as any).sidebarLinks=items.flatMap(item=>'items' in item?item.items.map(link=>link.href):[item.href]);const guild={id:gid,name:'Synthetic server',icon:null};
if(gid==='1558791919444697191')return <MonochromeWorkspace items={items} guild={guild} moduleStates={{}} user={{id:user,name:'Synthetic user'}} role="Member" premium={false} supportInvite="https://discord.com" notification={null} supportRequests={0} maintenance={false} onClearNotification={()=>{}}>{children}</MonochromeWorkspace>;
return <div data-user-dashboard="true" className={'ct-user-dashboard cloudtix-workspace-shell '+(collapsed?'is-nav-collapsed':'')}><WorkspaceNavigation items={items} guildId={gid} guild={guild} moduleStates={{}} mobileOpen={false} onClose={()=>{}} userName="Synthetic user" userId={user} role="Member" premium={false} supportInvite="https://discord.com" collapsed={collapsed} onCollapsedChange={setCollapsed}/><div className="cloudtix-workspace-frame"><main className="cloudtix-workspace-main">{children}</main></div></div>;
}
export default function Shell({children}){return <SessionProvider session={null} refetchOnWindowFocus={false}><CoinsProvider><LanguageProvider initialLanguage="de"><Content>{children}</Content></LanguageProvider></CoinsProvider></SessionProvider>}`);
let browser,server;
(async()=>{
 const net=require('node:net'),socket=net.createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));const port=socket.address().port;await new Promise(r=>socket.close(r));
 server=spawn(process.execPath,[path.join(dashboard,'node_modules/next/dist/bin/next'),'dev',fixture,'--webpack','-H','127.0.0.1','-p',String(port)],{cwd:fixture,env:{...process.env,NEXT_TELEMETRY_DISABLED:'1'},stdio:['ignore','pipe','pipe']});let log='';server.stdout.on('data',x=>log+=x);server.stderr.on('data',x=>log+=x);
 const base=`http://127.0.0.1:${port}`,gid='900000000000000001',guild=`/dashboard/guild/${gid}`;
 let ready=false;for(let i=0;i<120;i++){try{if((await fetch(base,{signal:AbortSignal.timeout(1500)})).ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,500))}if(!ready)throw Error(log.slice(-3000));
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/AbortError|favicon/.test(m.text()))errors.push(m.text())});
 await page.route('**/api/**',r=>r.fulfill({json:{}}));
 await page.goto(base+guild);let nav=page.locator('#cloudtix-workspace-navigation');await nav.waitFor();
 // Four areas, frequent pages always visible, the rest behind one button each.
 assert.deepEqual(await nav.locator('.ct-nav-area-title').allTextContents(),['Allgemein','Sicherheit','Community','Support & Team']);
 const groups=nav.locator('[data-cloudy-nav-group]');assert.equal(await groups.count(),4);
 for(const group of await groups.all()){const size=Number(await group.locator('small').textContent());assert(size>0);assert.equal(await nav.locator('#'+await group.getAttribute('aria-controls')+' a').count(),size);}
 // No page of the navigation list may get lost or appear twice.
 await page.waitForFunction(()=>window.sidebarLinks);const expected=await page.evaluate(()=>window.sidebarLinks),shown=await nav.locator('a[href^="/dashboard/guild/"]').evaluateAll(links=>links.map(link=>link.getAttribute('href')));
 assert.deepEqual([...shown].sort(),[...expected].sort());
 const more=(area)=>nav.locator('.ct-nav-area').filter({has:page.locator('.ct-nav-area-title',{hasText:area})}).locator('[data-cloudy-nav-group]');
 await more('Support & Team').click();await nav.getByRole('link',{name:'Abmeldung',exact:true}).waitFor();
 await more('Allgemein').click();assert.equal(await nav.getByRole('link',{name:'Abmeldung',exact:true}).isVisible(),true);
 await more('Sicherheit').focus();await page.keyboard.press('Tab');assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('href')),guild+'/leveling');
 await nav.getByRole('link',{name:'Abmeldung',exact:true}).click();await page.waitForURL('**/absences');assert.equal(await more('Support & Team').getAttribute('aria-expanded'),'true');
 await page.goto(base+guild+'/absences/special');nav=page.locator('#cloudtix-workspace-navigation');await nav.getByRole('link',{name:'Abmeldung',exact:true}).waitFor();assert.equal(await nav.getByRole('link',{name:'Abmeldung',exact:true}).getAttribute('aria-current'),'page');
 await nav.getByRole('link',{name:'Abmeldung',exact:true}).hover();await nav.getByRole('button',{name:'Abmeldung anheften',exact:true}).click();await page.reload();nav=page.locator('#cloudtix-workspace-navigation');await nav.getByRole('region',{name:'Favoriten',exact:true}).getByRole('link',{name:'Abmeldung (Favorit)',exact:true}).waitFor();
 await page.goto(base+'/dashboard/guild/900000000000000002');nav=page.locator('#cloudtix-workspace-navigation');await nav.getByRole('region',{name:'Favoriten',exact:true}).waitFor();assert.equal(await nav.getByRole('region',{name:'Favoriten',exact:true}).getByRole('link').getAttribute('href'),'/dashboard/guild/900000000000000002/absences');
 await page.evaluate(()=>window.sidebarUser('synthetic-user-two'));await page.waitForFunction(()=>!document.querySelector('.cloudtix-workspace-favorites'));
 await page.evaluate(()=>window.sidebarLanguage('en'));let search=nav.getByRole('textbox',{name:'Search dashboard sections',exact:true});await search.fill('team absence');await nav.getByRole('link',{name:'Absence',exact:true}).waitFor();
 assert.equal(await nav.locator('.ct-nav-link-copy small').first().textContent(),'Team');
 await search.fill('xxx-no-feature');await nav.getByRole('status').filter({hasText:/No (results|matching)/}).waitFor();
 await search.fill('AI');assert.equal(await nav.locator(`a[href$="/ai"]`).count(),0);await page.evaluate(()=>window.sidebarAccess({ai:true,customBot:true,ownerOperations:true,supportRequests:2}));await nav.locator('a[href$="/ai"]').waitFor();
 await nav.getByRole('button',{name:'Clear search',exact:true}).click();await nav.getByRole('button',{name:'Collapse sidebar',exact:true}).click();await more('Support & team').click();await page.waitForFunction(()=>!document.querySelector('#cloudtix-workspace-navigation.is-collapsed'));await nav.getByRole('link',{name:'Absence',exact:true}).waitFor();
 await page.evaluate(()=>document.documentElement.dataset.theme='light');assert.equal(await nav.evaluate(el=>el.scrollWidth<=el.clientWidth),true);
 await page.goto(base+'/dashboard/guild/1558791919444697191/absences/special');let mono=page.locator('#cloudtix-monochrome-navigation');await mono.waitFor();assert.equal(await mono.locator('.mono-group-toggle').count(),15);await mono.getByRole('link',{name:'Absence',exact:true}).waitFor();
 assert.equal(await mono.getByRole('button',{name:'Team',exact:true}).getAttribute('aria-expanded'),'true');
 await mono.getByRole('button',{name:'Members',exact:true}).click();await mono.locator('a[href$="/welcome"]').waitFor();assert.equal(await mono.getByRole('link',{name:'Absence',exact:true}).isVisible(),true);
 await mono.getByRole('button',{name:'Collapse sidebar',exact:true}).click();await mono.getByRole('button',{name:'Team',exact:true}).click();await mono.getByRole('link',{name:'Absence',exact:true}).waitFor();
 assert.equal(await mono.evaluate(el=>el.scrollWidth<=el.clientWidth),true);assert.deepEqual(errors,[]);
 const proof={synthetic_state:true,live_session:false,screenshots_created:false,html_exports_created:false,areas:4,monochrome_groups:15,actual_next_routing:true,nested_route_auto_open:true,keyboard_skips_closed_groups:true,favorites_reload_and_guild_switch:true,user_favorites_isolated:true,bilingual_context_search:true,access_gated_destinations:true,collapsed_group_expands:true,monochrome_same_hierarchy:true,horizontal_overflow:false,browser_errors:errors};fs.writeFileSync(path.join(output,'browser-proof.json'),JSON.stringify(proof,null,2)+'\n');console.log(JSON.stringify(proof));
})().catch(async e=>{console.error(e);const page=browser?.contexts()[0]?.pages()[0];if(page)console.error(JSON.stringify(await page.evaluate(()=>Array.from(document.querySelectorAll('.mono-group-toggle')).map(el=>({label:el.getAttribute('aria-label'),display:getComputedStyle(el).display,visibility:getComputedStyle(el).visibility,parentDisplay:getComputedStyle(el.parentElement).display,width:el.getBoundingClientRect().width})))));process.exitCode=1}).finally(async()=>{await browser?.close();server?.kill('SIGTERM')});
