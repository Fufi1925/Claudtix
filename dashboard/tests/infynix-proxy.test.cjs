require('./security-fixture.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),{NextRequest}=require('next/server');
function load(file,backend,env={}){
 const module={exports:{}};
 vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module,exports:module.exports,require(name){return name==='@/lib/backend-url'?{backendApiBaseUrl:()=> 'https://backend.example.test:40254/api/v1',backendFetch:backend}:require(name)},process:{env},URL,Headers,Response,AbortSignal,performance,Date,Promise,console:{error(){}}});
 return module.exports;
}
test('backend readiness probe coalesces requests and exposes no secrets or user data',async()=>{
 const calls=[];let release;const gate=new Promise(resolve=>release=resolve);
 const mod=load('app/api/health/route.ts',async(url,init)=>{calls.push([url,init]);await gate;return new Response(JSON.stringify(url.endsWith('/api/v1/health')?{status:'ok',guilds:125}:{bot_ready:true}),{headers:{'content-type':'application/json'}})}, {DASHBOARD_API_KEY:'synthetic-secret-never-return'});
 const requests=Array.from({length:32},()=>mod.GET(new Request('https://website.example.test/api/health?backend=1&url=https://untrusted.invalid')));
 assert.equal(calls.length,2);release();const responses=await Promise.all(requests);
 for(const response of responses){assert.equal(response.status,200);const text=await response.text();assert.ok(!text.includes('synthetic-secret'));assert.ok(!text.includes('guilds'));assert.match(response.headers.get('cache-control'),/no-store/)}
 await mod.GET(new Request('https://website.example.test/api/health?backend=1'));assert.equal(calls.length,2);
 assert.equal(calls[0][0],'https://backend.example.test:40254/health');assert.equal(calls[1][0],'https://backend.example.test:40254/api/v1/health');
 assert.equal(calls[1][1].headers.Authorization,'Bearer synthetic-secret-never-return');
});
test('backend authorization failure is reported as unavailable, not a false healthy site',async()=>{
 const mod=load('app/api/health/route.ts',async url=>url.endsWith('/api/v1/health')?new Response('denied',{status:401}):new Response('{"bot_ready":true}'),{DASHBOARD_API_KEY:'synthetic'});
 const response=await mod.GET(new Request('https://website.example.test/api/health?backend=1'));
 assert.equal(response.status,503);assert.equal((await response.json()).backend_authenticated,false);
 const alive=await mod.GET(new Request('https://website.example.test/api/health'));assert.equal(alive.status,200);assert.deepEqual(await alive.json(),{status:'ok'});
});
test('Louckup keeps cookies and manual redirects on its fixed backend origin',async()=>{
 const calls=[];const mod=load('app/louckup/[[...path]]/route.ts',async(url,init)=>{calls.push([String(url),init]);return new Response(null,{status:302,headers:{location:'https://backend.example.test:40254/louckup/', 'set-cookie':'session=fixture; Secure; HttpOnly; Path=/louckup'}})});
 const response=await mod.GET(new NextRequest('https://website.example.test/louckup/login?state=fixture',{headers:{cookie:'session=fixture'}}),{params:{path:['login']}});
 assert.equal(response.status,302);assert.equal(response.headers.get('location'),'/louckup/');assert.match(response.headers.get('set-cookie'),/HttpOnly/);assert.match(response.headers.get('cache-control'),/no-store/);
 assert.equal(calls[0][0],'https://backend.example.test:40254/louckup/login?state=fixture');assert.equal(calls[0][1].redirect,'manual');assert.equal(calls[0][1].headers.get('cookie'),'session=fixture');assert.equal(calls[0][1].headers.has('authorization'),false);
 const invalid=await mod.GET(new NextRequest('https://website.example.test/louckup/'),{params:{path:['..','api']}});assert.equal(invalid.status,400);assert.equal(calls.length,1);
});
