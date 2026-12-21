require('./security-fixture.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),ts=require('typescript');
const {NextRequest,NextResponse}=require('next/server');
function status({monitor='',ready=true,fetcher=async()=>{throw Error('private-monitor-address')}}={}){
 let checks=0;const module={exports:{}};
 const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../app/api/status/route.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInNewContext(code,{module,exports:module.exports,require:name=>name==='next/server'?{NextResponse}:{GET:async()=>{checks++;return Response.json({backend_ready:ready,backend_authenticated:ready,backend_roundtrip_ms:173},{status:ready?200:503})}},process:{env:{STATUS_BOT_URL:monitor}},fetch:fetcher,AbortSignal,Request,URL,Date,Number});
 return {get:async query=>(await module.exports.GET(new NextRequest('https://website.example.test/api/status'+query))).json(),checks:()=>checks};
}
test('missing independent monitor uses an honest direct readiness check without private details',async()=>{
 const route=status();const response=await route.get('');assert.equal(response.ok,true);assert.equal(response.data.source,'direct');assert.equal(response.data.state,'online');assert.equal(route.checks(),1);assert.equal(response.data.uptime.known,false);
 assert.equal(JSON.stringify(response).includes('API_BASE_URL'),false);
});
test('an unavailable direct check stays unknown instead of inventing an outage or uptime',async()=>{
 const response=await status({ready:false}).get('');assert.equal(response.data.state,'unknown');assert.equal(response.data.main.bot_ready,false);assert.equal(response.data.uptime.known,false);
});
test('direct history has no invented samples, uptime or error counts and does not probe the bot',async()=>{
 const route=status();const response=await route.get('?was=history&stunden=720');assert.deepEqual(Array.from(response.data.slots),[]);assert.equal(response.data.hours,720);assert.equal(response.data.uptime.known,false);assert.equal(response.data.errors.known,false);assert.equal(route.checks(),0);
});
test('valid independent monitor data is retained and history hours are bounded',async()=>{
 let url;const route=status({monitor:'https://monitor.example.test',fetcher:async target=>{url=target;return Response.json(target.includes('history')?{slots:[{state:'unknown'}],hours:24}:{state:'online',main:{bot_ready:true}})}});
 assert.equal((await route.get('')).data.source,'monitor');const history=await route.get('?was=history&stunden=evil');assert.equal(url,'https://monitor.example.test/history.json?hours=24');assert.equal(history.data.slots.length,1);assert.equal(route.checks(),0);
});
test('malformed or failed independent monitoring falls back without exposing transport errors',async()=>{
 for(const fetcher of [async()=>Response.json({}),async()=>Response.json(null),async()=>{throw Error('credential@private-monitor:123')}]){
  const response=await status({monitor:'https://private.example.test',fetcher}).get('');assert.equal(response.data.source,'direct');assert.equal(JSON.stringify(response).includes('private-monitor'),false);
 }
});
test('TLS protocol mismatch pauses monitor attempts but checks live readiness each time', async () => {
  let calls = 0;
  const route = status({monitor:'https://monitor.example.test', fetcher:async () => {
    calls++;
    throw new Error('TLS', {cause:{code:'ERR_SSL_WRONG_VERSION_NUMBER'}});
  }});
  assert.equal((await route.get('')).source, 'direct');
  assert.equal((await route.get('?was=history')).data.uptime.known, false);
  assert.equal((await route.get('')).source, 'direct');
  assert.equal(calls, 1);
  assert.equal(route.checks(), 2);
  const now = Date.now;
  try {
    Date.now = () => now() + 61000;
    await route.get('');
    assert.equal(calls, 2);
  } finally { Date.now = now; }
});
