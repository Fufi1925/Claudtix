const {test}=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm'),ts=require('typescript');
function load(file,imports={},env={}){const module={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module,exports:module.exports,require:name=>imports[name]||require(name),process:{env},Response,Request,URL,AbortSignal,Date,performance,fetch:imports.fetch});return module.exports;}
const status=load('lib/public-status.ts');
const now=Date.parse('2026-11-01T12:00:00Z')/1000;
test('calendar rows use UTC days, include today only up to now and never fill missing observations',()=>{
 const days=status.calendarDays(30,now);assert.equal(days.length,30);assert.equal(days[29].start,Date.parse('2026-11-01T00:00:00Z')/1000);assert.equal(days[29].end,now);assert.equal(status.uptime(days).percent,null);
 assert.equal(status.serviceDays({source:'direct',components:{server:[{...days[0],known_seconds:86400,operational_seconds:86400}]}},'server',30,now)[0].known_seconds,0);
});
test('percentages use observed duration and retain partial coverage and incidents',()=>{
 const day={...status.calendarDays(1,now)[0],known_seconds:3600,operational_seconds:1800,degraded_seconds:900,down_seconds:900,maintenance_seconds:0};
 const rows=status.serviceDays({source:'monitor',components:{api:[day]}},'api',1,now);assert.equal(status.uptime(rows).percent,50);assert.equal(status.uptime(rows).coverage,3600/43200*100);assert.equal(status.dayState(rows[0]),'down');assert.equal(status.serviceDays({source:'monitor',components:{api:[day]}},'bot',1,now)[0].known_seconds,0);
});
test('corrupt or impossible daily values stay unknown; stale checks never look healthy',()=>{
 const day={...status.calendarDays(1,now)[0],known_seconds:500000,operational_seconds:500000};assert.equal(status.serviceDays({source:'monitor',components:{server:[day]}},'server',1,now)[0].known_seconds,0);
 assert.equal(status.serviceDays({source:'monitor',components:{server:{}}},'server',1,now)[0].known_seconds,0);
 assert.equal(status.currentState({state:'operational',checked_at:now-121},now),'unknown');assert.equal(status.currentState({state:'operational',checked_at:now+60},now),'unknown');assert.equal(status.currentState({state:'down',checked_at:now-10},now),'down');
});
test('direct status separates website, host, API authorization and bot readiness without fabricated history',async()=>{
 let value={backend_reachable:true,backend_ready:true,backend_authenticated:false,backend_roundtrip_ms:90};
 const route=load('app/api/status/route.ts',{'../health/route':{GET:async()=>Response.json(value,{status:503})},'next/server':{NextResponse:{json:(value,init)=>Response.json(value,init)}}});
 const req=url=>({url,nextUrl:new URL(url)});
 let r=await route.GET(req('https://site.test/api/status'));const data=(await r.json()).data;assert.equal(data.components.server.state,'operational');assert.equal(data.components.bot.state,'operational');assert.equal(data.components.api.state,'degraded');assert.equal(data.components.website.state,'operational');assert.match(r.headers.get('cache-control'),/no-store/);
 r=await route.GET(req('https://site.test/api/status?was=history&stunden=2160'));const history=(await r.json()).data;assert.equal(history.hours,2160);assert.equal(Object.keys(history.components).length,0);assert.equal(history.uptime.known,false);
});
test('monitor failure falls back privately and old monitor never invents component histories',async()=>{
 const req=url=>({url,nextUrl:new URL(url)});const imports={'../health/route':{GET:async()=>Response.json({backend_reachable:true,backend_ready:false,backend_authenticated:true})},'next/server':{NextResponse:{json:(value,init)=>Response.json(value,init)}},fetch:async()=>{throw Error('private-monitor-address')}};
 const route=load('app/api/status/route.ts',imports,{STATUS_BOT_URL:'https://private.test'});let r=await route.GET(req('https://site.test/api/status'));let raw=await r.text();assert.ok(!raw.includes('private'));assert.equal(JSON.parse(raw).source,'direct');
 imports.fetch=async()=>Response.json({state:'online',main:{reachable:true,bot_ready:true,checked_at:now}});const legacy=load('app/api/status/route.ts',imports,{STATUS_BOT_URL:'https://private.test'});r=await legacy.GET(req('https://site.test/api/status'));const data=(await r.json()).data;assert.equal(data.components.server.state,'operational');assert.equal(data.components.bot.state,'operational');assert.equal(data.components.api,undefined);
});
test('overall state names the worst confirmed problem and never hides missing checks',()=>{
 assert.equal(status.overallState(['operational','degraded','down','unknown']),'down');
 assert.equal(status.overallState(['operational','unknown','operational','operational']),'unknown');
 assert.equal(status.overallState(['down','down'],true),'maintenance');
 assert.equal(status.overallState(['operational','operational']),'operational');
 assert.equal(status.overallState([]),'unknown');
});
test('published percentages are cut, not rounded up',()=>{
 assert.equal(status.flooredPercent(99.99999),99.99);assert.equal(status.flooredPercent(100),100);assert.equal(status.flooredPercent(99.98),99.98);
});
test('past disruptions list measured problems only, newest first',()=>{
 const rows=status.calendarDays(3,now);const day=(i,down,plan)=>({...rows[i],known_seconds:3600,operational_seconds:3600-down-plan,down_seconds:down,maintenance_seconds:plan});
 const list=status.disruptions({api:[day(0,600,0),day(1,0,0),rows[2]],bot:[rows[0],rows[1],day(2,0,300)]});
 assert.equal(list.map(entry=>entry.id+':'+entry.state).join(),'bot:maintenance,api:down');
});
