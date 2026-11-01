const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
function load(backend){const module={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/status-metrics.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module,exports:module.exports,require:()=>({backendApiBaseUrl:()=> 'https://backend.test/api/v1',backendFetch:backend}),process:{env:{DASHBOARD_API_KEY:'private-fixture'}},AbortSignal,Date,Number,Promise,Object,Error});return module.exports;}
test('concurrent requests share one authenticated report and expose only valid aggregate numbers',async()=>{
 let calls=0, release;const gate=new Promise(r=>release=r);
 const mod=load(async(url,init)=>{calls++;assert.equal(url,'https://backend.test/api/v1/bot/status-report');assert.equal(init.headers.Authorization,'Bearer private-fixture');await gate;return Response.json({servers:127,users:8217,memory_mb:350.5,accounts:0,actions:null,private:'secret',guilds:[{id:'private'}],cpu_threads:-1,uptime_seconds:'100'})});
 const requests=Array.from({length:30},()=>mod.statusMetrics());release();const values=await Promise.all(requests);assert.equal(calls,1);
 for(const value of values){assert.equal(value.servers,127);assert.equal(value.accounts,0);assert.equal(value.actions,null);assert.equal(value.cpu_threads,null);assert.equal(value.uptime_seconds,null);assert.equal(value.private,undefined);assert.equal(value.guilds,undefined)}
 await mod.statusMetrics();assert.equal(calls,1);
});
test('old backend exposes existing real counters while missing process metrics stay unknown',async()=>{
 const mod=load(async url=>url.endsWith('status-report')?new Response(null,{status:404}):Response.json(url.endsWith('growth')?{metrics:{servers:127,users:8217,accounts:35,panel_actions:70,actions:600,shards:1},captured_at:1000,team:[{id:'private'}]}:{latency:109.2,id:'private'}));
 const value=await mod.statusMetrics();assert.equal(value.servers,127);assert.equal(value.discord_latency_ms,109.2);assert.equal(value.accounts,35);assert.equal(value.memory_mb,null);assert.equal(value.uptime_seconds,null);assert.equal(value.team,undefined);
});
test('backend outage rejects without caching false zeros',async()=>{
 let down=true;const mod=load(async()=>down?new Response(null,{status:503}):Response.json({servers:127}));await assert.rejects(()=>mod.statusMetrics());down=false;assert.equal((await mod.statusMetrics()).servers,127);
});
